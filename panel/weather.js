// Atmosphere is local to the view. Only a lighting transition needs a second map.
globalThis.GuildWeather=(()=>{
  const {sin,cos,PI,abs,min,max,round,floor}=Math, tau=2*PI;
  const clip=x=>max(0,min(1,x));
  const ease=x=>x*x*(3-2*x);
  const names={dusk:'Золотой час',rain:'Дождь у камина',night:'Ночь фонарей',dawn:'Рассвет',day:'Ясный день'};
  // Half an hour for a whole day. It follows no clock on the wall and goes on where it was
  // left. Each row: second of the cycle, the light that begins, seconds until it is there.
  const CYCLE=1800,course=[[240,'night',120],[900,'dawn',120],[1080,'day',120],[1680,'dusk',120]],shower=[[1320,'rain',60],[1500,'day',60]];
  const chance=n=>{const v=sin(n*127.1+7.3)*43758.5453;return v-floor(v)};
  function plan(clock){
    const turn=floor(clock/CYCLE),at=clock-turn*CYCLE;
    let now=[-120,'dusk',120],next=[CYCLE+240,'night',120];
    for(const s of chance(turn)<.6?[...course.slice(0,3),...shower,course[3]]:course){if(s[0]<=at)now=s;else{next=s;break}}
    return {mood:now[1],since:at-now[0],span:now[2],next:next[1],left:next[0]-at};
  }
  const noon={dusk:130,rain:1440,night:640,dawn:1056,day:1440}; // where a light chosen by hand stops the sky
  // Distance offsets the phase: the same gust moves from tree to tree. Between two
  // gusts the air is nearly still for longer than the gust itself lasts.
  function wind(x,t){
    const p=t-.0042*x,swell=.5+.5*sin(p*.37);
    return .1+.13*sin(p*.43)+.09*sin(p*1.12+1.8)+.04*sin(p*2.43)+.82*swell**5;
  }
  const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
  const wipe=c=>{if(c&&'width' in c){c.width=1;c.height=1}};
  function pour(px,w,h){
    const c=canvas(w,h),g=c.getContext('2d'),image=g.createImageData?.(w,h);
    if(image?.data){new Uint32Array(image.data.buffer).set(px);g.putImageData(image,0,0)}
    return c;
  }
  // The light of the map and of the land beyond it. A light is baked ahead in slices of a few
  // milliseconds, then two finished pictures fade into each other.
  class Sky{
    constructor(shift=Date.now()/1000%CYCLE){
      this.mood='dusk';this.mode='auto';this.start=0;this.span=2;this.from='dusk';this.shift=shift;this.land={};
    }
    get fading(){return !!this.old}
    clock(t){return this.shift+t}
    due(t){return this.mode==='auto'&&!!this.region&&!this.old&&plan(this.clock(t)).mood!==this.mood}
    mix(t){return this.old?ease(clip((t-this.start)/(this.span||2))):1}
    weight(id,t){
      const p=this.mix(t);
      return (this.mood===id?p:0)+(this.from===id?1-p:0);
    }
    // The light that prevails right now, for things that know only one at a time.
    look(t){return this.mix(t)<.5?this.from:this.mood}
    // Everything still in motion comes to rest, as a paused scene needs it.
    finish(){this.settle();this.live=false}
    settle(){
      if(this.old){wipe(this.old);this.old=null}
      GuildGrove.drop(this.oldPlants);this.oldPlants=null;
      GuildGrove.drop(this.between);this.between=null;
      for(const l of Object.values(this.land))if(l.old){wipe(l.old);l.old=null}
      this.from=this.mood;
    }
    refresh(map,region,mode,t,smooth){
      if(!Object.hasOwn(names,mode))mode='auto';
      const update=this.region!==region;
      this.mode=mode;
      const now=plan(this.clock(t)),mood=mode==='auto'?now.mood:mode;
      if(!update&&mood===this.mood)return false;
      if(!update){this.turn(map,mood,t,smooth?2:0);return true}
      this.settle();this.clear();
      this.start=t;this.from=this.mood=mood;this.region=region;
      GuildGrove.drop(this.plants);
      HubWorld.create(map.getContext('2d'),region,mood);
      this.plants=GuildGrove.plant();
      return true;
    }
    clear(){
      for(const l of Object.values(this.land)){wipe(l.now);wipe(l.old)}
      wipe(this.mask);this.land={};this.mask=this.stock=this.job=null;this.unfold=undefined;
    }
    // The next light goes over the present one. What the map shows now is kept to fade from.
    turn(map,mood,t,span){
      const g=map.getContext('2d'),p=this.mix(t);
      if(span){
        const last=canvas(map.width,map.height),k=last.getContext('2d');
        if(this.old){k.drawImage(this.old,0,0);k.globalAlpha=p}
        k.drawImage(map,0,0);
        const leaves=p<1&&this.oldPlants&&this.plants?GuildGrove.blend(this.oldPlants,this.plants,p):this.plants;
        if(leaves!==this.plants)GuildGrove.drop(this.plants);
        for(const l of Object.values(this.land))this.flatten(l,t);
        this.settle();this.old=last;this.oldPlants=leaves;
      }else{this.settle();GuildGrove.drop(this.plants)}
      this.plants=null;this.from=this.mood;this.mood=mood;this.start=t;this.span=span||2;
      if(this.stock?.mood!==mood||this.stock.region!==this.region){this.stock=this.job=null}
      const parts=this.stock?.parts;
      if(parts?.map){
        const image=g.createImageData?.(map.width,map.height);
        if(image?.data){new Uint32Array(image.data.buffer).set(parts.map);g.putImageData(image,0,0)}
        this.plants=GuildGrove.plant(this.stock.leaves);delete parts.map;
      }else{
        if(!HubWorld.relight||HubWorld.relight(g,mood)===false)HubWorld.create(g,this.region,mood);
        this.plants=GuildGrove.plant();
      }
      this.settleLand(t);
    }
    flatten(l,t){ // a strip caught in the middle of its own change
      if(!l.old)return;
      const c=canvas(l.now.width,l.now.height),g=c.getContext('2d');
      g.drawImage(l.old,0,0);g.globalAlpha=this.phase(l,t);g.drawImage(l.now,0,0);wipe(l.old);wipe(l.now);l.now=c;l.old=null;
    }
    phase(l,t){return l.old?ease(clip((t-l.start)/l.span)):1}
    // Strips that are ready take over. One that comes late fades in by itself.
    settleLand(t){
      const parts=this.stock?.mood===this.mood?this.stock.parts:null;if(!parts)return false;
      let news=false;
      for(const name of HubWorld.layers||[])if(parts[name]){
        const [,,w,h]=HubWorld.extent(name),l=this.land[name],late=t-this.start>1,now=pour(parts[name],w,h);
        delete parts[name];news=true;
        if(l)this.flatten(l,t);
        this.land[name]={now,old:l?.now||null,mood:this.mood,start:late?t:this.start,span:late?2:this.span};
        if(l&&!this.old&&!this.live)this.land[name].old=null;
      }
      return news;
    }
    *bake(stock,region){
      if(stock.mood!==this.mood){
        const px=new Uint32Array(HubWorld.width*HubWorld.height);
        yield* HubWorld.bake('map',stock.mood,px);
        const f=HubWorld.foliage();if(f)stock.leaves={...f,crowns:f.crowns.map(c=>({...c}))};
        stock.parts.map=px;yield;
      }
      for(const name of HubWorld.layers){
        if(this.land[name]?.mood===stock.mood)continue;
        const [,,w,h]=HubWorld.extent(name),px=new Uint32Array(w*h);
        yield* HubWorld.bake(name,stock.mood,px);stock.parts[name]=px;yield;
      }
    }
    get ready(){return !!HubWorld.layers&&HubWorld.layers.every(n=>this.land[n]?.mood===this.mood)}
    order(mood){
      if(this.stock?.mood===mood&&this.stock.region===this.region)return;
      this.stock={mood,region:this.region,parts:{}};this.job=HubWorld.ready?.()?this.bake(this.stock,this.region):null;
    }
    work(budget,t){
      const end=performance.now()+budget;
      while(this.job){if(this.job.next().done)this.job=null;if(performance.now()>=end)break}
      return this.settleLand(t);
    }
    // One step of the running sky. Tells what has to be drawn again.
    advance(map,t,v){
      if(!this.region)return null;
      this.live=true;
      const far=(v?.reach||0)>0,news={label:false,thumb:false};let paint=false;
      if(this.mode==='auto'&&!this.old){
        const now=plan(this.clock(t));
        if(now.mood!==this.mood){this.turn(map,now.mood,t,max(2,now.span-now.since));news.label=news.thumb=paint=true;this.shown=t}
        else if(this.ready&&now.left<45)this.order(now.next);
      }
      if(!this.ready&&this.stock?.mood!==this.mood)this.order(this.mood);
      if(this.job&&this.work(far&&!this.ready?22:4,t)&&far)paint=true;
      if(this.old){
        const p=this.mix(t),pause=this.span>4?.5:0;
        if(p>=1){this.settle();news.thumb=paint=true}
        else if(!(t-this.shown<pause)){this.shown=t;paint=true}
        if(!(t-this.thumbed<(pause?12:.25))){this.thumbed=t;news.thumb=true}
      }
      if(far){
        if(this.unfold!==undefined&&t-this.unfold<1.8||Object.values(this.land).some(l=>l.old))paint=true;
        else if(!(t-this.moved<2)){this.moved=t;paint=true}
      }
      return paint||news.label||news.thumb?news:null;
    }
    thumb(g,map,w,h){
      g.globalAlpha=1;g.clearRect(0,0,w,h);
      if(this.old){g.drawImage(this.old,0,0,w,h);g.globalAlpha=this.mix(this.shown??this.start)}
      g.drawImage(map,0,0,w,h);g.globalAlpha=1;
    }
    // Leaves for a frame between two lights, mixed a few times a second.
    foliage(t){
      const p=this.mix(t);if(p>=1||!this.oldPlants||!this.plants)return this.plants;
      if(!this.between||!(t-this.between.at<(this.span>4?.5:.05)))this.between=Object.assign(GuildGrove.blend(this.oldPlants,this.plants,p,this.between),{at:t});
      return this.between;
    }
    paint(g,map,v,t){
      const p=this.mix(t),far=(v.reach||0)>0&&!!HubWorld.layers;
      if(p>=1&&this.old)this.settle();
      if(far&&!this.live&&!this.ready){this.order(this.mood);this.work(Infinity,t)}
      if(!far)this.unfold=undefined;else if(this.unfold===undefined&&this.ready)this.unfold=this.live?t:-9;
      g.save();
      g.imageSmoothingEnabled=v.scale<1;
      g.clearRect(0,0,v.w,v.h);
      const rect=[v.tx,v.ty,map.width*v.scale,map.height*v.scale];
      if(this.old){g.drawImage(this.old,...rect);g.globalAlpha=p}
      g.drawImage(map,...rect);g.globalAlpha=1;
      if(far){this.around(g,map,v,t);this.dissolve(g,v,map.width*v.scale)}
      // Delicate burn at the corners, never over actors or the interface.
      if(v.zoom>.6){
        g.scale(v.w,v.h);
        const shade=g.createRadialGradient(.5,.46,.28,.5,.46,.76);
        shade.addColorStop(0,'#17112b00');shade.addColorStop(.6,'#160e280f');shade.addColorStop(1,'#170c364c');
        g.fillStyle=shade;g.fillRect(0,0,1,1);
      }
      g.restore();
    }
    // Narrower than the window the world has no hard sides: they fade into the dark.
    dissolve(g,v,width){
      if(v.w-width<24||v.w<2)return;
      const n=min(90,(v.w-width)*.4,width*.12);
      g.save();g.globalCompositeOperation='destination-out';
      for(const [x,dir] of [[v.tx,1],[v.tx+width,-1]]){
        const side=g.createLinearGradient(x,0,x+dir*n,0);side.addColorStop(0,'#000000');side.addColorStop(.35,'#000000a0');side.addColorStop(1,'#00000000');
        g.fillStyle=side;g.fillRect(dir>0?x-1:x-n,0,n+1,v.h);
      }
      g.restore();
    }
    // How far a strip lags behind or runs ahead of the map in this view.
    drift(name,v){
      const [,,,,k]=HubWorld.extent(name);
      return [name==='sky'?0:round(k*(v.x-HubWorld.width/2)),round(k*(v.y-(k>0?v.top:v.low)))];
    }
    lay(g,name,v,t){
      const l=this.land[name];if(!l)return;
      const [x,y,w,h]=HubWorld.extent(name),[dx,dy]=this.drift(name,v),s=v.scale,top=v.ty+(y+dy)*s;
      if(top>v.h||top+h*s<0)return;
      const at=[v.tx+(x+dx)*s,top,w*s,h*s];
      if(l.old){g.drawImage(l.old,...at);g.globalAlpha=this.phase(l,t)}
      g.drawImage(l.now,...at);g.globalAlpha=1;
    }
    frame(g,v){g.beginPath();g.rect(v.tx,0,HubWorld.width*v.scale,v.h);g.clip()}
    // The sky band of the map itself gives way to the deep sky as the view opens.
    around(g,map,v,t){
      const {width:W,height:H,beyond:{north,south},dome}=HubWorld,s=v.scale,open=ease(clip(((t-(this.unfold??t))/1.6)));
      g.save();this.frame(g,v);
      if(v.ty>0||v.reach>0){
        // Mountains stand behind the edge of the map, so the band is drawn once more on a sheet of its own.
        const deep=this.deep||=canvas(1,1),dpr=g.canvas?.width?g.canvas.width/v.w:1,h=max(1,min(v.h,v.ty+dome*s));
        const cw=round(v.w*dpr),ch=max(1,round(h*dpr));if(deep.width!==cw||deep.height<ch){deep.width=cw;deep.height=ch}
        const d=deep.getContext('2d');d.setTransform?.(dpr,0,0,dpr,0,0);d.clearRect(0,0,v.w,deep.height/dpr);d.imageSmoothingEnabled=s<1;
        if(h>1&&this.land.sky){
          const top=this.zenith(t);d.fillStyle=top;d.fillRect(0,0,v.w,h);
          this.lay(d,'sky',v,t);this.orbs(d,v,t);this.lay(d,'far',v,t);this.lay(d,'near',v,t);
          // Cut out what the map covers, all but its open sky.
          d.globalCompositeOperation='destination-out';
          this.mask||=pour(this.solid(),W,dome);
          d.drawImage(this.mask,v.tx,v.ty,W*s,dome*s);
          d.globalCompositeOperation='source-over';
          this.lay(d,'brow',v,t);
          g.globalAlpha=clip(v.reach*5);g.drawImage(deep,0,0,cw,ch,0,0,cw/dpr,ch/dpr);g.globalAlpha=1;
        }
      }
      if(v.ty+(H-72)*s<v.h&&this.land.low){
        g.globalAlpha=1;const end=v.ty+(H+south)*s;
        if(end<v.h){g.fillStyle=this.depth||'#0d1f42';g.fillRect(v.tx,end-1,W*s,v.h-end+1)}
        g.save();g.beginPath();g.rect(v.tx,v.ty+(H-72)*s,W*s,v.h);g.clip();
        g.globalAlpha=clip(v.reach*5);this.lay(g,'low',v,t);this.lay(g,'reef',v,t);g.restore();
      }
      // Mist lies over the unknown land and draws back when the view opens for the first time.
      if(open<1)for(const [edge,dir,far] of [[0,-1,north],[H,1,south]]){
        const y=v.ty+(edge+dir*far*1.25*open)*s,b=y+dir*130*s,out=dir<0?0:v.h;
        const fog=g.createLinearGradient(0,y,0,b);fog.addColorStop(0,'#17112b00');fog.addColorStop(1,'#17112b');
        g.fillStyle=fog;const from=min(y,out),to=max(y,out);if(to>from)g.fillRect(v.tx,from,W*s,to-from);
      }
      g.restore();
    }
    solid(){const c=HubWorld.crest(),to=new Uint32Array(c.length);for(let i=0;i<c.length;i++)if(!c[i])to[i]=0xff000000;return to}
    zenith(){return this.region==='cave'?'#0a0818':this.weight('day',this.shown??this.start)>.5?'#22497f':'#0d0b22'}
    // The sun and the moon go round once in a cycle and set behind the peaks.
    orbs(g,v,t){
      if(this.region==='cave')return;
      const s=v.scale,[dx,dy]=this.drift('sky',v),both=this.from===this.mood?[[this.mood,1]]:[[this.from,1-this.mix(t)],[this.mood,this.mix(t)]];
      const at=(a,span,clock)=>{const p=((clock-a)%CYCLE+CYCLE)%CYCLE/span;return p>1?null:[150+1240*p,-70-290*sin(PI*p)]};
      const sheet=orbs();let sun=0,moon=0,where=this.mode==='auto'?this.clock(t):0;
      for(const [mood,w] of both){if(mood==='night')moon+=w;else if(mood!=='rain')sun+=w}
      for(const [k,w,a,span,size] of [[0,sun,930,1200,190],[1,moon,200,900,130]]){
        if(w<.02)continue;
        const clock=where||both.reduce((n,[m,q])=>n+q*noon[m==='rain'?'day':m],0),place=at(a,span,clock);if(!place)continue;
        g.globalAlpha=w;g.drawImage(sheet[k],v.tx+(place[0]+dx-size/2)*s,v.ty+(place[1]+dy-size/2)*s,size*s,size*s);
      }
      g.globalAlpha=1;
    }
  }
  let pair;
  function orbs(){
    return pair||=[[190,['#fff6cf','#ffe08a','#ffc765'],['#ffd98a2c','#ffcf7a18','#ffc46a0c'],22],[130,['#fffbe6','#efe6c8','#d3cbb6'],['#cfdcff26','#b9cbf716','#9fb6ea0a'],16]].map(([n,c,halo,r],k)=>{
      const o=canvas(n,n),g=o.getContext('2d'),m=n/2;
      const disc=(x,y,q,f)=>{g.fillStyle=f;for(let j=-q;j<=q;j++){const w=round(Math.sqrt(q*q-j*j));g.fillRect(round(x-w),round(y+j),2*w+1,1)}};
      halo.forEach((f,i)=>disc(m,m,r+10+(2-i)*(k?11:17),f));disc(m,m,r,c[2]);disc(m-1,m-1,r-2,c[1]);disc(m-2,m-2,r-6,c[0]);
      if(k)for(const [x,y,q] of [[-5,-3,3],[5,4,4],[6,-7,2],[-3,8,2],[1,-1,1]])disc(m+x,m+y,q,'#c9c1a8');
      return o;
    });
  }

  const sprites=new Map();
  function feather(g,x,y,rx,ry,color,alpha){
    if(alpha<=.006)return;
    let tex=sprites.get(color);
    if(!tex){
      tex=document.createElement('canvas');tex.width=tex.height=96;
      const ctx=tex.getContext('2d'),gradient=ctx.createRadialGradient(48,48,1,48,48,48);
      for(const [stop,opacity] of [[0,'ff'],[.17,'ab'],[.48,'4a'],[.78,'12'],[1,'00']])
        gradient.addColorStop(stop,color+opacity);
      ctx.fillStyle=gradient;ctx.fillRect(0,0,96,96);
      sprites.set(color,tex);
    }
    g.globalAlpha=clip(alpha);g.drawImage(tex,x-rx,y-ry,rx*2,ry*2);g.globalAlpha=1;
  }
  function box(g,x,y,w,h,c){g.fillStyle=c;g.fillRect(round(x),round(y),w,h)}
  function line(g,x,y,a,b,c,w=1){
    g.beginPath();g.moveTo(x,y);g.lineTo(a,b);g.strokeStyle=c;g.lineWidth=w;g.stroke();
  }
  const outline='#291932',brass='#e69448',cream='#fff1bb',spark='#ffd77e';
  function lantern(g,x,y,region,floating=false){
    const p=region==='lab'?['#107393','#82ffff']:region==='cave'?['#8b3fa4','#fb99ea']:['#b33a2e','#ff9c37'];
    box(g,x-5,y-7,11,14,outline);box(g,x-6,y-5,13,10,outline);
    box(g,x-5,y-4,11,9,p[0]);box(g,x-4,y-6,9,13,p[0]);box(g,x-3,y-5,7,11,p[1]);
    box(g,x-1,y-5,3,11,cream);box(g,x-5,y-2,11,1,'#b8574980');box(g,x-5,y+2,11,1,'#b8574980');
    for(const h of [-8,7]){box(g,x-4,y+h,9,2,outline);box(g,x-3,y+h,7,1,brass)}
    if(!floating){box(g,x,y+9,1,4,brass);box(g,x-1,y+12,3,3,p[1])}
  }
  function breeze(g,v,t,region,night,anchors){
    for(const [k,x,y,n,angle=0] of anchors.sway||[]){
      if(!v.covers({x,y}))continue;
      const flow=wind(x,t),s=sin(angle+t*1.85),dx=(flow*.22+s*.06)*n*(k==='pennant'?.34:1);
      if(k==='reed'){
        const tip=x+dx*1.6;
        line(g,x,y,tip,y-n,'#789648',1.4);box(g,tip-1,y-n-5,3,7,'#9b593b');box(g,tip,y-n-5,1,5,'#f7bd62');
        line(g,x,y,x-5+dx,y-7,'#acaf56',1.4);
      }else if(k==='pennant'){
        for(let j=0;j<n;j++){
          const a=round(7*min(1,(n-j)/9)),u=x+(dx+2*sin(t*3+angle+j*.25))*j/n;
          box(g,u-a,y+j,a*2+1,1,'#641936');box(g,u-a+1,y+j,max(1,a*2-2),1,region==='guild'?'#b63843':'#643498');
          if(j===3||j===n-9)box(g,u-a,y+j,a*2,1,spark);
          if(j>6&&j<16)box(g,u-1,y+j,3,1,brass);
        }
      }else{
        const a=x+dx*.58,b=y+n-abs(dx)*.06;
        line(g,x,y,a,b,outline,1.4);lantern(g,a,b,region);
        feather(g,a,b,26,28,region==='lab'?'#82f6ff':'#ffa546',.21+.09*night+.04*s);
      }
    }
  }
  function falls(g,v,t,anchors){
    const waterfalls=anchors.falls||[anchors.waterfall||[757,320,22,64]];
    for(const [x,y,w,h] of waterfalls){
      if(!v.covers({x:x+w/2,y:y+h/2}))continue;
      for(let j=0;j<min(28,w);j++){
        const z=(t*(.72+j%5*.12)+j*.311)%1,u=x+(j*19.7)%w;
        box(g,u,y+z*(h-6),1+j%2,3+round(z*3),'#f2ffffba');
      }
      feather(g,x+w*.5,y+h-1,w*1.1,9,'#b5faff',.42);
      for(let j=0;j<16;j++){
        const p=(t*1.35+.467*j)%1;
        box(g,x+w*(.5+cos(j*4)*(.28+.63*p)),y+h-1-p*(1-p)*(12+2*(j%6)),1,1,'#e9ffffc0');
      }
      for(let j=0;j<3;j++)ring(g,x+w/2,y+h+2,(t*.54+j/3)%1,w);
    }
  }
  function ring(g,x,y,p,size){
    g.globalAlpha=(1-p)*.84;
    const w=round(p*size)+1;
    for(let sign of [-1,1]){
      box(g,x+sign*w,y,2,1,'#dbffff');
      box(g,x-w*.5,y+sign*w*.19,w,1,'#a5dce9');
    }
    g.globalAlpha=1;
  }
  function ripple(g,t,v,anchors,rain,night){
    const river=anchors.riverAt||(()=>[977,1067]);
    if(v.covers({x:v.x,y:1020})){
      // Piers, bridges and boats stand above the water: no ring or glitter crosses them.
      g.save();
      if(anchors.openWater){g.beginPath();anchors.openWater(g);g.clip('evenodd')}
      for(let i=0;i<105;i++){
        const x=(i*191+23+sin(t+i)*3)%1536;
        if(abs(x-768)<47||abs(x-174)<47||abs(x-1362)<47)continue;
        const [lo,hi]=river(x);
        const y=lo+8+((i*27)%(hi-lo-16));
        if(!v.covers({x,y}))continue;
        const p=(i*.271+t*.46)%1;
        if(rain>.2&&i%3===1)ring(g,x,y,p,11);
        else if(p>.45){
          const k=round(sin((p-.45)*5.7)*9);
          box(g,x,y,k+1,1,night>.5?'#ffd687a6':'#b7f1ef90');
          box(g,x+3,y-2,3,1,'#eeffdca5');
        }
      }
      g.restore();
      // A leaping fish. The two rings start at takeoff and splashdown.
      const phase=(t+2)%16,x=1174,y=1050;
      if(phase<1.1){
        const u=phase/1.1;
        g.save();g.translate(x+61*u,y-130*u*(1-u));g.rotate(Math.atan(2.1*(u*2-1)));
        box(g,-5,-3,12,6,'#f6a543');box(g,-7,-2,9,3,'#ffe8a5');box(g,4,-2,2,2,outline);
        box(g,-10,-3,4,6,'#ec6f48');g.restore();
      }
      if(phase<1.35)ring(g,x,y,phase/1.35,20);
      if(phase>1.1&&phase<2.4)ring(g,x+61,y,(phase-1.1)/1.3,23);
    }
    for(const [x,y,w,h] of anchors.water||[]){
      if(!v.covers({x:x+w/2,y:y+h/2}))continue;
      for(let j=0;j<5;j++)ring(g,x+w*(.24+j*.12),y+h*(.3+.32*abs(sin(j*80))),(j*.64+t*.49)%1,8);
    }
  }
  function rainLines(g,t,x,y,w,h,count,alpha,drift,mask){
    g.globalAlpha=alpha;
    g.beginPath();
    for(let i=0;i<count;i++){
      const p=(t*(147+i%7*12)+i*377)%(h+12),b=y+p-9;
      const a=x+((w*2+i*129.39+p*drift)%w);
      if(mask&&mask(a,b))continue;
      g.moveTo(a,b);g.lineTo(a+drift*8,b+7+i%5);
    }
    g.lineWidth=.85;g.strokeStyle='#a4dfff';g.stroke();g.globalAlpha=1;
  }
  function gate(g,t,v,a,rain,night,region){
    const [x,y,r]=a.gate||[768,372,54];
    if(!v.covers({x,y}))return;
    g.save();g.beginPath();g.arc(x,y,r-2,0,tau);g.clip();
    const dx=clip((v.x-x)/360-.001)*-6+clip((x-v.x)/360)*6;
    feather(g,x+dx,y+23,70,11,'#d6fdff',.34+.11*sin(t));
    if(night>.01){
      g.globalAlpha=night;
      for(let i=0;i<5;i++){
        const u=x-40+i*19+dx+sin(i+t*.75)*3,b=y+42-(i*31+t*(5+i%2))%112;
        g.save();g.translate(u,b);g.scale(.4,.4);lantern(g,0,0,region,true);g.restore();
      }
      g.globalAlpha=1;
    }
    if(rain>.01)rainLines(g,t,x-r,y-r,2*r,2*r,46,rain*.75,.22*wind(x,t));
    // Foreground branch tips move faster than the distant mist in the circular opening.
    for(const s of [-1,1])for(let i=0;i<23;i++){
      const k=i*31+s*7,ax=x+s*(42+sin(k*3.86)*9)+dx*1.2+wind(x,t)*2;
      const ay=y-27+cos(k*.48)*12+sin(t+k)*1.6;
      box(g,ax,ay,4,3,region==='cave'?'#c28aed':region==='lab'?'#79ffcd':i%2?'#ffae32':'#d45135');
    }
    g.restore();
    const sun=1-min(1,rain+night);
    if(sun>.01){
      feather(g,x,y-34,77,74,'#ffcd6d',.22*sun);
      // Feathered bands of dusty light, kept behind the command crew.
      for(let j=0;j<4;j++){
        const u=x-27+j*18;
        g.save();g.translate(u,y);g.rotate(.39);g.globalAlpha=sun*(.088+.016*sin(t*.55+j));
        const gr=g.createLinearGradient(0,0,0,166);
        gr.addColorStop(0,'#ffeb9c00');gr.addColorStop(.32,'#ffea96');gr.addColorStop(1,'#ffe59900');
        g.fillStyle=gr;g.fillRect(-6,0,5+j*3,166);g.restore();
      }
    }
    for(let j=0;j<18;j++){
      const f=(j*.614+t*.067)%1;
      const b=y+2+f*124,ax=x-40+sin(j*7)*64+wind(j*16,t)*11-29*f;
      g.globalAlpha=sin(Math.PI*f)*(.6+.35*sin(t*2+j));
      box(g,ax,b,j%4===1?2:1,1,night>.4?'#9dfaff':cream);
    }
    g.globalAlpha=1;
  }
  // Life beyond the map: only a few slow things, drawn when the view is wide enough to see them.
  function beyond(g,v,t,sky,region){
    const {width:W,height:H,beyond:{north,south}}=HubWorld,night=sky.weight('night',t),rain=sky.weight('rain',t),light=1-min(1,night+rain);
    const [,y0]=v.toWorld(0,0),[,y1]=v.toWorld(0,v.h),cave=region==='cave',lab=region==='lab',show=clip(v.reach*2-.4)*clip((t-(sky.unfold??t)-.8)/1);
    if(show<=0)return;
    const own=(name,fn)=>{const o=HubWorld.strip(name)?.own;if(!o)return;const [dx,dy]=sky.drift(name,v);g.save();g.translate(dx,dy);fn(o);g.restore()};
    const live=o=>{
      for(const [x,y,s] of o.smoke)for(let j=0;j<4;j++){const p=(t*.22+j*.25+x*.01)%1;feather(g,x+sin(t+p*6+x)*3+wind(x,t)*p*10,y-p*30*s,4+p*9*s,4+8*s,'#fff3ce',show*.34*(1-p))}
      for(const [x,y,r,c,kind] of o.lamps)feather(g,x,y,r*.7,r*.7,kind==='screen'?'#55faff':kind==='crystal'?'#d39aff':'#ff992d',show*(.16+.14*night+.05*sin(t*2.3+x)));
    };
    g.save();g.beginPath();g.rect(0,y0,W,y1-y0);g.clip();
    if(y0<60){
      g.save();g.beginPath();g.rect(0,y0,W,60-y0);g.clip();
      own('near',live);
      if(cave){
        for(let i=0;i<9;i++){ // bats leave in loose groups
          const p=(t*.021+i*.013+floor(i/3)*.31)%1,x=W*(1.1-1.2*p)+sin(t*1.3+i*2)*26,y=-150-floor(i/3)*62+sin(t*.9+i)*24,w=3+abs(sin(t*9+i*1.7))*5;
          g.globalAlpha=show*.9;box(g,x-1,y,3,3,'#0a0716');box(g,x-w,y-abs(sin(t*9+i*1.7))*3,w,2,'#0a0716');box(g,x+2,y-abs(sin(t*9+i*1.7))*3,w,2,'#0a0716');
        }
        for(let i=0;i<14;i++){const p=(t*.35+i*.37)%3;if(p>1)continue;const x=(i*317+90)%W,y=-250+(i*53)%90+p*p*230;g.globalAlpha=show*(1-p*.6);box(g,x,y,1,3,'#9ef3e8')}
      }else{
        for(let i=0;i<4;i++){ // low clouds pass in front of the peaks
          const n=70+i*18,x=((t*(3.2+i*.9)+i*470)%(W+300))-150,y=-210+i*46+sin(i*5)*20,c=night>.5?'#8d9fd8':rain>.5?'#aab6c6':sky.weight('day',t)>.5?'#ffffff':'#ffe0cf';
          for(let j=0;j<5;j++)feather(g,x+(j-2)*n*.42,y+abs(j-2)*4,n*.42,15-abs(j-2)*3,c,show*(.5-.16*night));
        }
        if(light>.3)for(let f=0;f<2;f++){ // two skeins of birds
          const p=(t*.012+f*.46)%1,x=W*(-.1+1.2*(f?1-p:p)),y=-240-f*70+sin(t*.2+f*3)*26;
          for(let i=0;i<7;i++){const k=i-3,a=x+(f?1:-1)*abs(k)*13+sin(t*.7+i)*2,b=y+k*7,w=sin(t*6+i*.8)*3;g.globalAlpha=show*light*.8;box(g,a-1,b,3,1,outline);box(g,a-4,b-1-w*.5,3,1,outline);box(g,a+2,b-1-w*.5,3,1,outline)}
        }
        if(night>.5){ // a falling star now and then
          const turn=floor(t/23),p=(t%23)/1.1;
          if(p<1){const x=W*(.15+.7*chance(turn+3))+p*150,y=-370+chance(turn+9)*110+p*62;for(let j=0;j<16;j++){g.globalAlpha=show*(1-p)*(1-j/16);box(g,x-j*4.8,y-j*2,j<3?3:2,1,'#fdf6dd')}}
        }
        if(lab){ // a shuttle blinks on its way to the domes
          const p=(t*.018)%1,x=W*(1.06-1.12*p),y=-300+130*p*p;g.globalAlpha=show;
          box(g,x-9,y-2,20,5,'#16334f');box(g,x-8,y-2,18,3,'#d5e9ee');box(g,x+3,y-5,7,3,'#8fb4c6');box(g,x-6,y-1,4,1,'#6fe0ee');feather(g,x+14,y,12+3*sin(t*20),4,'#74f4ff',.8);if(t%1<.2)feather(g,x-9,y,8,8,'#ff6d6d',.9);
        }
      }
      g.globalAlpha=1;g.restore();
    }
    if(y1>H){
      own('low',o=>{g.save();g.beginPath();g.rect(0,H,W,south);g.clip();live(o);g.restore()});
      g.save();g.beginPath();g.rect(0,H+118,W,south+200);g.clip();
      for(let i=0;i<120;i++){ // glitter and rain on the open lake
        const x=(i*197+31+sin(t+i)*3)%W,y=H+126+(i*61)%(south-120),p=(i*.271+t*.4)%1;
        if(rain>.2&&i%2)ring(g,x,y,p,12);
        else if(p>.5){g.globalAlpha=show*.7;box(g,x,y,round(sin((p-.5)*6.28)*13)+1,1,night>.5?'#a9c8ff':light>.5&&!cave&&!lab?'#fff0c4':'#c4f6f2')}
      }
      g.globalAlpha=1;g.restore();
      own('reef',o=>{
        live(o);
        // The lighthouse turns slowly. Its beam is a soft wedge, brightest in the dark.
        const lx=238,ly=HubWorld.height+152,q=t*.42,k=show*(.12+.4*night+.2*rain+.12*(cave?1:0));
        for(const turn of [0,PI]){
          const a=cos(q+turn),b=sin(q+turn)*.34,n=430,x=lx+a*n,y=ly+b*n+30;
          const beam=g.createRadialGradient(lx,ly,4,lx,ly,n);beam.addColorStop(0,'#fff3c0');beam.addColorStop(.35,'#ffe9a870');beam.addColorStop(1,'#ffe9a800');
          g.globalAlpha=k;g.fillStyle=beam;g.beginPath();g.moveTo(lx,ly-3);g.lineTo(x-b*150,y+a*46);g.lineTo(x+b*150,y-a*46);g.closePath();g.fill();
        }
        feather(g,lx,ly,26,26,'#fff0b0',show*(.5+.3*night+.2*max(0,sin(q*2))));g.globalAlpha=1;
        // Two boats cross the lake between the islands.
        for(let i=0;i<2;i++){
          const p=(t*.0065+i*.55)%1,dir=i?-1:1,x=W*(i?1.06-1.12*p:-.06+1.12*p),y=H+206+i*158+sin(t*1.1+i*2)*1.5;
          g.save();g.translate(round(x),round(y));g.scale(dir,1);g.globalAlpha=show;
          box(g,-17,2,36,2,'#0c1c3880');box(g,-16,-4,33,5,outline);box(g,-15,-5,31,4,'#8a4a34');box(g,-15,-5,31,1,'#e0955c');box(g,-13,-1,27,2,'#5d2f33');
          box(g,-1,-34,2,30,'#5d3a33');for(let j=0;j<26;j++){const w=round(3+j*.62);box(g,2,-33+j,w,1,j%7<2?(lab?'#7fe6e6':cave?'#e59bff':'#e8674f'):cream);box(g,-3-round(w*.55),-29+j*.9,round(w*.55),1,'#f3d9a8')}
          box(g,14,-11,3,5,spark);g.restore();feather(g,x+15*dir,y-9,18,16,'#ffb44f',show*(.25+.35*night));
          for(let j=1;j<5;j++){g.globalAlpha=show*.5*(1-j/5);box(g,x-dir*(16+j*9),y+3+j,7,1,'#dbffff')}g.globalAlpha=1;
        }
      });
    }
    if(rain>.01)for(const [a,b] of [[max(y0,-north),0],[H,min(y1,H+south)]])if(b>a&&!cave)for(let i=0;i<6;i++)rainLines(g,t+i*.42,i*280,a,280,b-a,30,rain*show*.5,.18*wind(i*280,t));
    g.restore();
  }
  function animate(g,v,t,scene,region){
    const sky=scene?.sky;
    if(!sky)return;
    const night=sky.weight('night',t),rain=sky.weight('rain',t);
    const a=HubWorld.anchors;
    const cover=a.cover||((x,y)=>y<295||y>790?'ground':'floor');
    const [x0,y0]=v.toWorld(0,0),[x1,y1]=v.toWorld(v.w,v.h);
    const x=max(0,x0),y=max(0,y0),w=min(1536,x1)-x,h=min(1152,y1)-y;
    if((v.reach||0)>.05&&sky.ready)beyond(g,v,t,sky,region);
    g.save();g.beginPath();g.rect(0,0,1536,1152);g.clip();
    ripple(g,t,v,a,rain,night);falls(g,v,t,a);
    const seen=(u,b,r,d)=>u<x+w&&u+r>x&&b<y+h&&b+d>y,day=sky.weight('day',t),dawn=sky.weight('dawn',t);
    const sun=region==='cave'?0:max(0,1-min(1,rain+night)-dawn*.45),plants=sky.foliage(t);
    // From far away a crown moves by less than a pixel, so the painted map is enough.
    if(plants&&v.scale>.72){
      GuildGrove.grass(g,t,plants,wind,box,seen);
      GuildGrove.canopy(g,v,t,plants,wind,seen);
      if(sun>.05)GuildGrove.dapple(g,v,t,plants,wind,box,seen,sun,region);
      GuildGrove.beams(g,v,t,plants,seen,sun,region==='cave'?0:night,region);
    }
    gate(g,t,v,a,rain,night,region);
    for(const [u,b,r,d] of a.mist||[]){
      if(b+d<y||b>y+h||u>x+w||u+r<x)continue;
      for(let j=0;j<4;j++){
        const s=u+r*(.15+j*.22)+sin(.24*t+j)*25+clip((v.x-u)/600)*7;
        feather(g,s,b+d*.44,r*.38,d*.6,'#b9dbff',.11+.1*rain);
      }
    }
    if(rain>.01){
      const hide=(u,b)=>{const k=cover(u,b);return k==='floor'||k==='roof'};
      // Use world-aligned cells to keep raindrops in place while panning.
      for(let i=floor(x/280);i<=floor((x+w)/280);i++)for(let j=floor(y/210);j<=floor((y+h)/210);j++){
        if(j===2&&i>0&&i<5)continue;
        rainLines(g,t+i*.42+j*.37,280*i,210*j,280,210,v.zoom>.6?42:17,rain*.57,.18*wind(i*280,t),hide);
      }
      for(const [u,b,r,h] of a.windows||[])if(v.covers({x:u,y:b})){
        g.save();g.beginPath();g.rect(u,b,r,h);g.clip();rainLines(g,t,u,b,r,h,19,rain*.44,.11);g.restore();
      }
    }
    if(night>.1)for(let j=0;j<20;j++){
      const u=(j*341+sin(t*.5+j)*6+24)%1536,b=(j%2?957:300)-(t*7.5+j*91)%260;
      if(!v.covers({x:u,y:b})||cover(u,b)==='floor'||cover(u,b)==='roof')continue;
      g.save();g.globalAlpha=night;g.translate(u,b);g.scale(.42+j%3*.16,.42+j%3*.16);
      lantern(g,0,0,region,true);g.restore();feather(g,u,b,16,15,'#ff9b42',night*.4);
    }
    breeze(g,v,t,region,night,a);
    let glows=0;
    for(const [u,b,r,c,kind] of a.lamps||[]){
      if(!v.covers({x:u,y:b}))continue;
      const wave=sin(t*3+u)*.06+.026*sin(t*7+u);
      const size=min(43,max(13,(r||27)*.84));
      if(glows++<12)feather(g,u,b,size,size,kind==='screen'?'#55faff':kind==='crystal'?'#d39aff':'#ff992d',.125+.04*night+wave*.6);
      if(kind==='flame'||kind==='candle'){
        const k=kind==='flame'?4:1,dx=wind(u,t);
        for(let j=0;j<k;j++){
          const dy=abs(sin(t*5+j*3.4+u)),ax=u+(j-(k-1)*.5)*4;
          box(g,ax+dx,b-2-k*dy,2,k+2,brass);box(g,ax,b-k*dy,1,k+1,cream);
        }
      }
    }
    for(const [u,b,s] of a.smoke||[])if(v.covers({x:u,y:b})){
      for(let j=0;j<5;j++){
        const p=(t*.32+j*.2)%1,ax=u+sin(t+p*6+u)*3+wind(u,t-p*2)*p*13;
        feather(g,ax,b-p*24*s,3+p*8*s,4+7*s,'#fff3ce',.33*(1-p));
      }
    }
    if(plants&&v.scale>.72)GuildGrove.leaves(g,v,t,plants,wind,box,seen,a,ring);
    const dark=max(night,(1-rain)*(region==='cave'?.8:.45*(1-.9*day)));
    GuildGrove.fireflies(g,t,a,box,seen,feather,dark*(1-rain),region);
    GuildGrove.essence(g,t,a,box,seen,dark);
    // Panes and lamps breathe a little warmth into the room.
    if(region!=='lab')for(const [u,b,r,d] of a.windows||[])if(seen(u-20,b,r+40,d+50))
      feather(g,u+r/2,b+d*.8,r*1.25,d*1.2,'#ffb65c',.12+.07*night+.02*sin(t*.9+u));
    let count=0;
    for(const [u,b,k] of a.perch||[]){
      if(!v.covers({x:u,y:b})||++count>3)continue;
      if(k==='moth'){
        const dx=u+sin(t*1.9+u)*11,dy=b+cos(t*3.8)*5;
        for(const dir of [-1,1])box(g,dx+dir*3*sin(t*17),dy,2,3,cream);
        continue;
      }
      const owl=k==='owl',p=(t+u*.29)%21;
      if((owl&&night<.35)||(!owl&&night>.6)||p>17)continue;
      const flight=p<2||p>15;
      const side=p<2?-1:1,d=max(0,abs(p-8.5)-6.5)/2;
      const yy=flight?-d*72-7*sin(p*4):p<4?-5*abs(sin(p*Math.PI*2)):0;
      g.save();g.translate(u+side*d*98,b+yy);
      if(!flight&&p>10)g.scale(-1,1);
      box(g,-3,-2,6,2,brass);box(g,-6,-9,12,8,outline);
      box(g,-5,-8,10,6,owl?'#ad714f':'#5baab7');box(g,-3,-6,7,4,cream);
      box(g,-9,-6,4,3,outline);box(g,-6,-7,6,4,'#344069');
      if(flight)box(g,-6,-10+sin(t*26)*6,7,8,'#697eba');
      if(owl){box(g,-7,-15,14,9,outline);box(g,-7,-17,3,3,outline);box(g,4,-17,3,3,outline);
        for(const a of [-4,1])box(g,a,-12,3,sin(t*2)>.9?1:3,spark);
        box(g,-1,-9,2,2,brass);
      }else{box(g,0,-13,7,8,outline);box(g,1,-12,5,5,'#6edbd5');box(g,4,-11,2,2,outline);box(g,6,-9,3,2,spark)}
      g.restore();
    }
    g.restore();
  }
  return {Sky,wind,names,animate,plan,CYCLE};
})();
