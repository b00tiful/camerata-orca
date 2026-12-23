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
  // The stock demo teams were renamed for 1.0.0: a saved one moves over with everything set up in it.
  for(const r of db.demos||[])if(!['caravel','autumn3','vault','meridian'].includes(r.id)&&r.agents.some(a=>a.id==='demo-5')){
    const fresh=Hall.demoRooms().find(o=>o.region===r.region),was=Hall.roomKey('demo',r.id),now=Hall.roomKey('demo',fresh?.id);
    if(!fresh||db.demos.some(o=>o.id===fresh.id))continue;
    if(db.config[was]){db.config[now]=db.config[was];delete db.config[was]}
    if(db.demo===r.id)db.demo=fresh.id;
    r.id=fresh.id;r.name=fresh.name;
  }
  if(!(db.edition>=4)&&db.demos){
    for(const r of db.demos)if(['caravel','autumn3','vault','meridian'].includes(r.id))Hall.equip(r);
  }
  // Before 0.6 three agents of four had no companion, and saving the wardrobe wrote that down.
  if(!(db.edition>=5))for(const c of Object.values(db.config))for(const [key,p] of Object.entries(c.people||{}))
    if(p.charm===0&&key%4)delete p.charm;
  db.edition=5;
  db.demos??=Hall.demoRooms();
  // Replace the old stock demo label only. Live model ids always come from their provider.
  for(const r of db.demos){
    const gem=r.agents.find(a=>a.id==='demo-3'&&a.agent==='Gemini'&&a.model==='Gemini Pro');
    if(gem&&!db.config['demo:'+r.id]?.people?.[Hall.hash(gem.id)]?.model)
      gem.model='Gemini '+(r.id==='meridian'?'Carbon':r.id==='vault'?'Hydrogen':'Neon');
  }
  db.speed??=matchMedia('(prefers-reduced-motion: reduce)').matches?0:24;
  db.talk??=true;
  let scene=new GuildLife.Scene(),lastMini=-1,nextTick=0;
  db.names??=true;
  let mode=canConnect?'live':'demo',live=[],issue='',issueCode='',page=0;
  let t=.32,timer,last=0,actors=[],sceneID,edit,refresh,minimized=false;
  let theme,focus=null,following=null,filter='',historyOpen=false,events=[],team=[],raf=0;
  const log=new HubLog.Journal();
  const newId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2);
  let quotes=false,looked=false;
  GuildPaths.shuffle(Date.now()%4e9);
  function selectRoom(){
    if(bridge.type!=='window')return;
    const id=isDemo()?'':room()?.id||'';
    window.webkit.messageHandlers.hall.postMessage('room:'+JSON.stringify({id,quotes}));
  }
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
  const sky=new GuildWeather.Sky(0),audio=new GuildSound();
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const smooth=()=>!!db.speed&&!reduced.matches&&!minimized&&!document.hidden;
  let journey=null,quiet=null,figures=[],star=null;
  const point=a=>[a.x,a.y-50];
  const needs=a=>a.state==='waiting'||a.state==='blocked';
  const outside=a=>quiet!=null&&!needs(a)&&HubWorld.zone(a.x,a.y)!==quiet;
  sky.figures=(g,box,clock,power)=>{
    if(!figures.length||power<.15)return;
    g.save();g.translate(192,-396);
    if(power<1)g.globalAlpha=power;
    GuildJourney.stars(g,figures,clock,power,true);g.restore();
  };
  function modes(){
    $('trail').setAttribute('aria-pressed',String(!!journey));
    $('quiet').setAttribute('aria-pressed',String(quiet!=null));
    $('journey').hidden=!journey;
    audio.quiet(quiet!=null);
    if(!journey)return;
    const {route,index}=journey,stop=route[index],a=team.find(b=>b.id===stop?.id);
    $('nextStop').hidden=!a;
    $('routeText').textContent=a?[(index+1)+'/'+route.length,stop.back?'↩ '+a.alias:a.alias,needs(a)?tr('Нужен ответ'):tr(Hall.statuses[a.state])].join(' · '):tr('Нет связанных задач');
  }
  function finishTrail(){journey=null;modes()}
  function nextStop(){
    if(!journey)return;
    const j=journey,previous=actors.find(b=>b.id===j.route[j.index]?.id);
    let target;
    while(++j.index<j.route.length){
      target=team.find(b=>b.id===j.route[j.index].id);
      if(target)break;
    }
    if(!target){finishTrail();draw();return}
    j.from=previous&&point(previous);j.at=t;
    modes();
    const otherPage=!target.pinned&&target.page!==page;
    if(otherPage||!j.from||!smooth()){
      j.from=null;locate(target);
    }else{
      stopFlight();focus=target.id;list();draw();
    }
  }
  function travel(){
    if(!journey?.route.length)return;
    const j=journey,a=actors.find(b=>b.id===j.route[j.index]?.id);
    if(!a){finishTrail();return}
    if(!smooth())return;
    const elapsed=t-j.at;
    if(j.from&&elapsed<2.8){
      const u=Math.min(1,elapsed/2.8),p=u*u*(3-2*u),[x,y]=point(a);
      view.center(j.from[0]+(x-j.from[0])*p,j.from[1]+(y-j.from[1])*p-240*p*(1-p));
      paintMap();
    }else if(elapsed>=2.8&&j.from){
      j.from=null;view.center(...point(a));paintMap();
    }
    if(!needs(a)&&elapsed>=5.8)nextStop();
  }
  $('trail').onclick=()=>{
    if(journey){finishTrail();stopFlight();draw();return}
    quiet=null;
    const route=GuildJourney.itinerary(team,focus);
    if(!route.length){
      $('sceneNote').textContent=tr('Нет связанных задач');$('sceneNote').hidden=false;
      modes();draw();return;
    }
    $('sceneNote').hidden=true;
    journey={route,index:-1,at:t};
    nextStop();
  };
  $('nextStop').onclick=nextStop;
  $('endTrail').onclick=()=>{finishTrail();stopFlight();draw()};
  $('quiet').onclick=()=>{
    finishTrail();stopFlight();
    if(quiet!=null)quiet=null;
    else{
      const a=actors.find(b=>b.id===focus);
      quiet=HubWorld.zone(a?.x??view.x,a?.y??view.y);
      navigate(...HubWorld.destinations[quiet],1.1);
    }
    modes();draw();
  };
  $('visitTown').onclick=()=>{cabinet.close();finishTrail();quiet=null;modes();navigate(760,872,1.05)};
  // The strings between the stars breathe while the cabinet is open.
  function chart(){
    const canvas=$('atlas'),g=canvas.getContext('2d'),k=canvas.width/640;
    g.setTransform(k,0,0,k,0,0);g.clearRect(0,0,640,176);g.fillStyle='#b9caff66';
    for(let i=0;i<142;i++)g.fillRect((i*183)%640,(i*i*17+31*i)%175,1.6,1.6);
    const chosen=figures.find(p=>p.item===star),lit=chosen&&GuildJourney.chain(figures,chosen);
    GuildJourney.stars(g,figures,t,1,false,lit&&new Set(lit));
    return [chosen,lit];
  }
  function atlas(){
    const count=config().ledger?.completed||0;
    const milestones=GuildVillage.milestones;
    const next=milestones.find(([n])=>n>count);
    const canvas=$('atlas'),density=Math.min(2,globalThis.devicePixelRatio||1);
    canvas.width=Math.round(640*density);canvas.height=Math.round(176*density);
    const links=$('starLinks');links.replaceChildren();
    for(const {x,y,item} of figures){
      const b=node('button','starHit'),hero=team.find(a=>a.key===item.hero);
      b.style.left=x/6.4+'%';b.style.top=y/1.76+'%';
      b.title=(hero?.alias||tr(Hall.jobs[item.job]))+' · '+tr(['Бронза','Серебро','Золото'][item.grade])+' · '+new Date(item.at).toLocaleDateString(GuildText.lang);
      b.setAttribute('aria-label',b.title);
      b.classList.toggle('lit',item===star);
      b.onclick=()=>{
        star=star===item?null:item;atlas();
      };
      links.append(b);
    }
    starCard(...chart());
    [...$('honours').children].forEach((li,i)=>li.classList.toggle('starred',!!star&&scene.trophies[i]===star));
    $('progressText').textContent=tr('Завершено')+' · '+count+'  /  '+(next?tr('Дальше')+' · '+tr(next[1])+' ('+next[0]+')':tr('Все украшения открыты'));
    $('visitTown').hidden=!count;
  }
  // Nine steps of a long chain, always with the chosen one among them.
  const around=(list,chosen)=>{const i=Math.max(0,Math.min(list.length-9,list.indexOf(chosen)-4));return list.slice(i,i+9)};
  // The star that was clicked: whose it is, what it is a part of, and the way to the hero.
  function starCard(chosen,lit){
    $('starInfo').hidden=!chosen;if(!chosen)return;
    const {item}=chosen,hero=team.find(a=>a.key===item.hero),name=key=>team.find(a=>a.key===key)?.alias;
    $('starFace').replaceChildren(hero?avatar(hero):GuildTrophies.canvas(item.job,item.grade,48,theme));
    $('starName').textContent=hero?.alias||tr(Hall.jobs[item.job]);
    $('starMeta').textContent=[GuildTrophies.names[item.job][{ru:0,en:1,fr:2}[GuildText.lang]],tr(['Бронза','Серебро','Золото'][item.grade]),
      new Date(item.at).toLocaleString(GuildText.lang,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})].join(' · ');
    $('starChain').replaceChildren(...around(lit.slice().sort((a,b)=>a.item.at-b.item.at),chosen).map(p=>{
      const b=node('button',p===chosen?'on':'',name(p.item.hero)||tr(Hall.jobs[p.item.job]));
      b.type='button';b.title=new Date(p.item.at).toLocaleString(GuildText.lang);
      b.onclick=()=>{star=p.item;atlas()};return b;
    }));
    $('starGo').hidden=!hero;$('starGo').onclick=()=>{cabinet.close();locate(hero)};
  }
  let flight=null;
  const view=HubCamera.attach(stage,moveView,()=>{stopFlight();if(journey)finishTrail()},zoomBy);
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
    $('weather').title=(sky.mode==='auto'?tr('Авто · цикл дня и ночи')+' · ':'')+current;
    $('skyName').textContent=current;
    $('sky').dataset.mood=sky.mood;
    $('sky').dataset.auto=String(sky.mode==='auto');
  }
  function updateMini(){
    const small=thumb.getContext('2d');
    small.imageSmoothingEnabled=true;sky.thumb(small,map,192,144);lastMini=-1;
  }
  const areaNames=()=>[...HubWorld.names(theme),'Кухня','Звёздный архив','Лесная опушка','Восточная поляна','Речной берег',
    ...(theme==='cave'?['Кристальные своды','Глубинное озеро']:theme==='lab'?['Верхние станции','Дальние платформы']:['Горные вершины','Речные острова'])];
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
  function currentArea({x,y,side}){
    if(side)return side<0?10:11;
    if(y<292&&x<420)return 7;
    if(y<292&&x>1120)return 8;
    if(y>963)return 9;
    if(x<407&&y>600&&y<770)return 5;
    if(x>1122&&y>301&&y<510)return 6;
    return HubWorld.zone(x,y);
  }
  function paintMap(){
    lastMini=-1;
    landmarks();placeSeats();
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
  const cabinet=$('cabinet');
  cabinet.onclose=()=>{star=null};
  function fillCabinet(){
    atlas();
    const records=config().ledger?.items||[],lang={ru:0,en:1,fr:2}[GuildText.lang];
    const rows=$('honours');rows.replaceChildren();
    $('tally').textContent=tr('За семь дней')+' · '+records.length;
    if(!records.length)rows.append(node('p','',tr('Заверши задачу, чтобы получить первый трофей.')));
    for(const entry of records){
      const hero=team.find(a=>a.key===entry.hero);
      const li=node('li','award'),copy=node('div','');
      const grade=tr(['Бронза','Серебро','Золото'][entry.grade]);
      const title=GuildTrophies.names[entry.job][lang];
      const name=hero?.alias||tr(Hall.jobs[entry.job]);
      const date=new Date(entry.at).toLocaleString(GuildText.lang,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
      const time=entry.min<1?'<1':Math.round(entry.min);
      const badge=GuildTrophies.canvas(entry.job,entry.grade,48,theme);
      li.dataset.grade=entry.grade;
      const owner=node(hero?'button':'strong','owner',name);
      if(hero)owner.onclick=()=>{cabinet.close();locate(hero)};
      copy.append(node('strong','',title+' · '+grade),owner,
        node('small','',date+' · '+time+' '+tr('мин')+' · '+tr('Ходов')+' '+entry.turns));
      li.append(badge,copy);rows.append(li);
    }
  }
  function openCabinet(){
    if(GuildLedger.prune(config())){scene.trophies=config().ledger.items;figures=GuildJourney.constellation(scene.trophies);save()}
    fillCabinet();cabinet.showModal();
  }
  $('awards').onclick=openCabinet;
  let foreign=[],partial=false,catalogPage=0;
  const books={live:GuildDirectory.open(bridge,'live'),demo:GuildDirectory.open(bridge,'demo')};
  const directory=$('directory'),projectFilter=$('agentProject');
  function track(){
    const demo=isDemo(),book=books[mode];if(!book.ready)return;
    // A lone branch that answers for the whole project may not enter the book as a project of its own.
    // Whoever worked in a branch that is closed by now joins the team of the open project.
    const joined=r=>({...r,agents:[...r.agents,...(foreign.find(f=>f.id===r.id)?.agents||[]).filter(a=>!r.agents.some(b=>b.id===a.id))]});
    const data=demo?db.demos:[...live.filter(r=>!issueCode||book.rows.some(b=>b.project===r.id)).map(joined),...foreign.filter(f=>!live.some(r=>r.id===f.id))];
    const projects=data.map(r=>{
      const stored=db.config[Hall.roomKey(mode,r.id)],settings={...stored,people:{...stored?.people}};
      return {id:r.id,name:r.name,agents:Hall.roster(r,demo?settings:book.recall(r.id,r.agents,settings),!demo)};
    });
    const heard=new Set(projects.map(p=>p.id)),own=new Set(live.map(r=>r.id));
    const changed=book.observe(projects,id=>!demo&&(!heard.has(id)?partial||!!issue:own.has(id)&&!!issue));
    if(changed)book.save().catch(()=>{$('notice').textContent=tr('Настройки доступны до закрытия окна. Хранилище недоступно.')});
    if(directory.open)showDirectory();
  }
  function showDirectory(){
    const book=books[mode],rows=book.rows,project=projectFilter.value;
    const titled=a=>isDemo()?tr(a.name):a.name,projects=new Map(rows.map(a=>[a.project,titled(a)]));
    const names=[...projects.values()];
    projectFilter.replaceChildren(new Option(tr('Все проекты'),''),...[...projects].sort((a,b)=>a[1].localeCompare(b[1])).map(([id,name])=>
      new Option(names.indexOf(name)===names.lastIndexOf(name)?name:name+' · '+Hall.hash(id).toString(36).slice(-4),id)));
    projectFilter.value=projects.has(project)?project:'';
    // A name given by hand stays as it is, the others follow the language like on the map.
    const called=a=>db.config[Hall.roomKey(mode,a.project)]?.people?.[parseInt(a.key,36)]?.alias||GuildText.name(a.alias);
    const list=book.select(projectFilter.value,$('agentPeriod').value,$('findAgent').value,called);
    const limit=12,pages=Math.max(1,Math.ceil(list.length/limit));
    catalogPage=Math.min(catalogPage,pages-1);
    $('agentStats').textContent=tr('Сейчас')+' '+book.size+'   ·   '+tr('Проектов')+' '+projects.size+'   ·   '+tr('Найдено')+' '+list.length+' / '+rows.length;
    const format=new Intl.DateTimeFormat(GuildText.lang,{dateStyle:'short',timeStyle:'short'});
    const cards=list.slice(catalogPage*limit,(catalogPage+1)*limit).map(a=>{
      const when=book.status(a),card=node('article',when==='now'?'current':''),body=node('div'),head=node('div','catalogName');
      head.append(node('strong','',called(a)),node('small','',tr(when==='now'?Hall.statuses[book.state(a)]||'Сейчас':when==='unknown'?'Нет данных':'В архиве')));
      body.append(head,node('div','origin',titled(a)+(a.branch?' · '+a.branch:'')),
        node('div','equipment',[a.agent,a.model||'—',a.effort||'—'].join(' · ')),
        node('small','',format.format(a.first)+(a.last>a.first?' → '+format.format(a.last):'')));
      card.append(avatar({...a,look:Hall.decode(a.code)}),body);
      return card;
    });
    $('agentCards').replaceChildren(...cards);$('agentsPage').textContent=(catalogPage+1)+' / '+pages;
    $('agentsBack').disabled=!catalogPage;$('agentsNext').disabled=catalogPage+1>=pages;
    $('agentPrivacy').textContent=tr('Локальная история с первого наблюдения. Даты первого и последнего появления.')+
      (!isDemo()&&(partial||issue)?' '+tr('Часть проектов недоступна.'):'');
  }
  function openDirectory(){
    catalogPage=0;track();showDirectory();directory.showModal();
  }
  $('directoryOpen').onclick=openDirectory;
  $('findAgent').oninput=projectFilter.onchange=$('agentPeriod').onchange=()=>{catalogPage=0;showDirectory()};
  $('agentsBack').onclick=()=>{catalogPage--;showDirectory()};
  $('agentsNext').onclick=()=>{catalogPage++;showDirectory()};
  // What the thing above the command desk does in each world.
  const arches={guild:'Впустить листья',vesper:'Зажечь витраж',cave:'Разбудить грот',lab:'Запустить портал'};
  // A frame of map pixels goes round whatever the pointer or the keyboard has reached.
  function touch(el,spot){
    const on=()=>{scene.hot=spot;draw()},off=()=>{if(scene.hot===spot){scene.hot=null;draw()}};
    el.onpointerenter=on;el.onpointerleave=off;el.onblur=off;el.onfocus=()=>{if(el.matches?.(':focus-visible'))on()};
  }
  const spots=[
    ['board',662,433,33,'Рассмотреть доску команды'],
    ['gust',768,366,47,'Впустить листья'],
    ['spin',768,150,32,'Раскрутить планеты'],
    ['fire',155,424,22,'Раздуть огонь'],
    ['cat',1401,410,19,'Погладить кота'],
    ['feed',340,200,41,'Оставить ягоды'],['play',1196,200,41,'Оставить ягоды'],
    ['trophies',...GuildTrophies.spot,'Полка трофеев'],
    ['directory',1325,299,37,'Архив агентов'],
    ['desk',767,500,19,'Карта пяти зон'],['bell',842,498,13,'Кто ждёт ответа']
  ].map(([key,x,y,r,title])=>{
    const el=node('button','hotspot');
    if(key==='trophies')el.onpointermove=e=>{
      const rect=el.getBoundingClientRect(),scale=view.scale;
      const x=(e.clientX-rect.left-rect.width/2)/scale+24;
      const y=(e.clientY-rect.top-rect.height/2)/scale+24;
      const item=scene.trophies?.[Math.floor(y/14.75)*5+Math.floor(x/9.75)];
      if(!item||x<0||x>=48.75||y<0||y>=59){el.title=tr(title);return}
      const hero=team.find(a=>a.key===item.hero);
      el.title=[GuildTrophies.names[item.job][{ru:0,en:1,fr:2}[GuildText.lang]],hero?.alias||tr(Hall.jobs[item.job]),new Date(item.at).toLocaleString(GuildText.lang)].join(' · ');
    };
    if(key==='desk')el.onpointermove=e=>{el.zone=deskZone(el,e);el.title=zoneTitle(el.zone)};
    const spot={key,el,x,y,r,title,at:[x,y,r]};touch(el,spot);
    el.onclick=e=>{
      if(key==='directory')return openDirectory();
      if(key==='board')return openPlan();
      if(key==='bell')return nextCall();
      if(key==='desk'){
        // From the keyboard the map leads to the zone that needs a person most.
        const busiest=['waiting','working','done'].map(s=>scene.zones?.findIndex(z=>z.state===s)).find(i=>i>=0);
        return navigate(...HubWorld.destinations[e?.detail?deskZone(el,e):busiest??0]);
      }
      if(key==='trophies')return openCabinet();
      if(!db.speed){$('sceneNote').textContent=tr('Выбери частоту анимации');$('sceneNote').hidden=false;return}
      scene[key]=t;audio.accent(key==='gust'?theme:key);draw();
    };
    stage.append(el);return spot;
  });
  function landmarks(){
    for(const spot of spots){
      const {el}=spot,title=spot.key==='gust'?arches[theme]||spot.title:spot.title;
      // The guild layout has bellows. The other themes use the fireplace itself.
      const [x,y,r]=spot.key==='fire'&&theme!=='guild'&&theme!=='vesper'?[211,366,26]:spot.key==='cat'?[...HubWorld.anchors.archive.cat,19]:[spot.x,spot.y,spot.r];
      const [u,v]=view.toScreen(x,y);spot.at=[x,y,r];
      el.hidden=u<0||v<0||u>view.w||v>view.h||view.zoom<.55;
      el.title=tr(title);el.setAttribute('aria-label',el.title);
      if(el.hidden)continue;
      const size=Math.max(25,r*2*view.scale);
      el.style.width=(spot.key==='desk'?76*view.scale:size)+'px';el.style.height=size+'px';
      if(spot.key==='bell'){
        const waits=team.filter(needs);
        if(waits.length)el.title=tr('Ждут тебя')+': '+waits.map(a=>a.alias).join(', ');
        el.setAttribute('aria-label',el.title);
      }
      el.style.transform='translate('+roundPx(u)+'px,'+roundPx(v)+'px) translate(-50%,-50%)';
    }
  }
  const roundPx=Math.round;
  function deskZone(el,e){
    const box=el.getBoundingClientRect(),u=(e.clientX-box.left)/box.width,v=(e.clientY-box.top)/box.height;
    return v<.3?3:v>.72?4:u<.31?1:u>.69?2:0;
  }
  function zoneTitle(i){
    const z=scene.zones?.[i],name=tr(HubWorld.names(theme)[i]);
    return !z?.state?name+' · '+tr('Свободно'):name+' · '+[['working','В работе'],['waiting','Ждут тебя'],['done','Отдых']].filter(([k])=>z[k]).map(([k,label])=>tr(label)+' '+z[k]).join(' · ');
  }
  const calls=()=>team.filter(needs).sort((a,b)=>a.since-b.since);
  // The bell on the desk: first whoever has waited longest, then the next one.
  function nextCall(){
    const list=calls();
    scene.rung=t;
    if(list.length)locate(list[(list.findIndex(a=>a.id===focus)+1)%list.length]);
    else{$('sceneNote').textContent=tr('Никто не ждёт');$('sceneNote').hidden=false;draw()}
  }
  // Marks at the edge of the map for those who wait outside the window or on another page.
  // They only point. The camera moves after a click.
  const marks=new Map();
  function callers(){
    const box=$('callers'),list=pick?[]:calls(),short=slim;
    const near=list.map(a=>actors.find(b=>b.id===a.id)).filter(a=>a?.x!=null),far=list.filter(a=>!a.pinned&&a.page!==page);
    const out=GuildSignals.markers(view,near,short?{l:27,r:27,t:27,b:27}:{l:34,r:34,t:84,b:84}).slice(0,5);
    for(const m of out)if(!short&&m.x<196&&m.y>view.h-172){if(m.x<60)m.y=view.h-172;else m.x=196}
    if(far.length)out.push({x:view.w/2,y:view.h-(journey?124:short?30:44),angle:null,ids:far.map(a=>a.id)});
    const keep=new Set();
    for(const m of out){
      const a=team.find(b=>b.id===m.ids[0]),id=(m.angle==null?'page ':'')+a.key+Hall.encode(a.look)+a.charm;keep.add(id);
      let el=marks.get(id);
      if(!el){
        el=node('button','caller');el.type='button';
        el.append(node('i','ray'),avatar(a),node('b'),node('span'));el.children[2].hidden=el.children[3].hidden=true;marks.set(id,el);box.append(el);
      }
      const [ray,,count,name]=el.children;
      const names=m.ids.map(k=>team.find(b=>b.id===k).alias),said=m.ids.length>1?'+'+(m.ids.length-1):'';
      if(count.textContent!==said){count.textContent=said;count.hidden=!said}
      const label=m.angle==null?a.alias+' · '+tr('стр.')+' '+(a.page+1):'';
      if(name.textContent!==label){name.textContent=label;name.hidden=!label}
      ray.hidden=m.angle==null;
      if(m.angle!=null)ray.style.transform='rotate('+Math.round(m.angle*180/Math.PI)+'deg)';
      const title=names.slice(0,4).join(', ')+' · '+tr(m.ids.length>1?'Ждут тебя':'Ждёт ответа')+' · '+HubLog.elapsed(a);
      if(el.title!==title){el.title=title;el.setAttribute('aria-label',title)}
      el.onclick=()=>locate(a);
      el.style.transform='translate('+roundPx(m.x)+'px,'+roundPx(m.y)+'px) translate(-50%,-50%)';
    }
    for(const [id,el] of marks)if(!keep.has(id)){marks.delete(id);el.remove?.()}
    for(const [id,test] of [['prev',a=>a.page<page],['next',a=>a.page>page]]){
      const n=far.filter(test).length;
      if($(id).dataset.wait!==String(n||''))$(id).dataset.wait=String(n||'');
    }
  }
  // Choosing a workplace: the whole hub opens, a place lights up under the pointer and a
  // click settles the agent there. Escape, another project or a new page end the choice.
  let pick=null;
  const seats=HubWorld.spots.map(([x,y],i)=>{
    const el=node('button','seat'),label=node('span');
    el.type='button';el.hidden=true;el.append(label);
    el.onpointerenter=el.onfocus=()=>{if(pick&&pick.spot!==i){pick.spot=i;draw()}};
    el.onpointerleave=el.onblur=()=>{if(pick?.spot===i){pick.spot=-1;draw()}};
    el.onclick=()=>settleAt(i);
    stage.append(el);return {el,label,x,y};
  });
  function placeName(i){
    const area=k=>currentArea({x:seats[k].x,y:seats[k].y}),same=seats.map((_,k)=>k).filter(k=>area(k)===area(i));
    return tr(areaNames()[area(i)])+(same.length>1?' · '+tr('место')+' '+(same.indexOf(i)+1):'');
  }
  function placeSeats(){
    for(const {el,x,y} of seats){
      const [u,v]=view.toScreen(x,y-22);
      el.hidden=!pick||u<0||v<0||u>view.w||v>view.h;
      if(el.hidden)continue;
      el.style.width=Math.max(30,96*view.scale)+'px';el.style.height=Math.max(30,82*view.scale)+'px';
      el.style.transform='translate('+roundPx(u)+'px,'+roundPx(v)+'px) translate(-50%,-50%)';
    }
  }
  function labelSeats(){
    const hero=actors.find(a=>a.id===pick.id);
    $('pickerText').textContent=hero.alias+': '+tr('выбери место на карте');
    seats.forEach(({el,label},i)=>{
      const guest=actors.find(a=>!a.pinned&&a.slot===i);
      label.textContent=placeName(i)+'\n'+(guest===hero?tr('Текущее место'):guest?tr('Сейчас здесь')+': '+guest.alias:tr('Свободно'));
      el.setAttribute('aria-label',label.textContent.replace('\n','. '));
    });
  }
  function stopPick(){
    if(!pick)return;
    pick=null;$('picker').hidden=true;stage.classList.remove('picking');placeSeats();
  }
  function choosePlace(id){
    const a=team.find(a=>a.id===id);
    if(!a||a.pinned)return;
    if(page!==a.page){page=a.page;actors=[];render()}
    pick={key:fullId(),id,spot:-1};focus=id;
    $('sceneNote').hidden=true;$('picker').hidden=false;stage.classList.add('picking');
    labelSeats();navigate(map.width/2,map.height/2,Math.min(view.w/map.width,view.h/map.height)/view.base);
    if(innerWidth<=800)stage.scrollIntoView({block:'nearest'});
  }
  function settleAt(i){
    const a=pick&&team.find(a=>a.id===pick.id);
    if(!a)return stopPick();
    const people=config().people;
    // One place, one owner: whoever was assigned here before returns to the automatic choice.
    for(const b of team)if(b!==a&&b.page===a.page&&b.place===i&&people[b.key])delete people[b.key].place;
    (people[a.key]??={}).place=i;
    stopPick();save();render();
    const hero=actors.find(b=>b.id===a.id);
    if(hero){hero.called=t;tick()}
    navigate(seats[i].x,seats[i].y-28,1);
  }
  $('pickerStop').onclick=()=>{stopPick();draw()};
  document.addEventListener('keydown',e=>{if(pick&&e.key==='Escape'){stopPick();draw()}});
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
    const order=scene.delivery;
    if(!isDemo()&&(!order||order.auto)){
      liveSpeech();return;
    }
    for(const id of ['speechB','speechC'])$(id).hidden=true;
    let speaker=scene.speech&&actors.find(a=>a.id===scene.speech.id&&!outside(a)),message=tr(scene.speech?.text);
    if(order&&!order.auto){
      speaker=w;
      message=order.arrived?GuildText.name(order.name)+tr(', чай готов!'):tr('Завариваю чай с мятой…');
    }
    $('speech').hidden=!placeMessage($('speech'),speaker,message,[]);
  }
  const bubbles=['speech','speechB','speechC'].map($),utterances=new Map();
  function clearSpeech(){
    utterances.clear();
    for(const el of bubbles){el.hidden=true;el.textContent='';el.fullText='';el.onclick=null}
    if($('excerpt').open)$('excerpt').close();
    $('excerptBody').textContent='';
  }
  $('excerpt').onclose=()=>{$('excerptBody').textContent=''};
  function placeMessage(el,a,message,rects){
    if(!a||!message)return false;
    const [x,y]=view.toScreen(a.x,a.y-(a===scene.waiter?48:a.pinned?76:87));
    if(x<10||x>view.w-10||y<35||y>view.h-12)return false;
    const width=Math.min(236,view.w-22),cx=Math.max(width/2+6,Math.min(view.w-width/2-6,x));
    const bottom=Math.max(142,y);
    if(bottom>view.h-12||rects.some(r=>Math.abs(r.x-cx)<width+8&&Math.abs(r.y-bottom)<114))return false;
    rects.push({x:cx,y:bottom});
    const display=message.length>116?message.slice(0,113).trim()+'…':message;
    if(el.fullText!==message||el.owner!==a.id||el.hidden){
      el.fullText=message;
      el.owner=a.id;el.textContent=display;
      el.onclick=()=>{
        $('speakerName').textContent=a.alias||tr('Плюш • Заказать чай');
        $('excerptBody').textContent=message;$('excerpt').showModal();
      };
    }
    el.style.transform='translate('+Math.round(cx)+'px,'+Math.round(bottom)+'px) translate(-50%,-100%)';
    return true;
  }
  // Keep only the newest progress per hero in memory. A line that was off camera
  // or behind another one stays eligible until it can actually be read.
  function observeSpeech(){
    if(!db.talk||!db.speed||isDemo())return;
    for(const a of team){
      const prev=utterances.get(a.id);
      if(!a.note)continue;
      if(prev?.text===a.note){prev.next=null;continue}
      if(prev?.next?.text===a.note)continue;
      // The pause counts from the hero's last words, also when a waiting line is replaced.
      const line={text:a.note,at:t,read:0,last:-1,after:!prev?-Infinity:prev.last>=0?prev.last:prev.after};
      // A line being read is not cut short, the newest one waits for it.
      if(prev&&onScreen(prev))prev.next=line;else utterances.set(a.id,line);
    }
    for(const id of utterances.keys())if(!team.some(a=>a.id===id))utterances.delete(id);
  }
  const onScreen=line=>line.last>=0&&t-line.last<1&&line.read<10;
  function liveSpeech(){
    let used=0;
    const boxes=[];
    for(const [id,line] of utterances)if(line.next&&!onScreen(line))
      utterances.set(id,Object.assign(line.next,{after:line.last}));
    if(db.talk&&db.speed){
      const lines=actors.map(a=>[a,utterances.get(a.id)]).filter(([,line])=>line&&t>=line.after+(db.cadence||0)&&t-line.at<100);
      lines.sort((a,b)=>b[1].last-a[1].last||a[1].at-b[1].at);
      for(const [a,line] of lines){
        if(outside(a))continue;
        if(used===3)break;
        if(line.read>=12){
          if(t-line.last<Math.max(9,db.cadence||0)||line.repeat||a.state!=='working')continue;
          line.read=0;line.repeat=true;
        }
        if(placeMessage(bubbles[used],a,line.text,boxes)){
          line.read+=line.last<0?0:Math.min(.25,t-line.last);line.last=t;
          bubbles[used++].hidden=false;
        }
      }
    }
    for(;used<bubbles.length;used++)bubbles[used].hidden=true;
  }
  const messenger={key:'porter',get at(){return [scene.waiter.x,scene.waiter.y+3,20]}};touch($('porter'),messenger);
  $('porter').onclick=()=>{
    if(!db.speed){$('sceneNote').hidden=false;$('sceneNote').textContent=tr('Для доставки чая включи анимацию');return}
    const near=actors.filter(a=>a.y>=396&&a.y<748);
    scene.order(t,near,focus);audio.accent("tea");draw();
  };
  $('mishap').onclick=()=>{
    if(!isDemo()||!db.speed)return;
    const hero=actors.find(a=>a.id===focus)||actors.find(a=>a.state==='working'&&!a.pinned);
    if(hero){navigate(hero.x,hero.y,1);scene.spill(t,actors,hero.id)}
  };
  function talks(){
    $('cadence').hidden=isDemo()||bridge.type==='web'||!db.talk;
    $('talk').setAttribute('aria-pressed',String(db.talk));
    $('talk').title=db.talk?tr('Скрыть реплики'):tr('Показывать короткие реплики');
  }
  talks();
  $('cadence').value=String(db.cadence||0);
  $('cadence').onchange=()=>{db.cadence=Number($('cadence').value);save()};
  $('talk').onclick=()=>{
    db.talk=!db.talk;quotes=db.talk;clearSpeech();selectRoom();talks();save();observeSpeech();list();refresh?.();tick();
  };
  function updateModel(a){
    const parts=[a.model||tr('Модель —'),a.effort?tr('Усилие ')+a.effort:tr('Усилие —')];
    return parts.join('  ·  ');
  }
  // The board from the command stage, large. Everything on it is the current team.
  const plan=$('plan');
  let cards=[],traced=null;
  function note(a){
    const el=node('button','note'),text=node('div');el.type='button';
    const pic=node('canvas');pic.width=56;pic.height=60;pic.getContext('2d').drawImage(avatar(a),0,0);
    el.style.setProperty?.('--tone',GuildCurios.tint[a.state]);
    text.append(node('strong','',(a.role==='lead'?'♛ ':a.role==='aide'?'✦ ':'')+a.alias),node('small','',' · '+HubLog.elapsed(a)),node('p','',a.title||tr('Без названия задачи')));
    el.append(pic,text);
    el.title=[a.alias,tr(roles[a.role]||Hall.jobs[a.job]),tr(Hall.statuses[a.state]),updateModel(a)].join(' · ');
    el.onpointerenter=el.onfocus=()=>{traced=a.id;cords()};
    el.onpointerleave=el.onblur=()=>{traced=null;cords()};
    el.onclick=()=>{plan.close();locate(a)};
    cards.push({a,el});return el;
  }
  function cords(){
    const canvas=$('cords'),box=$('planBody').getBoundingClientRect(),ctx=canvas.getContext('2d'),ratio=globalThis.devicePixelRatio||1;
    canvas.width=Math.round(box.width*ratio);canvas.height=Math.round(box.height*ratio);
    ctx.setTransform(ratio,0,0,ratio,-5*ratio,-5*ratio);ctx.lineCap='round';
    $('planBody').classList.toggle('traced',!!traced);
    for(const {a,el} of cards){
      const giver=a.parentId&&cards.find(c=>c.a.id===a.parentId);
      el.classList.toggle('on',a.id===traced||a.parentId===traced||cards.some(c=>c.a.id===traced&&c.a.parentId===a.id));
      el.classList.toggle('tied',!!giver);
      if(!giver)continue;
      const p=giver.el.getBoundingClientRect(),q=el.getBoundingClientRect(),hot=traced===a.id||traced===giver.a.id;
      const x=p.left-box.left+p.width/2,y=p.top-box.top+p.height+2,u=q.left-box.left+q.width-12,v=q.top-box.top;
      ctx.globalAlpha=traced&&!hot?.12:hot?1:.62;ctx.lineWidth=hot?2.6:1.6;ctx.strokeStyle=giver.a.role==='aide'?'#1f98a6':'#cf3b46';
      ctx.beginPath();ctx.moveTo(x,y);ctx.bezierCurveTo(x,y+42,u,v-46,u,v);ctx.stroke();
      ctx.fillStyle='#fff2c4';ctx.beginPath();ctx.arc(x,y,3.4,0,7);ctx.fill();ctx.stroke();
    }
    ctx.globalAlpha=1;
  }
  function fillPlan(){
    cards=[];traced=null;plan.dataset.region=theme;
    $('chiefs').replaceChildren(...team.filter(a=>a.pinned).map(note));
    $('lanes').replaceChildren(...[['working','В работе'],['waiting','Ждут тебя'],['done','Отдых']].map(([key,name])=>{
      const lane=node('div','lane'),list=team.filter(a=>!a.pinned&&(HubLog.group(a.state)===key||key==='done'&&a.state==='unknown'));
      lane.append(node('h3','',tr(name)+' · '+list.length),...list.map(note));
      if(!list.length)lane.append(node('small','',tr('Пусто')));
      if(key==='working')$('lanes').classList.toggle('full',list.length>6);
      return lane;
    }));
    const oldest=test=>team.filter(test).sort((a,b)=>a.since-b.since)[0],say=a=>a.alias+' · '+HubLog.elapsed(a),count=new Map();
    for(const a of team)if(a.model)count.set(a.model,(count.get(a.model)||0)+1);
    const busy=oldest(a=>a.state==='working'),calls=oldest(a=>HubLog.group(a.state)==='waiting'),branches=new Set(team.map(a=>a.branch).filter(Boolean)),last=events[0];
    const rows=[[tr('Дольше всех в работе'),busy?say(busy):'—'],[tr('Дольше всех ждёт тебя'),calls?say(calls):tr('Никто не ждёт')],
      [tr('Модели'),[...count].sort((a,b)=>b[1]-a[1]).slice(0,4).map(([m,n])=>m+' ×'+n).join(', ')||'—']];
    if(branches.size)rows.push([tr('Ветки'),[...branches].slice(0,4).join(', ')+(branches.size>4?' +'+(branches.size-4):'')]);
    if(last)rows.push([tr('Последнее событие'),(team.find(a=>a.id===last.id)?.alias||GuildText.name(last.name))+' · '+tr(last.text)]);
    $('insights').replaceChildren(...rows.map(([name,value])=>{const li=node('li');li.append(node('b','',name),node('span','',value));return li}));
    cords();
  }
  function openPlan(){
    const hand=[scene.lead,scene.aide].find(a=>a?.state==='working');
    if(hand&&db.speed)GuildPaths.gait(hand).summon=t;
    audio.accent('spin');plan.showModal();fillPlan();
  }
  plan.onclose=()=>{cards=[];traced=null};
  window.addEventListener('resize',()=>{if(plan.open)cords()});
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
      b.classList.toggle("dimmed",outside(a));
      const hidden=!view.covers(a);
      if(b.hidden!==hidden)b.hidden=hidden;
      if(b.hidden)continue;
      const [x,y]=view.toScreen(a.x,a.y);
      if(x!==a.px||y!==a.py||a.scale!==view.scale){
        b.style.left=Math.round(x)+'px';b.style.top=Math.round(y+(a.pinned&&!a.away?28:a.slot===8?15:4)*view.scale)+'px';
        b.style.width=Math.max(38,(a.pinned?59:46)*view.scale)+'px';
        b.style.height=Math.max(40,(a.pinned?91:65)*view.scale)+'px';
        a.px=x;a.py=y;a.scale=view.scale;
      }
    }
    scene.sky=sky;
    scene.pick=pick&&{spot:pick.spot,agent:actors.find(a=>a.id===pick.id)};
    Atelier.draw(frame,actors,t,theme,view,focus,scene);
    if(quiet!=null)GuildJourney.shade(frame,view,quiet);
    if(journey?.from){
      const a=actors.find(b=>b.id===journey.route[journey.index]?.id);
      const u=Math.min(1,(t-journey.at)/2.8);
      if(a&&smooth())GuildJourney.courier(frame,view,journey.from,point(a),u*u*(3-2*u));
    }
    extras();callers();if($('cabinet').open)chart();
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
    if(journey)finishTrail();
    const z=+$('zone').value;
    if(quiet!=null)quiet=[0,1,2,3,4,1,2,3,3,4,3,4][z];
    if(z===5)navigate(210,626,1.64);
    else if(z===6)navigate(1325,461,1.48);
    else if(z===7)navigate(334,172,1.63);
    else if(z===8)navigate(1198,172,1.63);
    else if(z===9)navigate(763,1006,1.4);
    else if(z===10||z===11)navigate(map.width/2,z===10?-400:map.height+400,Math.max(view.h/1552,Math.min(view.w/1536,view.h/1152))/view.base);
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
  // Narrow mode: a small live map, the counters and one line per agent, whoever waits on top.
  // The Linux window shrinks by itself. Inside Orca the user sets the width of the panel.
  let slim=false;
  function narrow(){
    const own=bridge.type==='window',fits=innerWidth<=620;
    slim=!!db.slim&&(own||fits);
    $('slim').hidden=!own&&!fits;$('slim').setAttribute('aria-pressed',String(slim));
    const label=tr(slim?'Обычный вид':'Узкий режим');$('slim').title=label;$('slim').setAttribute('aria-label',label);
    document.body.classList.toggle('slim',slim);
  }
  $('slim').onclick=()=>{
    db.slim=!slim;save();narrow();
    if(bridge.type==='window')window.webkit.messageHandlers.hall.postMessage(slim?'slim':'wide');
    if(slim)clearFilters();
    list();resize();
  };
  window.addEventListener('resize',()=>{const before=slim;narrow();if(before===slim)return;if(slim)clearFilters();list();resize()});
  narrow();if(slim&&bridge.type==='window')window.webkit.messageHandlers.hall.postMessage('slim');
  // The chronicle of the shift: the lanes of the day and a short replay on a copy of the map.
  const shiftBook=$('shift'),replay=$('replay');
  let day=null,playing=null;
  const spell=ms=>ms>0?HubLog.elapsed({since:0},ms):'—',hour=time=>new Date(time).toLocaleTimeString(GuildText.lang,{hour:'2-digit',minute:'2-digit'});
  function openShift(){
    const now=Date.now(),book=isDemo()?GuildShift.sample(team,now):config().shift;
    const span=GuildShift.lanes(book,now),order=new Map(team.map((a,i)=>[a.key,a.pinned?i-99:i]));
    span.rows.sort((a,b)=>(order.get(a.key)??99)-(order.get(b.key)??99));
    const sum=GuildShift.tally(span,scene.trophies),at=time=>(time-span.from)/(span.to-span.from)*100;
    day={span,prizes:scene.trophies.filter(row=>row.at>=span.from&&row.at<=span.to).map(row=>({...row,pos:GuildShift.progress(span,row.at)})),
      heroes:span.rows.map(row=>{const a=team.find(a=>a.key===row.key);return {row,a,face:a&&avatar(a)}}),p:1};
    const best=team.find(a=>a.key===sum.top);
    $('shiftSum').replaceChildren(...[['Завершено',sum.done],['В работе',spell(sum.work)],['Ждали тебя',spell(sum.wait)],['Дольше всех работал',best?.alias||'—']].map(([label,value])=>{
      const li=node('li');li.append(node('b','',value),node('span','',tr(label)));return li;
    }));
    const box=$('lanesDay'),scale=node('div','hours'),line=node('i','nowLine');
    const step=[1,2,3,4,6].find(n=>(span.to-span.from)/3600000/n<=6)*3600000,first=new Date(span.from);first.setMinutes(0,0,0);
    for(let k=+first+3600000;k<span.to;k+=3600000){
      if(new Date(k).getHours()%(step/3600000)||at(k)<4||at(k)>95)continue;
      const mark=node('span','',hour(k));mark.style.left=at(k)+'%';scale.append(mark);
    }
    const rows=day.heroes.map(({row,a})=>{
      const lane=node('div','shiftLane'),who=node('button','shiftHero'),bar=node('div','shiftBar');
      who.type='button';who.disabled=!a;
      if(a)who.append(avatar(a));who.append(node('span','',a?.alias||tr('Уже ушёл')));
      if(a){who.title=a.alias;who.onclick=()=>{const here=team.find(b=>b.key===a.key);shiftBook.close();if(here)locate(here)}}
      for(const [s,from,to] of row.parts){
        const part=node('i','s'+s);part.style.left=at(from)+'%';part.style.width=Math.max(.4,at(to)-at(from))+'%';
        part.title=tr(['Отдых','В работе','Ждали тебя'][s])+' · '+hour(from)+'–'+hour(to)+' · '+spell(to-from);bar.append(part);
      }
      for(const item of day.prizes)if(item.hero===row.key){
        const star=node('b','shiftStar','✦');star.style.left=at(item.at)+'%';star.title=tr('ход завершён')+' · '+hour(item.at);bar.append(star);
      }
      lane.append(who,bar);return lane;
    });
    const rail=node('div','rail');rail.append(line);day.line=line;
    box.replaceChildren(scale,...rows,rail);
    const empty=!rows.length;
    if(empty)box.replaceChildren(node('p','',tr('Летопись начинается с этой минуты')));
    $('play').disabled=$('moment').disabled=empty;
    replay.width=720;replay.height=540;
    if(!shiftBook.open)shiftBook.showModal();
    moment(1);
    if(!empty&&smooth())play();else playLabel();
  }
  function moment(p){
    day.p=Math.max(0,Math.min(1,p));
    const {span}=day,time=GuildShift.clock(span,day.p),g=replay.getContext('2d'),k=720/map.width;
    $('moment').value=String(Math.round(day.p*1000));$('momentTime').textContent=hour(time);
    $('moment').setAttribute('aria-valuetext',hour(time));
    if(day.line)day.line.style.left=(time-span.from)/(span.to-span.from)*100+'%';
    g.imageSmoothingEnabled=true;g.globalAlpha=1;g.drawImage(map,0,0,720,540);g.fillStyle='#120c2466';g.fillRect(0,0,720,540);
    const tones=['#8fa9f5','#5fe3a7','#ffc14f'],places=[];
    for(const {row,a,face} of day.heroes){
      const s=GuildShift.stateAt(row,time);
      if(s===3||!a)continue;
      const [x,y]=a.pinned?GuildLife.seats[a.role]:HubWorld.spots[a.slot];
      places.push({a,s,face,x:Math.min(692,x*k+(a.pinned?(a.role==='lead'?-9:9):(a.page||0)*17)),y:y*k});
    }
    for(const {face,s,x,y} of places.sort((q,w)=>q.y-w.y)){
      // A ring in steps of two pixels, like the ones on the map.
      const pulse=s===2?1+.12*Math.sin(day.p*220):1,b=Math.round(4.5*pulse),wide=j=>Math.abs(j)>b?0:Math.round(12.5*pulse*Math.sqrt(1-(j/(b+.5))**2))*2;
      g.globalAlpha=s?.95:.7;
      for(let j=-b;j<=b;j++){
        const n=wide(j),edge=Math.max(2,n-wide(Math.abs(j)+1)),u=Math.round(x),v=Math.round(y)+2*j;
        g.fillStyle=tones[s]+'55';g.fillRect(u-n,v,2*n,2);g.fillStyle=tones[s];g.fillRect(u-n,v,edge,2);g.fillRect(u+n-edge,v,edge,2);
      }
      g.imageSmoothingEnabled=false;g.drawImage(face,x-23,y-49,46,49);
      if(s===2){g.fillStyle='#2b1730';g.fillRect(x+13,y-58,15,18);g.fillStyle='#ffc14f';g.fillRect(x+19,y-55,4,7);g.fillRect(x+19,y-46,4,3)}
    }
    // A finished turn leaves a star that rises for a moment.
    g.globalAlpha=1;
    for(const item of day.prizes){
      const past=day.p-item.pos,who=places.find(o=>o.a.key===item.hero);
      if(past<0||past>.05||!who)continue;
      const f=past/.05,y=who.y-56-34*f;g.globalAlpha=1-f*f;g.fillStyle='#fff1b8';
      for(const [dx,dy,w,h] of [[-2,-9,4,18],[-9,-2,18,4],[-4,-4,8,8]])g.fillRect(who.x+dx,y+dy,w,h);
    }
    g.globalAlpha=1;
  }
  function playLabel(){
    $('play').innerHTML='<svg viewBox="0 0 24 24"><path d="'+(playing?'M8 5v14M16 5v14':'M7 4l13 8-13 8z')+'"/></svg>';
    const label=tr(playing?'Пауза':'Повтор дня');$('play').title=label;$('play').setAttribute('aria-label',label);
  }
  function play(){
    const run=playing={start:performance.now(),from:day.p>=1?0:day.p,last:0};playLabel();
    const frame=now=>{
      if(playing!==run||!shiftBook.open)return;
      if(document.hidden||minimized)return stopReplay();
      if(now-run.last>40){run.last=now;moment(run.from+(now-run.start)/16000)}
      if(day.p>=1)stopReplay();else requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
  function stopReplay(){playing=null;playLabel()}
  $('chronicle').onclick=openShift;
  $('play').onclick=()=>{if(playing)stopReplay();else play()};
  $('moment').oninput=()=>{if(playing)stopReplay();moment(+$('moment').value/1000)};
  shiftBook.onclose=()=>{playing=null;day=null};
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
    const pages=Math.ceil(choices.length/count);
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
      b.append(canvas,node('span','',GuildText.lang==='fr'?tr(GuildFauna.names[k][0]):GuildFauna.names[k][GuildText.lang==='en'?1:0]),node('small','',tr(GuildFauna.hint(k))));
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
    const crowd=[...actors,...scene.folk?.people||[],...scene.fleet.bots];
    for(const a of actors)Atelier.advance(a,t,db.speed?dt:0,!db.speed||force,crowd);
    if(following&&!flight){
      const target=actors.find(a=>a.id===following);
      if(target){view.center(target.x,target.y-28);paintMap()}
      if(!target?.walking)following=null;
    }
    travel();
    const lighting=db.speed&&sky.advance(map,t,view);
    if(lighting){
      if(lighting.thumb)updateMini();
      if(lighting.label)skyLabel();
      sky.paint(backdrop,map,view,t);
    }
    audio.update(sky,view,t);
    scene.step(actors,t,db.speed?dt:0,view,db.talk&&db.speed);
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
    hit.title=a.alias+' · '+tr(roles[a.role]||Hall.jobs[a.job])+(a.branchFlag!=null?' · ⑂ '+a.branch:'');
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
  // The pennants go together with the names under the heroes.
  function hoist(){for(const a of team)a.flag=db.names?a.branchFlag:null}
  function flagged(el,a){
    if(a.branchFlag==null)return el;
    const {color,shape}=GuildSignals.look(a.branchFlag);
    el.style.setProperty?.('--flag',color);el.dataset.flag=shape;return el;
  }
  const expanded=new Set();
  function clearFilters(){
    filter='';for(const id of ['searchTeam','modelFilter','branchFilter'])$(id).value='';
    $('sortTeam').value='priority';
  }
  function options(id,label,values){
    const select=$(id),old=select.value;
    const unique=[...new Set(values.filter(Boolean))].sort();
    select.replaceChildren(new Option(tr(label),''),...unique.map(v=>new Option(v,v)));
    select.value=unique.includes(old)?old:'';
    select.hidden=unique.length<2;
  }
  $('searchTeam').oninput=list;
  for(const id of ['sortTeam','modelFilter','branchFilter'])$(id).onchange=list;
  function tips(){
    $('hints').hidden=!db.hints;$('help').setAttribute('aria-expanded',String(!!db.hints));
  }
  tips();$('help').onclick=()=>{db.hints=!db.hints;tips();save();resize()};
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
    if(a.branch){const branch=node('div','branch','⑂ '+a.branch);branch.title=a.branch;copy.append(flagged(branch,a))}find.append(av,copy);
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
    const details=node('button','edit disclosure',expanded.has(a.id)?'⌃':'⌄');
    details.title=tr('Подробнее')+' · '+a.alias;details.setAttribute('aria-label',details.title);
    details.setAttribute('aria-expanded',String(expanded.has(a.id)));
    details.onclick=()=>{if(expanded.has(a.id))expanded.delete(a.id);else expanded.add(a.id);list()};
    tools.append(details,editBtn);
    card.onmouseenter=()=>a.button?.classList.add('beacon');
    card.onmouseleave=()=>a.button?.classList.remove('beacon');
    if(expanded.has(a.id)){
      card.classList.add('expanded');
      const info=node('div','moreInfo'),links=team.filter(b=>b.parentId===a.id||a.parentId===b.id);
      info.append(node('strong','',[a.agent,tr(roles[a.role]||Hall.jobs[a.job])].filter(Boolean).join(' · ')));
      const recent=a.note||utterances.get(a.id)?.text;
      if(recent&&db.talk)info.append(node('p','',tr('Последняя реплика')+' · '+recent));
      if(links.length)info.append(node('div','',tr('Связи')));
      for(const b of links){
        const jump=node('button','relation',(a.parentId===b.id?'↑ ':'↓ ')+b.alias);
        jump.onclick=()=>locate(b);info.append(jump);
      }
      for(const e of events.filter(e=>e.id===a.id).slice(0,3))
        info.append(node('div','',new Date(e.at).toTimeString().slice(0,5)+' · '+tr(e.text)));
      card.append(find,tools,info);$('crew').append(card);return;
    }
    card.append(find,tools);$('crew').append(card);
  }
  function list(){
    const crew=$('crew');crew.replaceChildren();
    for(const b of document.querySelectorAll('[data-filter]')){
      const value=b.dataset.filter;
      $(value).textContent=team.filter(a=>HubLog.group(a.state)===value).length;
      b.setAttribute('aria-pressed',String(filter===value));
    }
    options('modelFilter','Все модели',team.map(a=>a.model));
    options('branchFilter','Все ветки',team.map(a=>a.branch));
    const q=$('searchTeam').value.toLowerCase().trim(),model=$('modelFilter').value,branch=$('branchFilter').value;
    const sort=$('sortTeam').value,active=!!(filter||q||model||branch||sort&&sort!=='priority');
    const displayed=team.filter(a=>(!filter||HubLog.group(a.state)===filter)&&(!model||model===a.model)&&(!branch||branch===a.branch)&&
      (!q||[a.alias,a.title,a.agent,a.model,a.branch,a.effort,tr(Hall.jobs[a.job])].join(' ').toLowerCase().includes(q)));
    $('all').textContent=active?tr('Снять фильтр')+' · '+displayed.length:tr('Все агенты');
    $('all').disabled=!active;
    const priority=a=>HubLog.group(a.state)==='waiting'?0:a.role==='lead'?1:a.role==='aide'?2:a.state==='working'?3:4;
    displayed.sort((a,b)=>sort==='name'?a.alias.localeCompare(b.alias,GuildText.lang):sort==='long'?a.since-b.since:sort==='new'?b.since-a.since:priority(a)-priority(b));
    for(const a of displayed)member(a);
    if(!displayed.length)crew.append(node('p','',(q||model||branch)?tr('Нет совпадений'):filter?tr('Нет агентов с этим статусом'):tr('Агенты появятся здесь')));
  }
  document.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{
    filter=filter===b.dataset.filter?'':b.dataset.filter;list();
  });
  $('all').onclick=()=>{clearFilters();list()};
  function showHistory(){
    const ul=$('events');ul.replaceChildren();
    $('history').hidden=events.length<=3;
    $('history').textContent=historyOpen?tr('Свернуть'):tr('Показать все');
    $('history').setAttribute('aria-expanded',String(historyOpen));
    for(const e of events.slice(0,historyOpen?50:3)){
      const li=node('li'),date=new Date(e.at);
      const clock=node('time','',date.toTimeString().slice(0,5));clock.title=date.toLocaleString(GuildText.lang);
      li.dataset.state=e.state;
      const actor=team.find(a=>a.id===e.id);
      if(actor){
        li.setAttribute('role','button');li.tabIndex=0;li.onclick=()=>locate(actor);
        li.onkeydown=ev=>{if(['Enter',' '].includes(ev.key)){ev.preventDefault();li.onclick()}};
      }
      li.append(clock,node('span','',(team.find(a=>a.id===e.id)?.alias||GuildText.name(e.name))+' · '+tr(e.text)));ul.append(li);
    }
    if(!events.length)ul.append(node('p','',tr('Пока нет событий')));
  }
  $('history').onclick=()=>{historyOpen=!historyOpen;showHistory()};
  setInterval(()=>{
    // A day nobody asked about is over for every project.
    for(const cfg of Object.values(db.config))if(cfg.shift?.at<Date.now()-86400000)delete cfg.shift;
    if(Object.values(db.config).map(cfg=>GuildLedger.prune(cfg)).some(Boolean)){
      scene.trophies=config().ledger?.items||[];figures=GuildJourney.constellation(scene.trophies);save();if(cabinet.open)fillCabinet();
    }
    if(!isDemo()&&!issue&&team.length&&!minimized&&!document.hidden&&GuildShift.note(config(),team))save();
    if(!minimized&&!document.hidden)for(const a of team)if(a.age)a.age.textContent=' · '+HubLog.elapsed(a);
  },15000);
  function render(){
    const r=room(),key=fullId(),demo=isDemo(),settings=config(),n=r?.agents.length||0;
    const old=key===sceneID?actors:[];
    const changed=key!==sceneID;
    if(changed&&monitor.open){clearWatch();monitor.close()}
    if(changed){stopFlight();clearFilters();expanded.clear();clearSpeech();quotes=db.talk;selectRoom();scene=new GuildLife.Scene();page=0;sceneID=key;filter='';focus=null;following=null;historyOpen=false;view.home()}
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
    const limited=!demo&&bridge.type==='web';
    $('talk').hidden=limited;
    $('cadence').hidden=limited||demo||!db.talk;
    $('mishap').hidden=!demo;
    $('mishap').disabled=!db.speed;
    $('sceneNote').hidden=true;
    $('empty').hidden=n>0;
    $('empty').textContent=demo?tr('Добавь первого персонажа'):!previous?tr('Подключение…'):issue?tr('Orca недоступна'):r?tr('В этом пространстве пока нет агентов'):tr('Открой проект в Orca');
    $('size').textContent=n;
    const region=settings.region||r?.region||'guild';
    changeTheme(region);
    for(const b of document.querySelectorAll('nav button')){
      b.setAttribute('aria-pressed',String(b.dataset.region===region));b.disabled=!r;
    }
    $('buttons').replaceChildren();
    const seatsBefore=JSON.stringify([settings.command,settings.crew]);
    if(r&&!demo&&books.live.ready)books.live.recall(r.id,r.agents,settings);
    team=r?Hall.roster(r,settings,!demo):[];
    track();
    if(!demo&&JSON.stringify([settings.command,settings.crew])!==seatsBefore)save();
    for(const a of team){
      const person=settings.people[a.key];
      a.rawAlias=a.alias;a.rawTitle=a.title;
      if(!person?.alias)a.alias=GuildText.name(a.alias);
      if(demo&&!a.customTitle)a.title=tr(a.title);
    }
    const colours=GuildSignals.flags(team.map(a=>a.branch),settings.flags);
    if(!demo&&JSON.stringify(colours.book)!==JSON.stringify(settings.flags||[])){settings.flags=colours.book;save()}
    // One branch for everybody needs no flags.
    for(const a of team)a.branchFlag=colours.of.size>1&&a.branch?colours.of.get(a.branch):null;
    hoist();
    if(!demo&&r&&GuildShift.note(settings,team,Date.now(),changed||looked,!!issue))save();
    looked=false;
    if(!team.some(a=>a.id===focus))focus=null;
    const workers=team.filter(a=>!a.pinned);
    const total=Math.max(1,Math.ceil(workers.length/Hall.capacity));
    page=Math.min(total-1,Math.max(0,page));
    document.querySelector('.pager').hidden=total<2;
    $('page').textContent=(page+1)+' / '+total;
    $('prev').disabled=!page;$('next').disabled=page>=total-1;
    events=log.observe(key,team);
    const example=demo&&['caravel','meridian','vault','autumn3'].includes(r?.id);
    if(r&&GuildLedger.observe(settings,team,example))save();
    scene.trophies=settings.ledger?.items||[];
    figures=GuildJourney.constellation(scene.trophies);
    scene.growth=settings.ledger?.completed||0;
    if(changed){journey=null;quiet=null}
    modes();
    if(cabinet.open){if(changed)cabinet.close();else fillCabinet()}
    if(changed&&shiftBook.open)shiftBook.close();
    actors=team.filter(a=>a.pinned||a.page===page);
    scene.observe(team,actors,demo,t);observeSpeech();
    scene.zones=GuildSignals.zones(actors,a=>a.pinned?0:HubWorld.zone(...HubWorld.spots[a.slot]));
    for(const a of actors){
      const prev=old.find(b=>b.id===a.id);
      if(prev&&prev.role===a.role)Object.assign(a,{x:prev.x,y:prev.y,dest:prev.dest,path:prev.path,walking:prev.walking,called:prev.called,gait:prev.gait,vacant:prev.slot===a.slot?prev.vacant:null,settled:prev.slot===a.slot&&prev.settled});
      else if(old.length&&db.speed&&!a.pinned)Object.assign(a,{x:768,y:794});
      mark(a);
    }
    $('roomInfo').textContent=GuildText.lang==='en'?'On map '+actors.length+' of '+n:GuildText.lang==='fr'?'Sur la carte '+actors.length+' sur '+n:'На карте '+actors.length+' из '+n;
    list();showHistory();
    if(plan.open){if(changed)plan.close();else fillPlan()}
    if(pick){if(pick.key===key&&actors.some(a=>a.id===pick.id&&!a.pinned))labelSeats();else stopPick()}
    if(edit){
      const updated=r?.agents.find(a=>a.id===edit.id);
      if(!updated)$('editor').close();
      else if(!demo)$('realStatus').textContent=tr(Hall.statuses[updated.state]);
    }
    paintMap();tick(changed);
  }
  document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>{config().region=b.dataset.region;view.home();save();render()});
  $('speed').value=String(db.speed);
  $('speed').onchange=()=>{db.speed=Number($('speed').value);if(!db.speed){sky.finish();stopFlight();paintMap()}last=0;nextTick=0;$('sceneNote').hidden=true;$('mishap').disabled=!db.speed;save();tick()};
  function tags(){
    $('buttons').classList.toggle('noNames',!db.names);
    $('tags').setAttribute('aria-pressed',String(db.names));
  }
  tags();$('tags').onclick=()=>{db.names=!db.names;tags();hoist();placeSeats();draw();save()};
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
    else if(bridge.type==='window')window.webkit.messageHandlers.hall.postMessage('pause');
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
    // Only explicit overrides belong in storage. Show the current Orca values even after clearing an override.
    const detected=isDemo()?null:room().agents.find(p=>p.id===a.id);
    for(const field of ['model','effort']){
      const input=$(field),auto=detected?.[field];
      input.value=isDemo()?a[field]:person[field]||'';
      input.placeholder=auto||tr(field==='model'?'Не указана':'Не указано');
      input.title=auto||'';
    }
    $('realMeta').textContent=isDemo()?'':updateModel(a)+' · '+(tr(roles[a.role])||tr('Исполнитель'))+tr('. Введённые вручную значения заполнят пропуски в данных Orca.');
    $("taskLabel").hidden=!isDemo();$("taskName").value=a.title||""; $("task").textContent=isDemo()?"":a.agent+(a.title?" · "+a.title:"");
    fill($('job'),Hall.jobs,a.job);
    edit.charm=a.charm;fill($('charm'),Hall.charms,a.charm);
    edit.place=a.place;edit.slot=a.slot;edit.pinned=a.pinned;showPost();
    $('statusLabel').hidden=!isDemo();$('remove').hidden=!isDemo();
    $('realStatus').textContent=isDemo()?'':tr(Hall.statuses[a.state]);
    fill($('state'),Hall.statuses,a.state);
    mirror();$('editor').showModal();clearTimeout(timer);
  }
  // Two command seats belong to roles. Everybody else can take any place on the map.
  function showPost(){
    const duty=$('duty').value,desk=duty==='lead'||duty==='aide'||!duty&&edit.pinned;
    $('assign').disabled=!!desk;
    $('assign').title=desk?tr('Оркестратор и советник работают за командным столом. Чтобы выбрать другое место, смени роль на «Исполнитель».'):'';
    $('release').hidden=!!desk||edit.place==null;
    $('post').textContent=tr('Рабочее место')+': '+(desk?tr('Командный стол'):edit.pinned||edit.place==null&&edit.released?tr('Авто'):placeName(edit.slot)+(edit.place==null?' · '+tr('Авто'):''));
  }
  $('duty').onchange=showPost;
  $('release').onclick=()=>{edit.place=null;edit.released=true;showPost()};
  $('assign').onclick=()=>{
    if(!edit||$('profile').reportValidity?.()===false)return;
    const id=edit.id;
    apply();choosePlace(id);
  };
  $('charm').onchange=()=>{edit.charm=+$('charm').value;mirror()};
  $('random').onclick=()=>{
    edit.look=Hall.generate(newId());edit.charm=1+Hall.hash(newId())%(Hall.charms.length-1);
    $('charm').value=String(edit.charm);mirror();
  };
  $('look').oninput=e=>{
    const look=Hall.decode(e.target.value);
    if(!look){e.target.setCustomValidity(tr('Выбери допустимый шестизначный код'));return}
    edit.look=look;mirror();
  };
  $('profile').onsubmit=e=>{e.preventDefault();apply()};
  function apply(){
    if(!edit||edit.key!==fullId())return;
    const a=room().agents.find(p=>p.id===edit.id);if(!a)return;
    if(isDemo()){if(a.state!==$("state").value)a.stateStartedAt=Date.now();a.state=$("state").value;if(edit.title!==$("taskName").value.trim()){a.title=$("taskName").value.trim();a.customTitle=true}}
    const role=$('duty').value,model=$('model').value.trim(),effort=$('effort').value.trim();
    if(isDemo())Object.assign(a,{model,effort});
    if(role==='lead'||role==='aide')for(const other of Object.values(config().people))if(other.role===role)other.role='crew';
    config().people[edit.saveKey]={role,model,effort,alias:edit.alias===$('nickname').value.trim()?config().people[edit.saveKey]?.alias:$('nickname').value.trim(),code:Hall.encode(edit.look),charm:edit.charm,job:+$('job').value,...(edit.place!=null&&{place:edit.place})};
    $('editor').close();edit=null;save();render();
  }
  $('remove').onclick=()=>{
    if(!isDemo()||!edit)return;
    const r=room();r.agents=r.agents.filter(a=>a.id!==edit.id);
    delete config().people[edit.saveKey];
    $('editor').close();edit=null;save();render();
  };
  document.querySelectorAll('.close').forEach(b=>b.onclick=()=>b.closest('dialog').close());
  $('editor').onclose=()=>{edit=null;last=0;tick()};
  $('newRoom').onclose=()=>{last=0;tick()};
  window.hallHidden=value=>{minimized=value;looked||=!value;last=0;tick()};
  document.addEventListener('visibilitychange',()=>{looked||=!document.hidden;last=0;tick();if(!document.hidden&&!isDemo())refresh?.()});
  let previous;
  function receive(data){
    const json=JSON.stringify(data);if(previous===json){if(!isDemo())track();return}
    foreign=(data.directory||[]).map(r=>({id:String(r.id),name:String(r.name||'Orca'),agents:Hall.normalize(r.agents)}));
    partial=!!data.incomplete;
    previous=json;
    const before=room();
    const previousIssue=issue,previousNames=live.map(r=>[r.id,r.name]);
    issue=data.error||data.warning||'';issueCode=data.code||'';
    live=(data.rooms||[]).map(r=>({id:String(r.id),name:String(r.name||'Orca'),preferred:r.preferred,members:r.members||[],agents:Hall.normalize(r.agents)}));
    // The fallback API sees just the active branch. Keep the existing project key
    // while Orca restores the full team after a workspace change.
    if(bridge.type==='panel'&&data.warning)for(const r of live){
      const owner=Object.keys(db.config).find(k=>k.startsWith('live:repo:')&&db.config[k].members?.includes(r.id));
      if(owner)r.id=owner.slice(5);
    }
    // Projects where somebody waits for the person come first.
    const urgent=r=>r.agents.some(a=>HubLog.group(a.state)==='waiting')?2:r.agents.length?1:0;
    live.sort((a,b)=>urgent(b)-urgent(a));
    // Program titles get rewritten by terminal UIs. Remember the first valid
    // costume for this session, even if the marker later disappears.
    let changed=false;
    // One room per repository since 0.5. Bring over what was set up per branch, once.
    for(const r of live){
      const key=Hall.roomKey('live',r.id);
      if(r.id.startsWith('repo:')&&!data.warning){
        const stored=db.config[key]??={people:{}};
        const members=[...new Set(r.members)].sort();
        if(JSON.stringify(stored.members)!==JSON.stringify(members)){stored.members=members;changed=true}
      }
      for(const id of r.members){
        const old=db.config[Hall.roomKey('live',id)];
        if(!old||id===r.id||db.config[key]?.from?.includes(id))continue;
        const next=db.config[key]??={people:{}};
        next.command??=old.command;next.crew??=old.crew;next.region??=old.region;next.weather??=old.weather;
        next.people={...old.people,...next.people};
        (next.from??=[]).push(id);if(db.live===id)db.live=r.id;changed=true;
      }
    }
    for(const r of live)for(const a of r.agents){
      if(!a.code)continue;
      const key=Hall.roomKey('live',r.id), person=String(Hall.hash(a.id));
      const settings=db.config[key]??={people:{}};
      const saved=settings.people[person]??={};
      if(!saved.code){saved.code=a.code;changed=true}
    }
    if(changed)save();
    if(['window','web'].includes(bridge.type)&&live.length&&!live.some(r=>r.id===db.live)){
      db.live=(live.find(r=>r.preferred)||live.find(r=>r.agents.length)||live[0]).id;
    }
    if(!isDemo()&&(!before||issue!==previousIssue||JSON.stringify(before)!==JSON.stringify(room())||
       JSON.stringify(previousNames)!==JSON.stringify(live.map(r=>[r.id,r.name]))))render();
    else if(!isDemo())track();
  }
  $('lang').onchange=()=>{
    db.lang=$('lang').value;GuildText.use(db.lang);
    picks.forEach((el,i)=>{
      if(el.parentNode)el.parentNode.firstChild.nodeValue=tr(labels[i]);
      fill(el,Hall.fields[Hall.keys[i]],el.value);
    });
    fill($('zone'),areaNames(),$('zone').value);
    fill($('location'),Hall.regions,$('location').value);
    talks();soundLabel();narrow();if(bridge.type==='window')selectRoom();
    save();render();resize();
  };
  // The first books of 1.0 lay inside the settings. They move to pages of their own, and only then leave.
  const old=db.directory;
  await Promise.all(Object.entries(books).map(([name,book])=>book.load(old?.[name])));
  if(old)Promise.all(Object.values(books).map(book=>book.save())).then(()=>{delete db.directory;save()}).catch(()=>{});
  render();
  resize(); if(typeof ResizeObserver!=="undefined")new ResizeObserver(resize).observe(stage);
  else window.addEventListener("resize",resize);
  refresh=bridge.connect(receive,()=>db.talk&&!isDemo()&&!document.hidden&&!minimized,()=>!isDemo());
})();
