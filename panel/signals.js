// Quiet signs on the map: where somebody waits outside the window, how the five zones
// are doing and which branch a hero works in. Nothing here moves the camera or makes a sound.
globalThis.HearthSignals=(()=>{
  const waits=a=>a.state==='waiting'||a.state==='blocked';
  // Marks on the border of the free part of the window, on the way from its middle to a hero.
  // Whoever comes first matters most: marks that would touch join the earlier one.
  function markers(v,people,box,gap=54){
    const l=box.l,u=box.t,r=v.w-box.r,b=v.h-box.b,cx=(l+r)/2,cy=(u+b)/2,out=[];
    if(r<=l||b<=u)return out;
    for(const a of people){
      const [x,y]=v.toScreen(a.x,a.y-40);
      if(x>=l&&x<=r&&y>=u&&y<=b)continue;
      const dx=x-cx,dy=y-cy,k=Math.min((r-l)/2/Math.abs(dx),(b-u)/2/Math.abs(dy));
      const mark={x:cx+dx*k,y:cy+dy*k,angle:Math.atan2(dy,dx),ids:[a.id]};
      const near=out.find(m=>Math.hypot(m.x-mark.x,m.y-mark.y)<gap);
      if(near)near.ids.push(a.id);else out.push(mark);
    }
    return out;
  }
  function zones(actors,zoneOf){
    const out=Array.from({length:5},()=>({state:'',working:0,waiting:0,done:0}));
    for(const a of actors){
      const z=out[zoneOf(a)];if(!z)continue;
      z[waits(a)?'waiting':a.state==='working'?'working':'done']++;
      z.state=z.waiting?'waiting':z.working?'working':'done';
    }
    return out;
  }
  // A branch keeps its flag for good. Only its hash and a number are stored, never its name.
  const trunk=name=>['main','master','trunk'].includes(name);
  function flags(branches,book=[]){
    const names=[...new Set(branches.filter(Boolean))],keys=new Map(names.map(n=>[Hall.hash(n),n]));
    let rows=book.filter(row=>Array.isArray(row)&&Number.isInteger(row[1])&&row[1]>0&&row[1]<16).map(row=>[...row]);
    const of=new Map();
    for(const [key,index] of rows)if(keys.has(key)&&!trunk(keys.get(key)))of.set(keys.get(key),index);
    for(const name of names){
      if(of.has(name))continue;
      if(trunk(name)){of.set(name,0);continue}
      const key=Hall.hash(name),shown=new Set(of.values()),known=new Set(rows.map(row=>row[1]));
      const order=Array.from({length:15},(_,i)=>1+(key+i)%15);
      // A flag nobody ever had, then one that nobody here has, then any.
      const index=order.find(i=>!known.has(i)&&!shown.has(i))??order.find(i=>!shown.has(i))??order[0];
      of.set(name,index);rows=rows.filter(row=>row[0]!==key);rows.push([key,index]);
    }
    for(let i=0;rows.length>40&&i<rows.length;)keys.has(rows[i][0])?i++:rows.splice(i,1);
    return {book:rows.slice(-40),of};
  }
  const cloth=[['#ffd166','#a8701f'],['#ff7d6b','#9c3140'],['#c793ff','#6a3fae'],['#62dcf0','#1f7391'],
    ['#ff9fd0','#a8407c'],['#b5e35f','#54832b'],['#f3ead7','#8b7a86'],['#ff9f4a','#a34b1d']];
  const look=i=>({color:cloth[i%8][0],dark:cloth[i%8][1],shape:i<8?0:1});
  // A pennant on a pole behind the shoulder. Two shapes, so that colour is not the only sign.
  function pennant(kit,x,y,index,t){
    const {color,dark,shape}=look(index),{r}=kit;
    kit.local(x,y,1,0,()=>{
      r(-1,0,4,46,'#1a1026');r(0,1,2,44,'#c99a6a');r(-1,-2,4,3,'#ffe39a');
      for(let j=0;j<8;j++){
        const u=3+j*2,v=2+Math.round(Math.sin(t*2.6-j*.7+x)*(j>2?1:0));
        const h=shape?12:12-j*1.25,top=shape?0:j*.6,cut=shape&&j>4?(j-4)*1.6:0;
        r(u,v+top-1,2,h+2,'#1a1026');r(u,v+top,2,h,color);r(u,v+top+h-3,2,3,dark);
        if(cut)r(u,v+6-cut,2,cut*2,'#1a1026');
        if(shape===0&&j===2)r(u,v+4,2,3,'#fff6dd');
      }
    });
  }
  return {markers,zones,flags,look,pennant,waits};
})();
