// Local visualisation only. Links represent observed parent ids, never invented delegation.
globalThis.GuildJourney=(()=>{
  function itinerary(team,selected){
    const byId=new Map(team.map(a=>[a.id,a]));
    const waiting=a=>a.state==='waiting'||a.state==='blocked';
    const children=new Map();
    for(const a of team)if(a.parentId&&a.parentId!==a.id&&byId.has(a.parentId)){
      if(!children.has(a.parentId))children.set(a.parentId,[]);
      children.get(a.parentId).push(a);
    }
    const picked=byId.get(selected);
    // Someone without any links has no trail of their own: show the one the team has.
    let root=picked&&(children.has(picked.id)||picked.parentId!==picked.id&&byId.has(picked.parentId))&&picked||team.find(a=>a.role==='lead'&&children.has(a.id))||byId.get(children.keys().next().value);
    if(!root)return [];
    const seen=new Set();
    while(byId.has(root.parentId)&&!seen.has(root.id)){seen.add(root.id);root=byId.get(root.parentId)}
    seen.clear();
    const path=[],stack=[{a:root}];
    while(stack.length){
      const {a,back}=stack.pop();
      if(back){path.push({id:a.id,back:true});continue}
      if(seen.has(a.id))continue;
      seen.add(a.id);path.push({id:a.id,back:false});
      const list=(children.get(a.id)||[]).filter(b=>!seen.has(b));
      list.sort((b,c)=>Number(waiting(c))-Number(waiting(b)));
      for(const child of list.reverse())if(!seen.has(child.id))stack.push({a,back:true},{a:child});
    }
    return path.length>1?path:[];
  }
  // A stable location for each award. A link points to the nearest earlier
  // result of the same hero or to the latest result of their parent.
  function constellation(items){
    const points=[],heads=new Map();
    for(const item of items.slice(0,56).reverse()){
      const seed=Hall.hash(item.key);
      let x,y;
      for(let k=0;k<24;k++){
        x=22+Hall.hash(seed+'x'+k)%596;y=17+Hall.hash(seed+'y'+k)%142;
        if(points.every(p=>(x-p.x)**2+(y-p.y)**2>22**2))break;
      }
      const point={x,y,item,link:heads.get(item.hero)||heads.get(item.parent)};
      heads.set(item.hero,point);points.push(point);
    }
    // First results can arrive before their parent finishes.
    for(const p of points)if(!p.link&&p.item.parent!==p.item.hero)p.link=heads.get(p.item.parent);
    return points;
  }
  // One star with everything it grew from and everything that grew from it.
  function chain(points,point){
    const lit=new Set();
    for(let p=point;p&&!lit.has(p);p=p.link)lit.add(p);
    const roots=new Set([point]);
    for(let grown=true;grown;){
      grown=false;
      for(const p of points)if(!roots.has(p)&&roots.has(p.link)){roots.add(p);lit.add(p);grown=true}
    }
    return points.filter(p=>lit.has(p));
  }
  // Strings of fate: hardly there, in whole pixels. Each one sways and breathes at its own slow pace,
  // and now and then a glint runs along it from the older star to the younger one.
  const faint=[.07,.12,.18,.27,.42];
  function strings(g,points,t,power,size){
    const {sin,round,hypot,ceil,min,max,abs,PI}=Math,rows=faint.map(()=>[]);
    for(const p of points)if(p.link){
      const {x,y,link}=p,dx=x-link.x,dy=y-link.y,long=hypot(dx,dy)||1,n=max(2,ceil(long/size/2)),seed=x*.37+y*.91;
      const breath=1.1+1.1*sin(t*.45+seed),sway=min(6,long*.018)*sin(t*.6+seed*2),glint=(t*.09+seed)%2.4-.2;
      for(let i=1;i<n;i++){
        const q=i/n,near=max(0,1-abs(q-glint)*long/46),bow=sway*sin(q*PI)/long;
        rows[min(4,round(breath*(.55+.45*sin(q*PI))+near*3.4))].push(round(link.x+dx*q-dy*bow),round(link.y+dy*q+dx*bow));
      }
    }
    rows.forEach((list,k)=>{
      if(!list.length)return;
      g.globalAlpha=power*faint[k];g.fillStyle=k>2?'#fff0cf':'#bfd2ff';g.beginPath();
      for(let i=0;i<list.length;i+=2)g.rect(list[i],list[i+1],size,size);
      g.fill();
    });
  }
  function stars(g,points,t,power=1,sky=false,lit=null){
    if(sky){
      const project=p=>({x:p.x*1.8,y:p.y*.68});
      points=points.map(p=>({...project(p),item:p.item,link:p.link&&project(p.link)}));
    }
    g.save();strings(g,points,t,power,sky?2:1);g.globalAlpha=power;
    if(lit){
      g.lineWidth=2;g.strokeStyle='#ffe6a2';g.beginPath();
      for(const p of points)if(lit.has(p)&&lit.has(p.link)){g.moveTo(p.x,p.y);g.lineTo(p.link.x,p.link.y)}
      g.stroke();
    }
    const strength=power;
    for(const star of points){
      const {x,y,item}=star;power=!lit||lit.has(star)?strength:strength*.32;
      const size=(sky?4:3)+item.grade*1.5;
      g.fillStyle=['#ffd6a5','#bdeaff','#ffe778'][item.grade];
      g.globalAlpha=power*(.16+.07*Math.sin(x+t*1.6));
      g.beginPath();g.arc(x,y,size*1.9,0,Math.PI*2);g.fill();
      g.globalAlpha=power*.95;
      const radius=size*(.52+.06*Math.sin(t*2+x));
      g.beginPath();g.arc(x,y,radius,0,Math.PI*2);g.fill();
      g.fillStyle='#fff';g.fillRect(x-1,y-1,2,2);
    }
    g.restore();
  }
  function shade(g,v,zone){
    const [x,y,w,h]=[[414,295,708,495],[0,295,414,495],[1122,295,414,495],[0,0,1536,295],[0,790,1536,362]][zone];
    const [l,u]=v.toScreen(x,y),r=l+w*v.scale,b=u+h*v.scale;
    g.save();g.fillStyle='#0d0a21a6';g.beginPath();g.rect(0,0,v.w,v.h);
    if(r>0&&b>0&&l<v.w&&u<v.h)g.rect(l,u,r-l,b-u);
    g.fill('evenodd');g.strokeStyle='#f6c47188';g.strokeRect(l+.5,u+.5,r-l,b-u);g.restore();
  }
  function courier(g,v,start,end,p){
    const x=start[0]+(end[0]-start[0])*p,y=start[1]+(end[1]-start[1])*p-60*p*(1-p)*4;
    g.save();g.translate(v.tx,v.ty);g.scale(v.scale,v.scale);
    // The way ahead as a dotted line of whole pixels, the letter with stepped folds.
    const n=Math.max(2,Math.ceil(Math.hypot(end[0]-start[0],end[1]-start[1])/11));g.fillStyle='#ffe398bd';
    for(let i=0;i<=n;i++){
      const q=i/n,s=2*q*(1-q);
      g.fillRect(Math.round(start[0]+(end[0]-start[0])*q),Math.round(start[1]+(end[1]-start[1])*q-120*s),3,2);
    }
    g.translate(Math.round(x),Math.round(y));g.fillStyle='#29172a';g.fillRect(-12,-9,24,18);
    g.fillStyle='#fff0c9';g.fillRect(-10,-7,20,14);g.fillStyle='#9a552f';
    for(let i=0;i<10;i++){const v=-7+Math.round(i*.8);g.fillRect(-10+i,v,1,2);g.fillRect(9-i,v,1,2)}
    g.fillStyle='#d95b36';g.fillRect(-2,-1,5,5);g.restore();
    return [x,y];
  }
  return {itinerary,constellation,chain,stars,shade,courier};
})();

