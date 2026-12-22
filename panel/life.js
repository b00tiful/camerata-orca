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
  // Visits never mark a terminal busy or idle. Keep them deterministic on reload.
  const visitPhase=(a,t)=>(t+144-[100,28,4,124,52,76][a.slot])%144;
  function visit(a,t){
    if(a.state!=='working')return;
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
    if(a.slot<6){
      const p=visitPhase(a,t);
      if(p<16)return {x:1280,y:579,activity:'read'};
      if((p+62)%144<15)return {x:296,y:716,activity:'taste'};
    }
  }
  function circuit(a,t,x,y){
    if(a.slot>=6)return;
    const start=[8,24,40,32,16,0][a.slot];
    const p=(t+48-start)%48;
    if(p>=7||t<7)return;
    const end=x+(x<768?1:-1)*(a.slot===1||a.slot===4?76:125);
    if(p<1.15||p>5.65)return {x,y:571};
    return {x:end,y:571};
  }
  class Scene{
    constructor(){
      this.requests=[];this.nextDispatch=1.2;this.deliveryIndex=0;this.stamps=0;
      this.waiter={x:615,y:570};
      this.nextLine=4;this.nextCrash=20;this.nextTea=13;this.teaTurn=0;this.lastCall=-100;
      this.cycle=0;this.queue=[];this.known=new Map();
    }
    observe(team,actors,demo,now){
      this.demo=demo;
      this.lead=actors.find(a=>a.role==='lead');
      this.aide=actors.find(a=>a.role==='aide');
      this.alert=team.some(a=>a.state==='waiting'||a.state==='blocked');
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
          this.queue.push({id:a.id,text:a.note,at:now});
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
      let dest=763-240*Math.cos(.31*t);
      if(order){
        dest=order.x;
        if(Math.abs(w.x-dest)<2&&!order.arrived){
          order.arrived=t;
          const target=actors.find(a=>a.id===order.id);
          if(target)this.refreshment={at:t,x:target.x-23,y:target.y+1,from:w.x+23};
        }
        if(order.arrived&&t-order.arrived>2.6)this.delivery=null;
      }
      w.x+=Math.sign(dest-w.x)*Math.min(Math.abs(dest-w.x),dt*(order?175:82));
      w.y=570+2*Math.sin(t*4);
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
      if(next){this.speech={...next,until:t+4.7};this.nextLine=t+15+(this.cycle%4)*2}
    }
  }
  return {Scene,seats,circuit,visit,visitPhase,lerp,clamp};
})();
