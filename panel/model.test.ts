import {assert, test} from 'orca/testing'
import './model.js'
const api = (globalThis as any).Hall

test('All outfit presets round trip and bounded fields reject invalid codes',()=>{
  for (const a of api.demoRooms()[0].agents){
    assert.equal(api.encode(api.decode(a.code)),a.code)
  }
  for (const value of ['999999','12345','💎0000','666666','006000',null])assert.equal(api.decode(value),null)
})

test('Appearance survives updates, overrides remain scoped to the session',()=>{
  const agents=api.normalize([{sessionId:'abc',state:'working',task:{title:'[look:111120] Read'}},{sessionId:'def',title:'One',state:'blocked'}])
  const room={id:'r',agents}
  const [a,b]=api.cast(room,{})
  assert.equal(api.encode(a.look),'111120')
  assert.equal(a.title,'Read')
  agents[0].state='done'
  assert.deepEqual(api.cast(room,{})[0].look,a.look)
  const settings={people:{[a.key]:{code:'000011',job:3}}}
  const [c,d]=api.cast(room,settings)
  assert.deepEqual(d.look,b.look)
  assert.equal(api.encode(c.look),'000011')
  assert.equal(c.job,3)
  assert.equal(api.roomKey('live','r')===api.roomKey('demo','r'),false)
})

test('A large team stays separated even with identical jobs',()=>{
  const room=api.demoRooms()[2]
  room.agents.push({id:'last-agent',state:'working'})
  const settings={people:Object.fromEntries(room.agents.map((a:any)=>[api.hash(a.id),{job:2}]))}
  const group=api.cast(room,settings)
  const workers=group.filter((a:any)=>!a.pinned)
  assert.equal(new Set(workers.map((a:any)=>a.slot)).size,18)
  assert.equal(new Set(group.map((a:any)=>a.slot)).size,20)
  const second=api.cast(room,settings,1)
  assert.equal(second.filter((a:any)=>a.pinned).length,2)
  assert.equal(second.find((a:any)=>!a.pinned).id,'last-agent')
})

test('Unrecognized state is never interpreted as success',()=>{
  assert.equal(api.normalize([{title:'x'}])[0].state,'unknown')
})

test('Everyone has a companion, unless the person chose none',()=>{
  for(const room of api.demoRooms())for(const a of api.roster(room,{}))assert.ok(a.charm>0,a.alias)
  const room=api.demoRooms()[1],kinds=new Set(api.roster(room,{}).map((a:any)=>a.charm))
  assert.ok(kinds.size>3)
  const id=api.hash(room.agents[0].id)
  assert.equal(api.roster(room,{people:{[id]:{charm:0}}})[0].charm,0)
})

test('A chosen workplace holds, the trade stays and nobody shares a place',()=>{
  const room=api.demoRooms()[2],key=(i:number)=>api.hash(room.agents[i].id)
  const before=api.roster(room,{}),after=api.roster(room,{people:{[key(0)]:{place:14},[key(1)]:{place:8},[key(2)]:{place:14},[key(3)]:{place:99}}})
  assert.equal(after[0].slot,14);assert.equal(after[1].slot,8);assert.equal(after[3].place,null)
  assert.deepEqual(after.map((a:any)=>a.job),before.map((a:any)=>a.job))
  assert.equal(new Set(after.map((a:any)=>a.slot)).size,after.length)
  room.agents[0].state='done'
  assert.equal(api.roster(room,{people:{[key(0)]:{place:14}}})[0].slot,14)
  const lead=after.find((a:any)=>a.role==='lead')
  assert.equal(api.roster(room,{people:{[lead.key]:{place:3}}}).find((a:any)=>a.id===lead.id).slot,18)
})

test('Provider ids become model names, anything else stays as sent',()=>{
  const names={'claude-opus-5-6':'Opus 5.6','claude-opus-5-6[1m]':'Opus 5.6','claude-haiku-5-5-20261001':'Haiku 5.5','gpt-6.3-astra':'GPT-6.3 Astra','gpt-6':'GPT-6','Opus 5.6':'Opus 5.6','my/model':'my/model','':''}
  for(const [id,name] of Object.entries(names))assert.equal(api.modelName(id),name)
  assert.equal(api.normalize([{sessionId:'a',model:'claude-opus-5-6',effort:'max'}])[0].model,'Opus 5.6')
})

test('A turning spinner in the title is not a new task',()=>{
  const read=(title:string)=>api.normalize([{sessionId:'s',state:'working',title}])[0].title
  for(const mark of ['','⠧ ','⠴ ','✳ ','✻ '])assert.equal(read(mark+'Check the map | hub'),'Check the map | hub')
  assert.equal(read('⠧ [role:lead] Plan'),'Plan')
})

