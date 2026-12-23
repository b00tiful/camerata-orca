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
