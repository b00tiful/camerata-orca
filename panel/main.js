(async()=>{
  'use strict';
  const $=id=>document.getElementById(id),frame=HubCamera.sharpen($('frame').getContext('2d'));
  const backdrop=$('back').getContext('2d'),stage=$('stage'),mini=$('mini').getContext('2d');
  const map=document.createElement('canvas'),thumb=document.createElement('canvas');
  map.width=HubWorld.width;map.height=HubWorld.height;
  thumb.width=192;thumb.height=144;
  const bridge=RoomSource,canConnect=bridge.type!=='demo';
  const db=await bridge.load();
  const {t:tr}=GuildText;
  GuildText.collect(document.documentElement);
  GuildText.use(db.lang);
  $('lang').value=GuildText.lang;
  db.config??={};
  // Keep customized legacy teams intact and offer the new command crew separately.
  if(db.demos&&!db.edition&&!db.demos.some(r=>r.agents.some(a=>a.id==='captain'))){
    const fresh=Hall.demoRooms()[0];
    fresh.id='autumn3';fresh.name='Осенняя гильдия';
    db.demos.unshift(fresh);db.demo=fresh.id;
    if(db.speed===12&&!matchMedia('(prefers-reduced-motion: reduce)').matches)db.speed=24;
  }
  if(db.edition!==4&&db.demos){
    for(const r of db.demos)if(['caravel','autumn3','vault','meridian'].includes(r.id))Hall.equip(r);
  }
  db.edition=4;
  db.demos??=Hall.demoRooms();
  db.speed??=matchMedia('(prefers-reduced-motion: reduce)').matches?0:24;
  db.talk??=true;
  let scene=new GuildLife.Scene(),lastMini=-1,nextTick=0;
  db.names??=true;
  let mode=canConnect?'live':'demo',live=[],issue='',issueCode='',page=0;
  let t=.32,timer,last=0,actors=[],sceneID,edit,refresh,minimized=false;
  let theme,focus=null,following=null,filter='',historyOpen=false,events=[],team=[],raf=0;
  const log=new HubLog.Journal();
  const newId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2);
  let quotes=false;
  function selectRoom(){
    if(bridge.type!=='window')return;
    const id=isDemo()?'':room()?.id||'';
    window.webkit.messageHandlers.hearth.postMessage('room:'+JSON.stringify({id,quotes}));
    $('quotes').setAttribute('aria-pressed',String(quotes));
    $('quotes').textContent=quotes?tr('Цитаты ответов включены'):tr('Цитаты ответов выключены');
    $('quotes').title=tr('Показывать до 96 символов из последних ответов агентов текущего проекта до смены комнаты. Текст может быть конфиденциальным.');
  }
  $('quotes').onclick=()=>{
    quotes=!quotes;selectRoom();
    scene.queue=[];scene.speech=null;
    if(quotes){db.talk=true;talks()}
    draw();refresh?.();
  };
  const isDemo=()=>mode==='demo',rooms=()=>isDemo()?db.demos:live;
  function room(){return rooms().find(r=>r.id===db[mode])||rooms()[0]}
  const fullId=()=>Hall.roomKey(mode,room()?.id||'none');
  function config(){return db.config[fullId()]??={people:{}}}
  let saving=Promise.resolve();
  function save(){
    saving=saving.then(()=>bridge.save(db)).catch(()=>{$('notice').textContent=tr('Настройки доступны до закрытия окна. Хранилище недоступно.')});
  }
  function fill(el,values,selected){
    el.replaceChildren(...Object.entries(values).map(([key,label])=>new Option(tr(label),key)));
    el.value=String(selected);
  }
  function node(tag,cls,text){
    const el=document.createElement(tag);if(cls)el.className=cls;
    if(text!==undefined)el.textContent=text;return el;
  }
  const sky=new GuildWeather.Sky(),audio=new HearthSound();
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const smooth=()=>!!db.speed&&!reduced.matches&&!minimized&&!document.hidden;
  let flight=null;
  const view=HubCamera.attach(stage,moveView,stopFlight,zoomBy);
  function stopFlight(){flight=null;following=null}
  function fly(change,duration=330,extend=false){
    const to=Object.assign(new HubCamera.View(view.w,view.h),extend&&flight?flight.to:view);
    change(to);
    stopFlight();
    if(!smooth()||!window.requestAnimationFrame){
      view.zoom=to.zoom;view.center(to.x,to.y);moveView();return;
    }
    const trip={to,from:{zoom:view.zoom,x:view.x,y:view.y},start:performance.now()};
    flight=trip;
    function step(now){
      if(trip!==flight)return;
      const p=smooth()?Math.max(0,Math.min(1,(now-trip.start)/duration)):1;
      const ease=extend?1-(1-p)**3:p*p*(3-2*p);
      view.blend(trip.from,to,ease);
      paintMap();draw();
      if(p<1)requestAnimationFrame(step);else flight=null;
    }
    requestAnimationFrame(step);
  }
  function zoomBy(factor,x,y){fly(v=>v.magnify(factor,x,y),180,true)}
  function moveView(){
    stopFlight();
    if(!raf)raf=requestAnimationFrame(()=>{raf=0;paintMap();draw()});
  }
  function skyLabel(){
    const current=tr(GuildWeather.names[sky.mood]);
    $('weather').value=sky.mode;
    $('weather').title=(sky.mode==='auto'?tr('Авто · смена погоды')+' · ':'')+current;
    $('skyName').textContent=current;
    $('sky').dataset.mood=sky.mood;
    $('sky').dataset.auto=String(sky.mode==='auto');
  }
  function updateMini(){
    const small=thumb.getContext('2d');
    small.imageSmoothingEnabled=true;small.drawImage(map,0,0,192,144);lastMini=-1;
  }
  const areaNames=()=>[...HubWorld.names(theme),'Кухня','Звёздный архив','Лесная опушка','Восточная поляна','Речной берег'];
  function changeTheme(region){
    const reset=theme!==region;
    if(reset)stopFlight();
    theme=region;
    const mode=config().weather||'auto';
    if(sky.refresh(map,theme,mode,t,smooth()))updateMini();
    skyLabel();
    if(reset)fill($('zone'),areaNames(),0);
  }
  $('weather').onchange=()=>{
    config().weather=$('weather').value;
    changeTheme(theme);save();paintMap();draw();tick();
  };
  function soundLabel(){
    const btn=$('sound');btn.setAttribute('aria-pressed',String(audio.playing));
    btn.title=audio.playing?tr('Выключить звуки мира'):tr('Включить звуки мира');
    btn.setAttribute('aria-label',btn.title);
  }
  $('sound').onclick=async()=>{
    try{await audio.toggle();soundLabel();audio.update(sky,view,t)}
    catch{audio.close();soundLabel();$('sceneNote').textContent=tr('Звук недоступен в этом окне');$('sceneNote').hidden=false}
  };
  soundLabel();
  function currentArea({x,y}){
    if(y<292&&x<420)return 7;
    if(y<292&&x>1120)return 8;
    if(y>963)return 9;
    if(x<407&&y>600&&y<770)return 5;
    if(x>1122&&y>301&&y<510)return 6;
    return HubWorld.zone(x,y);
  }
  function paintMap(){
    lastMini=-1;
    landmarks();
    sky.paint(backdrop,map,view,t);
    $('buttons').classList.toggle('far',view.scale<.78);
    $('buttons').classList.toggle('compact',view.scale<1.4);
    $('buttons').classList.toggle('readable',view.zoom>.75);
    $('zone').value=String(currentArea(view));
    $('zone').title=tr(areaNames()[currentArea(view)]);
    $('zoom').textContent=Math.round(view.zoom*100)+'%';
    $('zoom').title=view.zoom<.6?tr('Вернуть обычный масштаб'):tr('Показать всю карту');
  }
  function drawMini(){
    mini.drawImage(thumb,0,0);mini.fillStyle='#10111c62';mini.fillRect(0,0,192,144);
    const [x,y]=view.toWorld(0,0),[u,v]=view.toWorld(view.w,view.h);
    const x0=Math.max(.75,x/8),y0=Math.max(.75,y/8),w=Math.min(191.25,u/8)-x0,h=Math.min(143.25,v/8)-y0;
    mini.fillStyle='#fff1ab21';mini.fillRect(x0,y0,w,h);
    mini.strokeStyle='#ffe3a3';mini.lineWidth=1.5;mini.strokeRect(x0,y0,w,h);
    for(const a of actors){
      const x=Math.round(a.x/8),y=Math.round(a.y/8);
      mini.fillStyle=a.id===focus?'#ffffff':'#130f25';mini.fillRect(x-4,y-4,8,8);
      mini.fillStyle=HubLog.icon[a.state];mini.fillRect(x-2,y-2,4,4);
    }
  }
  function place(el,x,y){
    const [u,v]=view.toScreen(x,y);
    el.style.transform='translate('+Math.round(u)+'px,'+Math.round(v)+'px) translate(-50%,-100%)';
  }
  const spots=[
    ['gust',768,366,47,'Впустить листья'],
    ['spin',768,150,32,'Раскрутить планеты'],
    ['fire',155,424,22,'Раздуть огонь'],
    ['cat',1326,615,19,'Погладить кота'],
    ['feed',340,200,41,'Оставить ягоды'],['play',1196,200,41,'Оставить ягоды']
  ].map(([key,x,y,r,title])=>{
    const el=node('button','hotspot');
    el.onclick=()=>{
      if(!db.speed){$('sceneNote').textContent=tr('Выбери частоту анимации');$('sceneNote').hidden=false;return}
      scene[key]=t;audio.accent(key);draw();
    };
    stage.append(el);return {key,el,x,y,r,title};
  });
  function landmarks(){
    for(const spot of spots){
      const {el,title}=spot;
      // Only the guild has bellows. The other themes use the fireplace itself.
      const [x,y,r]=spot.key==='fire'&&theme!=='guild'?[211,366,26]:[spot.x,spot.y,spot.r];
      const [u,v]=view.toScreen(x,y);
      el.hidden=u<0||v<0||u>view.w||v>view.h||view.zoom<.55;
      el.title=tr(title);el.setAttribute('aria-label',el.title);
      if(el.hidden)continue;
      const size=Math.max(25,r*2*view.scale);
      el.style.width=el.style.height=size+'px';
      el.style.transform='translate('+roundPx(u)+'px,'+roundPx(v)+'px) translate(-50%,-50%)';
    }
  }
  const roundPx=Math.round;
  function extras(){
    const w=scene.waiter,waiter=$('porter');
    waiter.hidden=!view.covers(w);
    if(!waiter.hidden){
      place(waiter,w.x,w.y+3);
      if(w.scale!==view.scale){
        w.scale=view.scale;
        waiter.style.width=Math.max(32,46*w.scale)+'px';
        waiter.style.height=Math.max(34,44*w.scale)+'px';
      }
    }
    const bubble=$('speech'),order=scene.delivery;
    let speaker=scene.speech&&actors.find(a=>a.id===scene.speech.id);
    let message=scene.speech?.text;
    if(isDemo())message=tr(message);
    if(order&&!order.auto){
      speaker=w;
      message=order.arrived?GuildText.name(order.name)+tr(', чай готов!'):tr('Завариваю чай с мятой…');
    }
    let show=false;
    if(speaker&&message&&view.zoom>.63){
      const [x,y]=view.toScreen(speaker.x,speaker.y-(speaker===w?48:speaker.pinned?76:87));
      if(x>=12&&x<view.w-12&&y>68&&y<view.h-50){
        if(bubble.textContent!==message)bubble.textContent=message;
        const edge=Math.min(117,view.w/2);
        bubble.style.transform='translate('+Math.round(Math.min(view.w-edge,Math.max(edge,x)))+'px,'+Math.round(y)+'px) translate(-50%,-100%)';
        show=true;
      }
    }
    if(bubble.hidden===show)bubble.hidden=!show;
  }
  $('porter').onclick=()=>{
    if(!db.speed){$('sceneNote').hidden=false;$('sceneNote').textContent=tr('Для доставки чая включи анимацию');return}
    const near=actors.filter(a=>HubWorld.zone(a.x,a.y)===0);
    scene.order(t,near,focus);audio.accent("tea");draw();
  };
  $('mishap').onclick=()=>{
    if(!isDemo()||!db.speed)return;
    const hero=actors.find(a=>a.id===focus)||actors.find(a=>a.state==='working'&&!a.pinned);
    if(hero){navigate(hero.x,hero.y,1);scene.spill(t,actors,hero.id)}
  };
  function talks(){
    $('talk').setAttribute('aria-pressed',String(db.talk));
    $('talk').title=db.talk?tr('Скрыть реплики'):tr('Показывать короткие реплики');
  }
  talks();
  $('talk').onclick=()=>{db.talk=!db.talk;talks();save();tick()};
  function updateModel(a){
    const parts=[a.model||tr('Модель —'),a.effort?tr('Усилие ')+a.effort:tr('Усилие —')];
    return parts.join('  ·  ');
  }
  const roles={lead:'Оркестратор',aide:'Советник'};
  const portraits=new Map();
  function avatar(a){
    const code=Hall.encode(a.look)+'|'+a.charm;
    let img=portraits.get(code);
    if(!img){
      img=node('canvas');img.width=56;img.height=60;
      Atelier.portrait(img.getContext('2d'),a,56,60,true);
      if(portraits.size>=40)portraits.delete(portraits.keys().next().value);
      portraits.set(code,img);
    }
    const av=node('canvas');av.width=56;av.height=60;
    av.getContext('2d').drawImage(img,0,0);
    return av;
  }
  function draw(){
    if(minimized||document.hidden)return;
    for(const a of actors){
      const b=a.button;
      updateZone(a);
      const hidden=!view.covers(a);
      if(b.hidden!==hidden)b.hidden=hidden;
      if(b.hidden)continue;
      const [x,y]=view.toScreen(a.x,a.y);
      if(x!==a.px||y!==a.py||a.scale!==view.scale){
        b.style.left=Math.round(x)+'px';b.style.top=Math.round(y+(a.pinned?28:a.slot===8?15:4)*view.scale)+'px';
        b.style.width=Math.max(38,(a.pinned?59:46)*view.scale)+'px';
        b.style.height=Math.max(40,(a.pinned?91:65)*view.scale)+'px';
        a.px=x;a.py=y;a.scale=view.scale;
      }
    }
    scene.sky=sky;
    Atelier.draw(frame,actors,t,theme,view,focus,scene);
    extras();
    if(lastMini<0||t-lastMini>=.25){drawMini();lastMini=t}
  }
  let screenRatio=1;
  function resize(){
    stopFlight();view.resize(stage.clientWidth,stage.clientHeight);
    screenRatio=globalThis.devicePixelRatio||1;
    const ratio=HubCamera.density(view.w,view.h,screenRatio);
    for(const [canvas,g] of [[$('frame'),frame],[$('back'),backdrop]]){
      const w=Math.round(view.w*ratio),h=Math.round(view.h*ratio);
      if(canvas.width!==w)canvas.width=w;
      if(canvas.height!==h)canvas.height=h;
      g.setTransform(w/view.w,0,0,h/view.h,0,0);
    }
    paintMap();draw();
  }
  function navigate(x,y,zoom=1){
    fly(v=>{v.zoom=zoom;v.center(x,y)});
  }
  $('zone').onchange=()=>{
    const z=+$('zone').value;
    if(z===5)navigate(210,626,1.64);
    else if(z===6)navigate(1325,461,1.48);
    else if(z===7)navigate(334,172,1.63);
    else if(z===8)navigate(1198,172,1.63);
    else if(z===9)navigate(763,1006,1.4);
    else navigate(...HubWorld.destinations[z]);
  };
  $('in').onclick=()=>zoomBy(1.25);
  $('out').onclick=()=>zoomBy(.8);
  $('home').onclick=()=>fly(v=>v.home());
  $('zoom').onclick=()=>{if(view.zoom<.6)fly(v=>v.home());else navigate(map.width/2,map.height/2,0)};
  function jump(e){
    const b=$('mini').getBoundingClientRect();
    view.zoom=Math.max(1,view.zoom);view.center((e.clientX-b.left)/b.width*map.width,(e.clientY-b.top)/b.height*map.height);moveView();
  }
  $('mini').onpointerdown=e=>{if(e.button===0){$('mini').setPointerCapture(e.pointerId);jump(e)}};
  $('mini').onpointermove=e=>{if($('mini').hasPointerCapture(e.pointerId))jump(e)};
  $('toggle').onclick=()=>{
    $('dashboard').hidden=!$('dashboard').hidden;
    $('toggle').setAttribute('aria-expanded',String(!$('dashboard').hidden));
    stage.classList.toggle('wide',$('dashboard').hidden);
    document.body.classList.toggle('wide',$('dashboard').hidden);resize();
  };
  // The pocket atlas reuses the map puppets. Only the current page runs,
  // at most 8 frames/s, and the map takes a break while the book is open.
  const guide=$('guide'),habitats=['Лес','Небо','Река'];
  let habitat=0,folio=0,turn,pictures=[],guideTime=0;
  function flip(){
    clearTimeout(turn);
    if(!guide.open||document.hidden||minimized)return;
    for(const [ctx,k] of pictures)GuildFauna.portrait(ctx,k,guideTime);
    if(db.speed&&!reduced.matches){
      const dt=1/Math.min(db.speed,8);
      guideTime+=dt;
      turn=setTimeout(flip,dt*1000);
    }
  }
  function browse(){
    const choices=GuildFauna.groups[habitat],count=innerWidth<=520?4:8;
    const pages=choices.length/count;
    folio=Math.min(pages-1,folio);
    const start=folio*count;
    $('biomes').replaceChildren(...habitats.map((name,i)=>{
      const tab=node('button','',tr(name)+' · '+GuildFauna.groups[i].length);
      tab.setAttribute('aria-pressed',String(i===habitat));
      tab.onclick=()=>{habitat=i;folio=0;browse()};return tab;
    }));
    $('samples').dataset.habitat=String(habitat);
    pictures=[];
    $('samples').replaceChildren(...choices.slice(start,start+count).map(k=>{
      const b=node('button'),canvas=node('canvas');
      canvas.width=104;canvas.height=74;
      pictures.push([canvas.getContext('2d'),k]);
      b.append(canvas,node('span','',GuildFauna.names[k][GuildText.lang==='en'?1:0]),node('small','',tr(GuildFauna.hint(k))));
      b.onclick=()=>{
        guide.close();
        const [x,y]=GuildFauna.habitat(k);
        scene.guest={k,x,y,at:t};
        if(!db.speed){$('sceneNote').textContent=tr('Выбери частоту анимации');$('sceneNote').hidden=false}
        navigate(x,y,1.87);
        audio.accent('spin');draw();
      };
      return b;
    }));
    $('earlier').disabled=folio===0;$('later').disabled=folio===pages-1;
    $('folio').textContent=(folio+1)+' / '+pages;
    flip();
  }
  $('earlier').onclick=()=>{folio--;browse()};
  $('later').onclick=()=>{folio++;browse()};
  $('fieldBook').onclick=()=>{
    clearTimeout(timer);stopFlight();guide.showModal();browse();
  };
  guide.onclose=()=>{clearTimeout(turn);pictures=[];last=0;nextTick=0;tick()};

  function tick(force=false){
    clearTimeout(timer);
    if(document.hidden||minimized){audio.pause();stopFlight();return}
    audio.resume();
    // A window dragged to a denser monitor keeps its CSS size.
    if((globalThis.devicePixelRatio||1)!==screenRatio)resize();
    if(guide.open){flip();return}
    const now=performance.now(),dt=last?Math.min((now-last)/1000,.2):0;
    last=now;
    if(db.speed)t+=dt;
    for(const a of actors)Atelier.advance(a,t,dt,!db.speed||force);
    if(following&&!flight){
      const target=actors.find(a=>a.id===following);
      if(target){view.center(target.x,target.y-28);paintMap()}
      if(!target?.walking)following=null;
    }
    if(sky.due(t)&&db.speed)changeTheme(theme);
    if(sky.fading)sky.paint(backdrop,map,view,t);
    audio.update(sky,view,t);
    scene.step(actors,t,dt,view,db.talk&&db.speed);
    draw();
    if(db.speed&&!$('editor').open&&!$('newRoom').open){
      const interval=1000/db.speed;
      nextTick=Math.max(now,nextTick>now+interval?now:nextTick)+interval;
      timer=setTimeout(()=>tick(),Math.max(1,Math.round(nextTick-performance.now())));
    }
  }
  let watched,watchTimer;
  const monitor=$('monitor'),output=$('output');
  function clearWatch(){
    watched=null;clearTimeout(watchTimer);output.textContent='';$('terminalMeta').textContent='';
  }
  monitor.onclose=clearWatch;
  $('follow').onclick=()=>{output.scrollTop=output.scrollHeight};
  // Plain text only: titles, colours, cursor moves and direction marks are dropped.
  function screenText(lines){
    return (lines||[]).slice(-60).join('\n')
      .replace(/\x1b[\]PX^_][^\x07\x1b]*(?:\x07|\x1b\\)?|\x1b\[[0-?]*[ -\/]*[@-~]|\x1b[ -\/]*[0-~]/g,'')
      .replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,'').slice(-32768);
  }
  async function readScreen(w){
    if(w!==watched||!monitor.open)return;
    const a=team.find(a=>a.id===w.id);
    if(!a||w.room!==fullId()||w.handle!==(a.handle||a.terminalId)){
      clearWatch();monitor.close();return;
    }
    if(!document.hidden&&!minimized){
      const answer=await bridge.tail(a);
      if(watched!==w||!monitor.open)return;
      const why={gone:tr('Нет активного терминала'),moved:tr('Агент уже в другом проекте'),screen:tr('Экран этого терминала недоступен')};
      $('watchState').textContent=answer.lines?tr('Только чтение · 60 строк'):why[answer.reason]||tr('Терминал не ответил')+(answer.code?' · '+answer.code:'');
      $('watchState').dataset.ok=String(!!answer.lines);
      const plain=screenText(answer.lines);
      if(plain!==output.textContent){
        const bottom=output.scrollHeight-output.scrollTop-output.clientHeight<22;
        output.textContent=plain;
        if(bottom)$('follow').onclick();
      }
    }
    if(w===watched)watchTimer=setTimeout(()=>readScreen(w),1500);
  }
  function watch(a){
    clearWatch();
    watched={room:fullId(),id:a.id,handle:a.handle||a.terminalId};
    $('terminalMeta').textContent=[a.alias,a.agent,a.branch].filter(Boolean).join('  /  ');
    $('watchState').textContent=tr('Подключение…');
    if(!monitor.open)monitor.showModal();
    readScreen(watched);
  }
  const canWatch=a=>!isDemo()&&bridge.readable(a);
  function terminalMenu(el,a){
    if(canWatch(a))el.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();watch(a)};
  }
  function mark(a){
    const hit=node('button','actor');hit.dataset.state=a.state;
    if(a.pinned)hit.dataset.duty=a.role;
    hit.append(node('span','',a.pinned?(a.role==='lead'?'♛ ':'✦ ')+tr(roles[a.role]):a.alias));
    hit.title=a.alias+' · '+tr(roles[a.role]||Hall.jobs[a.job]);
    hit.setAttribute('aria-label',hit.title+' · '+tr(Hall.statuses[a.state]));
    hit.classList.toggle('current',focus===a.id);
    terminalMenu(hit,a);hit.onclick=()=>customize(a);$('buttons').append(hit);a.button=hit;
  }
  function locate(a){
    focus=a.id;
    const target=a.pinned?page:a.page;
    if(page!==target){page=target;actors=[];render()}
    const found=actors.find(b=>b.id===focus);
    if(!found)return;
    for(const b of actors)b.button.classList.toggle('current',b.id===focus);
    for(const b of team){
      b.row?.classList.toggle('current',b.id===focus);
      b.row?.classList.toggle('linked',b.parentId===focus||a.parentId===b.id);
    }
    navigate(found.x,found.y-28,Math.max(1.32,view.zoom));
    if(found.walking)following=found.id;
    if(innerWidth<=800)stage.scrollIntoView({block:'nearest'});
  }
  function updateZone(a){
    if(!a.location)return;
    const zone=a.pinned?0:a.x==null?HubWorld.zone(...HubWorld.spots[a.slot]):HubWorld.zone(a.x,a.y);
    if(a.lastZone===zone)return;
    a.lastZone=zone;
    const occupation=tr(roles[a.role]||Hall.jobs[a.job]);
    const place=a.slot===8?tr('Кухня'):a.slot===10?tr('Звёздный архив'):tr(HubWorld.names(theme)[zone]);
    a.location.textContent=occupation+(zone?' · '+place:'');
    a.location.title=[occupation,a.agent,place].join(' · ');
  }
  function member(a){
    const card=node('div','member');card.dataset.state=a.state;card.classList.toggle('current',focus===a.id);a.row=card;
    const selected=focus&&team.find(b=>b.id===focus);
    card.classList.toggle('linked',!!selected&&(a.parentId===focus||selected.parentId===a.id));
    terminalMenu(card,a);
    const find=node('button','find');
    const av=avatar(a);
    const copy=node('div','copy'),name=node('div','identityLine'),time=node('div','timeLine');
    a.location=node('small');a.lastZone=null;updateZone(a);
    name.append(node('strong','',a.alias),a.location);
    const line=node('div','taskLine',a.title||tr('Без названия задачи'));
    a.age=node('span','age',' · '+HubLog.elapsed(a));
    a.age.title=a.observed?tr('Время наблюдения за статусом'):tr('Время в текущем статусе');
    time.append(node('span','activity',tr(Hall.statuses[a.state])),a.age);
    const meta=node('div','meta',updateModel(a));
    meta.title=tr('Модель и уровень рассуждения. Прочерк означает, что данные отсутствуют.');
    if(a.tool&&a.state==='working')time.append(node('span','tool',' · '+a.tool));
    if(a.pinned)card.dataset.duty=a.role;
    copy.append(name,line,meta,time);
    if(a.branch){const branch=node('div','branch','⑂ '+a.branch);branch.title=a.branch;copy.append(branch)}find.append(av,copy);
    find.title=[a.title||Hall.jobs[a.job],a.agent,updateModel(a),a.tool,a.source].filter(Boolean).join(' · ');find.onclick=()=>locate(a);
    const editBtn=node('button','edit');
    editBtn.innerHTML='<svg viewBox="0 0 24 24"><path d="m4 16 12-12 4 4-12 12-5 1 1-5zM14 6l4 4"/></svg>';
    editBtn.title=tr('Изменить · ')+a.alias;editBtn.setAttribute('aria-label',editBtn.title);editBtn.onclick=()=>customize(a);
    const tools=node('div','rowTools');
    if(canWatch(a)){
      const eye=node('button','edit');
      eye.innerHTML='<svg viewBox="0 0 24 24"><path d="M3 4h18v16H3zM7 9l3 3-3 3m6 0h4"/></svg>';
      eye.title=tr('Экран терминала · ')+a.alias;eye.setAttribute('aria-label',eye.title);eye.onclick=()=>watch(a);
      tools.append(eye);
    }
    tools.append(editBtn);
    card.append(find,tools);$('crew').append(card);
  }
  function list(){
    const crew=$('crew');crew.replaceChildren();
    for(const b of document.querySelectorAll('[data-filter]')){
      const value=b.dataset.filter;
      $(value).textContent=team.filter(a=>HubLog.group(a.state)===value).length;
      b.setAttribute('aria-pressed',String(filter===value));
    }
    $('all').textContent=filter?tr('Снять фильтр'):tr('Все агенты');
    $('all').disabled=!filter;
    const displayed=team.filter(a=>!filter||HubLog.group(a.state)===filter);
    const priority=a=>HubLog.group(a.state)==='waiting'?0:a.role==='lead'?1:a.role==='aide'?2:a.state==='working'?3:4;
    displayed.sort((a,b)=>priority(a)-priority(b));
    for(const a of displayed)member(a);
    if(!displayed.length)crew.append(node('p','',filter?tr('Нет агентов с этим статусом'):tr('Агенты появятся здесь')));
  }
  document.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{
    filter=filter===b.dataset.filter?'':b.dataset.filter;list();
  });
  $('all').onclick=()=>{filter='';list()};
  function showHistory(){
    const ul=$('events');ul.replaceChildren();
    $('history').hidden=events.length<=3;
    $('history').textContent=historyOpen?tr('Свернуть'):tr('Показать все');
    $('history').setAttribute('aria-expanded',String(historyOpen));
    for(const e of events.slice(0,historyOpen?50:3)){
      const li=node('li'),date=new Date(e.at);
      const clock=node('time','',date.toTimeString().slice(0,5));clock.title=date.toLocaleString(GuildText.lang);
      li.dataset.state=e.state;
      li.append(clock,node('span','',(team.find(a=>a.id===e.id)?.alias||GuildText.name(e.name))+' · '+tr(e.text)));ul.append(li);
    }
    if(!events.length)ul.append(node('p','',tr('Пока нет событий')));
  }
  $('history').onclick=()=>{historyOpen=!historyOpen;showHistory()};
  setInterval(()=>{
    if(!minimized&&!document.hidden)for(const a of team)if(a.age)a.age.textContent=' · '+HubLog.elapsed(a);
  },15000);
  function render(){
    const r=room(),key=fullId(),demo=isDemo(),settings=config(),n=r?.agents.length||0;
    const old=key===sceneID?actors:[];
    const changed=key!==sceneID;
    if(changed&&monitor.open){clearWatch();monitor.close()}
    if(changed){stopFlight();quotes=false;selectRoom();scene=new GuildLife.Scene();page=0;sceneID=key;filter='';focus=null;following=null;historyOpen=false;view.home()}
    if(edit&&edit.key!==key)$('editor').close();
    $('rooms').replaceChildren(...rooms().map(v=>new Option(demo&&['caravel','meridian','vault','autumn3'].includes(v.id)?tr(v.name):v.name,v.id)));
    if(demo)$('rooms').add(new Option(tr('＋ Новый проект'),'+'));
    if(!r)$('rooms').add(new Option('Orca',''));
    $('rooms').value=r?.id||'';
    $('rooms').disabled=!demo&&live.length<=1;
    $('add').hidden=!demo;$('refresh').hidden=demo;
    $('demo').hidden=!canConnect;$('demo').textContent=demo?tr('К Orca'):tr('Демо');
    $('source').textContent=demo?tr('Демо'):issue?tr('Нет связи'):'Orca';
    $('source').classList.toggle('live',!demo&&!issue);
    $('notice').textContent=demo||!issue?'':tr(issue)+(issueCode?' ('+issueCode+')':'');
    $('quotes').hidden=demo||bridge.type!=='window'||!r;
    $('mishap').hidden=!demo;
    $('mishap').disabled=!db.speed;
    $('sceneNote').hidden=true;
    $('empty').hidden=n>0;
    $('empty').textContent=demo?tr('Добавь первого персонажа'):issue?tr('Orca недоступна'):r?tr('В этом пространстве пока нет агентов'):tr('Открой проект в Orca');
    $('size').textContent=n;
    const region=settings.region||r?.region||'guild';
    changeTheme(region);
    for(const b of document.querySelectorAll('nav button')){
      b.setAttribute('aria-pressed',String(b.dataset.region===region));b.disabled=!r;
    }
    $('buttons').replaceChildren();
    team=r?Hall.roster(r,settings):[];
    for(const a of team){
      const person=settings.people[a.key];
      a.rawAlias=a.alias;a.rawTitle=a.title;
      if(!person?.alias)a.alias=GuildText.name(a.alias);
      if(demo&&!a.customTitle)a.title=tr(a.title);
    }
    if(!team.some(a=>a.id===focus))focus=null;
    const workers=team.filter(a=>!a.pinned);
    const total=Math.max(1,Math.ceil(workers.length/Hall.capacity));
    page=Math.min(total-1,Math.max(0,page));
    document.querySelector('.pager').hidden=total<2;
    $('page').textContent=(page+1)+' / '+total;
    $('prev').disabled=!page;$('next').disabled=page>=total-1;
    events=log.observe(key,team);
    actors=team.filter(a=>a.pinned||a.page===page);
    scene.observe(team,actors,demo,t);
    for(const a of actors){
      const prev=old.find(b=>b.id===a.id);
      if(prev&&prev.role===a.role)Object.assign(a,{x:prev.x,y:prev.y,dest:prev.dest,path:prev.path,walking:prev.walking});
      else if(old.length&&db.speed&&!a.pinned)Object.assign(a,{x:768,y:794});
      mark(a);
    }
    $('roomInfo').textContent=GuildText.lang==='en'?'On map '+actors.length+' of '+n:'На карте '+actors.length+' из '+n;
    list();showHistory();
    if(edit){
      const updated=r?.agents.find(a=>a.id===edit.id);
      if(!updated)$('editor').close();
      else if(!demo)$('realStatus').textContent=tr(Hall.statuses[updated.state]);
    }
    paintMap();tick(changed);
  }
  document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>{config().region=b.dataset.region;view.home();save();render()});
  $('speed').value=String(db.speed);
  $('speed').onchange=()=>{db.speed=Number($('speed').value);if(!db.speed){sky.finish();stopFlight();paintMap()}last=0;nextTick=0;$('sceneNote').hidden=true;$('mishap').disabled=!db.speed;scene.delivery=null;save();tick()};
  function tags(){
    $('buttons').classList.toggle('noNames',!db.names);
    $('tags').setAttribute('aria-pressed',String(db.names));
  }
  tags();$('tags').onclick=()=>{db.names=!db.names;tags();positionSeats();save()};
  $('full').hidden=!document.fullscreenEnabled;
  $('full').onclick=async()=>{
    try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
    catch{$('notice').textContent=tr('Полноэкранный режим недоступен в этом окне.')}
  };
  $('prev').onclick=()=>{page--;actors=[];view.home();render()};$('next').onclick=()=>{page++;actors=[];view.home();render()};
  $('rooms').onchange=e=>{
    const id=e.target.value;
    if(id==='+'){
      $('rooms').value=room().id;$('roomName').value='';$('newRoom').showModal();clearTimeout(timer);
    }else{db[mode]=id;save();render()}
  };
  fill($('location'),Hall.regions,'guild');
  $('create').onsubmit=e=>{
    e.preventDefault();
    const name=$('roomName').value.trim();if(!name)return;
    db.demo=newId();db.demos.push(Hall.equip(Hall.demo(db.demo,name,$('location').value,3)));
    $('newRoom').close();save();render();
  };
  $('add').onclick=()=>{
    if(!isDemo())return;
    const r=room(),i=r.agents.length;
    r.agents.push({id:newId(),agent:'Агент',title:'Демонстрация',state:'working',stateStartedAt:Date.now()});
    const target=Math.floor(team.filter(a=>!a.pinned).length/Hall.capacity);
    if(page!==target)actors=[];
    page=target;save();render();customize(team[i]);
  };
  $('demo').onclick=()=>{
    mode=isDemo()?'live':'demo';render();
    if(!isDemo())refresh();
    else if(bridge.type==='window')window.webkit.messageHandlers.hearth.postMessage('pause');
  };
  $('refresh').onclick=()=>refresh();
  const labels=['Причёска','Цвет волос','Костюм','Палитра','Аксессуар','Тон кожи'];
  const picks=Hall.keys.map((k,i)=>{
    const label=document.createElement('label'),select=document.createElement('select');
    label.textContent=tr(labels[i]);fill(select,Hall.fields[k],0);
    select.onchange=()=>{edit.look[k]=+select.value;mirror()};
    label.append(select);$('outfit').append(label);return select;
  });
  function mirror(){
    const code=Hall.encode(edit.look);
    $('look').value=code;$('look').setCustomValidity('');
    $('hint').textContent=tr('Метка оркестратора в заголовке задачи или терминала — [look:')+code+']';
    picks.forEach((el,i)=>el.value=String(edit.look[Hall.keys[i]]));
    Atelier.portrait($('avatar').getContext('2d'),edit,144,174);
  }
  function customize(a){
    edit={key:fullId(),id:a.id,look:{...a.look},saveKey:a.key,alias:a.alias,title:a.title};
    $('nickname').value=a.alias;
    const person=config().people[a.key]||{};
    $('duty').value=person.role||'';
    $('model').value=isDemo()?a.model:person.model||'';
    $('effort').value=isDemo()?a.effort:person.effort||'';
    $('realMeta').textContent=isDemo()?'':updateModel(a)+' · '+(tr(roles[a.role])||tr('Исполнитель'))+tr('. Введённые вручную значения заполнят пропуски в данных Orca.');
    $("taskLabel").hidden=!isDemo();$("taskName").value=a.title||""; $("task").textContent=isDemo()?"":a.agent+(a.title?" · "+a.title:"");
    fill($('job'),Hall.jobs,a.job);
    edit.charm=a.charm;fill($('charm'),Hall.charms,a.charm);
    $('statusLabel').hidden=!isDemo();$('remove').hidden=!isDemo();
    $('realStatus').textContent=isDemo()?'':tr(Hall.statuses[a.state]);
    fill($('state'),Hall.statuses,a.state);
    mirror();$('editor').showModal();clearTimeout(timer);
  }
  $('charm').onchange=()=>{edit.charm=+$('charm').value;mirror()};
  $('random').onclick=()=>{
    edit.look=Hall.generate(newId());edit.charm=Hall.hash(newId())%Hall.charms.length;
    $('charm').value=String(edit.charm);mirror();
  };
  $('look').oninput=e=>{
    const look=Hall.decode(e.target.value);
    if(!look){e.target.setCustomValidity(tr('Выбери допустимый шестизначный код'));return}
    edit.look=look;mirror();
  };
  $('profile').onsubmit=e=>{
    e.preventDefault();if(!edit||edit.key!==fullId())return;
    const a=room().agents.find(p=>p.id===edit.id);if(!a)return;
    if(isDemo()){if(a.state!==$("state").value)a.stateStartedAt=Date.now();a.state=$("state").value;if(edit.title!==$("taskName").value.trim()){a.title=$("taskName").value.trim();a.customTitle=true}}
    const role=$('duty').value,model=$('model').value.trim(),effort=$('effort').value.trim();
    if(isDemo())Object.assign(a,{model,effort});
    if(role==='lead'||role==='aide')for(const other of Object.values(config().people))if(other.role===role)other.role='crew';
    config().people[edit.saveKey]={role,model,effort,alias:edit.alias===$('nickname').value.trim()?config().people[edit.saveKey]?.alias:$('nickname').value.trim(),code:Hall.encode(edit.look),charm:edit.charm,job:+$('job').value};
    $('editor').close();edit=null;save();render();
  };
  $('remove').onclick=()=>{
    if(!isDemo()||!edit)return;
    const r=room();r.agents=r.agents.filter(a=>a.id!==edit.id);
    delete config().people[edit.saveKey];
    $('editor').close();edit=null;save();render();
  };
  document.querySelectorAll('.close').forEach(b=>b.onclick=()=>b.closest('dialog').close());
  $('editor').onclose=()=>{edit=null;last=0;tick()};
  $('newRoom').onclose=()=>{last=0;tick()};
  window.hearthHidden=value=>{minimized=value;last=0;tick()};
  document.addEventListener('visibilitychange',()=>{last=0;tick();if(!document.hidden&&!isDemo())refresh?.()});
  let previous;
  function receive(data){
    const json=JSON.stringify(data);if(previous===json)return;
    previous=json;
    const before=room();
    const previousIssue=issue,previousNames=live.map(r=>[r.id,r.name]);
    issue=data.error||data.warning||'';issueCode=data.code||'';
    live=(data.rooms||[]).map(r=>({id:String(r.id),name:String(r.name||'Orca'),preferred:r.preferred,members:r.members||[],agents:Hall.normalize(r.agents)}));
    // Projects where somebody waits for the person come first.
    const urgent=r=>r.agents.some(a=>HubLog.group(a.state)==='waiting')?2:r.agents.length?1:0;
    live.sort((a,b)=>urgent(b)-urgent(a));
    // Program titles get rewritten by terminal UIs. Remember the first valid
    // costume for this session, even if the marker later disappears.
    let changed=false;
    // One room per repository since 0.5. Bring over what was set up per branch, once.
    for(const r of live){
      const key=Hall.roomKey('live',r.id);
      for(const id of r.members){
        const old=db.config[Hall.roomKey('live',id)];
        if(!old||id===r.id||db.config[key]?.from?.includes(id))continue;
        const next=db.config[key]??={people:{}};
        next.region??=old.region;next.weather??=old.weather;
        next.people={...old.people,...next.people};
        (next.from??=[]).push(id);changed=true;
      }
    }
    for(const r of live)for(const a of r.agents){
      if(!a.code)continue;
      const key=Hall.roomKey('live',r.id), person=String(Hall.hash(a.id));
      const settings=db.config[key]??={people:{}};
      if(!settings.people[person]){
        settings.people[person]={code:a.code};
        changed=true;
      }
    }
    if(changed)save();
    if(bridge.type==='window'&&live.length&&!live.some(r=>r.id===db.live)){
      db.live=(live.find(r=>r.preferred)||live.find(r=>r.agents.length)||live[0]).id;
    }
    if(!isDemo()&&(!before||issue!==previousIssue||JSON.stringify(before)!==JSON.stringify(room())||
       JSON.stringify(previousNames)!==JSON.stringify(live.map(r=>[r.id,r.name]))))render();
  }
  $('lang').onchange=()=>{
    db.lang=$('lang').value;GuildText.use(db.lang);
    picks.forEach((el,i)=>{
      if(el.parentNode)el.parentNode.firstChild.nodeValue=tr(labels[i]);
      fill(el,Hall.fields[Hall.keys[i]],el.value);
    });
    fill($('zone'),areaNames(),$('zone').value);
    fill($('location'),Hall.regions,$('location').value);
    talks();soundLabel();if(bridge.type==='window')selectRoom();
    save();render();resize();
  };
  render();
  resize(); if(typeof ResizeObserver!=="undefined")new ResizeObserver(resize).observe(stage);
  else window.addEventListener("resize",resize);
  refresh=bridge.connect(receive);
})();
