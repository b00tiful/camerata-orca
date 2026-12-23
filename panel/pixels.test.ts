import {assert,test} from 'orca/testing'
import './pixels.js'

const px=(globalThis as any).GuildPixels
const W:number=px.width,H:number=px.height,buf:Uint32Array=px.buf
const I=[1,0,0,1,0,0]

function clear(){buf.fill(0)}
function at(x:number,y:number){return buf[y*W+x]}
function painted(){
  const pts:Array<[number,number]>=[]
  for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(buf[y*W+x])pts.push([x,y])
  return pts
}
function components8(pts:Array<[number,number]>){
  const set=new Set(pts.map(([x,y])=>y*W+x)),seen=new Set<number>()
  let count=0
  for(const [sx,sy] of pts){
    const start=sy*W+sx
    if(seen.has(start))continue
    count++;const q=[start];seen.add(start)
    while(q.length){
      const cur=q.pop()!,cx=cur%W,cy=(cur-cx)/W
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
        if(!dx&&!dy)continue
        const nx=cx+dx,ny=cy+dy
        if(nx<0||nx>=W||ny<0||ny>=H)continue
        const k=ny*W+nx
        if(set.has(k)&&!seen.has(k)){seen.add(k);q.push(k)}
      }
    }
  }
  return count
}
const abgr=(r:number,g:number,b:number,a=255)=>((a<<24)|(b<<16)|(g<<8)|r)>>>0

test('Begin maps world (x, y) to grid (width/2, height-52) and opaque shapes have only alpha 0 or 255',()=>{
  clear()
  px.begin(2,100,200)
  px.rect(I,100,200,2,2,'#112233')
  assert.equal(at(W/2,H-52),abgr(0x11,0x22,0x33))
  assert.equal(at(W/2-1,H-52),0)

  clear()
  px.begin(1,0,0)
  px.rect(I,-30,-80,20,14,'#cc4422',true)
  px.line(I,-40,-40,45,-95,'#22cc88',2)
  px.poly(I,[[10,-120],[40,-100],[20,-70]],'#3366ff','#ffdd55',1)
  px.ellipse(I,-50,-110,14,10,'#9944cc','#ffffff',1)
  px.star(I,50,-50,'#ffee88',3)
  let nonZero=0
  for(let i=0;i<buf.length;i++){
    const a=buf[i]>>>24
    assert.ok(a===0||a===255,'Unexpected semi-transparent edge pixel alpha: '+a)
    if(a)nonZero++
  }
  assert.ok(nonZero>200)
})

test('Drawing outside grid boundaries clips cleanly without corrupting neighboring rows',()=>{
  clear()
  px.begin(1,0,0)
  // Paint past right edge on row y = H-52 (world y = 0): must NOT wrap into row y+1 at x=0.
  px.rect(I,W/2-5,0,40,1,'#ff0000')
  for(let x=W-5;x<W;x++)assert.equal(at(x,H-52),abgr(255,0,0))
  assert.equal(at(0,H-51),0)
  assert.equal(at(0,H-52),0)

  // Paint past left edge on row y = H-52: must NOT wrap into row y-1 at x=W-1.
  clear()
  px.begin(1,0,0)
  px.rect(I,-W/2-20,0,25,1,'#00ff00')
  for(let x=0;x<5;x++)assert.equal(at(x,H-52),abgr(0,255,0))
  assert.equal(at(W-1,H-53),0)
  assert.equal(at(W-1,H-52),0)

  // Paint entirely off-screen on all 4 sides -> buffer stays clean.
  clear()
  px.begin(1,0,0)
  px.rect(I,-W-50,0,20,20,'#ffffff')
  px.rect(I,W+50,0,20,20,'#ffffff')
  px.rect(I,0,-H-50,20,20,'#ffffff')
  px.rect(I,0,200,20,20,'#ffffff')
  assert.equal(painted().length,0)
})

