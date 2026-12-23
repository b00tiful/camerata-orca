import {assert,test} from 'orca/testing'
import './model.js'
import './shift.js'

const shift=(globalThis as any).HearthShift
const MIN=60000,HOUR=3600000,DAY=24*HOUR

test('Note records state changes only, bounds stateStartedAt, throttles idle at updates and keeps data private',()=>{
  const settings:any={},T=1800000000000
  const agent=(state:string,stateStartedAt?:any)=>({
    key:'a',state,stateStartedAt,
    title:'secret task',note:'private message',sessionId:'sess-123',alias:'Alice'
  })

  // First observation uses valid stateStartedAt <= now.
  assert.equal(shift.note(settings,[agent('working',T-2*MIN)],T),true)
  assert.deepEqual(settings.shift.rows,[[T-2*MIN,'a',1]])
  assert.equal(settings.shift.at,T)
  assert.ok(!JSON.stringify(settings.shift).match(/secret|private|sess-123|Alice/))

  // No state change within 5 minutes -> nothing saved.
  assert.equal(shift.note(settings,[agent('working',T-2*MIN)],T+2*MIN),false)
  assert.equal(settings.shift.rows.length,1)

  // No state change after >= 5 minutes -> updates at and asks to save once.
  assert.equal(shift.note(settings,[agent('working',T-2*MIN)],T+6*MIN),true)
  assert.equal(settings.shift.at,T+6*MIN)
  assert.equal(settings.shift.rows.length,1)
  assert.equal(shift.note(settings,[agent('working',T-2*MIN)],T+7*MIN),false)

  // Future stateStartedAt falls back to now; waiting and blocked share state 2.
  assert.equal(shift.note(settings,[agent('waiting',T+99*MIN)],T+8*MIN),true)
  assert.deepEqual(settings.shift.rows.at(-1),[T+8*MIN,'a',2])
  assert.equal(shift.note(settings,[agent('blocked',T+8.5*MIN)],T+9*MIN),false)

  // stateStartedAt before previous row or null/0 falls back to now.
  assert.equal(shift.note(settings,[agent('done',T)],T+10*MIN),true)
  assert.deepEqual(settings.shift.rows.at(-1),[T+10*MIN,'a',0])
  assert.equal(shift.note(settings,[agent('working',null)],T+11*MIN),true)
  assert.deepEqual(settings.shift.rows.at(-1),[T+11*MIN,'a',1])
  assert.equal(shift.note(settings,[agent('done',0)],T+12*MIN),true)
  assert.deepEqual(settings.shift.rows.at(-1),[T+12*MIN,'a',0])
})

test('Note records departure once, handles return cleanly and inserts gap markers after 12m on first=true',()=>{
  const settings:any={},T=1800000000000
  shift.note(settings,[{key:'a',state:'working',stateStartedAt:T},{key:'b',state:'unknown',stateStartedAt:T}],T)
  // Agent a leaves, b was already unknown (3) and leaves too without adding a redundant 3 row.
  assert.equal(shift.note(settings,[],T+5*MIN),true)
  assert.equal(settings.shift.rows.filter((r:any)=>r[1]==='a'&&r[2]===3).length,1)
  assert.equal(settings.shift.rows.filter((r:any)=>r[1]==='b'&&r[2]===3).length,0)
  // Staying absent does not add duplicate gone rows.
  assert.equal(shift.note(settings,[],T+6*MIN),false)

  // Agent a returns with stale stateStartedAt from before departure -> uses now, leaving a clean gap.
  assert.equal(shift.note(settings,[{key:'a',state:'working',stateStartedAt:T}],T+10*MIN),true)
  assert.deepEqual(settings.shift.rows.filter((r:any)=>r[1]==='a'),[
    [T,'a',1],[T+5*MIN,'a',3],[T+10*MIN,'a',1]
  ])

  // first=true within 12 minutes does NOT insert a gap.
  const countBefore=settings.shift.rows.length
  shift.note(settings,[{key:'a',state:'working',stateStartedAt:T+10*MIN}],T+20*MIN,true)
  assert.equal(settings.shift.rows.length,countBefore)

  // first=true after > 12 minutes closes active agents at shift.at with 3, then records current state.
  const atBefore=settings.shift.at
  assert.equal(shift.note(settings,[{key:'a',state:'done',stateStartedAt:T+45*MIN}],T+45*MIN,true),true)
  const aRows=settings.shift.rows.filter((r:any)=>r[1]==='a')
  assert.deepEqual(aRows.slice(-2),[[atBefore,'a',3],[T+45*MIN,'a',0]])
  // Already-gone agent b does not get an extra 3 row on resume.
  assert.equal(settings.shift.rows.filter((r:any)=>r[1]==='b'&&r[2]===3).length,0)
})

