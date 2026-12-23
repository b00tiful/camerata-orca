import {assert,test} from 'orca/testing'
import './model.js'
import './ledger.js'
const ledger=(globalThis as any).HearthLedger
test('A short observed task counts once, resumes across restarts, skips waits and expires',()=>{
  let settings:any={}
  const now=1800000000000
  const update=(state:string,m:number,failure=false)=>ledger.observe(settings,[{key:'42',job:2,state,stateStartedAt:now+m*60000,title:'private text',failure}],false,now+m*60000)
  update('done',0);assert.equal(settings.ledger.items.length,0)
  update('working',1);update('waiting',2)
  settings=JSON.parse(JSON.stringify(settings))
  update('working',11);update('done',12);update('done',13)
  assert.equal(settings.ledger.items.length,1)
  assert.equal(settings.ledger.items[0].min,2)
  update('working',14);update('done',14.5)
  assert.equal(settings.ledger.items[0].grade,1)
  assert.equal(settings.ledger.items[0].min,2.5)
  update('working',15);update('done',16,true)
  assert.equal(settings.ledger.items[0].turns,2)
  assert.ok(!JSON.stringify(settings).includes('private text'))
  assert.ok(ledger.prune(settings,now+8*86400000))
  assert.equal(settings.ledger.items.length,0)
})

import './journey.js'
const map=(globalThis as any).HearthJourney
test('An award keeps a local link and a lasting count without retaining the task',()=>{
  const data:any={},now=1800000000000
  const update=(state:string,dt:number)=>ledger.observe(data,[
    {id:'sender',key:'a',state,job:1,title:'private plan'},
    {id:'receiver',key:'b',parentId:'sender',state,job:2,title:'private branch'}
  ],false,now+dt)
  update('working',0);update('done',100);update('working',200);update('done',300)
  assert.equal(data.ledger.completed,2)
  const points=map.constellation(data.ledger.items)
  assert.equal(points.length,2)
  assert.equal(points.find((p:any)=>p.item.hero==='b').link.item.hero,'a')
  assert.ok(!JSON.stringify(data).match(/private|sender|receiver/))
  ledger.prune(data,now+8*86400000)
  assert.equal(data.ledger.completed,2)
  assert.equal(data.ledger.items.length,0)
})
test('Trail visits waiting children first, returns to the parent and handles broken data',()=>{
  const team=[{id:'r',role:'lead'},{id:'a',parentId:'r'},{id:'b',parentId:'r',state:'waiting'},{id:'c',parentId:'b'}]
  assert.deepEqual(map.itinerary(team,'c').map((s:any)=>s.id),['r','b','c','b','r','a','r'])
  assert.deepEqual(map.itinerary([{id:'solo',parentId:'gone'}]),[])
  assert.ok(map.itinerary([{id:'x',parentId:'y'},{id:'y',parentId:'x'}]).length<=3)
})
