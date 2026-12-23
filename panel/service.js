// Two servers share the beverage dispenser. A third robot is the paper bin beside the command desk.
// Everything advances on the scene clock. There are no background timers.
globalThis.GuildService=(()=>{
  const {min,max,round,floor,hypot,sin,cos,abs}=Math;
  // The station stands at the wall under the picture, off every path. Nobody here is in a hurry.
  const dock=[1000,432],ports=[-36,0,36].map(x=>[dock[0]+x,dock[1]+16]);
  // The bin waits within a throw of the one who leads. It leaves this nook only to charge.
  const nook=[908,520];
  const pace=[52,52,44],asked=74;
  const dist=(a,b)=>hypot(a.x-b.x,a.y-b.y);
  const key=a=>a.id??'npc:'+a.kind;
  const inside=a=>a.x>=38&&a.x<1498&&a.y>=396&&a.y<748;
  function machine(index,mode,x,y){
    return {index,mode,x,y,path:[],seed:910+index,at:0,dir:1,
      charge:round(36+GuildPaths.dice(432,index)*60),loaded:false};
  }
  function state(bot,mode,t){
    bot.mode=mode;bot.at=t;bot.path=[];
  }
  function floorPlan(){
    // A separate walkable mask closes all three garden exits. Keep the
    // connecting corridors to the forge and the archive.
    const ground=HubWorld.anchors.ground;
    const {w,h,size}=ground,cost=ground.cost.slice();
    for(let i=0;i<cost.length;i++){
      const x=(i%w+.5)*size,y=(floor(i/w)+.5)*size;
      if(y>=748||y<396||abs(x-dock[0])<61&&y>=dock[1]-16&&y<dock[1]+7)cost[i]=0;
    }
    return {ground,w,h,size,cost,wheels:true};
  }
  function point(map,x,y){
    if(GuildPaths.free(x,y,map))return [x,y];
    for(let d=8;d<=88;d+=8)for(let j=0;j<12;j++){
      const u=round(x+cos(j*.524)*d),v=round(y+sin(j*.524)*d);
      if(GuildPaths.free(u,v,map))return [u,v];
    }
  }
  function go(f,b,mode,t,x,y){
    const p=point(f.map,x,y);if(!p)return false;
    const path=GuildPaths.route(b.x,b.y,...p,f.map);
    if(path.lost)return false;
    state(b,mode,t);b.path=path;b.goal=p;
    return true;
  }
  function move(b,dt,hurry){
    const x=b.x,y=b.y;
    GuildPaths.walk(b,dt,hurry?asked:pace[b.index]);
    const dx=b.x-x,dy=b.y-y;
    if(abs(dx)>.1)b.dir=Math.sign(dx);
    if(abs(dx)+abs(dy)>.1)b.back=dy<-.5*abs(dx);
    if(b.mode!=='charge'&&b.mode!=='sleep'){
      b.charge=max(0,b.charge-dt*.3-.012*hypot(dx,dy));
    }
  }
  class Fleet{
    constructor(){
      this.bots=[machine(0,'brew',...ports[0]),machine(1,'sleep',...ports[1]),machine(2,'wait',...nook)];
      this.active=this.bots[0];this.nextPaper=9;this.papers=[];this.round=0;this.last=new Map();
    }
    order(scene,t,actors,focus){
      const a=actors.find(p=>p.id===focus&&inside(p))||actors.find(p=>inside(p)&&!p.walking)||actors.find(inside);
      if(!a)return;
      this.request=key(a);
      scene.delivery={at:t,id:this.request,name:a.alias,auto:false};
      if(this.active.loaded&&this.active.mode!=='home')state(this.active,'choose',t);
    }
    reset(){
      this.map=floorPlan();
      for(const b of this.bots){
        const [x,y]=point(this.map,b.x,b.y)||ports[b.index];
        b.x=x;b.y=y;b.path=[];
        if(b.mode==='deliver')b.mode='choose';
        if(b.mode==='home')go(this,b,'home',b.at,...ports[b.index]);
      }
    }
    step(scene,actors,t,dt){
      if(!HubWorld.anchors.ground)return;
      if(this.map?.ground!==HubWorld.anchors.ground)this.reset();
      if(dt<=0)return;
      const guests=[...actors,...scene.folk?.people||[]].filter(inside);
      if(this.request&&!guests.some(a=>key(a)===this.request)){
        this.request=null;scene.delivery=null;
      }
      if(scene.refreshment&&t-scene.refreshment.at>3.6)scene.refreshment=null;
      for(const b of this.bots){
        move(b,dt,b===this.active&&b.mode==='deliver'&&!!this.request);
        if(b.mode==='charge'){
          b.charge=min(100,b.charge+dt*1.3);
          if(b.charge===100)state(b,'sleep',t);
        }
        if(b.mode==='home'&&!b.path.length){
          b.back=true;b.loaded=false;
          state(b,b.index===2||b.charge<=24?'charge':'brew',t);
        }
      }
      if(['charge','sleep'].includes(this.active.mode)){
        const next=this.bots.slice(0,2).find(b=>b.mode==='sleep');
        if(next){this.active=next;state(next,'brew',t)}
      }
      scene.waiter=this.active;
      this.serve(scene,guests,t);
      this.collect(scene,t,dt);
    }
    serve(scene,guests,t){
      const b=this.active,age=t-b.at;
      if(['home','charge','sleep'].includes(b.mode))return;
      if(b.charge<22&&b.mode!=='offer'){
        go(this,b,'home',t,...ports[b.index]);return;
      }
      if(b.mode==='brew'){
        b.back=true;
        if(age<3.2)return;
        // A cup now and then: the server waits at the counter before the next round.
        b.retry=t+(b.rounds?7+12*GuildPaths.roll(b):0);b.rounds=1;
        b.loaded=true;b.coffee=!this.request&&GuildPaths.roll(b)<.5;
        state(b,'choose',t);
      }
      if(b.mode==='choose'){
        if(t<(b.retry||0)&&!this.request)return;
        const candidates=guests.filter(a=>!a.walking&&t-(this.last.get(key(a))??-100)>45);
        const score=a=>(this.last.get(key(a))??-30)+GuildPaths.dice(this.round,a.seed||0,75)*9;
        const a=this.request?guests.find(a=>key(a)===this.request):candidates.sort((a,c)=>score(a)-score(c))[0];
        b.retry=t+1;
        if(!a)return;
        b.target=key(a);this.round++;b.retry=0;
        if(this.request)b.coffee=false;
        b.follow=0;state(b,'deliver',t);
      }
      const a=guests.find(o=>key(o)===b.target);
      if(!a){state(b,'choose',t);return}
      if(b.mode==='deliver'){
        if(t>=b.follow&&(!b.path.length||hypot(b.tx-a.x,b.ty-a.y)>22)){
          b.tx=a.x;b.ty=a.y;b.follow=t+.65;
          const side=a.x>1460?-1:a.x<78?1:b.x<a.x?-1:1;
          const options=a.pinned&&!a.away?[[0,58]]:[[side*37,7],[-side*37,8],[0,36],[0,-40]];
          if(!options.some(([x,y])=>GuildPaths.free(a.x+x,a.y+y,this.map)&&go(this,b,'deliver',t,a.x+x,a.y+y))){
            this.last.set(key(a),t);state(b,'choose',t);return;
          }
        }
        if(b.path.length||a.walking||dist(b,a)>65)return;
        b.dir=a.x<b.x?-1:1;b.back=false;
        b.accept=!!this.request||GuildPaths.roll(b)>.28;
        b.gesture=floor(GuildPaths.roll(b)*3);
        this.last.set(key(a),t);
        if(this.last.size>100)this.last.delete(this.last.keys().next().value);
        state(b,'offer',t);
        scene.refreshment={id:key(a),at:t,accept:b.accept,gesture:b.gesture,coffee:b.coffee,from:b.x+b.dir*18,y:b.y-22};
        if(this.request){scene.delivery.arrived=t;this.request=null}
      }else if(b.mode==='offer'){
        if(age>.9&&b.accept)b.loaded=false;
        if(age>(b.accept?3.4:1.8)||a.walking){
          if(!this.request)scene.delivery=null;
          if(b.loaded){state(b,'choose',t);b.retry=t+4}
          else go(this,b,'home',t,...ports[b.index]);
        }
      }
    }
    // Paper flies straight into the open bin. It lands on the floor only while the bin is away to
    // charge, and is gathered as soon as it comes back.
    collect(scene,t,dt){
      const b=this.bots[2],lead=scene.lead,away=b.mode==='home'||b.mode==='charge';
      let coming=this.papers.find(p=>p.into);
      if(t>=this.nextPaper&&lead?.state==='working'&&!lead.away&&!coming&&(away||b.mode==='wait'&&b.charge>=17)){
        const n=++this.round,flight={at:t,fly:1.6+GuildPaths.dice(n,55)*.8,spin:n%2?1:-1};
        if(!away)this.papers.push(coming={...flight,x:b.x,y:b.y-33,into:true});
        else if(this.papers.length<24){
          const [x,y]=point(this.map,nook[0]+2+round(30*GuildPaths.dice(n,97)),nook[1]+4+round(16*GuildPaths.dice(n,67)))||nook;
          this.papers.push({...flight,x,y});
        }
        this.nextPaper=t+20+22*GuildPaths.dice(n,77);
      }
      const paper=this.papers[0],held=b.mode==='gather'&&paper?.pickup!=null;
      const open=coming||held||b.mode==='catch'&&t-b.at<.5;
      b.lid=min(1,max(0,(b.lid||0)+(open?dt*3:-dt*3.5)));
      if(coming){
        if(t<coming.at+coming.fly)return;
        this.papers.splice(this.papers.indexOf(coming),1);state(b,'catch',t);b.loaded=true;b.back=false;return;
      }
      if(away)return;
      if(b.mode==='catch'){if(t-b.at<1.4)return;b.loaded=false;state(b,'wait',t)}
      if(b.charge<17){go(this,b,'home',t,...ports[2]);return}
      if(paper){
        if(b.mode!=='gather')go(this,b,'gather',t,paper.x,paper.y);
        if(b.path.length||dist(b,paper)>=10)return;
        paper.pickup??=t;b.back=false;
        if(t<paper.pickup+.7)return;
        this.papers.shift();state(b,'catch',t);b.loaded=true;
      }else if(b.path.length)return;
      else if(hypot(b.x-nook[0],b.y-nook[1])>13)go(this,b,'return',t,...nook);
      else if(b.mode!=='wait'){state(b,'wait',t);b.back=false;b.dir=-1}
    }
  }
  const ink='#211a32',gold='#ffc661',cream='#fff2be',aqua='#86f5ed',rose='#ff7970';
  function mug(k,x,y,t,coffee){
    const {r,pill}=k;
    pill(x+2,y-7,5,5,cream);r(x+4,y-6,2,3,ink);
    pill(x-5,y-8,10,9,ink);pill(x-4,y-7,8,7,coffee?'#ce8050':'#65c8be');
    r(x-4,y-7,8,2,cream);r(x-3,y-7,6,1,coffee?'#682c30':'#d58e34');r(x-3,y-4,2,3,cream);
    for(let i=0;i<4;i++)r(x+round(2*sin(t*1.7-i)),y-10-i*2,2,2,'#ffffda9a');
  }
  function station(k,f,t,region){
    const {r,pill,circle,line}=k,run=f.active.mode==='brew';
    const [shadow,body,edge]=region==='lab'?['#314767','#6888a3','#baefff']:
      region==='cave'?['#452e64','#785492','#dc9cff']:['#663044','#ac5536','#f6b451'];
    pill(-58,-9,116,15,'#1a0d2866');pill(-56,-32,112,34,ink);pill(-54,-30,108,28,shadow);
    for(let i=-1;i<=1;i++){
      const x=36*i,b=f.bots[i+1];
      pill(x-16,-28,33,25,body);r(x-15,-28,30,2,edge);
      pill(x-13,-21,27,18,ink);r(x-12,-20,25,4,shadow);
      for(const s of [-1,1])r(x+s*12,-14,1,10,edge);
      r(x-11,-15,22,2,b.mode==='charge'?aqua:body);
      for(let j=0;j<5;j++)r(x-9+4*j,-25,3,2,b.charge>20*j?(b.charge<25?rose:aqua):ink);
      for(let j=0;j<4;j++)r(x-7+4*j,-6,2,4,gold);
      if(b.mode==='charge')for(let j=0;j<3;j++)r(x-6+6*j,-10-round((t*4+j*3)%12),2,3,cream);
    }
    pill(-56,-34,112,5,ink);r(-54,-33,108,2,edge);
    for(const s of [-1,1]){
      const x=30*s;
      pill(x-9,-55,19,23,ink);pill(x-7,-53,15,19,shadow);
      const liquid=s<0?'#cd743d':'#6cbf91';
      r(x-6,-47,13,12,liquid);r(x-6,-47,13,2,s<0?gold:aqua);r(x-4,-51,2,13,'#fffadb88');
      for(let j=0;j<3;j++)r(x+j*3-1,-36-round((t*2+j*3)%10),1,2,cream);
      pill(x-10,-57,21,5,ink);r(x-8,-56,17,2,edge);r(x-3,-60,7,3,body);
    }
    pill(-22,-60,45,29,ink);pill(-20,-58,41,24,body);r(-18,-57,37,2,edge);
    pill(-17,-48,35,16,ink);circle(0,-53,6,6,cream,ink);line(0,-53,round(sin(t*.7)*4),-56,rose,2);
    for(const s of [-1,1]){
      r(s*12-3,-54,7,3,shadow);r(s*12-2,-54,5,2,run?aqua:gold);
      r(s*9-2,-49,5,6,edge);r(s*9-1,-44,3,2,body);
    }
    if(run){r(-9,-42,2,8,gold);mug(k,-8,-32,t,false)}
  }
  function robot(k,b,t){
    const {r,pill,circle,line}=k,bin=b.index===2,charging=b.mode==='charge',sleep=b.mode==='sleep';
    const [base,body,trim]=[['#9f4531','#f7ac3d','#ffdd86'],['#394f85','#68afd5','#b8f4ed'],['#7c3b4c','#de6347','#ffa663']][b.index];
    const travel=b.path.length>0,side=b.dir,off=travel?round((b.gait?.hx||0)*3):bin&&b.mode==='wait'?b.lid>.2?-2:round(2*sin(t*.31)):0;
    circle(0,0,17,4,'#24122d70');
    for(const s of [-1,1]){
      pill(9*s-4,-9,9,11,ink);pill(9*s-2,-7,5,8,'#535171');
      for(let i=0;i<2;i++)r(s*9-2,-7+i*4+(floor((b.gait?.step||0)/3)%4),5,1,'#999cb5');
    }
    pill(-12,-19,25,15,ink);pill(-10,-18,21,12,base);
    r(-9,-10,19,3,body);r(-7,-9,14,1,trim);
    for(const s of [-1,1]){pill(12*s-3,-19,7,12,ink);r(12*s-2,-17,5,7,body);r(12*s-1,-16,2,4,trim)}
    // The bin gives a little under the paper that drops into it.
    const y=-30+(sleep?4:bin&&b.mode==='catch'&&t-b.at<.24?2:round(sin(t*1.5+b.index)));
    pill(-14,y,29,20,ink);pill(-12,y+1,25,17,base);pill(-12,y+1,24,14,body);
    r(-9,y+2,18,2,trim);r(-12,y+4,2,9,trim);
    pill(-10+off,y+5,21,10,ink);
    if(b.back&&travel){
      for(let i=-2;i<=2;i++)r(off+4*i,y+7,2,6,'#74668a');
      r(off-6,y+16,13,2,rose);
    }else if(charging||sleep){
      for(const s of [-1,1])r(s*4-2,y+10,5,1,sleep?trim:aqua);
      if(charging)for(let i=0;i<3;i++)r(-5+i*4,y+7,2,2,i===floor(t*1.5)%3?cream:base);
    }else if(b.mode==='offer'||b.mode==='catch'){
      for(const s of [-1,1]){r(s*5-2,y+9,5,1,aqua);r(s*5-1,y+8,3,1,aqua)}
      r(-2,y+11,5,2,b.accept===false?gold:rose);
    }else{
      for(const s of [-1,1])pill(off+s*5-1,y+(bin&&b.lid>.2?6:8),3,sin(t*1.1+b.index)>.97?1:4,b.charge<25?rose:aqua);
    }
    pill(-9,-8,19,5,ink);for(let i=0;i<5;i++)r(-7+i*3,-7,2,3,b.charge>20*i?(b.charge<25?rose:aqua):base);
    if(bin){
      // The lid is hinged on the side away from the desk, so a throw finds the opening.
      const lid=b.lid||0,q=lid*1.9,X=14-round(27*cos(q)),Y=y-6-round(24*sin(q));
      if(lid>.05){
        pill(-14,y-7,29,6,ink);r(-12,y-6,25,4,'#120b1a');
        if(b.loaded&&t-b.at<.45)crumple(k,0,y-8+round((t-b.at)*24));
        line(14,y-5,X,Y,ink,5);line(13,y-6,X+(q>1.5?0:1),Y,body,2);pill(12,y-7,5,5,ink);r(13,y-6,3,2,trim);
      }
      pill(-16,y-4,33,7,ink);r(-14,y-3,29,2,trim);r(-11,y-1,22,2,base);
      if(lid<=.05){pill(-15,y-8,31,5,ink);r(-13,y-7,27,2,body);r(-13,y-7,27,1,trim);pill(-4,y-11,9,4,ink);r(-2,y-10,5,2,trim)}
    }else{
      pill(-11,y-4,22,6,ink);r(-9,y-3,18,3,body);r(-7,y-5,14,2,trim);
      if(!b.back||!travel){
        const x=side*(b.mode==='offer'?21:17);
        r(x-8,-21,17,3,ink);r(x-8,-21,17,1,trim);
        line(side*12,-14,x,-19,base,3);
        if(b.loaded)mug(k,x,-21,t,b.coffee);
      }
    }
  }
  function crumple({pill,r},x,y){
    pill(x-5,y-5,11,10,ink);pill(x-4,y-4,9,8,cream);
    r(x-2,y-3,2,3,'#cb965d');r(x,y,3,2,'#bc7350');r(x-3,y+2,3,1,'#d79562');
  }
  function layers(k,scene,actors,t,region,v,queue){
    const f=scene.fleet;if(!f)return;
    const add=(x,y,paint,layer=y,clip=false)=>{
      if(!v.covers({x,y}))return;
      queue.push([layer,()=>{
        const g=k.g(),hide=clip&&GuildPaths.behind(g,x,y,35,58);
        k.local(round(x),round(y),1,0,()=>k.grid(0,0,paint));
        if(hide)g.restore();
      }]);
    };
    add(...dock,()=>station(k,f,t,region));
    for(const b of f.bots)add(b.x,b.y,()=>robot(k,b,t),b.y,true);
    f.papers.forEach((p,i)=>{
      const u=min(1,(t-p.at)/p.fly),landed=u>=1;
      const x=730+(p.x-730)*u+sin(u*6.28)*p.spin*13;
      const y=480+(p.y-480)*u-300*u*(1-u)-(p.into?0:floor(i/3)*5);
      // From the floor it hops up over the rim.
      const h=p.pickup!=null?min(1,(t-p.pickup)/.7):0,lift=h?38*sin(h*2.2)/sin(2.2)*min(1,h*1.6):0;
      add(x+(p.into||lift?0:(i%3-1)*6),y-lift,()=>k.local(0,0,1,p.spin*u*12,()=>crumple(k,0,0)),landed&&!lift?p.y:790);
    });
    const offer=scene.refreshment;
    if(!offer)return;
    const a=[...actors,...scene.folk?.people||[]].find(a=>key(a)===offer.id);
    if(!a||a.walking)return;
    const age=t-offer.at,s=offer.from>a.x?1:-1,reach=min(1,age/.9);
    if(!offer.accept&&age>1.8)return;
    add(a.x,a.y,()=>{
      const {r,pill,line}=k;
      const sip=offer.accept?max(0,sin((age-1)*(offer.gesture===1?4:1.6))):0;
      const x=s*round(17-sip*10),y=-15-round(12*sip);
      const hand=offer.accept?x:s*(20+round(sin(age*11)*5));
      line(s*10,-19,hand,y,ink,6);line(s*10,-19,hand,y,'#986451',4);pill(hand-2,y-3,5,5,'#ffce92');
      if(offer.accept&&reach>.88)mug(k,x,y,t,offer.coffee);
      if(age>.55&&age<2.8){
        const z=-63-round(age*3);
        pill(-9,z-6,19,14,ink);pill(-8,z-5,17,12,cream);
        if(!offer.accept){line(-4,z,4,z,rose,2)}
        else if(offer.gesture===0){r(-4,z-2,9,4,rose);r(-2,z+2,5,2,rose);r(-1,z+4,2,1,rose);r(0,z-2,1,2,cream)}
        else if(offer.gesture===1){r(-2,z-3,6,2,ink);r(2,z-3,2,6,ink);pill(-1,z+1,5,4,ink)}
        else{line(-5,z,-1,z+3,'#298b65',2);line(-1,z+3,5,z-3,'#298b65',2)}
      }
    },a.y+.5);
  }
  return {Fleet,layers};
})();
