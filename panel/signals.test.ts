import {assert,test} from 'orca/testing'
import './model.js'
import './signals.js'

const signals=(globalThis as any).HearthSignals
const Hall=(globalThis as any).Hall

test('Markers skip in-bounds people, project off-screen rays onto the box border and merge within gap',()=>{
  const view={w:800,h:600,toScreen:(x:number,y:number)=>[x,y]}
  const box={l:40,t:30,r:40,b:30} // rect [40..760, 30..570], center (400, 300), half (360, 270)
  const people=[
    {id:'inside',x:400,y:340},      // screen (400, 300) -> center
    {id:'onEdge',x:40,y:340},       // screen (40, 300) -> on left border
    {id:'right',x:1200,y:340},      // screen (1200, 300) -> border (760, 300), angle 0
    {id:'nearRight',x:1200,y:390},  // screen (1200, 350) -> border (760, 322.5), dist 22.5 < 54 -> merges into right
    {id:'farRight',x:1200,y:500},   // screen (1200, 460) -> border (760, 372), dist 72 >= 54 -> separate
    {id:'top',x:400,y:-160},        // screen (400, -200) -> border (400, 30), angle -PI/2
    {id:'corner',x:-400,y:940}      // screen (-400, 900) -> dx=-800, dy=600 -> border (40, 570)
  ]
  const out=signals.markers(view,people,box)
  assert.equal(out.length,4)

  const [mRight,mFar,mTop,mCorner]=out
  assert.deepEqual(mRight.ids,['right','nearRight'])
  assert.ok(Math.abs(mRight.x-760)<1e-6&&Math.abs(mRight.y-300)<1e-6)
  assert.ok(Math.abs(mRight.angle-0)<1e-6)

  assert.deepEqual(mFar.ids,['farRight'])
  assert.ok(Math.abs(mFar.x-760)<1e-6&&Math.abs(mFar.y-372)<1e-6)
  assert.ok(Math.abs(mFar.angle-Math.atan2(160,800))<1e-6)

  assert.deepEqual(mTop.ids,['top'])
  assert.ok(Math.abs(mTop.x-400)<1e-6&&Math.abs(mTop.y-30)<1e-6)
  assert.ok(Math.abs(mTop.angle+Math.PI/2)<1e-6)

  assert.deepEqual(mCorner.ids,['corner'])
  assert.ok(Math.abs(mCorner.x-40)<1e-6&&Math.abs(mCorner.y-570)<1e-6)
  assert.ok(Math.abs(mCorner.angle-Math.atan2(600,-800))<1e-6)

  // Smaller gap keeps nearby markers separate.
  const split=signals.markers(view,[people[2],people[3]],box,10)
  assert.equal(split.length,2)
  assert.deepEqual(split.map((m:any)=>m.ids),[['right'],['nearRight']])
})

test('Markers handle empty people and collapsed narrow-mode boxes safely',()=>{
  const view={w:800,h:600,toScreen:(x:number,y:number)=>[x,y]}
  assert.deepEqual(signals.markers(view,[],{l:20,t:20,r:20,b:20}),[])
  const narrow={w:60,h:600,toScreen:(x:number,y:number)=>[x,y]}
  const res=signals.markers(narrow,[{id:'a',x:500,y:300}],{l:40,t:20,r:40,b:20})
  assert.deepEqual(res,[])
})

test('Zones summarizes all five districts with waiting priority and status grouping',()=>{
  const empty=signals.zones([],()=>0)
  assert.equal(empty.length,5)
  for(const z of empty)assert.deepEqual(z,{state:'',working:0,waiting:0,done:0})

  const actors=[
    {zone:0,state:'working'},{zone:0,state:'blocked'},
    {zone:1,state:'working'},{zone:1,state:'done'},{zone:1,state:'unknown'},
    {zone:2,state:'done'},{zone:2,state:'unknown'},
    {zone:3,state:'waiting'},{zone:3,state:'blocked'},
    {zone:-1,state:'working'},{zone:9,state:'waiting'}
  ]
  assert.deepEqual(signals.zones(actors,(a:any)=>a.zone),[
    {state:'waiting',working:1,waiting:1,done:0},
    {state:'working',working:1,waiting:0,done:2},
    {state:'done',working:0,waiting:0,done:2},
    {state:'waiting',working:0,waiting:2,done:0},
    {state:'',working:0,waiting:0,done:0}
  ])
})

