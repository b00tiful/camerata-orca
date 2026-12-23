import {assert,test} from 'orca/testing'
import './model.js'
import './journey.js'

const journey=(globalThis as any).GuildJourney
const village=(globalThis as any).GuildVillage

function mockCanvas(){
  const calls:Array<[string,...any[]]>=[],fills:string[]=[],alphas:number[]=[]
  const g:any={
    lineWidth:1,strokeStyle:'',fillStyle:'',globalAlpha:1,
    save(){calls.push(['save'])},
    restore(){calls.push(['restore'])},
    translate(x:number,y:number){calls.push(['translate',x,y])},
    scale(x:number,y:number){calls.push(['scale',x,y])},
    setLineDash(d:number[]){calls.push(['setLineDash',d.slice()])},
    beginPath(){calls.push(['beginPath'])},
    moveTo(x:number,y:number){calls.push(['moveTo',x,y])},
    lineTo(x:number,y:number){calls.push(['lineTo',x,y])},
    quadraticCurveTo(cx:number,cy:number,x:number,y:number){calls.push(['quadraticCurveTo',cx,cy,x,y])},
    stroke(){calls.push(['stroke',g.strokeStyle])},
    arc(x:number,y:number,r:number,a:number,b:number){calls.push(['arc',x,y,r,a,b]);fills.push(g.fillStyle);alphas.push(g.globalAlpha)},
    rect(x:number,y:number,w:number,h:number){calls.push(['rect',x,y,w,h])},
    fill(rule?:string){calls.push(['fill',rule||'',g.fillStyle])},
    strokeRect(x:number,y:number,w:number,h:number){calls.push(['strokeRect',x,y,w,h,g.strokeStyle])},
    fillRect(x:number,y:number,w:number,h:number){calls.push(['fillRect',x,y,w,h,g.fillStyle,g.globalAlpha])}
  }
  return {g,calls,fills,alphas}
}

test('Itinerary climbs to root, prioritizes waiting and blocked children, and walks back',()=>{
  const team=[
    {id:'lead',role:'lead',state:'working'},
    {id:'w1',parentId:'lead',state:'working'},
    {id:'blk',parentId:'lead',state:'blocked'},
    {id:'wait',parentId:'lead',state:'waiting'},
    {id:'leaf',parentId:'wait',state:'done'}
  ]
  const route=journey.itinerary(team,'leaf')
  assert.deepEqual(route,[
    {id:'lead',back:false},
    {id:'blk',back:false},{id:'lead',back:true},
    {id:'wait',back:false},{id:'leaf',back:false},{id:'wait',back:true},{id:'lead',back:true},
    {id:'w1',back:false},{id:'lead',back:true}
  ])
  // Without selection, prefers lead with children over another parent root.
  const twoRoots=[
    {id:'other',state:'working'},{id:'oc',parentId:'other',state:'working'},
    {id:'boss',role:'lead',state:'working'},{id:'bc',parentId:'boss',state:'working'}
  ]
  assert.deepEqual(journey.itinerary(twoRoots).map((s:any)=>s.id),['boss','bc','boss'])
  // Falls back to first parent root when no lead has children.
  const noLead=[{id:'boss',role:'lead'},{id:'p',state:'working'},{id:'c',parentId:'p',state:'working'}]
  assert.deepEqual(journey.itinerary(noLead,'missing').map((s:any)=>s.id),['p','c','p'])
  // Someone without links has no trail of their own, so the team's trail is shown.
  assert.deepEqual(journey.itinerary([...twoRoots,{id:'solo',state:'working'}],'solo').map((s:any)=>s.id),['boss','bc','boss'])
  assert.deepEqual(journey.itinerary([...twoRoots,{id:'solo',state:'working'}],'oc').map((s:any)=>s.id),['other','oc','other'])
})

test('Itinerary handles empty teams, self-links, dangling parents and cycles safely',()=>{
  assert.deepEqual(journey.itinerary([]),[])
  assert.deepEqual(journey.itinerary([{id:'a',parentId:'a'}]),[])
  assert.deepEqual(journey.itinerary([{id:'a',parentId:'ghost'},{id:'b'}]),[])
  const cycle3=[
    {id:'a',parentId:'c',state:'working'},
    {id:'b',parentId:'a',state:'waiting'},
    {id:'c',parentId:'b',state:'working'}
  ]
  const path=journey.itinerary(cycle3,'a')
  const visits=path.filter((s:any)=>!s.back).map((s:any)=>s.id)
  assert.equal(visits.length,3)
  assert.equal(new Set(visits).size,3)
  assert.ok(path.length<=6)
})

