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
