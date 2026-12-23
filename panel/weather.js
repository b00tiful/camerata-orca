// Atmosphere is local to the view. Only a lighting transition needs a second map.
globalThis.GuildWeather=(()=>{
  const {sin,cos,PI,abs,min,max,round,floor,sqrt}=Math, tau=2*PI;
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
  // The light of the hour on something small that moves outdoors. Lamps near it warm it up again.
  const hour={dusk:[1,.96,.93],rain:[.66,.74,.86],night:[.38,.44,.72],dawn:[.9,.88,.99],day:[1,1,1]},shades=new Map();
  // low darkens everything alike, for a map that is darker than its hour.
  function tint(sky,t,x,y,keep=0,low=1){
    if(!sky?.weight)return null;
    const c=[0,0,0];for(const k in hour){const w=sky.weight(k,t);if(w)for(let i=0;i<3;i++)c[i]+=w*hour[k][i]}
    const l=max(keep,(HubWorld.lightAt?.(x,y)||0)*.85),key=c.map((v,i)=>round(min(1,v+(1-v)*l*[1,.86,.62][i])*low*16));
    if(key.every(v=>v>=15))return null;
    const id=key.join();let known=shades.get(id);
    if(!known&&shades.size>240)shades.clear();
    if(!known)shades.set(id,known=Object.assign(new Map(),{by:key.map(v=>v/16)}));
    return known;
  }
  function dye(c,shade){
    if(!shade)return c;
    let v=shade.get(c);
    if(!v){v='#'+[1,3,5].map((k,i)=>round(parseInt(c.slice(k,k+2),16)*shade.by[i]).toString(16).padStart(2,'0')).join('')+c.slice(7);shade.set(c,v)}
    return v;
  }
  // Distance offsets the phase: the same gust moves from tree to tree. Between two
  // gusts the air is nearly still for longer than the gust itself lasts.
  function wind(x,t){
    const p=t-.0042*x,swell=.5+.5*sin(p*.37);
    return .1+.13*sin(p*.43)+.09*sin(p*1.12+1.8)+.04*sin(p*2.43)+.82*swell**5;
  }
  // The window shows more than the map: above and below it, or to its sides.
  const HALF=HubWorld.width/2;
  const beyondMap=v=>!!v&&((v.reach||0)>0||v.w/v.scale>HubWorld.width+1);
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
      this.mood='dusk';this.mode='auto';this.start=0;this.span=2;this.from='dusk';this.shift=shift;this.land={};this.wanted=[];this.figures=null;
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
    finish(){this.settle();this.live=false;if(this.unfold!==undefined)this.unfold=-9;for(const l of Object.values(this.land))l.fresh=false}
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
      wipe(this.mask);wipe(this.haze);this.land={};this.haze=this.mask=this.stock=this.job=this.asked=null;this.unfold=undefined;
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
    phase(l,t){return l.old||l.fresh?ease(clip((t-l.start)/l.span)):1}
    // Strips that are ready take over. One that comes late fades in by itself.
    settleLand(t){
      const parts=this.stock?.mood===this.mood?this.stock.parts:null;if(!parts)return false;
      let news=false;
      for(const name of HubWorld.layers||[])if(parts[name]){
        const [,,w,h]=HubWorld.extent(name),l=this.land[name],late=t-this.start>1,fresh=!l&&this.live&&this.unfold!==undefined,now=pour(parts[name],w,h);
        delete parts[name];news=true;
        if(l)this.flatten(l,t);
        this.land[name]={now,old:l?.now||null,fresh,mood:this.mood,start:late||fresh?t:this.start,span:late||fresh?2:this.span};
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
      // What the window shows right now comes first.
      for(const left=new Set(this.wanted);left.size;){
        const rest=[...left],name=rest.find(n=>n!=='aside'&&this.seen(n))||rest.find(n=>this.seen(n))||rest[0];left.delete(name);
        if(this.land[name]?.mood===stock.mood)continue;
        const [,,w,h]=HubWorld.extent(name),px=new Uint32Array(w*h);
        yield* HubWorld.bake(name,stock.mood,px);stock.parts[name]=px;yield;
      }
    }
    // The strips that this window can ever show. A strip that the shape of the window rules out is let go.
    ask(v){
      if(v)this.view=v;
      if(!v||v.w===this.asked?.[0]&&v.h===this.asked[1]&&this.region===this.asked[2])return;
      this.asked=[v.w,v.h,this.region];this.wanted=HubWorld.need?.(v)||[];
      for(const n of Object.keys(this.land))if(!this.wanted.includes(n)){wipe(this.land[n].now);wipe(this.land[n].old);delete this.land[n]}
    }
    seen(name){return !!this.view&&beyondMap(this.view)&&this.tiles(name,this.view).length>0}
    // The window can open. The woods beside the map take longest and fade in by themselves.
    get whole(){return this.wanted.length>0&&this.wanted.every(n=>this.land[n]||n==='aside'||!this.seen(n))}
    get ready(){return this.wanted.length>0&&this.wanted.every(n=>this.land[n]?.mood===this.mood)}
    order(mood){
      if(this.stock?.mood===mood&&this.stock.region===this.region&&(this.job||mood!==this.mood||this.ready))return;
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
      this.live=true;this.ask(v);
      const far=beyondMap(v),news={label:false,thumb:false};let paint=false;
      if(this.mode==='auto'&&!this.old){
        const now=plan(this.clock(t));
        if(now.mood!==this.mood){this.turn(map,now.mood,t,max(2,now.span-now.since));news.label=news.thumb=paint=true;this.shown=t}
        else if(this.ready&&now.left<45)this.order(now.next);
      }
      if(!this.ready&&!this.job)this.order(this.mood);
      if(this.job&&this.work(far&&!this.ready?this.whole&&!this.seen('aside')?16:30:4,t)&&far)paint=true;
      if(this.old){
        const p=this.mix(t),pause=this.span>4?.5:0;
        if(p>=1){this.settle();news.thumb=paint=true}
        else if(!(t-this.shown<pause)){this.shown=t;paint=true}
        if(!(t-this.thumbed<(pause?12:.25))){this.thumbed=t;news.thumb=true}
      }
      if(far){
        if(this.unfold!==undefined&&t-this.unfold<1.8||Object.values(this.land).some(l=>l.old||l.fresh&&t-l.start<l.span+.1))paint=true;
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
      this.ask(v);const p=this.mix(t),far=beyondMap(v)&&!!HubWorld.layers;
      if(p>=1&&this.old)this.settle();
      if(far&&!this.live&&!this.ready){this.order(this.mood);this.work(Infinity,t)}
      if(!far){this.unfold=undefined;if(this.deep){wipe(this.deep);this.deep=null}}else if(this.unfold===undefined&&this.whole)this.unfold=this.live?t:-9;
      g.save();
      g.imageSmoothingEnabled=v.scale<1;
      g.clearRect(0,0,v.w,v.h);
      const rect=[v.tx,v.ty,map.width*v.scale,map.height*v.scale];
      if(this.old){g.drawImage(this.old,...rect);g.globalAlpha=p}
      g.drawImage(map,...rect);g.globalAlpha=1;
      if(far)this.around(g,map,v,t);
      // Delicate burn at the corners, never over actors or the interface.
      if(v.zoom>.6){
        g.scale(v.w,v.h);
        const shade=g.createRadialGradient(.5,.46,.28,.5,.46,.76);
        shade.addColorStop(0,'#17112b00');shade.addColorStop(.6,'#160e280f');shade.addColorStop(1,'#170c364c');
        g.fillStyle=shade;g.fillRect(0,0,1,1);
      }
      g.restore();
    }
    // How far a strip lags behind or runs ahead of the map in this view.
    drift(name,v){
      const [,,,,k]=HubWorld.extent(name);
      return [k===.26?0:round(k*(v.x-HubWorld.width/2)),round(k*(v.y-(k>0?v.top:v.low)))];
    }
    // Every repeat of a strip that the window shows, as [x, y] of its corner in the world. The sky goes
    // on upwards and the open lake downwards, each row pushed aside so that nothing stands in columns.
    // The map keeps its own place in the row of woods beside it.
    tiles(name,v){
      const [x,y,w,h,,step]=HubWorld.extent(name),[dx,dy]=this.drift(name,v),s=v.scale,out=[],up=name==='vault'?-h:name==='deep'?h:0;
      for(let row=0;row<40;row++){
        const Y=y+dy+row*up,top=v.ty+Y*s;if(up<0?top+h*s<=0:top>=v.h)break;
        if(top<v.h&&top+h*s>0){
          const X=x+dx+(up?row*577%step:0);
          if(!step)out.push([X,Y]);
          else for(let n=floor((-v.tx/s-X-w)/step)+1;v.tx+(X+n*step)*s<v.w;n++)if(name!=='aside'||n!==-1)out.push([X+n*step,Y]);
        }
        if(!up)break;
      }
      return out;
    }
    // Neighbours share a whole device pixel at their border, so no hairline shows between them.
    lay(g,name,v,t,alpha=1){
      const l=this.land[name];if(!l)return;
      const [,,w,h]=HubWorld.extent(name),s=v.scale,d=this.dpr||1,at=q=>round(q*d)/d,p=this.phase(l,t);
      for(const [x,y] of this.tiles(name,v)){
        const a=at(v.tx+x*s),b=at(v.ty+y*s),r=at(v.tx+(x+w)*s)-a,c=at(v.ty+(y+h)*s)-b;
        g.globalAlpha=alpha;
        if(l.old){g.drawImage(l.old,a,b,r,c);g.globalAlpha=alpha*p}else if(l.fresh)g.globalAlpha=alpha*p;
        g.drawImage(l.now,a,b,r,c);
      }
      g.globalAlpha=1;
    }
    // How much of the land shows: the view opens to it, and it unfolds once it is painted.
    reveal(v,t){return [ease(clip((t-(this.unfold??t))/1.1)),max(clip((v.reach||0)*5),clip((v.w/v.scale-HubWorld.width)/24))]}
    // Where a piece of the tower city hangs just now, in whole pixels of the map.
    float([,,,,,,rise,swing,from,aside,turn],t){return [round(aside*cos(t*2*PI/turn+from)),round(rise*sin(t*2*PI/swing+from))]}
    // The pieces of the city that hang in the air. Beside the map they belong to the painted land,
    // which is drawn anew only now and then; the city behind the map itself moves in every frame.
    hover(g,v,t,near){
      const l=this.land.aloft,o=HubWorld.strip('aloft')?.own;if(!l||!o||!this.land.near)return;
      const [X,Y]=HubWorld.extent('near'),p=this.phase(l,t),[open,far]=near?this.reveal(v,t):[1,1],show=open*far;if(show<=0)return;
      for(const [x,y] of this.tiles('near',v)){
        if(abs(x-X)<HubWorld.width!==near)continue;
        g.save();g.translate(x-X,y-Y);g.imageSmoothingEnabled=v.scale<1;
        const each=(sheet,alpha)=>{g.globalAlpha=alpha;for(const q of o.aloft){const [a,b,w,h,i,j]=q,[dx,dy]=this.float(q,t);g.drawImage(sheet,a,b,w,h,i+dx,j+dy,w,h)}};
        if(l.old)each(l.old,show);each(l.now,l.old||l.fresh?show*p:show);
        if(near){
          // The thread of water keeps to its island and thins out to mist on the way down.
          const [a,b,end]=o.thread,[dx,dy]=this.float(o.aloft[0],t),flow=floor(t*18),dim=1-.3*this.weight('night',t);
          for(let j=b+dy;j<end;j++){
            const k=j-b-dy,q=((k-flow)%7+7)%7;if(k>=28&&(k-flow)&1)continue;
            g.globalAlpha=show*dim*(k<28?.92:.8-(k-28)*.02);box(g,a+dx,j,k<15?2:1,1,q===0?'#f2ffff':'#a9dbe8');
            if(k>24&&q===3)box(g,a+dx+(k&1?2:-1),j,1,1,'#a9dbe8');
          }
          // Sparks rise with the light that holds the crown.
          const [c,low,high]=o.gap;
          for(let i=0;i<9;i++){
            const f=(t*(.09+i%3*.025)+i*.37)%1,r=4+i*7%15+7*f;
            g.globalAlpha=show*sin(f*PI)*.9;box(g,c+sin(i*2.4+t*.5+f*3)*r,low-(low-high)*f,1,1,i%3?'#ffd978':'#fff6cf');
          }
        }
        g.restore();
      }
      g.globalAlpha=1;
    }
    // A place in the sky, given in pixels of the world, on the screen and back.
    spot(v,x,y){const [dx,dy]=this.drift('sky',v);return [v.tx+(x+dx)*v.scale,v.ty+(y+dy)*v.scale]}
    at(v,x,y){const [dx,dy]=this.drift('sky',v);return [(x-v.tx)/v.scale-dx,(y-v.ty)/v.scale-dy]}
    starlight(t){return min(1,this.weight('night',t)+.45*(this.weight('dusk',t)+this.weight('dawn',t))+.1*(this.weight('day',t)+this.weight('rain',t)))}
    // Whatever the window shows past the map: the sky and the peaks above, woods to both sides,
    // the lake below. The sky band of the map itself gives way to the deep sky as the view opens.
    around(g,map,v,t){
      const {width:W,height:H,beyond:{north,south},dome}=HubWorld,s=v.scale,[open,far]=this.reveal(v,t);
      const show=open*far,dpr=this.dpr=g.canvas?.width?g.canvas.width/v.w:1,left=v.tx,right=v.tx+W*s;
      g.save();
      if(open<1||!this.ready||Object.values(this.land).some(l=>l.fresh&&this.phase(l,t)<1)){
        // The haze leaves exactly as fast as the land comes, also where both are still faint.
        g.globalAlpha=open<1?far*(1-open)/(1-show):far;this.fog(g,map,v);g.globalAlpha=1;
      }
      const h=min(v.h,v.ty+dome*s);
      if(h>1&&this.land.sky){
        // Mountains stand behind the edge of the map, so the band is drawn once more on a sheet of its own.
        const deep=this.deep||=canvas(1,1),cw=round(v.w*dpr),ch=max(1,round(h*dpr));if(deep.width!==cw||deep.height<ch){deep.width=cw;deep.height=ch}
        const d=deep.getContext('2d');d.setTransform?.(dpr,0,0,dpr,0,0);d.clearRect(0,0,v.w,deep.height/dpr);d.imageSmoothingEnabled=s<1;
        this.lay(d,'vault',v,t);this.lay(d,'sky',v,t);
        if(this.figures){
          const [ox,oy]=this.spot(v,0,0);d.save();d.translate(ox,oy);d.scale(s,s);
          this.figures(d,{x:-ox/s,y:-oy/s,w:v.w/s,h:max(0,oy/s)},t,this.starlight(t));d.restore();
        }
        this.orbs(d,v,t);for(const n of ['far','near','roof'])this.lay(d,n,v,t);
        d.save();d.translate(v.tx,v.ty);d.scale(s,s);this.hover(d,v,t,false);d.restore();
        // Cut out what the map covers, all but its open sky.
        d.globalCompositeOperation='destination-out';
        this.mask||=pour(this.solid(),W,dome);
        d.drawImage(this.mask,v.tx,v.ty,W*s,dome*s);
        d.globalCompositeOperation='source-over';
        this.lay(d,'brow',v,t);
        g.globalAlpha=show;g.drawImage(deep,0,0,cw,ch,0,0,cw/dpr,ch/dpr);g.globalAlpha=1;
      }
      const edge=v.ty+(H-72)*s;
      if(edge<v.h&&this.land.low){
        g.save();g.beginPath();g.rect(0,edge,v.w,v.h-edge);g.clip();
        this.lay(g,'deep',v,t,show);this.lay(g,'low',v,t,show);g.restore();
      }
      this.lay(g,'aside',v,t,show);
      if(edge<v.h)this.lay(g,'reef',v,t,show);
      // The settlement stays the brightest place: the land grows a little darker with the distance.
      const dusk=(x,y,X,Y,a,b,w,q)=>{if(w<2||q<2)return;const f=g.createLinearGradient(x,y,X,Y);const c=this.region==='vesper'?'#07080b':'#120c26';f.addColorStop(0,c+'00');f.addColorStop(1,c+'62');g.fillStyle=f;g.fillRect(a,b,w,q)};
      dusk(left,0,left-1100*s,0,0,0,left,v.h);dusk(right,0,right+1100*s,0,right,0,v.w-right,v.h);
      const low=v.ty+(H+south)*s,top=v.ty-north*s;dusk(0,low,0,low+1100*s,0,low,v.w,v.h-low);dusk(0,top,0,top-1100*s,0,0,v.w,top);
      g.restore();
    }
    // Until the land is painted, a haze in the colours of the map's own edges lies there instead of a void.
    fog(g,map,v){
      const n=4,m=5,W=map.width*v.scale,H=map.height*v.scale,key=this.region+this.mood;
      if(this.haze?.key!==key){
        wipe(this.haze);const c=this.haze=canvas(n,m),k=c.getContext('2d');c.key=key;
        k.imageSmoothingEnabled=true;const tiny=canvas(1,1),q=tiny.getContext('2d');q.imageSmoothingEnabled=true;
        for(let w=map.width>>1,from=map;w>=n;w>>=2){const o=canvas(w,max(m,round(w*.75)));o.getContext('2d').drawImage(from,0,0,o.width,o.height);if(from!==map)wipe(from);from=o;if(w>>2<n){k.drawImage(o,0,0,n,m);q.drawImage(o,0,0,1,1);wipe(o)}}
        // One tone for the whole haze, with a trace of what stands at each edge.
        k.globalAlpha=.6;k.drawImage(tiny,0,0,n,m);k.globalAlpha=1;k.fillStyle=this.region==='vesper'?'#0c0d1159':'#17112b59';k.fillRect(0,0,n,m);
      }
      const x=[0,v.tx,v.tx+W,v.w],y=[0,v.ty,v.ty+H,v.h],smooth=g.imageSmoothingEnabled;g.imageSmoothingEnabled=true;
      for(let j=0;j<3;j++)for(let i=0;i<3;i++){
        const w=x[i+1]-x[i],h=y[j+1]-y[j];if(i===1&&j===1||w<=0||h<=0)continue;
        g.drawImage(this.haze,i===2?n-1:0,j===2?m-1:0,i===1?n:1,j===1?m:1,x[i],y[j],w,h);
      }
      g.imageSmoothingEnabled=smooth;
    }
    solid(){const c=HubWorld.crest(),to=new Uint32Array(c.length);for(let i=0;i<c.length;i++)if(!c[i])to[i]=0xff000000;return to}
    // The sun and the moon go round once in a cycle and set behind the peaks.
    orbs(g,v,t){
      if(this.region==='cave'||this.region==='vesper')return;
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
    // Steps of whole pixels, one box for every straight run.
    x=round(x);y=round(y);a=round(a);b=round(b);w=max(1,round(w));
    const n=max(1,abs(a-x),abs(b-y)),tall=abs(b-y)>abs(a-x),at=i=>[round(x+(a-x)*i/n),round(y+(b-y)*i/n)];
    for(let i=0,k;i<=n;i=k){
      const [u,v]=at(i);let e=[u,v];
      for(k=i+1;k<=n;k++){const q=at(k);if(tall?q[0]!==u:q[1]!==v)break;e=q}
      box(g,min(u,e[0]),min(v,e[1]),abs(e[0]-u)+(tall?w:1),abs(e[1]-v)+(tall?1:w),c);
    }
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
        const [stem,husk,seed,blade]=region==='vesper'?['#3f4644','#3d302a','#8f7f69','#59605c']:['#789648','#9b593b','#f7bd62','#acaf56'];
        line(g,x,y,tip,y-n,stem,1.4);box(g,tip-1,y-n-5,3,7,husk);box(g,tip,y-n-5,1,5,seed);
        line(g,x,y,x-5+dx,y-7,blade,1.4);
      }else if(k==='pennant'){
        for(let j=0;j<n;j++){
          const a=round(7*min(1,(n-j)/9)),u=x+(dx+2*sin(t*3+angle+j*.25))*j/n;
          box(g,u-a,y+j,a*2+1,1,region==='vesper'?'#250a0e':'#641936');box(g,u-a+1,y+j,max(1,a*2-2),1,region==='guild'?'#b63843':region==='vesper'?'#7a1a22':'#643498');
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
  function ripple(g,t,v,anchors,rain,night,sky){
    const river=anchors.riverAt||(()=>[977,1067]);
    if(v.covers({x:v.x,y:1020})){
      // Piers, bridges and boats stand above the water: no ring or glitter crosses them.
      g.save();
      if(anchors.openWater){g.beginPath();anchors.openWater(g);g.clip('evenodd')}
      // Surface currents move fastest in the centre. Follow both banks and
      // break the streaks into little crests, leaving the sea untouched.
      for(let i=0;i<165;i++){
        const lane=.09+.82*((i*47)%163)/163,speed=9+15*sin(lane*3.14159);
        const x=(i*193+t*speed+13*sin(i))%1536,[lo,hi]=river(x);
        const y=lo+(hi-lo)*lane+1.6*sin(t*2+i);
        if(!v.covers({x,y})||abs(x-768)<54||abs(x-174)<54||abs(x-1362)<54)continue;
        const pulse=sin(t*1.7+i*3.73);
        if(pulse<-.6)continue;
        const w=round(7+5*pulse),c=night>.5?'#a1d6fe72':'#b3ffef85';
        box(g,x-w,y+1,w+3,1,'#07325d55');
        box(g,x-w,y,w,1,c);box(g,x,y-1,3,1,c);
        if(pulse>.3)box(g,x-5,y+3,4,1,'#defaff78');
      }
      for(const [x,y,id] of anchors.sites.float||[]){
        if(!v.covers({x,y}))continue;
        const color=['#ffb64f','#fa91db','#6aebff'][id],low=river(x)[1];
        for(let i=0;i<6;i++){
          const u=(t*.74+x*.03+i/6)%1,b=y+4+u*18;
          if(b>=low-1)continue;
          const w=round(10-7*u+sin(t*4+i)*2),dx=sin(t*3+x+i*2)*2+u*3;
          box(g,x+dx-w/2,b,w,1,color+(u<.32?'ca':u<.65?'80':'46'));
        }
      }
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
        globalThis.GuildFauna?.leap(g,x+61*u,y-130*u*(1-u),Math.atan(2.1*(u*2-1)),t,sky);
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
      const n=4+(i%5>>1),u=round(a),v=round(b);
      g.rect(u,v,1,n);g.rect(u+round(drift*8),v+n,1,n-1);
    }
    g.fillStyle='#a4dfff';g.fill();g.globalAlpha=1;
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
      const leaf=region==='cave'?['#8a5cc4','#c28aed']:region==='lab'?['#2f9c9c','#79ffcd']:s>0?['#d98a26','#ffc94a']:['#a83a2c','#ef7a3c'];
      box(g,ax,ay,3,2,leaf[0]);box(g,ax+(i&1),ay-1,2,2,leaf[1]);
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
  // Open water between the shore and the islands: x and the y of a boat below the map.
  const lane=[[-768,212],[-590,222],[-420,232],[-190,242],[84,226],[330,202],[450,206],[566,224],[870,242],[1010,240],[1180,202],[1330,188],[1480,198],[1560,216],[1840,224],[2150,240],[2304,212]];
  function fairway(x){const i=max(1,lane.findIndex(p=>p[0]>=x)),[a,b]=lane[i-1],[c,d]=lane[i],k=ease(clip((x-a)/(c-a)));return b+(d-b)*k}
  let sheet;
  // A boat on the lake. It is painted on a sheet of its own, from which the islands in front take their share,
  // so a sail passes behind the crowns and never over them.
  const passing=[0,1400,2,1];
  function sail(g,sky,x,y,t,region,show,isles,i){
    if(!globalThis.GuildFleet)return;
    const c=sheet||=canvas(192,112),b=c.getContext('2d'),X=round(x),Y=round(y);
    b.globalAlpha=1;b.globalCompositeOperation='source-over';b.clearRect(0,0,192,112);b.save();b.translate(96-X,80-Y);
    GuildFleet.draw(b,passing,t,sky,region,'reef',1,{x:X,y:Y,roll:sin(t*.83+i*2)+.4*sin(t*1.9+i),turn:-1,go:1});b.restore();
    const reef=sky.land.reef?.now,[ox,oy]=HubWorld.extent('reef');
    if(reef){
      b.globalAlpha=1;b.globalCompositeOperation='destination-out';
      for(const [u,w,r] of isles)if(w>Y&&abs(u-X)<r*1.25+96){
        const l=max(X-96,round(u-r*1.25)),e=min(X+96,round(u+r*1.25));if(e<=l)continue;
        b.drawImage(reef,l-ox,Y-80-oy,e-l,112,l-X+96,0,e-l,112);
      }
      b.globalCompositeOperation='source-over';
    }
    g.globalAlpha=show;g.drawImage(c,X-96,Y-80);g.globalAlpha=1;
  }
  // The automatic lighthouse. Two warm beams of a clockwork lamp, three coloured ones from the
  // crystal, or a narrow searchlight that leaves a fading trail. It wakes with the dark or the
  // rain. While somebody waits for an answer it turns faster and one of its beams is amber.
  function lighthouse(g,sky,x,y,v,t,waiting,show,night,rain,step=1){
    const L=sky.lighthouse||={turn:0,wait:0,at:t},dt=max(0,min(.3,t-L.at)),w=L.wait+=((waiting?1:0)-L.wait)*min(1,dt*1.2);
    L.at=t;L.turn=(L.turn+dt*([.42,.3,.52][v]+.4*w))%(2*PI);
    const q=L.turn,lz=y-(v===2?64:67),far=430,k=show*(.3+.34*night+.1*rain+.08*w);
    const tone=(c,m)=>w>.45?m:c,beams=v===1?[['#a9fff0','#7fe9ff'],['#f0c2ff','#c98bff'],['#ffd0ea','#ff9ccd']]:v===2?[['#e8ffff','#7fefff']]:[['#fff5cc','#ffe19a'],['#fff5cc','#ffe19a']];
    // A wedge on the plane of the water, seen from above like the rest of the world. Its edges
    // are steps of map pixels: one path of rows, filled once with light that fades outwards.
    // Far away a row is as high as a point of the screen.
    const X=round(x),Z=round(lz);
    const wedge=(a,spread,n,c,d,power)=>{
      const sink=62*(n/far)/.34,p=[[sin(a)*2,-cos(a)*2]];
      for(let i=0;i<=4;i++){const u=a-spread+i*spread/2;p.push([cos(u)*n,(sin(u)*n+sink)*.34])}
      p.push([-sin(a)*2,cos(a)*2]);const ys=p.map(q=>q[1]),top=floor(min(...ys)),low=max(top+1,round(max(...ys)));
      g.save();g.translate(X,Z);g.beginPath();
      for(let v=top;v<low;v+=step){
        let l=1e9,r=-1e9;
        for(let i=0;i<p.length;i++){
          const [A,B]=p[i],[C,D]=p[(i+1)%p.length],m=v+step/2;
          if(B<=m!==D<=m){const e=A+(C-A)*(m-B)/(D-B);l=min(l,e);r=max(r,e)}
        }
        if(r>l)g.rect(round(l),v,max(1,round(r)-round(l)),step);
      }
      g.scale(1,.34);const light=g.createRadialGradient(0,0,3,0,sink,n);
      if(light?.addColorStop){
        light.addColorStop(0,c);light.addColorStop(.25,d+'b4');light.addColorStop(.62,d+'5a');light.addColorStop(.97,d+'00');
        g.globalAlpha=min(1,power);g.fillStyle=light;g.fill();
      }
      g.restore();
    };
    const facing=beams.map((_,i)=>max(0,sin(q+i*2*PI/beams.length))),flare=max(...facing)**8;
    beams.forEach(([c,d],i)=>{
      const a=q+i*2*PI/beams.length,u=i||v===2?c:tone(c,'#ffd590'),z=i?d:tone(d,'#ff9f3a');
      if(v===2)for(let j=1;j<7;j++)wedge(a-j*.12,.06,far*.92,z,z,k*.75*(1-j/7));
      wedge(a,v===2?.075:v===1?.12:.17,far,u,v===2?d:z,k*(v===2?1.25:1));
      wedge(a,v===2?.016:.05,far*.8,u,u,k*.8);
      // Where the beam meets the water it leaves a pool of glitter.
      const px=x+cos(a)*far*.66,py=lz+sin(a)*far*.66*.34+41;feather(g,px,py,58,15,z,k*.55);
      for(let j=0;j<9;j++){const s=sin(t*5+j*2.1+i);if(s<.1)continue;g.globalAlpha=min(1,k*s*1.3);box(g,round(px+(j*37%96)-48),round(py+(j*17%22)-11),3+j%4,1,u)}
    });
    // The lamp itself, and the works that turn it.
    g.globalAlpha=show;
    const hot=['#ffe39a','#a9fff0','#a6f6ff'][v];
    if(v===1){
      const float=round(sin(t*1.3)*2.4);
      for(let j=-13;j<=13;j++){const b=9*(1-abs(j)/14),e=round(cos(q*1.5)*b*.7);box(g,X-round(b)-1,Z+j+float,2*round(b)+3,1,outline);if(b>=1){box(g,X-round(b),Z+j+float,2*round(b)+1,1,j<0?'#8ff5ea':'#5fc7de');box(g,X+min(0,e),Z+j+float,abs(e)+1,1,j<0?'#f3fffb':'#b7f6f0')}}
      for(let j=0;j<4;j++){const a=t*.9+j*PI/2,u=X+round(cos(a)*17),z=Z+round(sin(a)*5)+float;if(sin(a)<0&&abs(u-X)<9)continue;box(g,u-1,z-3,3,6,outline);box(g,u,z-2,1,4,j%2?'#e6a8ff':'#a9fff0')}
    }else if(v===2){
      const e=cos(q),b=round(3+7*abs(sin(q)));
      box(g,X-9,Z-7,19,14,outline);box(g,X-8,Z-6,17,12,'#dbe9ee');box(g,X-8,Z+2,17,4,'#8fa9bb');box(g,X-8,Z-6,17,2,'#ffffff');
      const u=X+round(e*7);if(sin(q)>-.35){box(g,u-(b>>1)-1,Z-5,b+2,10,outline);box(g,u-(b>>1),Z-4,b,8,hot);box(g,u-(b>>2),Z-3,max(1,b>>1),5,'#ffffff')}
      box(g,X,Z-17,1,10,'#6d87a3');box(g,X-1,Z-19,3,3,t%1.2<.5?'#ff7d6d':'#7c3b45');
      for(let j=0;j<6;j++){const on=(floor(t*6)-j)%6===0;box(g,X-1,y-8-j*7,3,2,on?'#f2ffff':'#3f8fa8')}
    }else{
      box(g,X-9,Z-9,19,18,outline);box(g,X-8,Z-9,17,17,'#7a4b2c');box(g,X-7,Z-8,15,15,hot);
      const u=X+round(cos(q)*5),b=max(1,round(5*abs(sin(q))));box(g,u-b,Z-7,2*b+1,13,'#fff8dc');for(const a of [-8,-3,3,8])box(g,X+a,Z-9,1,18,outline);
      const gear=(gx,gy,r,a,c,d)=>{for(let j=0;j<8;j++)box(g,round(gx+cos(a+j*PI/4)*r)-1,round(gy+sin(a+j*PI/4)*r)-1,3,3,outline);for(let j=-r;j<=r;j++){const n=round(sqrt(r*r-j*j));box(g,gx-n,gy+j,2*n+1,1,abs(j)===r?outline:c)}
        for(let j=0;j<8;j++)box(g,round(gx+cos(a+j*PI/4)*r),round(gy+sin(a+j*PI/4)*r),1,1,d);for(let j=0;j<4;j++)box(g,round(gx+cos(a+j*PI/2)*r*.55),round(gy+sin(a+j*PI/2)*r*.55),1,1,outline);box(g,gx-1,gy-1,3,3,'#5b3227');box(g,gx,gy,1,1,'#fff3b8')};
      gear(X-4,round(y-27),7,q*2,'#d99a3a','#ffe08a');gear(X+6,round(y-37),5,-q*2.8+.3,'#b56a3d','#f7b67a');
      const drop=round((q/(2*PI))*18);box(g,X+9,round(y-34),1,6+drop,'#6d718c');box(g,X+7,round(y-28)+drop,5,6,outline);box(g,X+8,round(y-27)+drop,3,4,'#c9853a');
      for(let j=0;j<3;j++){const a=t*(1.2+2*abs(wind(x,t)))+j*2.09;box(g,X+round(cos(a)*6)-1,Z-28,3,2,sin(a)>0?'#ffd9a0':'#a84f3a')}
    }
    feather(g,x,lz,(30+34*flare)*(1+.1*w*sin(t*6)),(28+26*flare)*(1+.1*w*sin(t*6)),hot,show*(.34+.24*night+.12*rain+.3*flare));
    if(flare>.3)for(const [n,a] of [[17,.35],[9,.8]]){g.globalAlpha=show*flare*a*(.4+.6*night);box(g,X-n,Z,2*n+1,1,'#fffdf0');box(g,X,Z-round(n*.7),1,2*round(n*.7)+1,'#fffdf0')}
    for(let j=0;j<6;j++){g.globalAlpha=show*(.14+.22*night+.12*w)*(1-j/7);box(g,X-7+j+round(sin(t*1.6+j)*2),round(y)+52+j*5,13-j*2,1,hot)}
    g.globalAlpha=1;
  }
  // Life beyond the map: only a few slow things, drawn when the view is wide enough to see them.
  function beyond(g,v,t,sky,region,scene){
    const {width:W,height:H,beyond:{north,south}}=HubWorld,night=sky.weight('night',t),rain=sky.weight('rain',t),light=1-min(1,night+rain),wide=v.w/v.scale>W+1;
    const [x0,y0]=v.toWorld(0,0),[x1,y1]=v.toWorld(v.w,v.h),cave=region==='cave',lab=region==='lab',show=max(clip(v.reach*2-.4),wide?1:0)*clip((t-(sky.unfold??t)-.8)/1);
    if(show<=0)return;
    const L=min(0,x0),R=max(W,x1),span=R-L,every=(from,step,fn)=>{for(let n=floor((L-from)/step);from+n*step<R;n++)fn(from+n*step,n)};
    // A strip and all of its repeats, each in its own coordinates.
    const own=(name,fn)=>{
      const o=HubWorld.strip(name)?.own;if(!o||!sky.land[name])return;o.name=name;const [ox,oy]=HubWorld.extent(name);
      for(const [x,y] of sky.tiles(name,v)){g.save();g.translate(x-ox,y-oy);fn(o,v.tx+(x-ox)*v.scale);g.restore()}
    };
    const live=(o,left)=>{
      const seen=x=>{const u=left+x*v.scale;return u>-60&&u<v.w+60};
      for(const [x,y,s] of o.smoke)if(seen(x))for(let j=0;j<4;j++){const p=(t*.22+j*.25+x*.01)%1;feather(g,x+sin(t+p*6+x)*3+wind(x,t)*p*10,y-p*30*s,4+p*9*s,4+8*s,'#fff3ce',show*.34*(1-p))}
      const l=sky.land[o.name],here=show*(l?.fresh&&!l.old?sky.phase(l,t):1); // a boat waits for its water
      for(const site of o.sites?.boat||[])if(seen(site[0]))globalThis.GuildFleet?.draw(g,site,t,sky,region,o.name,here);
      for(const [x,y,r,c,kind] of o.lamps)if(seen(x))feather(g,x,y,r*.7,r*.7,kind==='screen'?'#55faff':kind==='crystal'?'#d39aff':'#ff992d',show*(.16+.14*night+.05*sin(t*2.3+x)));
    };
    const field=(x,y,w,h,fn)=>{if(w<=0||h<=0)return;g.save();g.beginPath();g.rect(x,y,w,h);g.clip();fn();g.restore()};
    field(L,y0,span,y1-y0,()=>{
    if(y0<60)field(L,y0,span,60-y0,()=>{
      own('near',live);
      if(cave){
        own('roof',live);if(y0<-north)own('vault',live);
        for(let i=0;i<9;i++){ // bats leave in loose groups
          const p=(t*.021+i*.013+floor(i/3)*.31)%1,x=W*(1.1-1.2*p)+sin(t*1.3+i*2)*26,y=-150-floor(i/3)*62+sin(t*.9+i)*24,w=3+abs(sin(t*9+i*1.7))*5;
          g.globalAlpha=show*.9;box(g,x-1,y,3,3,'#0a0716');box(g,x-w,y-abs(sin(t*9+i*1.7))*3,w,2,'#0a0716');box(g,x+2,y-abs(sin(t*9+i*1.7))*3,w,2,'#0a0716');
        }
        for(let i=0;i<14;i++){const p=(t*.35+i*.37)%3;if(p>1)continue;const x=(i*317+90)%W,y=-250+(i*53)%90+p*p*230;g.globalAlpha=show*(1-p*.6);box(g,x,y,1,3,'#9ef3e8')}
      }else{
        const n=min(9,round(4*span/W));
        for(let i=0;i<n;i++){ // low clouds pass in front of the peaks
          const n=70+i%4*18,x=L+((t*(3.2+i%4*.9)+i*470)%(span+300))-150,y=-210+i%4*46+sin(i*5)*20,c=region==='vesper'?'#8a8f98':night>.5?'#8d9fd8':rain>.5?'#aab6c6':sky.weight('day',t)>.5?'#ffffff':'#ffe0cf';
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
      g.globalAlpha=1;
    });
    if(wide){
      // The woods beside the map: smoke over the roofs, light in the windows, glitter on the river.
      for(const [a,w] of [[L,-L],[W,R-W]])field(a,0,w,H+south,()=>{
        own('aside',live);
        if(y1>970&&y0<1080)every(a+17,34,(x,n)=>{
          const y=990+(n*n*13+n*29)%68,p=(n*.271+t*.46+90)%1;if(x>a+w)return;
          if(rain>.2&&n%2)ring(g,x,y,p,11);else if(p>.5){g.globalAlpha=show*.8;box(g,x,y,round(sin((p-.5)*6.28)*9)+1,1,night>.5?'#ffd687a6':'#b7f1ef90')}
        });
      });
    }
    if(y1>H){
      field(0,H,W,south,()=>own('low',live));
      field(L,H+118,span,max(south+200,y1-H-118),()=>{
        const n=min(420,round(120*span/W*max(1,(y1-H-120)/(south-120)))),deep=max(south-120,y1-H-126);
        for(let i=0;i<n;i++){ // glitter and rain on the open lake
          const x=L+(i*197+31+sin(t+i)*3)%span,y=H+126+(i*61+floor(i/40)*23)%deep,p=(i*.271+t*.4)%1;
          if(rain>.2&&i%2)ring(g,x,y,p,12);
          else if(p>.5){g.globalAlpha=show*.7;box(g,x,y,round(sin((p-.5)*6.28)*13)+1,1,night>.5?'#a9c8ff':light>.5&&!cave&&!lab?'#fff0c4':'#c4f6f2')}
        }
        g.globalAlpha=1;
      });
      if(y1>H+south)own('deep',live);
      own('reef',(o,left)=>{
        for(let i=0;i<2;i++){ // two boats on the same way, half a lap apart
          const p=(t*.0034+i*.5+.18)%1,x=-HALF+2*W*p,u=left+x*v.scale;if(u<-60||u>v.w+60)continue;
          sail(g,sky,x,H+fairway(x)+sin(t*1.1+i*2)*1.4,t,region,show*min(1,p*30,(1-p)*30),o.sites.isle||[],i);
        }
        live(o,left);
        for(const [x,y,n] of o.sites.beacon||[]){
          const u=left+x*v.scale,far=440*v.scale;
          if(u>-far&&u<v.w+far)lighthouse(g,sky,x,y,n,t,scene?.waiting||0,show,night,rain,max(1,round(1.3/v.scale)));
        }
      });
    }
    if(rain>.01&&!cave){
      const cells=(a,b,c,d)=>{if(c>a&&d>b)field(a,b,c-a,d-b,()=>{for(let i=floor(a/280);i*280<c;i++)rainLines(g,t+(i&7)*.42,i*280,b,280,d-b,round(30*max(1,(d-b)/400)),rain*show*.5,.18*wind(i*280,t))})};
      cells(L,max(y0,-900),R,0);cells(L,H,R,min(y1,H+900));if(wide){cells(L,max(0,y0),0,min(H,y1));cells(W,max(0,y0),R,min(H,y1))}
    }
    // The banks over the map go on beyond each of its edges.
    if(region==='vesper')for(const [a,b,c,d] of [[L,y0,R,min(0,y1)],[L,max(H,y0),R,y1],...(wide?[[L,max(0,y0),0,min(H,y1)],[W,max(0,y0),R,min(H,y1)]]:[])])field(a,b,c-a,d-b,()=>mist(g,t,a,b,c,d,sky,show));
    });
  }
  // The fog of Vesper never lifts. Banks of it drift slowly one over another, in flat steps of two
  // map pixels, like everything that is painted here. People walk in front of it.
  const banks=[ // y, speed, density
    [-330,1.9,.75],[-210,-2.6,.85],[-96,3.1,1],[0,-3.8,1],[96,2.7,1],[176,-2.2,.62],[300,1.6,.4],[420,-2.1,.4],[560,2.3,.44],[660,-1.8,.5],
    [752,3.3,1],[836,-4.1,1],[930,4.6,1],[1010,-3.4,1],[1096,2.8,.95],[1190,-3.1,.9],[1290,3.6,.9],[1400,-2.4,.8],[1520,2.9,.75],[1650,-2.2,.7]];
  const tones={dusk:'#7f848d',rain:'#6d757e',night:'#434751',dawn:'#9a9b9e',day:'#a9adb1'},tiles=new Map(),TW=768,TH=96,FOG=[0,20,40,61,83,106,130,154];
  function bank(mood){
    let c=tiles.get(mood);if(c)return c;
    const n=parseInt(tones[mood].slice(1),16),rgb=(n&255)<<16|n&0xff00|n>>16,px=new Uint32Array(TW*TH);
    // Long streaks: the noise is four times as wide as it is high, and closes into a ring.
    const cell=(x,y,k,s)=>{const m=TW/k,X=floor(x/k),v=y/k*4,Y=floor(v),u=ease(x/k-X),w=ease(v-Y),q=(a,b)=>chance((a%m)*57+b*131+s);return (q(X,Y)*(1-u)+q(X+1,Y)*u)*(1-w)+(q(X,Y+1)*(1-u)+q(X+1,Y+1)*u)*w};
    for(let y=0;y<TH;y++){const fade=sin((y+.5)/TH*PI);for(let x=0;x<TW;x++){
      const d=cell(x,y,128,3)*.46+cell(x,y,64,7)*.3+cell(x,y,32,11)*.17+cell(x,y,16,5)*.07,k=round(clip((d-.24)*2)*fade*7.4+(chance((x>>2)*31+y*7)-.5)*.3);
      if(k>0)px[y*TW+x]=(FOG[min(7,k)]<<24|rgb)>>>0;
    }}
    tiles.set(mood,c=pour(px,TW,TH));return c;
  }
  function mist(g,t,x0,y0,x1,y1,sky,show){
    if(x1<=x0||y1<=y0)return;
    const soft=g.imageSmoothingEnabled;g.imageSmoothingEnabled=false;
    for(const [mood,w] of sky.from===sky.mood?[[sky.mood,1]]:[[sky.from,1-sky.mix(t)],[sky.mood,sky.mix(t)]]){
      if(w<.02)continue;const c=bank(mood),wide=TW*2,high=TH*2;
      for(const [y,speed,k] of banks){
        if(y>y1||y+high<y0)continue;
        const X=round(t*speed+y*3.7);g.globalAlpha=k*w*show;
        for(let i=floor((x0-X)/wide);X+i*wide<x1;i++)g.drawImage(c,X+i*wide,y,wide,high);
      }
    }
    g.globalAlpha=1;g.imageSmoothingEnabled=soft;
  }
  function animate(g,v,t,scene,region){
    const sky=scene?.sky;
    if(!sky)return;
    const night=sky.weight('night',t),rain=sky.weight('rain',t);
    const a=HubWorld.anchors;
    const cover=a.cover||((x,y)=>y<295||y>790?'ground':'floor');
    const [x0,y0]=v.toWorld(0,0),[x1,y1]=v.toWorld(v.w,v.h);
    const x=max(0,x0),y=max(0,y0),w=min(1536,x1)-x,h=min(1152,y1)-y;
    if((v.reach>.05||beyondMap(v))&&sky.unfold!==undefined){sky.hover(g,v,t,true);beyond(g,v,t,sky,region,scene)}
    g.save();g.beginPath();g.rect(0,0,1536,1152);g.clip();
    ripple(g,t,v,a,rain,night,sky);falls(g,v,t,a);
    const seen=(u,b,r,d)=>u<x+w&&u+r>x&&b<y+h&&b+d>y,day=sky.weight('day',t),dawn=sky.weight('dawn',t);
    const sun=region==='cave'||region==='vesper'?0:max(0,1-min(1,rain+night)-dawn*.45),plants=sky.foliage(t);
    // From far away a crown moves by less than a pixel, so the painted map is enough.
    if(plants&&v.scale>.72){
      GuildGrove.grass(g,t,plants,wind,box,seen);
      GuildGrove.canopy(g,v,t,plants,wind,seen);
      if(sun>.05)GuildGrove.dapple(g,v,t,plants,wind,box,seen,sun,region);
      GuildGrove.beams(g,v,t,plants,seen,sun,region==='cave'?0:night,region);
    }
    if(region!=='vesper')gate(g,t,v,a,rain,night,region);
    else{
      // Gaslight in the west and east streets. Bats bank over the roof lines.
      for(const x of [50,1164])for(let i=0;i<8;i++){
        const u=x+46*i;
        if(seen(u-20,250,40,48))feather(g,u,279,21,25,'#ff8844',.14+.05*sin(5*t+i*7));
      }
      if(seen(693,294,150,104))feather(g,768,342,69,49,'#f53b54',.15+.05*sin(t*1.6));
      for(let i=0;i<12;i++){
        const u=(i%2?1076:8)+((t*34+floor(i/2)*36)%640)-95;
        const b=46+31*sin(t*.68+i)+i%3*14;
        if(!seen(u-10,b-8,20,16)||u>468&&u<1068)continue;
        const f=sin(10*t+i)*5;
        box(g,u-1,b-1,3,4,'#100d20');
        for(const s of [-1,1])for(let j=1;j<=7;j++)box(g,u+s*j,b+round(f*j/7)-round(2*sin(j*.45)),1,j<=4?3:2,'#100d20');
      }
    }
    if(region==='vesper')mist(g,t,x,y,x+w,y+h,sky,1);
    else for(const [u,b,r,d] of a.mist||[]){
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
      if(kind==='candle'){
        const tip=round(sin(t*8+u)+wind(u,t)*.5);
        box(g,u+tip,b-3-abs(tip),1,2,brass);
        box(g,u-1,b-1,2,2,cream);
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
    (a.perch||[]).filter(([x,y])=>v.covers({x,y})).slice(0,3).forEach((at,i)=>globalThis.GuildFauna?.perch(g,v,t,at,i,night,region,sky));
    g.restore();
  }
  return {tint,dye,feather,Sky,wind,names,animate,plan,fairway,CYCLE};
})();
