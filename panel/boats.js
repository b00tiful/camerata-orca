// The boats of every map. The painter in world.js supplies hull, rig and lantern as separate
// sheets in the light of the hour; here they ride the waves, and the sails fill and come about.
globalThis.GuildFleet=(()=>{
  const {sin,cos,round,floor,abs,max,min,PI}=Math;
  const W=88,H=84,AX=44,AY=76,sheets=new Map(),last=new Map();
  let owner='',budget=0,small=false,g,ink=null;
  const box=(x,y,w,h,c)=>{g.fillStyle=ink?GuildWeather.dye(c,ink):c;g.fillRect(round(x),round(y),round(w),round(h))};
  // Where a boat is: [x, y, kind, range]. Without a range it lies at its buoy, with one it tacks
  // to and fro. turn is the side of the boom, from -1 to 1; the bow always points the other way.
  function at([x,y,v,range=0],t){
    const q=x*.37+y*.11,roll=sin(t*.83+q*1.7)+.4*sin(t*1.9+q),heave=.8*sin(t*1.15+q)+.5*sin(t*.53+q*2);
    if(!range)return {x:x+round(1.4*sin(t*.23+q)),y:y+round(heave),roll,turn:1,go:0};
    const a=t*5.2/range+q,go=cos(a);
    return {x:round(x+range*sin(a)),y:round(y+1.6*sin(a*2)+heave*.7),roll,turn:max(-1,min(1,-go*5)),go};
  }
  // One part of one boat in one light. At most two are painted in a frame; until then the last one serves.
  function sheet(region,name,site,part,breath,turn,mood){
    const [x,y,v]=site,own=[name,x,y,part,mood].join(),key=own+','+breath+','+turn;let c=sheets.get(key);
    if(c)return last.set(own,c),c;
    if(budget<1)return last.get(own);
    const px=HubWorld.craft?.(region,name,site,part,breath/6*2*PI,turn/3,mood);if(!px)return last.get(own);
    budget--;c=document.createElement('canvas');c.width=W;c.height=H;
    const d=c.getContext('2d'),image=d.createImageData?.(W,H);if(image?.data){new Uint32Array(image.data.buffer).set(px);d.putImageData(image,0,0)}
    if(sheets.size>420){const [old,o]=sheets.entries().next().value;sheets.delete(old);if(![...last.values()].includes(o))o.width=0}
    sheets.set(key,c);last.set(own,c);return c;
  }
  // Slices of a sheet stand a pixel higher or lower, so a hull rolls without a blurred edge.
  function ride(c,x,y,roll,rig){
    const k=roll>.55?1:roll<-.55?-1:0,l=x-AX,u=y-AY;
    if(!k)g.drawImage(c,l,u);
    else if(rig){g.drawImage(c,0,0,W,38,l+k,u,W,38);g.drawImage(c,0,38,W,H-38,l,u+38,W,H-38)}
    else for(const [a,w,d] of [[0,26,-k],[26,36,0],[62,26,k]])g.drawImage(c,a,0,w,H,l+a,u+d,w,H);
  }
  // name is the strip the boat belongs to; show fades the land beyond the map.
  function draw(ctx,site,t,sky,region,name,show=1,here){
    if(typeof document==='undefined')return;
    g=ctx;const soft=g.imageSmoothingEnabled;g.imageSmoothingEnabled=small;const p=here||at(site,t),{x,y,roll,turn,go}=p,sail=site[2]%3===2,a0=g.globalAlpha;
    if(owner!==region){owner=region;sheets.clear();last.clear()}
    const night=sky?.weight?.('night',t)||0,rain=sky?.weight?.('rain',t)||0,mix=sky?.mix?sky.mix(t):1;
    const moods=mix<1&&sky.from?[[sky.from,1],[sky.mood,mix]]:[[sky?.mood||'dusk',1]];
    ink=sky?GuildWeather.tint(sky,t,x,y,.1):null;const veil=k=>g.globalAlpha=a0*show*k;
    // The boat darkens the water, breaks it at the bow and leaves a wake.
    veil(.36);box(x-34,y+1,70,3,'#0a0d2a');box(x-27,y+4,58,2,'#0a0d2a');
    const side=turn<0?-1:1;
    if(sail){
      for(let j=0;j<8;j++){veil(.2*(1-j/9));const w=round((22-j*1.7)*max(.25,abs(turn)));box(x+side*4+(side<0?-w:0)+round(1.6*sin(t*2.1+j*1.3)),y+6+j*2,w,1,'#ffe9c4')}
      for(let j=0;j<7;j++){const d=(j*8+t*9)%56;veil(abs(go)*.75*(1-d/58));box(x+side*(34+d)-(side<0?7:0),y+1+j%3*2,6+j%2,1,'#dbffff')}
      if(abs(go)>.25){veil(.8);const b=x-side*36;box(b-1,y,3,1,'#f2ffff');box(b-side*3-1,y+1+round(sin(t*5)),3,1,'#a9efee')}
    }
    for(let j=0;j<4;j++){const w=5+round(4*sin(t*1.3+j*1.9));if(w<3)continue;veil(.55);box(x+[-38,-19,7,27][j]-(w>>1),y+3+(j&1)+round(.6*sin(t*1.7+j)),w,1,j%2?'#8fe3dc':'#dbffff')}
    if(!site[3]&&!here){ // the line to its buoy
      const b=site[0]-47,c=site[1]+3+round(.7*sin(t*1.4+site[0]));
      veil(1);for(let i=0;i<=13;i++){const u=i/13;box(x-34+(b+2-x+34)*u,y-15+(c-3-y+15)*u+3.4*sin(u*PI),1,1,i&1?'#8d6845':'#d2a876')}
      veil(.5);box(b-3,c+1,7,1,'#0a0d2a');veil(1);box(b-1,c-5,3,1,'#5a1f2e');box(b-2,c-4,5,4,'#5a1f2e');box(b-1,c-4,3,3,'#d9504a');box(b-1,c-4,2,1,'#ffb08a');box(b-1,c-2,3,1,'#fff0d6');
    }
    ink=null;
    const breath=floor(t*(4.4+rain*3)+site[0]*.1)%6,step=round(turn*3),level=step||(turn<0?-.6:.6);
    moods.forEach(([mood,k])=>{
      veil(k);let c=sheet(region,name,site,'hull',0,0,mood);if(c)ride(c,x,y,roll,false);
      if(sail&&(c=sheet(region,name,site,'rig',breath,level,mood)))ride(c,x,y,roll,true);
      if(site[2]%3===0&&(c=sheet(region,name,site,'lamp',0,0,mood))){const k=roll>.55?1:roll<-.55?-1:0,s=round(1.2*sin(t*1.6+site[0]));g.drawImage(c,0,0,W,40,x-AX+s,y-AY+k,W,40);g.drawImage(c,0,40,W,H-40,x-AX,y-AY+k,W,H-40)}
    });
    g.globalAlpha=a0;
    if(sail)GuildWeather.feather?.(g,x+side*33,y-25,17,15,'#ffb44f',a0*show*(.12+.42*night+.12*rain));
    g.globalAlpha=a0;g.imageSmoothingEnabled=soft;
  }
  // On the map every boat has its place between the birds and the people on the piers.
  function layers(view,t,region,sky){
    budget=2;small=view.scale<1;const out=[];
    for(const site of HubWorld.anchors.sites?.boat||[]){const p=at(site,t);if(view.covers(p))out.push([p.y,g=>draw(g,site,t,sky,region,'map')])}
    return out;
  }
  return {at,draw,layers};
})();