test('Constellation caps at 56 bounded stars and links hero chains and parent relationships',()=>{
  assert.deepEqual(journey.constellation([]),[])
  // Newest-first input: child finished before parent, plus a second award for the same hero, plus self-parent.
  const items=[
    {key:'p-late',hero:'parent',parent:undefined,grade:2},
    {key:'c-2',hero:'child',parent:'parent',grade:1},
    {key:'c-1',hero:'child',parent:'parent',grade:0},
    {key:'self',hero:'solo',parent:'solo',grade:0}
  ]
  const pts=journey.constellation(items)
  const byKey=(k:string)=>pts.find((p:any)=>p.item.key===k)
  assert.equal(pts.length,4)
  assert.equal(byKey('c-2').link,byKey('c-1'))
  assert.equal(byKey('c-1').link,byKey('p-late'))
  assert.equal(byKey('self').link,undefined)
  // Determinism and cap at 56 items within the atlas bounds.
  const many=Array.from({length:70},(_,i)=>({key:'k-'+i,hero:'h'+(i%7),parent:'h0',grade:i%3}))
  const first=journey.constellation(many)
  const second=journey.constellation(many)
  assert.equal(first.length,56)
  assert.equal(first[0].item.key,'k-55')
  assert.equal(first[55].item.key,'k-0')
  for(let i=0;i<first.length;i++){
    assert.equal(first[i].x,second[i].x)
    assert.equal(first[i].y,second[i].y)
    assert.ok(first[i].x>=22&&first[i].x<618)
    assert.ok(first[i].y>=17&&first[i].y<159)
  }
})

test('Stars renders both atlas and sky projections without squashing star crosses',()=>{
  const empty=mockCanvas()
  journey.stars(empty.g,[],0)
  assert.equal(empty.calls.filter(c=>c[0]==='arc').length,0)
  assert.equal(empty.calls[0][0],'save')
  assert.equal(empty.calls.at(-1)![0],'restore')

  const p0={x:100,y:50,item:{grade:0},link:undefined as any}
  const p1={x:200,y:100,item:{grade:2},link:p0}
  const atlas=mockCanvas()
  journey.stars(atlas.g,[p0,p1],0,0.8,false)
  const atlasRects=atlas.calls.filter(c=>c[0]==='fillRect')
  assert.deepEqual(atlasRects.map(c=>c.slice(1,5)),[[99,49,2,2],[199,99,2,2]])
  const glows=atlas.calls.filter(c=>c[0]==='arc')
  assert.equal(glows.length,4)
  assert.ok(glows[3][3]>glows[1][3])
  const sky=mockCanvas()
  journey.stars(sky.g,[p0,p1],0,1,true)
  const skyRects=sky.calls.filter(c=>c[0]==='fillRect')
  assert.deepEqual(skyRects.map(c=>c.slice(1,5)),[[179,33,2,2],[359,67,2,2]])
})

test('A link is a faint string in whole pixels that sways and breathes between its two stars',()=>{
  const p0={x:100,y:50,item:{grade:0},link:undefined as any},p1={x:200,y:100,item:{grade:2},link:p0}
  const at=(t:number,sky:boolean)=>{
    const c=mockCanvas();journey.stars(c.g,[p0,p1],t,1,sky)
    assert.ok(!c.calls.some(k=>k[0]==='stroke'),'No drawn line without a chosen star')
    return {dots:c.calls.filter(k=>k[0]==='rect').map(k=>k.slice(1)),light:c.calls.filter(k=>k[0]==='fill'&&['#bfd2ff','#fff0cf'].includes(k[2])).length}
  }
  for(const [sky,size,a,b] of [[false,1,[100,50],[200,100]],[true,2,[180,34],[360,68]]] as any[]){
    const looks=new Set<string>()
    for(let t=0;t<30;t+=1.5){
      const {dots,light}=at(t,sky);assert.ok(dots.length>20&&light>0&&light<=5)
      for(const [x,y,w,h] of dots){
        assert.ok([x,y].every(Number.isInteger)&&w===size&&h===size)
        assert.ok(x>=a[0]-7&&x<=b[0]+7&&y>=a[1]-7&&y<=b[1]+7,[x,y].join())
      }
      looks.add(JSON.stringify(dots))
    }
    assert.ok(looks.size>15,'It moves')
  }
})

test('Shade cuts out visible zones with evenodd fill and skips off-screen cutouts',()=>{
  const view={w:800,h:600,scale:1,toScreen:(x:number,y:number)=>[x,y]}
  for(let z=0;z<5;z++){
    const c=mockCanvas()
    journey.shade(c.g,view,z)
    const rects=c.calls.filter(op=>op[0]==='rect')
    assert.ok(rects.length===2||z===2||z===4) // zones 2 (x=1122) and 4 (y=790) are off this 800x600 viewport
    if(z===0||z===1||z===3)assert.equal(rects.length,2)
    else assert.equal(rects.length,1)
    assert.equal(c.calls.find(op=>op[0]==='fill')![1],'evenodd')
    assert.equal(c.calls.filter(op=>op[0]==='strokeRect').length,1)
  }
})