// Place small commemorative objects in the same depth queue as townsfolk.
globalThis.GuildVillage=(()=>{
  const colors={
    vesper:['#171626','#53344c','#be765b','#ffd19c','#e64150'],
    guild:['#4e2931','#a95735','#f1b45c','#ffe39a','#cf4457'],
    lab:['#17273d','#465675','#73b3d0','#9cf9fd','#268bad'],
    cave:['#261935','#504179','#ae8ddd','#f2c4ff','#9149b4']
  };
  const milestones=[[1,'Фонари'],[5,'Вымпелы'],[12,'Памятник']];
  function layers(kit,scene,t,region,view){
    const n=scene?.growth||0,sites=HubWorld.growth?.[region],out=[];
    if(!n||!sites)return out;
    const {r,pill,light,local}=kit,weather=globalThis.GuildWeather;
    const night=scene.sky?.weight('night',t)||0;
    sites.forEach(([x,y],i)=>{
      const kind=i===0?2:[2,5,6,7].includes(i)?1:0;
      if(n<milestones[kind][0]||!view.covers({x,y}))return;
      const paint=()=>{
        const shade=weather?.tint(scene.sky,t,x,y,.15);
        const [ink,base,trim,shine,cloth]=colors[region].map((c,j)=>shade&&j!==3?weather.dye(c,shade):c);
        pill(-12,-4,24,6,'#110f204a');
        pill(-8,-6,16,6,ink);r(-6,-5,12,2,base);r(-4,-6,8,1,trim);
        if(kind===2){
          // A stone plinth and a suspended cut gem, lit from the heart.
          pill(-13,-7,26,6,ink);r(-11,-6,22,2,base);r(-9,-7,18,1,trim);
          r(-8,-15,16,8,ink);r(-6,-14,12,6,base);r(-4,-13,2,4,trim);
          pill(-11,-18,22,5,ink);r(-9,-17,18,2,trim);
          const top=-27+Math.round(Math.sin(t*1.7));
          light(0,top,18,shine+'52');
          for(let j=-4;j<=4;j++){
            const w=10-2*Math.abs(j);
            r(-w,top+2*j,w*2,2,ink);
            if(w>2){r(1-w,top+2*j,w-1,2,j<0?shine:trim);r(0,top+2*j,w-1,2,j<0?cloth:base)}
          }
          r(-2,top-5,2,5,'#fff4db');
          r(-5,-12,10,4,ink);r(-4,-12,8,3,trim);
          for(const a of [-3,0,3])r(a,-11,1,1,ink);
          return;
        }
        r(-3,-30,6,24,ink);r(-1,-29,2,22,base);r(-2,-9,4,2,trim);
        if(kind===1){
          r(-2,-36,4,6,trim);r(-1,-37,2,2,shine);
          for(let j=0;j<8;j++){
            const u=j*2+2,v=-32+Math.round(Math.sin(t*2+j*.62));
            r(u,v,2,13-j,ink);r(u,v+1,2,10-j,cloth);r(u,v+1,2,1,trim);
            if(j<4)r(u,v+4,2,2,trim);
            if(j===1||j===5)r(u,v+2,1,7-j,base);
            r(u,v+9-j,2,1,base);
          }
        }else{
          pill(-6,-29,12,14,ink);r(-4,-26,8,8,base);r(-3,-25,6,6,shine);
          r(-7,-29,14,2,ink);r(-4,-31,8,2,trim);r(-2,-33,4,2,base);
          r(-4,-19,8,1,trim);r(-1,-25,1,5,'#fffde0');r(3,-26,1,7,trim);
          light(0,-22,13+night*12+Math.sin(t*3+i),shine+(night>.4?'77':'32'));
        }
      };
      out.push([y,()=>{
        const g=kit.g?.(),clipped=g&&GuildPaths.behind(g,x,y,22,46);
        local(x,y,1,0,paint);
        if(clipped)g.restore();
      }]);
    });
    return out;
  }
  return {layers,milestones};
})();