test('Flags maps main branches to 0, keeps saved numbers, avoids collisions, caps book at 40 and never mutates input',()=>{
  const empty=signals.flags([])
  assert.equal(empty.of.size,0)
  assert.deepEqual(empty.book,[])

  const base=signals.flags(['','main','master','trunk','main','feat-a','feat-a','feat-b'])
  assert.equal(base.of.get('main'),0)
  assert.equal(base.of.get('master'),0)
  assert.equal(base.of.get('trunk'),0)
  assert.equal(base.of.has(''),false)
  assert.ok(base.of.get('feat-a')>=1&&base.of.get('feat-a')<=15)
  assert.ok(base.of.get('feat-b')>=1&&base.of.get('feat-b')<=15)
  assert.notEqual(base.of.get('feat-a'),base.of.get('feat-b'))

  // Up to 15 distinct non-main branches all receive distinct numbers 1..15.
  const fifteen=Array.from({length:15},(_,i)=>'branch-'+i)
  const full=signals.flags(fifteen)
  const nums=fifteen.map(b=>full.of.get(b))
  assert.equal(new Set(nums).size,15)
  assert.ok(nums.every(n=>Number.isInteger(n)&&n>=1&&n<=15))
  assert.ok(!JSON.stringify(full.book).includes('branch-'))

  // Saved numbers do not change under any reordering, subset or addition, and input book is never mutated.
  const snapshot=JSON.stringify(full.book)
  const reordered=signals.flags([...fifteen].reverse(),full.book)
  assert.equal(JSON.stringify(full.book),snapshot)
  for(const b of fifteen)assert.equal(reordered.of.get(b),full.of.get(b))

  const subset=signals.flags([fifteen[12],fifteen[3],'main'],full.book)
  assert.equal(subset.of.get(fifteen[12]),full.of.get(fifteen[12]))
  assert.equal(subset.of.get(fifteen[3]),full.of.get(fifteen[3]))
  assert.equal(subset.of.get('main'),0)

  // Book stays <= 40 entries and never drops currently present branches.
  let book:any[]=full.book
  for(let round=0;round<5;round++){
    const batch=Array.from({length:10},(_,i)=>'old-'+round+'-'+i)
    book=signals.flags(batch,book).book
    assert.ok(book.length<=40)
  }
  const active=['live-1','live-2','live-3','live-4','live-5']
  const kept=signals.flags(active,book)
  assert.ok(kept.book.length<=40)
  const keptKeys=new Set(kept.book.map((row:any)=>String(row[0])))
  for(const b of active)assert.ok(keptKeys.has(String(Hall.hash(b))))
  // Re-running with present branches keeps their assigned numbers.
  const again=signals.flags([...active].reverse(),kept.book)
  for(const b of active)assert.equal(again.of.get(b),kept.of.get(b))

  // More than 15 simultaneous non-main branches still get valid numbers 1..15.
  const twenty=Array.from({length:20},(_,i)=>'many-'+i)
  const crowded=signals.flags(twenty)
  for(const b of twenty){
    const n=crowded.of.get(b)
    assert.ok(Number.isInteger(n)&&n>=1&&n<=15)
  }
})

test('Look provides 16 distinct {color, dark, shape} combinations',()=>{
  const seen=new Set<string>()
  for(let i=0;i<16;i++){
    const item=signals.look(i)
    assert.equal(typeof item.color,'string');assert.ok(item.color.length>0)
    assert.equal(typeof item.dark,'string');assert.ok(item.dark.length>0)
    assert.ok(item.shape!==undefined&&item.shape!==null)
    seen.add([item.color,item.dark,item.shape].join('|'))
  }
  assert.equal(seen.size,16)
})