test('Note prunes older than 24h while keeping active carryover, removes stale gone rows and caps at 480 rows',()=>{
  const settings:any={},T=1800000000000
  shift.note(settings,[
    {key:'stay',state:'working',stateStartedAt:T},
    {key:'gone',state:'working',stateStartedAt:T}
  ],T)
  shift.note(settings,[
    {key:'stay',state:'done',stateStartedAt:T+HOUR},
    {key:'gone',state:'working',stateStartedAt:T}
  ],T+HOUR)
  // gone disappears at T+2h.
  shift.note(settings,[{key:'stay',state:'done',stateStartedAt:T+HOUR}],T+2*HOUR)
  // Advance past 24h from T+2h: now = T + 27h -> window start = T + 3h.
  const now=T+27*HOUR
  shift.note(settings,[
    {key:'stay',state:'done',stateStartedAt:T+HOUR},
    {key:'fresh',state:'working',stateStartedAt:now-10*MIN}
  ],now)
  const stayRows=settings.shift.rows.filter((r:any)=>r[1]==='stay')
  assert.deepEqual(stayRows,[[now-DAY,'stay',0]])
  assert.equal(settings.shift.rows.filter((r:any)=>r[1]==='gone').length,0)
  assert.deepEqual(settings.shift.rows.filter((r:any)=>r[1]==='fresh'),[[now-10*MIN,'fresh',1]])

  // Cap at 480 rows while keeping ascending timestamps and not evicting a quiet active agent.
  const busy:any={}
  shift.note(busy,[{key:'quiet',state:'working',stateStartedAt:T},{key:'x',state:'working',stateStartedAt:T}],T)
  for(let i=1;i<=500;i++){
    shift.note(busy,[
      {key:'quiet',state:'working',stateStartedAt:T},
      {key:'x',state:i%2?'waiting':'working',stateStartedAt:T+i*1000}
    ],T+i*1000)
  }
  assert.ok(busy.shift.rows.length<=480)
  for(let i=1;i<busy.shift.rows.length;i++){
    assert.ok(busy.shift.rows[i][0]>=busy.shift.rows[i-1][0])
  }
  assert.ok(busy.shift.rows.some((r:any)=>r[1]==='quiet'),'Quiet active agent must stay in shift rows')
  assert.equal(shift.note(busy,[
    {key:'quiet',state:'working',stateStartedAt:T},
    {key:'x',state:'working',stateStartedAt:T+500*1000}
  ],T+501*1000),false,'Stable team must not thrash save() on every tick at 480-row cap')
})

test('Note and lanes handle empty inputs and clock moving backwards without negative durations or unsorted rows',()=>{
  const T=1800000000000
  const emptyView=shift.lanes(null,T)
  assert.equal(emptyView.to,T)
  assert.equal(emptyView.from,T-HOUR)
  assert.deepEqual(emptyView.rows,[])
  assert.deepEqual(shift.lanes({at:T,rows:[]},T),{from:T-HOUR,to:T,rows:[]})

  const settings:any={}
  shift.note(settings,[{key:'a',state:'working',stateStartedAt:T}],T)
  shift.note(settings,[{key:'a',state:'waiting',stateStartedAt:T+2*MIN}],T+2*MIN)
  // System clock jumps backwards by 10 minutes.
  const back=T-8*MIN
  shift.note(settings,[{key:'a',state:'done',stateStartedAt:back}],back)
  const rows=settings.shift.rows
  for(let i=1;i<rows.length;i++)assert.ok(rows[i][0]>=rows[i-1][0])
  // Repeated tick at the rolled-back time must not keep duplicating rows.
  const len=rows.length
  shift.note(settings,[{key:'a',state:'done',stateStartedAt:back}],back+1000)
  assert.equal(settings.shift.rows.length,len)

  const view=shift.lanes(settings.shift,back+1000)
  assert.ok(view.from<=view.to)
  for(const lane of view.rows)for(const [s,a,b] of lane.parts){
    assert.notEqual(s,3)
    assert.ok(a>=view.from&&b<=view.to&&a<b)
  }
  const sum=shift.tally(view,[])
  assert.ok(sum.work>=0&&sum.wait>=0)
})