test('Sub-pixel rectangle remains visible and coarse-grid outline stays visible on all four sides',()=>{
  clear()
  px.begin(1,0,0)
  px.rect(I,0,-40,0.2,10,'#ffaa00')
  assert.ok(painted().length>=10)

  clear()
  px.begin(1,0,0)
  px.rect(I,0,-40,10,0.2,'#ffaa00')
  assert.ok(painted().length>=10)

  // Coarse grid (u = 0.45 < 0.99): outline rect around a 1-unit-smaller fill must surround fill on all 4 sides.
  for(const s of [0.35,0.45,0.6,0.8]){
    clear()
    px.begin(1,0,0)
    const m=[s,0,0,s,0,-80]
    const edgeCol=abgr(0x22,0x11,0x33),fillCol=abgr(0xff,0xcc,0x44)
    px.rect(m,-10,-6,20,12,'#221133',false,true)
    px.rect(m,-9,-5,18,10,'#ffcc44',false,false)
    const [l,t,r,b]=px.area()
    assert.ok(r-l>=3&&b-t>=3)
    const fillPts=painted().filter(([x,y])=>at(x,y)===fillCol)
    assert.ok(fillPts.length>0,'Fill missing at scale '+s)
    const fx0=Math.min(...fillPts.map(p=>p[0])),fx1=Math.max(...fillPts.map(p=>p[0]))
    const fy0=Math.min(...fillPts.map(p=>p[1])),fy1=Math.max(...fillPts.map(p=>p[1]))
    // Outline must remain visible immediately outside all 4 edges of the fill.
    assert.equal(at(fx0-1,Math.floor((fy0+fy1)/2)),edgeCol,'Missing left outline at scale '+s)
    assert.equal(at(fx1+1,Math.floor((fy0+fy1)/2)),edgeCol,'Missing right outline at scale '+s)
    assert.equal(at(Math.floor((fx0+fx1)/2),fy0-1),edgeCol,'Missing top outline at scale '+s)
    assert.equal(at(Math.floor((fx0+fx1)/2),fy1+1),edgeCol,'Missing bottom outline at scale '+s)
  }
})

test('Ellipse ring is left-right symmetric and continuous without gaps',()=>{
  for(const [a,q] of [[14,14],[20,10],[36,7]]){
    clear()
    px.begin(1,0,0)
    px.ellipse(I,0,-60,a,q,null,'#ffffff',1)
    const pts=painted()
    assert.ok(pts.length>20)
    const [l,t,r,b]=px.area()
    // Left-right symmetry on every scanline.
    for(let y=t;y<b;y++){
      for(let x=l;x<r;x++){
        const mirror=l+r-1-x
        assert.equal(!!at(x,y),!!at(mirror,y),'Asymmetry in ellipse '+a+'x'+q+' at row '+y)
      }
    }
    // Single 8-connected loop (no breaks/gaps).
    assert.equal(components8(pts),1,'Ellipse ring '+a+'x'+q+' has gaps ('+components8(pts)+' components)')
  }
})

test('Lines are continuous without gaps at horizontal, vertical, diagonal, steep and shallow slopes',()=>{
  const slopes:Array<[number,number,number,number]>=[
    [-30,-50,30,-50],   // horizontal
    [0,-90,0,-20],      // vertical
    [-25,-75,25,-25],   // +45 deg
    [25,-75,-25,-25],   // -45 deg
    [-10,-90,7,-20],    // steep
    [-40,-60,40,-53],   // shallow
    [35,-30,-35,-42]    // negative shallow
  ]
  for(const [x,y,X,Y] of slopes){
    clear()
    px.begin(1,0,0)
    px.line(I,x,y,X,Y,'#55ddff',1)
    const pts=painted()
    assert.ok(pts.length>=Math.max(Math.abs(X-x),Math.abs(Y-y)))
    assert.equal(components8(pts),1,'Line gap for '+[x,y,X,Y])
  }
})

test('Rotated rectangle is filled solidly without interior holes',()=>{
  for(const deg of [17,33,45,67]){
    clear()
    px.begin(1,0,0)
    const rad=deg*Math.PI/180,c=Math.cos(rad),s=Math.sin(rad)
    px.rect([c,s,-s,c,0,-60],-15,-9,30,18,'#ff8844')
    const pts=painted()
    assert.ok(pts.length>400,'Rotated rect too sparse at '+deg+'deg')
    const [l,t,r,b]=px.area()
    // Every scanline of a convex rotated rectangle must be one contiguous horizontal run (zero holes).
    for(let y=t;y<b;y++){
      let runs=0,inside=false
      for(let x=l;x<r;x++){
        const on=!!at(x,y)
        if(on&&!inside){runs++;inside=true}
        else if(!on)inside=false
      }
      assert.ok(runs<=1,'Hole found in rotated rect ('+deg+'deg) on row '+y)
    }
  }
})

test('Semi-transparent color blends over transparent and opaque pixels',()=>{
  clear()
  px.begin(1,0,0)
  // Semi-transparent red (#ff000080, alpha ~0.502) over transparent -> keeps RGB & alpha.
  px.rect(I,-20,-40,10,10,'#ff000080')
  const overEmpty=at(W/2-15,H-52-35)
  assert.equal(overEmpty>>>24,0x80)
  assert.equal(overEmpty&255,255)
  assert.equal((overEmpty>>>8)&255,0)
  assert.equal((overEmpty>>>16)&255,0)

  // Semi-transparent blue (#0000ff80) over opaque red (#ff0000) -> opaque purple (a=255, r~127, g=0, b~128).
  px.rect(I,10,-40,10,10,'#ff0000')
  px.rect(I,10,-40,10,10,'#0000ff80')
  const blended=at(W/2+15,H-52-35)
  assert.equal(blended>>>24,255)
  const r=blended&255,g=(blended>>>8)&255,b=(blended>>>16)&255
  assert.ok(Math.abs(r-127)<=1,'Expected r~127, got '+r)
  assert.equal(g,0)
  assert.ok(Math.abs(b-128)<=1,'Expected b~128, got '+b)
})