test('Each page balances the five districts, including shared leaders',()=>{
  for(const leaders of [0,1,2])for(let n=6;n<=18+leaders;n++){
    const agents=Array.from({length:n},(_,i)=>({id:String(i),state:'working',role:i<leaders?['lead','aide'][i]:'',job:0}))
    const rows=api.roster({id:'test',agents},{})
    const groups=[[0,1,2,3,4,5,18,19],[6,7,8],[10,11,12,13],[9,14,15],[16,17]]
    const counts=groups.map(g=>rows.filter((a:any)=>g.includes(a.slot)).length)
    assert.ok(Math.min(...counts)>=1)
    if(n>=11)assert.ok(Math.min(...counts)>=2)
    assert.equal(new Set(rows.map((a:any)=>a.slot)).size,n)
  }
})

test('Gemini catalog variants and generated names survive dense teams',()=>{
  for(const [i,room] of api.demoRooms().entries()){
    const rows=api.roster(room,{})
    assert.equal(rows.find((a:any)=>a.agent==='Gemini').model,['Gemini Neon','Gemini Carbon','Gemini Hydrogen'][i])
    assert.ok(rows.every((a:any)=>!/[0-9]/.test(a.alias)))
    assert.equal(new Set(rows.map((a:any)=>a.alias)).size,rows.length)
  }
  assert.equal(api.normalize([{model:'Gemini Pro',modelId:'gemini-4-neon'}])[0].model,'Gemini Neon')
  assert.equal(api.normalize([{model:'Gemini Pro'}])[0].model,'Gemini Pro')
  const agents=Array.from({length:64},(_,i)=>({id:String(i),alias:'Юна'}))
  const rows=api.roster({agents},{})
  assert.equal(new Set(rows.map((a:any)=>a.alias)).size,64)
  assert.ok(rows.every((a:any)=>!/[0-9]/.test(a.alias)))
})

test('Auto seats stay stable, yield to actual links, and respect manual workstations',()=>{
  const room={agents:['a','b','c'].map(id=>({id}))},settings:any={}
  const pair=()=>api.roster(room,settings,true).filter((a:any)=>a.pinned).sort((a:any,b:any)=>a.slot-b.slot).map((a:any)=>a.id)
  const first=pair();assert.equal(first.length,2)
  room.agents.reverse();assert.deepEqual(pair(),first)
  const third=room.agents.find(a=>!first.includes(a.id))!.id
  Object.assign(room.agents.find(a=>a.id===first[0])!,{parentId:third})
  assert.deepEqual(pair(),[third,first[0]])
  settings.people={[api.hash(third)]:{place:9},[api.hash(first[0])]:{role:'crew'}}
  assert.deepEqual(pair(),[first[1]])
})

test('Command seats survive partial snapshots, reordered projects and delayed session ids',()=>{
  const roster=(agents:any[],settings:any)=>api.roster({agents:api.normalize(agents)},settings,true)
  const settings:any={},home=[
    {terminalId:'T1',sessionId:'S1',paneKey:'1'},
    {terminalId:'T2',sessionId:'S2',parentPaneKey:'1'},
    {terminalId:'T3',sessionId:'S3',title:'[role:typo]'}
  ]
  assert.deepEqual(roster(home,settings).map((a:any)=>a.slot).slice(0,2),[18,19])
  // Only who covers in the meantime is noted. The seats themselves are not touched.
  const seats=()=>JSON.stringify({...settings,command:{...settings.command,leadCover:undefined,aideCover:undefined}})
  const saved=JSON.stringify(settings)
  assert.equal(seats(),saved)
  roster([],settings);roster([home[2]],settings)
  assert.equal(seats(),saved)
  const restored=JSON.parse(saved)
  assert.equal(roster([{terminalId:'T2'}],restored)[0].role,'aide')
  assert.equal(restored.command.aide,settings.command.aide)
  const rows=roster([home[2],{terminalId:'T2'},{terminalId:'T1'}],restored)
  assert.deepEqual(rows.map((a:any)=>a.role),[undefined,'aide','lead'])
  assert.equal(roster(home,restored)[0].role,'lead')
})

