// Atmosphere is local to the view. Only a lighting transition needs a second map.
globalThis.GuildWeather=(()=>{
  const {sin,cos,PI,abs,min,max,round,floor}=Math, tau=2*PI;
  const clip=x=>max(0,min(1,x));
  const ease=x=>x*x*(3-2*x);
  const names={dusk:'Золотой час',rain:'Дождь у камина',night:'Ночь фонарей'};
  const sequence=['dusk','rain','night'];
  // Distance offsets the phase: the same gust moves from tree to tree. Between two
  // gusts the air is nearly still for longer than the gust itself lasts.
  function wind(x,t){
    const p=t-.0042*x,swell=.5+.5*sin(p*.37);
    return .1+.13*sin(p*.43)+.09*sin(p*1.12+1.8)+.04*sin(p*2.43)+.82*swell**5;
  }
  class Sky{
    constructor(){this.mood='dusk';this.mode='auto';this.next=Infinity;this.start=0;this.from='dusk'}
    get fading(){return !!this.old}
    due(t){return this.mode==='auto'&&t>=this.next}
    mix(t){return this.old?ease(clip((t-this.start)/2)):1}
    weight(id,t){
      const p=this.mix(t);
      return (this.mood===id?p:0)+(this.from===id?1-p:0);
    }
    finish(){
      if(this.old){this.old.width=1;this.old.height=1;this.old=null}
      GuildGrove.drop(this.oldPlants);this.oldPlants=null;
      this.from=this.mood;
    }
    refresh(map,region,mode,t,smooth){
      if(!Object.hasOwn(names,mode))mode='auto';
      const update=this.region!==region;
      let mood=mode==='auto'?this.mood:mode;
      if(mode==='auto'&&this.due(t))mood=sequence[(sequence.indexOf(this.mood)+1)%3];
      if(mode!==this.mode||this.due(t)||!this.region)this.next=t+360;
      this.mode=mode;
      if(!update&&mood===this.mood)return false;
      if(update||!smooth)this.finish();
      else{
        const last=document.createElement('canvas');
        last.width=map.width;last.height=map.height;
        const g=last.getContext('2d');
        if(this.old){g.drawImage(this.old,0,0);g.globalAlpha=this.mix(t)}
        g.drawImage(map,0,0);
        this.finish();this.old=last;this.oldPlants=this.plants;this.plants=null;
      }
      GuildGrove.drop(this.plants);
      this.start=t;this.from=this.mood;this.mood=mood;this.region=region;
      const g=map.getContext('2d');
      if(update||!HubWorld.relight||HubWorld.relight(g,mood)===false)HubWorld.create(g,region,mood);
      this.plants=GuildGrove.plant();
      return true;
    }
    paint(g,map,v,t){
      const p=this.mix(t);
      if(p>=1)this.finish();
      g.save();
      g.imageSmoothingEnabled=v.scale<1;
      g.clearRect(0,0,v.w,v.h);
      const rect=[v.tx,v.ty,map.width*v.scale,map.height*v.scale];
      if(this.old){g.drawImage(this.old,...rect);g.globalAlpha=p}
      g.drawImage(map,...rect);g.globalAlpha=1;
      // Delicate burn at the corners, never over actors or the interface.
      if(v.zoom>.6){
        g.scale(v.w,v.h);
        const shade=g.createRadialGradient(.5,.46,.28,.5,.46,.76);
        shade.addColorStop(0,'#17112b00');shade.addColorStop(.6,'#160e280f');shade.addColorStop(1,'#170c364c');
        g.fillStyle=shade;g.fillRect(0,0,1,1);
      }
      g.restore();
    }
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
      }else if(k==='willow'){
        let prev=x;
        for(let j=0;j<n;j+=3){
          const a=x+sin(angle+j*.18)*1.6+dx*(j/n)**2;
          line(g,prev,y+j,a,y+j+3,'#394f48',1.4);
          box(g,a+((j%2)?-3:0),y+j,4,3,j%4?'#608248':'#9bb64e');prev=a;
        }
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
      const phase=(t+2)%16,x=1080,y=1019;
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
  function animate(g,v,t,scene,region){
    const sky=scene?.sky;
    if(!sky)return;
    const night=sky.weight('night',t),rain=sky.weight('rain',t);
    const a=HubWorld.anchors;
    const cover=a.cover||((x,y)=>y<295||y>790?'ground':'floor');
    const [x0,y0]=v.toWorld(0,0),[x1,y1]=v.toWorld(v.w,v.h);
    const x=max(0,x0),y=max(0,y0),w=min(1536,x1)-x,h=min(1152,y1)-y;
    g.save();g.beginPath();g.rect(0,0,1536,1152);g.clip();
    ripple(g,t,v,a,rain,night);falls(g,v,t,a);
    const seen=(u,b,r,d)=>u<x+w&&u+r>x&&b<y+h&&b+d>y,sun=region==='cave'?0:1-min(1,rain+night),plants=sky.plants;
    // From far away a crown moves by less than a pixel, so the painted map is enough.
    if(plants&&v.scale>.72){
      const p=sky.mix(t);
      GuildGrove.grass(g,t,plants,wind,box,seen);
      if(p<1&&sky.oldPlants)GuildGrove.canopy(g,v,t,sky.oldPlants,wind,seen);
      g.globalAlpha=p;GuildGrove.canopy(g,v,t,plants,wind,seen);g.globalAlpha=1;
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
    const dark=max(night,(1-rain)*(region==='cave'?.8:.45));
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
  return {Sky,wind,names,animate};
})();