test('Mirrored and sheared matrices flip X/Y and shift rows by whole pixels without holes',()=>{
  clear()
  px.begin(1,0,0)
  px.rect([-1,0,0,1,0,0],10,-40,12,8,'#33ccff')
  const [l,t,r,b]=px.area()
  assert.equal(r-l,12)
  assert.equal(b-t,8)
  assert.equal(l,W/2-22)
  assert.equal(r,W/2-10)

  clear()
  px.begin(1,0,0)
  px.rect([1,0,0,-1,0,0],5,10,10,16,'#ff66aa')
  const [l2,t2,r2,b2]=px.area()
  assert.equal(r2-l2,10)
  assert.equal(b2-t2,16)
  assert.equal(t2,H-52-26)
  assert.equal(b2,H-52-10)

  // Shear matrix [1, 0, 0.1, 1, 0, 0]: shifts rows by whole pixels, solid fill with no holes or soft edges.
  clear()
  px.begin(1,0,0)
  px.rect([1,0,0.1,1,0,0],-10,-80,20,40,'#55dd88')
  const [sl,st,sr,sb]=px.area()
  assert.equal(sb-st,40)
  const lefts:number[]=[],widths:number[]=[]
  for(let y=st;y<sb;y++){
    let runs=0,inside=false,first=-1,count=0
    for(let x=sl;x<sr;x++){
      const v=at(x,y),a=v>>>24
      assert.ok(a===0||a===255,'Soft alpha on sheared rect: '+a)
      if(v&&!inside){runs++;inside=true;if(first<0)first=x}
      else if(!v)inside=false
      if(v)count++
    }
    assert.equal(runs,1,'Hole or empty row in sheared rect at row '+y)
    lefts.push(first);widths.push(count)
  }
  // Top row (world y=-80) shifts by -8px relative to y=0, bottom row (world y=-41) by -4px -> monotonic +4px shift.
  assert.ok(lefts.at(-1)!-lefts[0]>=3&&lefts.at(-1)!-lefts[0]<=5,'Expected ~4px shear shift, got '+(lefts.at(-1)!-lefts[0]))
  for(let i=1;i<lefts.length;i++)assert.ok(lefts[i]>=lefts[i-1]&&lefts[i]-lefts[i-1]<=1)
  assert.ok(widths.every(w=>w>=19&&w<=21))
})

test('Empty and degenerate sizes (0, negative, NaN) including begin(0)/begin(NaN) do not hang or throw',()=>{
  clear()
  px.begin(0,0,0)
  px.rect(I,0,-40,10,10,'#ffffff')
  px.line(I,-5,-40,5,-30,'#ffffff',1)
  px.ellipse(I,0,-40,8,4,'#ffffff','#ffffff',1)

  clear()
  px.begin(NaN,0,0)
  px.rect(I,0,-40,10,10,'#ffffff')
  px.line(I,-5,-40,5,-30,'#ffffff',1)
  px.ellipse(I,0,-40,8,4,'#ffffff','#ffffff',1)

  clear()
  px.begin(1,0,0)
  px.rect(I,0,-40,0,0,'#ffffff')
  px.rect(I,0,-40,-10,-5,'#ffffff')
  px.rect(I,0,-40,NaN,10,'#ffffff')
  px.rect([0.7,0.7,-0.7,0.7,0,-40],0,0,0,0,'#ffffff')
  px.rect([0.7,0.7,-0.7,0.7,0,-40],0,0,NaN,NaN,'#ffffff')
  px.line(I,0,-40,0,-40,'#ffffff',0)
  px.line(I,NaN,-40,10,-40,'#ffffff',-2)
  px.poly(I,[],'#ffffff','#ffffff',1)
  px.poly(I,[[0,-40],[NaN,NaN]],'#ffffff','#ffffff',1)
  px.ellipse(I,0,-40,0,0,'#ffffff','#ffffff',1)
  px.ellipse(I,0,-40,-8,-4,'#ffffff','#ffffff',-1)
  px.ellipse(I,0,-40,NaN,NaN,'#ffffff','#ffffff',1)
  px.star(I,0,-40,'#ffffff',0)
  px.star(I,0,-40,'#ffffff',-3)
  px.star(I,NaN,-40,'#ffffff',NaN)
  assert.ok(true)
})
