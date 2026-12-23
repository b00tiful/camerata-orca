import {assert, hostError, mockHost, mountWorker, test} from 'orca/testing'
import * as worker from './worker'

const space=(id:string,branch:string,more={})=>({id,kind:'worktree',name:branch,project:'alpha',projectId:'P',
  path:'/r/'+branch,branch:'refs/heads/'+branch,hostId:'local',status:{state:'active',unread:false,terminalCount:1,lastActivityAt:1},...more})
const agent=(terminalId:string,more={})=>({terminalId,title:'Task '+terminalId,agent:'claude',state:'working',stateStartedAt:5,sessionId:'s-'+terminalId,task:null,...more})

function fixture(more:any={}){
  const spaces=[space('W1','feature'),space('W2','trunk',{path:'/r'}),space('W3','idle',{status:{state:'inactive',unread:false,terminalCount:0,lastActivityAt:null}}),
    space('X1','feature',{projectId:'OTHER',project:'beta',path:'/x'}),space('S1','feature',{hostId:'ssh:box',path:'/r'}),
    {...space('F1',''),kind:'folder',name:'notes',project:null,projectId:null,branch:null,path:'/notes'}]
  const teams:any={W1:[agent('t1')],W2:[agent('t2'),agent('t1')],W3:[],X1:[agent('x')],S1:[agent('s')],F1:[agent('f')]}
  const host=mockHost({results:{
    'workspace.readContext':{workspaceId:'W1',branch:'feature',displayName:'feature',terminals:[{id:'t1'}]},
    'workspace.list':{workspaces:spaces,truncated:false},
    'project.list':{projects:[{id:'P',name:'alpha',kind:'git',hostId:'local',path:'/r/'}],truncated:false},
    'terminal.list':({workspaceId}:any)=>({terminals:teams[workspaceId].map((a:any)=>({id:a.terminalId})),truncated:false}),
    'agents.list':({workspaceId}:any)=>({agents:teams[workspaceId]}),
    'terminal.read':({terminalId}:any)=>({lines:Array.from({length:90},(_,i)=>terminalId+' line '+i),truncated:true}),
    ...more
  }})
  return {host,teams,spaces}
}
const names=(team:any)=>team.agents.map((a:any)=>a.terminalId+'@'+a.branch)

test('One team per repository and host, each agent once and with its branch',async()=>{
  const {host}=fixture(),w=await mountWorker(worker,{host})
  const team:any=await w.request('hearth.team')
  assert.deepEqual(names(team),['t1@feature','t2@trunk'])
  assert.equal(team.id,'repo:local:P');assert.equal(team.name,'alpha');assert.equal(team.missing,0)
  assert.deepEqual(team.members,['W1','W2','W3'])
  assert.ok(!host.callsOf('agents.list').some((p:any)=>['W3','X1','S1','F1'].includes(p.workspaceId)))
  assert.deepEqual(w.refusals,[])
})

test('Different id forms are matched by terminal, never by a shared branch name',async()=>{
  const context=(t:string)=>({workspaceId:'local::other-form',branch:'feature',displayName:'feature',terminals:[{id:t}]})
  let f=fixture({'workspace.readContext':context('x')}),w=await mountWorker(worker,{host:f.host})
  const team:any=await w.request('hearth.team')
  assert.equal(team.id,'repo:local:OTHER');assert.deepEqual(names(team),['x@feature'])
  assert.equal(team.members[0],'local::other-form')
  f=fixture({'workspace.readContext':context('nobody')});w=await mountWorker(worker,{host:f.host})
  await assert.rejects(w.request('hearth.team'),(e:any)=>e.code==='conflict')
})

test('A folder keeps its own room and no focus gives an empty one',async()=>{
  let f=fixture({'workspace.readContext':{workspaceId:'F1',branch:'',displayName:'notes',terminals:[]}}),w=await mountWorker(worker,{host:f.host})
  const team:any=await w.request('hearth.team')
  assert.deepEqual([team.id,team.name,...names(team)],['F1','notes','f@'])
  f=fixture({'workspace.readContext':null});w=await mountWorker(worker,{host:f.host})
  assert.equal(await w.request('hearth.team'),null)
})

test('A branch that does not answer is counted, a total failure is an error',async()=>{
  let f=fixture({'agents.list':({workspaceId}:any)=>{if(workspaceId==='W2')throw hostError('timeout');return {agents:[agent('t1')]}}})
  let w=await mountWorker(worker,{host:f.host})
  const team:any=await w.request('hearth.team')
  assert.equal(team.missing,1);assert.deepEqual(names(team),['t1@feature'])
  f=fixture({'agents.list':()=>{throw hostError('rate_limited')}});w=await mountWorker(worker,{host:f.host})
  await assert.rejects(w.request('hearth.team'),(e:any)=>e.code==='rate_limited')
})

test('The viewer reads at most 60 lines of an agent that is still there',async()=>{
  const {host,teams}=fixture(),w=await mountWorker(worker,{host})
  const ask=(workspace:string,terminalId:string,sessionId='s-'+terminalId)=>w.request('hearth.tail',{workspace,terminalId,sessionId}) as Promise<any>
  const screen=await ask('W2','t2')
  assert.equal(screen.lines.length,60);assert.equal(screen.lines[59],'t2 line 89')
  assert.deepEqual(host.callsOf('terminal.read'),[{terminalId:'t2',maxLines:60}])
  assert.deepEqual(await ask('X1','x'),{reason:'moved'})
  assert.deepEqual(await ask('W2','x'),{reason:'gone'})
  teams.W2=[agent('t2',{sessionId:'someone-else'})]
  assert.deepEqual(await ask('W2','t2'),{reason:'gone'})
  await assert.rejects(w.request('hearth.tail',{terminalId:'t2'}),(e:any)=>e.code==='invalid_params')
  assert.equal(host.callsOf('terminal.read').length,1)
})

test('Live bubbles opt out and filter command output and credentials',async()=>{
  const {host}=fixture({'terminal.read':()=>({truncated:false,lines:['$ pwd','• Запускаю последние тесты.','> user input']})})
  const w=await mountWorker(worker,{host})
  const silent:any=await w.request('hearth.team',{progress:false})
  assert.equal(host.callsOf('terminal.read').length,0)
  assert.equal(silent.agents[0].note,'')
  const team:any=await w.request('hearth.team',{progress:true})
  assert.equal(team.agents[0].note,'Запускаю последние тесты.')
  // The next look reads the other screen, what was heard before stays.
  const later=Date.now()+6500,now=Date.now
  Date.now=()=>later
  try{
    const next:any=await w.request('hearth.team',{progress:true})
    assert.deepEqual(next.agents.map((a:any)=>a.note),['Запускаю последние тесты.','Запускаю последние тесты.'])
    assert.deepEqual(host.callsOf('terminal.read').map((c:any)=>c.terminalId),['t1','t2'])
  }finally{Date.now=now}
})
