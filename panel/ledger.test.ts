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