test('Lanes clamps window to 1h..24h, builds contiguous non-overlapping parts and excludes state 3',()=>{
  const T=1800000000000
  // Short history (10m) -> from clamped to now - 1h.
  const short=shift.lanes({at:T,rows:[[T-10*MIN,'a',1],[T-5*MIN,'a',2]]},T)
  assert.equal(short.from,T-HOUR)
  assert.equal(short.to,T)
  assert.deepEqual(short.rows,[{key:'a',parts:[[1,T-10*MIN,T-5*MIN],[2,T-5*MIN,T]]}])

  // Medium history (5h) -> from equals first row.
  const med=shift.lanes({at:T,rows:[
    [T-5*HOUR,'a',1],[T-4*HOUR,'a',3],[T-2*HOUR,'a',0],[T-HOUR,'a',2]
  ]},T)
  assert.equal(med.from,T-5*HOUR)
  assert.deepEqual(med.rows,[{key:'a',parts:[[1,T-5*HOUR,T-4*HOUR],[0,T-2*HOUR,T-HOUR],[2,T-HOUR,T]]}])

  // Very old unpruned history (30h) -> from clamped to now - 24h.
  const old=shift.lanes({at:T,rows:[[T-30*HOUR,'a',1],[T-2*HOUR,'a',0]]},T)
  assert.equal(old.from,T-DAY)
  assert.deepEqual(old.rows,[{key:'a',parts:[[1,T-DAY,T-2*HOUR],[0,T-2*HOUR,T]]}])
})

test('StateAt respects next-part boundaries and Clock skips idle gaps monotonically',()=>{
  const lane={key:'a',parts:[[1,1000,2000],[2,2000,3000],[0,5000,6000]]}
  assert.equal(shift.stateAt(lane,999),3)
  assert.equal(shift.stateAt(lane,1000),1)
  assert.equal(shift.stateAt(lane,1999),1)
  assert.equal(shift.stateAt(lane,2000),2) // boundary belongs to next part
  assert.equal(shift.stateAt(lane,3500),3) // inside gap
  assert.equal(shift.stateAt(lane,5000),0)
  assert.equal(shift.stateAt(lane,6001),3) // after end
  assert.equal(shift.stateAt({key:'empty',parts:[]},1500),3)

  // Covered islands: [1000..2500] (1500ms) and [6500..7500] (1000ms); idle gap [2500..6500] skipped.
  const view={from:0,to:10000,rows:[
    {key:'a',parts:[[1,1000,2000],[1,6500,7500]]},
    {key:'b',parts:[[2,1500,2500]]}
  ]}
  assert.equal(shift.clock(view,0),1000)
  assert.equal(shift.clock(view,1),7500)
  assert.equal(shift.clock(view,0.3),1750)
  assert.equal(shift.clock(view,0.8),7000)
  let prev=-Infinity
  for(let i=0;i<=20;i++){
    const c=shift.clock(view,i/20)
    assert.ok(c>=prev)
    assert.ok(!(c>2500&&c<6500),'Must skip empty gap: '+c)
    prev=c
  }
  // Empty view never produces NaN.
  const empty={from:100,to:200,rows:[]}
  const c0=shift.clock(empty,0),c1=shift.clock(empty,1)
  assert.ok(Number.isFinite(c0)&&Number.isFinite(c1)&&c0<=c1)
})

test('Tally sums work, wait, in-window trophies and top worker; Sample is deterministic',()=>{
  const T=1800000000000
  const view={from:T-2*HOUR,to:T,rows:[
    {key:'a',parts:[[1,T-2*HOUR,T-HOUR],[2,T-HOUR,T-30*MIN]]}, // 60m work, 30m wait
    {key:'b',parts:[[1,T-90*MIN,T-10*MIN],[0,T-10*MIN,T]]}     // 80m work, 10m done
  ]}
  const trophies=[
    {at:T-3*HOUR},{at:T-2*HOUR},{at:T-30*MIN},{at:T},{at:T+MIN}
  ]
  assert.deepEqual(shift.tally(view,trophies),{
    done:3,work:140*MIN,wait:30*MIN,top:'b'
  })
  // Empty or zero-work view -> top is null.
  assert.deepEqual(shift.tally({from:T-HOUR,to:T,rows:[]},[]),{done:0,work:0,wait:0,top:null})
  assert.deepEqual(shift.tally({from:T-HOUR,to:T,rows:[{key:'a',parts:[[0,T-HOUR,T]]}]},[]),{done:0,work:0,wait:0,top:null})

  // Sample is deterministic, handles empty team and keeps private fields out.
  const team=[
    {key:'k1',state:'working',title:'secret-1',sessionId:'sid-1'},
    {key:'k2',state:'waiting',title:'secret-2',sessionId:'sid-2'},
    {key:'k3',state:'done',title:'secret-3',sessionId:'sid-3'}
  ]
  const s1=shift.sample(team,T),s2=shift.sample(team,T)
  assert.deepEqual(s1,s2)
  assert.ok(Array.isArray(s1.rows)&&s1.rows.length>0)
  assert.ok(!JSON.stringify(s1).match(/secret-|sid-/))
  const sView=shift.lanes(s1,T)
  assert.ok(sView.rows.length>0)
  const sEmpty=shift.sample([],T)
  assert.deepEqual(sEmpty.rows,[])
})