test('Courier follows a parabolic arc and draws its envelope along the path',()=>{
  const view={tx:10,ty:20,scale:2}
  const c0=mockCanvas()
  assert.deepEqual(journey.courier(c0.g,view,[100,200],[300,400],0),[100,200])
  const cMid=mockCanvas()
  assert.deepEqual(journey.courier(cMid.g,view,[100,200],[300,400],0.5),[200,240])
  // Whole pixels only: dots along the arc from start to end, no smooth curve and no stroke.
  assert.equal(cMid.calls.some(op=>['quadraticCurveTo','lineTo','stroke','arc'].includes(op[0])),false)
  const dots=cMid.calls.filter(op=>op[0]==='fillRect'&&op[3]===3&&op[4]===2)
  assert.deepEqual(dots[0].slice(1,3),[100,200]);assert.deepEqual(dots.at(-1).slice(1,3),[300,400])
  assert.ok(dots.length>20&&dots.every(op=>Number.isInteger(op[1])&&Number.isInteger(op[2])))
  const c1=mockCanvas()
  assert.deepEqual(journey.courier(c1.g,view,[100,200],[300,400],1),[300,400])
})

test('GuildVillage unlocks milestones by completion count, culls off-screen sites and draws cleanly',()=>{
  assert.deepEqual(village.milestones,[[1,'Фонари'],[5,'Вымпелы'],[12,'Памятник']])
  const prevWorld=(globalThis as any).HubWorld
  const sites=Array.from({length:10},(_,i)=>[100+i*50,800+i*10])
  ;(globalThis as any).HubWorld={growth:{guild:sites,cave:sites,lab:sites}}
  try{
    const lights:Array<[number,number,number,string]>=[]
    const rects:any[]=[]
    const locals:Array<[number,number]>=[]
    const kit={
      r:(...args:any[])=>rects.push(args),
      pill:(...args:any[])=>rects.push(args),
      light:(x:number,y:number,rad:number,col:string)=>lights.push([x,y,rad,col]),
      local:(x:number,y:number,_s:number,_rot:number,fn:()=>void)=>{locals.push([x,y]);fn()}
    }
    const allVisible={covers:()=>true}
    assert.deepEqual(village.layers(kit,{growth:0},0,'guild',allVisible),[])
    assert.deepEqual(village.layers(kit,{growth:12},0,'unknown',allVisible),[])
    // Thresholds: 1 -> 5 lanterns, 5 -> +4 pennants = 9, 12 -> +1 monument = 10.
    assert.equal(village.layers(kit,{growth:1},0,'guild',allVisible).length,5)
    assert.equal(village.layers(kit,{growth:4},0,'guild',allVisible).length,5)
    assert.equal(village.layers(kit,{growth:5},0,'guild',allVisible).length,9)
    assert.equal(village.layers(kit,{growth:11},0,'guild',allVisible).length,9)
    const full=village.layers(kit,{growth:12},1.5,'guild',allVisible)
    assert.equal(full.length,10)
    assert.deepEqual(full.map((e:any)=>e[0]),sites.map(s=>s[1]))
    // Viewport culling drops off-screen ornaments.
    const half=village.layers(kit,{growth:12},0,'guild',{covers:(p:any)=>p.x<300})
    assert.equal(half.length,4)
    // Night lighting strengthens lantern glow across all three themes.
    for(const region of ['guild','cave','lab']){
      lights.length=0;rects.length=0;locals.length=0
      const dayLayers=village.layers(kit,{growth:12,sky:{weight:()=>0}},0,region,allVisible)
      for(const [,draw] of dayLayers)draw()
      assert.equal(locals.length,10)
      assert.ok(rects.length>40)
      const dayLantern=lights.find(l=>l[1]===-22)!
      lights.length=0
      const nightLayers=village.layers(kit,{growth:12,sky:{weight:()=>1}},0,region,allVisible)
      for(const [,draw] of nightLayers)draw()
      const nightLantern=lights.find(l=>l[1]===-22)!
      assert.ok(nightLantern[2]>dayLantern[2])
      assert.ok(dayLantern[3].endsWith('32'))
      assert.ok(nightLantern[3].endsWith('77'))
    }
  }finally{
    if(prevWorld===undefined)delete (globalThis as any).HubWorld
    else (globalThis as any).HubWorld=prevWorld
  }
})