test('The advisor covers for a missing lead before a reviewer does, and everybody returns to their seats',()=>{
  const settings:any={people:{}}
  const agents=api.normalize([
    {sessionId:'lead',title:'Plan',state:'working',seatOrder:0},
    {sessionId:'aide',title:'Build',state:'working',seatOrder:1},
    {sessionId:'review',title:'Gemini · Рецензент',state:'waiting',seatOrder:2}])
  const roles=(list:any[])=>api.roster({id:'r',agents:list},settings,true).map((a:any)=>a.role||'')
  assert.deepEqual(roles(agents),['lead','aide',''])
  const saved={...settings.command}
  for(let i=0;i<3;i++)assert.deepEqual(roles(agents.slice(1)),['lead','aide'])
  assert.equal(settings.command.lead,saved.lead)
  assert.equal(settings.command.aide,saved.aide)
  assert.deepEqual(roles(agents),['lead','aide',''])
  // Alone at the desk the advisor stays the advisor.
  assert.deepEqual(roles(agents.slice(1,2)),['aide'])
  assert.deepEqual(roles(agents),['lead','aide',''])
})

test('Whoever covers for a leader who is gone for good keeps the seat in any order',()=>{
  const settings:any={people:{}}
  const team=(ids:string[])=>api.normalize(ids.map((sessionId,i)=>({sessionId,title:'Task '+sessionId,state:'working',seatOrder:i})))
  const seat=(ids:string[],role:string)=>api.roster({id:'r',agents:team(ids)},settings,true).find((a:any)=>a.role===role)?.sessionId
  assert.equal(seat(['lead','aide','x','y','z'],'lead'),'lead')
  assert.equal(seat(['x','y','z','aide'],'lead'),'x')
  for(const ids of [['z','y','aide','x'],['y','x','z','aide'],['aide','z','x','y']]){
    assert.equal(seat(ids,'lead'),'x');assert.equal(seat(ids,'aide'),'aide')
  }
  assert.equal(seat(['x','y','aide','lead'],'lead'),'lead');assert.equal(settings.command.leadCover,undefined)
  // What was noted never outlives its reason: an advisor left alone, a second reviewer, a new worker.
  const titles:any={rev:'Gemini · Рецензент',rev2:'Claude · Reviewer'}
  const after=(...steps:string[][])=>{
    const book:any={people:{}};let rows:any[]=[]
    for(const ids of steps)rows=api.roster({id:'r',agents:api.normalize(ids.map((sessionId,i)=>({sessionId,title:titles[sessionId]||'Task',state:'working',seatOrder:i})))},book,true)
    return Object.fromEntries(rows.filter((a:any)=>a.role).map((a:any)=>[a.role,a.sessionId]))
  }
  const all=['lead','aide','rev']
  assert.deepEqual(after(all,['aide','rev']),{lead:'aide',aide:'rev'})
  assert.deepEqual(after(all,['aide','rev'],['aide']),{aide:'aide'})
  assert.deepEqual(after(all,['lead','rev'],['lead','rev2','rev']),{lead:'lead',aide:'rev'})
  assert.deepEqual(after(all,['lead','rev'],['lead','x','rev']),{lead:'lead',aide:'x'})
  assert.deepEqual(after(all,['aide','rev'],['x','rev'],['rev','aide','lead']),{lead:'lead',aide:'aide'})
})

test('A new team starts with different trades',()=>{
  const jobs=api.roster({id:'r',agents:api.normalize(['a','b','c','d','e'].map(sessionId=>({sessionId})))},{people:{}},true).map((a:any)=>a.job)
  assert.equal(new Set(jobs).size,5)
})

test('Names, trades and seats do not depend on the order Orca lists the team in',()=>{
  for(const n of [3,9,20,31]){
    const settings:any={people:{}}
    const raw=Array.from({length:n},(_,i)=>({sessionId:'team'+n+'-'+i,title:'Task '+i,state:'working',seatOrder:i}))
    const look=(list:any[])=>Object.fromEntries(api.roster({id:'r',agents:api.normalize(list)},settings,true)
      .map((a:any)=>[a.id,[a.alias,a.job,a.role||'',a.slot,a.page]]))
    const first=look(raw)
    assert.deepEqual(look([...raw].reverse()),first)
    assert.deepEqual(look([...raw.slice(2),...raw.slice(0,2)]),first)
    // Half of the branches are late: names and trades of the rest stay.
    const half=look(raw.filter((_,i)=>i%2))
    for(const id in half)assert.deepEqual(half[id].slice(0,2),first[id].slice(0,2))
    assert.deepEqual(look(raw),first)
    // A newcomer takes a free name, and nobody else is renamed.
    const more=look([{sessionId:'new',title:'New',state:'working'},...raw])
    assert.equal(new Set(Object.values(more).map((a:any)=>a[0])).size,n+1)
    for(const id in first)assert.deepEqual(more[id].slice(0,2),first[id].slice(0,2))
  }
  const settings:any={people:{}}
  for(let i=0;i<400;i++)api.roster({id:'r',agents:api.normalize([{sessionId:'x'+i,state:'working'}])},settings,true)
  assert.ok(settings.crew.length<=120)
})
