// Cosmetic choreography only. No transition in here changes a session or sends input.
globalThis.GuildLife=(()=>{
  const seats={lead:[733,507],aide:[801,507]};
  const dialogue=[
    [0,'Поправил сборку. Запускаю тесты.'],[1,'Нашла дубликаты. Сверяю индекс.'],
    [2,'Проверяю ответы без результатов.'],[5,'Импорт прошёл. Проверяю повторы.'],
    [8,'Пакет готов. С пылу с жару!'],[10,'Обновляю каталог документов.'],
    [18,'Разделим работу на два этапа.'],[19,'Сначала сверим обе версии.']
  ];
  const clamp=v=>Math.max(0,Math.min(1,v));
  function lerp(a,b,p){return a+(b-a)*clamp(p)}
  // Visits never mark a terminal busy or idle. A timetable keeps every seat for one guest,
  // chance decides when exactly somebody gets up, for how long and where to.
  const dice=(...k)=>GuildPaths.dice(...k);
  // Work comes first. Each minute has one short way to something in the agent's own zone, and
  // in one minute of six a real break elsewhere takes its place. That leaves about three
  // quarters of the time for the workplace, a sixth for the zone and little for the rest.
  // Agents with the same number modulo four share a phase and take their breaks one by one,
  // so a seat never has two guests.
  const own=[['globe'],['warm','polish'],['book'],['gaze','globe'],['warm']];
  function outing(a,t,crowd){
    const i=a.slot,u=t-15*(i%4)+360,n=Math.floor(u/60),p=u-60*n-8-20*dice(i,n,1);
    if(p<0||t<6)return;
    if(n%6===Math.floor(i/4)){
      const stay=20+5*dice(i,n,2),aside=14*(dice(i,n,3)-.5),turn=Math.floor(n/6);
      if(p>=stay)return;
      return [
        {x:1258+aside,y:722,activity:'read'},{x:498+aside,y:752,activity:'coffee'},{x:1006+aside,y:752,activity:'notes'},
        dice(i%4,turn,4)<.5?{x:296,y:716,activity:'taste'}:{x:1280+aside,y:579+aside/2,activity:'read'}
      ][(i+turn)%4];
    }
    const stay=8.5+3.5*dice(i,n,5);if(p>=stay)return;
    const [x,y]=HubWorld.spots[i],zone=HubWorld.zone(x,y),known=own[zone],wish=n%2?null:known[(n>>1)%known.length];
    return (zone||dice(i,n,6)<.8)&&curio(a,zone,n,t,stay-p,crowd,wish)||(zone?undefined:errand(a,n,x));
  }
  // The choice is kept until the end of the stop and avoids whatever others are at.
  // Nobody sets out for a thing that cannot be reached in time.
  function curio(a,zone,key,t,left,crowd,wish){
    const s=GuildPaths.gait(a),list=GuildCurios.around()[zone];
    if(s.key!==key||s.thing&&!list.includes(s.thing)){
      s.key=key;s.thing=GuildCurios.pick(zone,...HubWorld.spots[a.slot],k=>dice(a.slot,key,50+k),crowd,a,wish?640:380,wish?null:s.thing,wish);
      if(s.thing&&a.x!=null&&Math.hypot(a.x-s.thing.at[0],a.y-s.thing.at[1])/80>left-4)s.thing=null;
    }
    return s.thing?{x:s.thing.at[0],y:s.thing.at[1],activity:'curio',thing:s.thing,until:t+left}:undefined;
  }
  // The two leaders get up from their desk: to the board, alone or both, and to the globe.
  function round(a,t){
    if(a.state!=='working'||t<6)return;
    const [x,y,w,h]=HubWorld.anchors.command.wall,look=[x+w/2,y+h/2],first=a.role==='lead';
    const stop=(u,v,act,until,at=look)=>({x:u,y:v,activity:'curio',thing:{act,look:at,seed:4},until});
    const call=t-a.gait?.summon;
    if(call<17)return stop(x+w+12,482,'board',t+17-call);
    const n=Math.floor(t/58),both=dice(50,n,2)<.45,hand=both?first:dice(50,n,3)<.6===first;
    const p=t%58-4-11*dice(50,n,1),stay=13+5*dice(50,n,4);
    if(p>=0&&p<stay&&hand)return stop(x+w+12,482,'board',t+stay-p);
    if(p>=1.3&&p<stay-1&&both)return stop(x+w+58,488,'watch',t+stay-1-p);
    const q=t%58-38-6*dice(51,n,1);
    if(q>=0&&q<10&&dice(51,n,2)<.6&&dice(51,n,3)<.5===first)return stop(831,483,'globe',t+10-q,[854,441]);
  }
  // A few steps over the open floor of the hall, away from everybody's own place.
  function errand(a,n,x){
    for(let k=0;k<8;k++){
      const column=Math.floor((x-630+360*dice(a.slot,n,23+k))/96)*96+a.slot*16;
      const [u,v]=GuildPaths.settle(480+column,(a.slot%2?618:584)+10*dice(a.slot,n,33+k));
      if(u>470&&u<1070&&v>572&&v<640&&HubWorld.spots.every(([i,j])=>Math.hypot(i-u,j-v)>56))return {x:u,y:v,activity:'errand'};
    }
  }
  function visit(a,t,crowd){
    if(a.state!=='working')return;
    const trip=outing(a,t,crowd);if(trip)return trip;
    // A second, shorter inspection opposite the normal outing. Keep the shared break schedule intact.
    const drive=GuildPaths.tempo(a);
    if(drive>1.1&&t>12){
      const u=t-15*(a.slot%4)+360,n=Math.floor(u/60),p=u-60*n-48;
      if(p>=0&&p<7&&n%6!==Math.floor(a.slot/4)&&(drive>1.3||n%3===0)){
        const z=HubWorld.zone(...HubWorld.spots[a.slot]);
        const stop=curio(a,z,n+100000,t,7-p,crowd,null);
        if(stop)return stop;
      }
    }
    // The cook and the keeper have three stations each, and all of them are their workplace.
    if(a.job===6&&a.slot===8){
      const p=t%23;
      const station=p<12||p>=21.8?1:p<16?0:2;
      return {x:[114,179,281][station],y:661,activity:['chop','saute','stir'][station]};
    }
    if(a.job===7&&a.slot===10){
      const p=t%21;
      const desk=p<9||p>19.7?1:p<14?0:2;
      return {x:[1234,1325,1400][desk],y:501,activity:['index','chart','shelf'][desk]};
    }
  }
  class Scene{
    constructor(){
      this.requests=[];this.nextDispatch=1.2;this.deliveryIndex=0;this.stamps=0;
      this.waiter={x:615,y:570,v:0,goal:700,wait:0,trips:0};
      this.nextLine=4;this.nextCrash=20;this.nextTea=13;this.teaTurn=0;this.lastCall=-100;
      this.cycle=0;this.queue=[];this.known=new Map();
      this.folk=globalThis.GuildFolk?new GuildFolk.Crew():null;
    }
    observe(team,actors,demo,now){
      this.demo=demo;
      this.team=team;
      this.lead=actors.find(a=>a.role==='lead');
      this.aide=actors.find(a=>a.role==='aide');
      this.waiting=team.filter(a=>a.state==='waiting'||a.state==='blocked').length;this.alert=this.waiting>0;
      this.requests=this.requests.filter(r=>actors.some(a=>a.id===r.id));
      for(const a of team){
        const prev=this.known.get(a.id)||{};
        const title=a.rawTitle??a.title;
        if(!a.pinned&&actors.includes(a)&&(this.lead||this.aide)){
          if(prev.state&&prev.state!=='done'&&a.state==='done')this.requests.push({id:a.id,back:true});
          if(this.initialized&&a.state==='working'&&(prev.state!==a.state||prev.title!==title))
            this.requests.push({id:a.id,back:false});
        }
        prev.state=a.state;prev.title=title;
        if(!demo&&a.failure&&a.failure!==prev.failure){
          if(actors.includes(a))this.pendingFailure=a.id;
          prev.failure=a.failure;
        }
        if(!demo&&a.note&&a.note!==prev.note){
          prev.note=a.note;
          this.queue=this.queue.filter(line=>line.id!==a.id);
          this.queue.push({id:a.id,text:a.note,at:now,...(a.noteMeta?{meta:a.noteMeta}:{})});
          if(this.queue.length>10)this.queue.shift();
        }
        this.known.set(a.id,prev);
      }
      this.initialized=true;
      this.requests=this.requests.slice(-4);
      for(const id of this.known.keys())if(!team.some(a=>a.id===id))this.known.delete(id);
    }
    order(t,actors,focus,auto=false){
      const customer=actors.find(a=>a.id===focus)||actors.find(a=>a.state==='working'&&!a.pinned)||actors[0];
      if(!customer)return;
      this.delivery={at:t,auto,x:Math.min(1015,Math.max(507,customer.x-15)),name:customer.alias,id:customer.id};
      this.nextTea=t+28;
      this.lastCall=t;
    }
    spill(t,actors,id){
      const hero=actors.find(a=>a.id===id)||actors.find(a=>a.state==='working'&&!a.pinned)||actors[0];
      if(!hero||this.crash&&t-this.crash.at<8)return;
      this.crash={id:hero.id,at:t,x:hero.x+(hero.x<768?31:-31),y:hero.y+7};
      this.nextCrash=t+42;
    }
    exchange(actors,t,view){
      const pending=this.mail;
      if(pending&&(!actors.some(a=>a.id===pending.id)||!actors.some(a=>a.id===pending.sender)))this.mail=null;
      if(this.mail&&t-pending.at>4.85){
        if(pending.back)this.stamps=(this.stamps+1)%10;
        this.mail=null;
      }
      if(this.mail||t<this.nextDispatch||!this.lead&&!this.aide)return;
      let req=this.requests.shift();
      const i=this.deliveryIndex;
      if(this.demo&&!req){
        const pool=actors.filter(a=>!a.pinned&&a.state==='working');
        const near=pool.filter(a=>view.covers(a));
        const choices=i%4===3||!near.length?pool:near;
        if(choices.length)req={id:choices[Math.floor((i+1)/2)%choices.length].id,back:i%2===1};
      }
      if(!req)return;
      const target=actors.find(a=>a.id===req.id);
      if(!target)return;
      const from=target.parentId===this.aide?.id&&this.aide||this.lead||this.aide;
      this.mail={...req,sender:from.id,at:t,kind:i%6};
      this.deliveryIndex++;this.nextDispatch=t+(this.demo?9:5);
    }
    step(actors,t,dt,view,enabled){
      this.folk?.step(this,actors,t,dt);
      // Whoever comes to the board starts a new page. Animals notice a friendly hand.
      const hand=[this.lead,this.aide].some(a=>a&&!a.walking&&a.dest?.thing?.act==='board');
      if(hand&&!this.writing)this.board={page:(this.board?.page??-1)+1,at:t};
      this.writing=hand;
      for(const o of [...actors,...this.folk?.people||[]]){
        const thing=o.dest?.thing||o.task?.thing;
        if(o.walking||thing?.act!=='pet'){o.petting=null;continue}
        if(o.petting===thing)continue;
        o.petting=thing;
        if(thing.kind==='cat')this.cat=t;
        else this.forage={x:thing.look[0],y:thing.look[1],at:t,time:Math.max(3,(o.dest?.until??o.until)-t)};
      }
      this.exchange(actors,t,view);
      if(this.pendingFailure){
        this.spill(t,actors,this.pendingFailure);this.pendingFailure=null;
      }
      if(this.demo&&t>=this.nextCrash)this.spill(t,actors);
      if(this.crash&&t-this.crash.at>6.6)this.crash=null;
      if(t>=this.nextTea&&!this.delivery&&!this.crash){
        const available=actors.filter(a=>!a.walking&&a.slot<6&&a.state==='working');
        const pick=available[this.teaTurn++%available.length];
        if(pick)this.order(t,available,pick.id,true);
        else this.nextTea=t+16;
      }
      if(this.refreshment&&t-this.refreshment.at>4)this.refreshment=null;
      const w=this.waiter,order=this.delivery;
      // Without an order the robot potters about: a few metres, a stop, another direction.
      if(!order&&Math.abs(w.x-w.goal)<2&&(w.wait-=dt)<0){w.trips++;w.goal=523+480*dice(9,w.trips,1);w.wait=.8+3.6*dice(9,w.trips,2)}
      let dest=w.goal;
      if(order){
        dest=order.x;
        if(Math.abs(w.x-dest)<2&&!order.arrived){
          order.arrived=t;
          const target=actors.find(a=>a.id===order.id);
          if(target)this.refreshment={at:t,x:target.x-23,y:target.y+1,from:w.x+23};
        }
        if(order.arrived&&t-order.arrived>2.6)this.delivery=null;
      }
      const far=dest-w.x,top=order?230:58+30*dice(9,w.trips,3),want=Math.sign(far)*Math.min(top,Math.sqrt(900*Math.abs(far)));
      w.v+=Math.max(-520*dt,Math.min(520*dt,want-w.v));
      if(Math.abs(far)<=Math.abs(w.v*dt)+.4){w.x=dest;w.v=0}else w.x+=w.v*dt;
      w.y=570+3*Math.sin(w.x/37)+.8*Math.sin(t*3.1);
      if(!enabled){this.speech=null;this.queue=[];return}
      if(this.speech&&t>this.speech.until)this.speech=null;
      if(t<this.nextLine||this.speech||this.delivery||this.crash)return;
      this.nextLine=t+2;
      const visible=actors.filter(a=>view.covers(a)&&a.state==='working');
      let next;
      if(this.demo){
        for(let n=0;n<dialogue.length;n++){
          const [slot,text]=dialogue[this.cycle++%dialogue.length];
          const agent=visible.find(a=>a.slot===slot);
          if(agent){next={id:agent.id,text};break}
        }
      }else{
        this.queue=this.queue.filter(line=>t-line.at<70);
        const n=this.queue.findIndex(line=>actors.some(a=>a.id===line.id&&view.covers(a)));
        if(n>=0)next=this.queue.splice(n,1)[0];
      }
      // A real message is long enough to need twelve seconds. It is kept whole, the view decides how to fold it.
      if(next){this.speech={...next,until:t+(this.demo?4.7:12)};this.nextLine=t+(this.demo?15+(this.cycle%4)*2:13)}
    }
  }
  return {Scene,seats,visit,round,lerp,clamp};
})();
