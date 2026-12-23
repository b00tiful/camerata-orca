import {assert, hostError, mockHost, mountWorker, test} from 'orca/testing'
import * as worker from './worker'

const space=(id:string,branch:string,more={})=>({id,kind:'worktree',name:branch,project:'alpha',projectId:'P',
  path:'/r/'+branch,branch:'refs/heads/'+branch,hostId:'local',status:{state:'active',unread:false,terminalCount:1,lastActivityAt:1},...more})
const agent=(terminalId:string,more={})=>({terminalId,title:'Task '+terminalId,agent:'claude',state:'working',stateStartedAt:5,sessionId:'s-'+terminalId,task:null,...more})

function fixture(more:any={}){
  const spaces=[space('W1','feature'),space('W2','trunk',{path:'/r'}),space('W3','idle',{status:{state:'inactive',unread:false,terminalCount:0,lastActivityAt:null}}),
    space('X1','feature',{projectId:'OTHER',project:'beta',path:'/x'}),{...space('F1',''),kind:'folder',name:'notes',project:null,projectId:null,branch:null,path:'/notes'},
    space('S1','feature',{hostId:'ssh:box',path:'/r'})]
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
// Orca refuses an answer with an undefined in it, the test host does not.
const plain=(v:any):boolean=>v===null||['string','boolean','number'].includes(typeof v)||typeof v==='object'&&Object.values(v).every(plain)
const names=(team:any)=>team.agents.map((a:any)=>a.terminalId+'@'+a.branch)

test('One team per repository and host, each agent once and with its branch',async()=>{
  const {host}=fixture(),w=await mountWorker(worker,{host})
  const team:any=await w.request('hall.team')
  assert.deepEqual(names(team),['t1@feature','t2@trunk'])
  assert.equal(team.id,'repo:local:P');assert.equal(team.name,'alpha');assert.equal(team.missing,0)
  assert.deepEqual(team.members,['W1','W2','W3'])
  assert.ok(!host.callsOf('agents.list').some((p:any)=>['W3','X1','S1','F1'].includes(p.workspaceId)))
  assert.deepEqual(w.refusals,[])
})

test('Different id forms are matched by terminal, never by a shared branch name',async()=>{
  const context=(t:string)=>({workspaceId:'local::other-form',branch:'feature',displayName:'feature',terminals:[{id:t}]})
  let f=fixture({'workspace.readContext':context('x')}),w=await mountWorker(worker,{host:f.host})
  const team:any=await w.request('hall.team')
  assert.equal(team.id,'repo:local:OTHER');assert.deepEqual(names(team),['x@feature'])
  assert.equal(team.members[0],'local::other-form')
  f=fixture({'workspace.readContext':context('nobody')});w=await mountWorker(worker,{host:f.host})
  await assert.rejects(w.request('hall.team'),(e:any)=>e.code==='conflict')
})

test('A folder keeps its own room and no focus gives an empty one',async()=>{
  let f=fixture({'workspace.readContext':{workspaceId:'F1',branch:'',displayName:'notes',terminals:[]}}),w=await mountWorker(worker,{host:f.host})
  const team:any=await w.request('hall.team')
  assert.deepEqual([team.id,team.name,...names(team)],['F1','notes','f@'])
  f=fixture({'agents.list':()=>({agents:[agent('t1',{terminalId:null,sessionId:null})]})});w=await mountWorker(worker,{host:f.host})
  assert.ok(plain(await w.request('hall.team',{directory:true})))
  f=fixture({'workspace.readContext':null});w=await mountWorker(worker,{host:f.host})
  assert.equal(await w.request('hall.team'),null)
})

test('A branch that does not answer is counted, a total failure is an error',async()=>{
  let f=fixture({'agents.list':({workspaceId}:any)=>{if(workspaceId==='W2')throw hostError('timeout');return {agents:[agent('t1')]}}})
  let w=await mountWorker(worker,{host:f.host})
  const team:any=await w.request('hall.team')
  assert.equal(team.missing,1);assert.deepEqual(names(team),['t1@feature'])
  f=fixture({'agents.list':()=>{throw hostError('rate_limited')}});w=await mountWorker(worker,{host:f.host})
  await assert.rejects(w.request('hall.team'),(e:any)=>e.code==='rate_limited')
})

test('The viewer reads at most 60 lines of an agent that is still there',async()=>{
  const {host,teams}=fixture(),w=await mountWorker(worker,{host})
  const ask=(workspace:string,terminalId:string,sessionId='s-'+terminalId)=>w.request('hall.tail',{workspace,terminalId,sessionId}) as Promise<any>
  const screen=await ask('W2','t2')
  assert.equal(screen.lines.length,60);assert.equal(screen.lines[59],'t2 line 89')
  assert.deepEqual(host.callsOf('terminal.read'),[{terminalId:'t2',maxLines:60}])
  assert.deepEqual(await ask('X1','x'),{reason:'moved'})
  assert.deepEqual(await ask('W2','x'),{reason:'gone'})
  teams.W2=[agent('t2',{sessionId:'someone-else'})]
  assert.deepEqual(await ask('W2','t2'),{reason:'gone'})
  await assert.rejects(w.request('hall.tail',{terminalId:'t2'}),(e:any)=>e.code==='invalid_params')
  assert.equal(host.callsOf('terminal.read').length,1)
})

test('Live bubbles opt out and filter command output and credentials',async()=>{
  const {host}=fixture({'terminal.read':()=>({truncated:false,lines:['$ pwd','• Запускаю последние тесты.','> user input']})})
  const w=await mountWorker(worker,{host})
  const silent:any=await w.request('hall.team',{progress:false})
  assert.equal(host.callsOf('terminal.read').length,0)
  assert.equal(silent.agents[0].note,'')
  const team:any=await w.request('hall.team',{progress:true})
  assert.equal(team.agents[0].note,'Запускаю последние тесты.')
  // The next look reads the other screen, what was heard before stays.
  const later=Date.now()+6500,now=Date.now
  Date.now=()=>later
  try{
    const next:any=await w.request('hall.team',{progress:true})
    assert.deepEqual(next.agents.map((a:any)=>a.note),['Запускаю последние тесты.','Запускаю последние тесты.'])
    assert.deepEqual(host.callsOf('terminal.read').map((c:any)=>c.terminalId),['t1','t2'])
  }finally{Date.now=now}
})

test('A silent host does not hold up the team, and other projects are not asked at every look',async()=>{
  const {host,teams}=fixture({'agents.list':({workspaceId}:any)=>workspaceId==='S1'?new Promise(done=>setTimeout(()=>done({agents:teams.S1}),3200)):{agents:teams[workspaceId]}}),w=await mountWorker(worker,{host})
  teams.X1[0].title='[model:'+'x'.repeat(400)+'] task';teams.F1.push(agent('none',{terminalId:null,sessionId:null}))
  const team:any=await w.request('hall.team',{directory:true})
  assert.equal(team.incomplete,true);assert.equal(team.missing,0)
  assert.deepEqual(names(team),['t1@feature','t2@trunk'])
  assert.deepEqual(team.directory.map((r:any)=>[r.id,r.agents.length]),[['F1',1],['repo:local:OTHER',1],['repo:local:P',0]])
  assert.equal(team.directory[1].agents[0].model,undefined)
  // What came too late serves the next look.
  await new Promise(done=>setTimeout(done,1000))
  const next:any=await w.request('hall.team',{directory:true})
  assert.equal(next.incomplete,false);assert.equal(next.directory.length,4)
  assert.equal(host.callsOf('agents.list').filter((c:any)=>c.workspaceId==='X1').length,1)
})

test('Directory includes other repositories, folders and hosts without exporting their tasks',async()=>{
  const {host,teams}=fixture(),w=await mountWorker(worker,{host})
  teams.X1[0].title='private task [model:Sol] [look:123456]';teams.W3=[agent('t3',{state:'done'})]
  const team:any=await w.request('hall.team',{directory:true})
  assert.deepEqual(team.directory.map((r:any)=>r.id),['F1','repo:local:OTHER','repo:local:P','repo:ssh:box:P'])
  // Who worked in a branch that is closed by now is in the book and not on the map. It is asked for rarely.
  assert.deepEqual(team.directory[2].agents.map((a:any)=>a.terminalId+'@'+a.branch),['t3@idle'])
  await w.request('hall.team',{directory:true});assert.equal(host.callsOf('agents.list').filter((c:any)=>c.workspaceId==='W3').length,1)
  const a=team.directory[1].agents[0]
  assert.equal(a.code,'123456');assert.equal(a.model,'Sol')
  assert.equal(JSON.stringify(team.directory).includes('private task'),false)
  assert.equal(host.callsOf('terminal.read').length,0)
  assert.deepEqual(names(team),['t1@feature','t2@trunk'])
})
