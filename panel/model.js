/* Shared model. A costume token in a terminal title, e.g. [look:142031],
   is six bounded indices. It never becomes executable input. */
globalThis.Hall = (() => {
  const regions = {guild:'Гильдия',vesper:'Веспер',cave:'Подземелье',lab:'Лаборатория'};
  const jobs = ['Кузнец','Чародей','Инженер','Алхимик','Звездочёт','Друид','Повар','Библиотекарь'];
  const fields = {
    hair:['Вихры','Косы','Хвост','Каре','Шипы','Локоны'],
    color:['Медь','Иней','Ворон','Сирень','Мята','Пшеница'],
    coat:['Броня','Мантия','Куртка','Плащ'],
    dye:['Гранат','Фиалка','Лагуна','Хвоя','Янтарь','Сапфир'],
    extra:['Без украшений','Очки','Колпак','Наушники','Венец','Лисьи ушки','Рога','Колпак повара','Берет с пером','Крылатая диадема'],
    skin:['Персик','Мёд','Бронза','Какао']
  };
  const keys=Object.keys(fields);
  const charms=['Без спутника','Огненный дух','Пёрышко','Малая луна','Летучая книга','Споровик','Дракончик','Облачко','Золотая рыбка','Медуза'];
  const statuses={working:'Работает', waiting:'Ждёт ответа', blocked:'Нужна помощь',done:'Ход завершён',unknown:'Нет статуса'};
  function hash(text) {
    let x=2166136261;
    for (const c of String(text)) x=Math.imul(x^c.charCodeAt(0),16777619);
    return x>>>0;
  }
  // Provider ids become the names people use. Anything unfamiliar stays as sent.
  function modelName(id){
    const text=String(id||'').replace(/\[1m\]$/i,''),title=s=>s.split('-').filter(Boolean).map(w=>w[0].toUpperCase()+w.slice(1)).join(' ');
    let m=/^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?:-\d{8})?$/.exec(text);
    if(m)return title(m[1])+' '+m[2]+(m[3]?'.'+m[3]:'');
    m=/^gpt-([\d.]+[a-z]?)(-[a-z-]+)?$/.exec(text);
    if(m)return 'GPT-'+m[1]+(m[2]?' '+title(m[2]):'');
    if(/^gemini-4-(neon|carbon|hydrogen)$/.test(text))return title(text.replace('-4-','-'));
    return /^gemini-[\w.-]+$/.test(text)?title(text):text;
  }
  const encode=look=>keys.map(k=>look[k]).join('');
  function decode(code) {
    if (typeof code!=='string'||!/^\d{6}$/.test(code)) return null;
    if (keys.some((k,i)=>+code[i]>=fields[k].length)) return null;
    return Object.fromEntries(keys.map((k,i)=>[k,+code[i]]));
  }
  function generate(seed) {
    return Object.fromEntries(keys.map(k=>[k,hash(k+'|'+seed)%fields[k].length]));
  }
  const names=['Лис','Соль','Тео','Вега','Кай','Лея','Эхо','Финн','Кит','Мира','Рэй','Тиль','Ари','Нокс','Дым','Юна'];
  const presets=[
    ['Флинт','Codex','000011','Сборка клиента'],
    ['Луна','Claude','111120','Индексирование документов'],
    ['Кай','Codex','422232','Проверка API поиска'],
    ['Ива','Gemini','253350','Выбор модели для сравнения'],
    ['Ори','Codex','352541','Отчёт о зависимостях'],
    ['Рой','Claude','541463','Тестирование импорта']
  ];
  const sampleModels=[['GPT-6.3 Astra','high'],['Opus 5.6','xhigh'],['GPT-6.2 Sol','medium'],
    ['Gemini Neon','high'],['GPT-6.3 Astra','medium'],['Sonnet 5.6','high']];
  function demo(id,name,region,count=4) {
    const agents=presets.slice(0,count).map(([alias,agent,code,title],i)=>({
      id:'demo-'+i, agent,title,model:sampleModels[i][0],effort:sampleModels[i][1], alias:id==='caravel'?alias:names[(hash(id)+i)%names.length],
      code:id==='caravel'?code:null, state:i===3?'waiting':i===4?'done':'working',
      stateStartedAt:Date.now()-[840,420,228,183,65,543][i]*1000
    }));
    return {id,name,region,agents};
  }
  function demoRooms(){
    const rover=demo('meridian','Меридиан','lab',6);
    rover.agents[3].model='Gemini Carbon';
    const jobs=['Сборка ROS 2','Анализ карты','Симуляция ровера','Калибровка камеры','Телеметрия','Модуль навигации'];
    rover.agents.forEach((a,i)=>{a.title=jobs[i];a.state=i===4?'blocked':'working'});
    const archive=demo('vault','Архив','cave',6);
    archive.agents[3].model='Gemini Hydrogen';
    archive.agents.push(...['Сравнение версий','Проверка ссылок','Сводка по правкам','Статистика',
      'Указатель имён','Экспорт иллюстраций','Вёрстка главы','Оглавление','Хронология','Карта созвездий',
      'Перенос данных','Резервная копия'].map((title,i)=>({
      id:'extra'+i,title,agent:'Codex',model:'GPT-6.2 Sol',effort:i%2?'high':'medium',state:i===3?'done':'working',stateStartedAt:Date.now()-(i+2)*92000
    })));
    const guild=demo('caravel','Каравелла','guild',6);
    guild.agents.push(
      {id:'captain',alias:'Астрид',agent:'Codex',role:'lead',code:'153041',state:'working',title:'Разделить сборку и проверку поиска',model:'GPT-6.3 Astra',effort:'xhigh',stateStartedAt:Date.now()-1250000},
      {id:'navigator',alias:'Элио',agent:'Claude',role:'aide',code:'021510',state:'working',title:'Сравнить два плана индексации',model:'Opus 5.6',effort:'xhigh',stateStartedAt:Date.now()-1150000});
    // The archive is also the dense-map fixture, with a full page of 18 workers.
    return [guild,rover,archive].map(equip);
  }
  function equip(room){
    const add=(id,job,alias,code,title,role,agent,model,effort)=>{
      if(room.agents.some(a=>a.id===id||role&&a.role===role))return;
      room.agents.push({id,job,alias,code,title,role,agent,model,effort,state:'working',stateStartedAt:Date.now()-423000});
    };
    add('captain',0,'Астрид','153041','Распределить задачи по этапам','lead','Codex','GPT-6.3 Astra','xhigh');
    add('navigator',1,'Элио','021510','Сопоставить варианты решения','aide','Claude','Opus 5.6','xhigh');
    if(room.id==='vault'){
      const extra=room.agents.filter(a=>a.id.startsWith('extra'));
      if(extra.length>=2){extra[0].job=6;extra[0].code='202071';extra[1].job=7;extra[1].code='313180'}
    }else{
      add('chef',6,'Бри','202071','Собрать релизный пакет','','Codex','GPT-6.2 Sol','high');
      add('keeper',7,'Селена','313180','Обновить указатель документации','','Claude','Sonnet 5.6','high');
    }
    const branches=['feature/search','fix/import','docs/guide'];
    for(const a of room.agents)a.branch??=a.role?'main':branches[hash(a.id)%3];
    for(const a of room.agents)if(a.id!=='captain')a.parentId=a.role==='aide'||hash(a.id)%2?'captain':'navigator';
    return room;
  }
  function normalize(rows) {
    const counts=new Map();
    const panes=new Map(rows.filter(a=>a.paneKey).map(a=>[a.paneKey,a.sessionId||a.terminalId||a.paneKey]));
    return rows.map((a,i)=>{
      const identity=String(a.sessionId || a.terminalId || a.paneKey || a.id || 'slot-'+i);
      const n=counts.get(identity)||0; counts.set(identity,n+1);
      // Agents turn a spinner in front of a terminal title. The task under it stays the same.
      const title=String(a.task?.title||a.title||'').replace(/^(?:[\u2800-\u28ff\u2722-\u274b]\s*)+/,'');
      const labels=String(a.title||'')+' '+title;
      const tags={};
      labels.replace(/\[(model|role|effort|say|exit):([^\]\n]{1,120})\]/gi,(_,k,v)=>{tags[k.toLowerCase()]=v.trim()});
      const tag=name=>tags[name]||'';
      const code=/\[look:(\d{6})\]/i.exec(String(a.title||''))?.[1] || /\[look:(\d{6})\]/i.exec(title)?.[1];
      const supplied=a.model||a.modelId||'';
      const detail=a.modelId||tag('model');
      const picked=/^gemini[ -]pro$/i.test(supplied)&&/^gemini[ -](?:4-)?(?:neon|carbon|hydrogen|helium)$/i.test(detail)?detail:supplied;
      return {id:n?identity+'#'+(a.terminalId||n):identity,agent:String(a.agent||'Агент').slice(0,40),
        title:title.replace(/\[(?:look|model|effort|role|say|exit):[^\]\n]+\]/ig,'').trim().slice(0,260),
        model:modelName(picked||tag('model')).slice(0,55),effort:String(a.effort||a.reasoningEffort||tag('effort')).slice(0,20),
        seatOrder:Number.isInteger(a.seatOrder)?a.seatOrder:null,
        taskId:String(a.task?.id||a.taskId||''),role:tag('role')||a.role,parentId:a.parentId||panes.get(a.parentPaneKey),tool:String(a.tool||'').slice(0,30),
        note:String(a.note||tag('say')).replace(/\s+/g,' ').trim().slice(0,900),
        failure:a.failure||(/^[1-9]\d*$/.test(tag('exit'))?'exit '+tag('exit')+' '+title:''),
        source:a.source||'',branch:String(a.branch||''),former:[a.terminalId,a.handle,a.paneKey].filter(v=>v&&String(v)!==identity).map(String),sessionId:a.sessionId,handle:a.handle,workspace:a.workspace,
        stateStartedAt:Number.isFinite(a.stateStartedAt)&&a.stateStartedAt>0?a.stateStartedAt:null,
        state:Object.hasOwn(statuses,a.state)?a.state:'unknown',code:decode(code)?code:decode(a.code)?a.code:null,terminalId:a.terminalId};
    });
  }
  const roomKey=(mode,id)=>mode+':'+id;
  const capacity=18;
  function roster(room,settings,automatic=false){
    // Orca may list the same team in another order after a project change. The project
    // remembers who came first and the name and trade each agent was given: [key,name,job].
    const book=new Map((automatic&&settings.crew||[]).map((row,i)=>[row[0],{i,alias:row[1],job:row[2]}]));
    const known=a=>book.get(String(hash(a.id)));
    if(book.size)room={...room,agents:[...room.agents].sort((a,b)=>(known(a)?.i??1e6)-(known(b)?.i??1e6))};
    // Keep chosen names verbatim. Reserve them before assigning any generated name.
    const usedNames=new Set(room.agents.map(a=>settings.people?.[hash(a.id)]?.alias).filter(Boolean));
    const spare=[...names,'Луна','Элио','Бри','Селена','Ива','Астрид','Ори','Рой','Ember','Флинт',
      'Iris','Nova','Atlas','Gaia','Lyra','Aster','Orion','Jade','Milo','Rio','Nora','Vito','Indigo','Sage'];
    const syllables=['la','mi','na','ri','so','vi','te','ko','ma','li','ne','sa'];
    function unique(alias,key){
      if(!usedNames.has(alias))return alias;
      for(let j=0;j<spare.length;j++){
        const candidate=spare[(Number(key)+j)%spare.length];
        if(!usedNames.has(candidate))return candidate;
      }
      for(let j=0;;j++){
        let n=Number(key)+j,word='';
        do{word+=syllables[n%12];n=Math.floor(n/12)}while(n);
        const name=word[0].toUpperCase()+word.slice(1);
        if(!usedNames.has(name))return name;
      }
    }
    const kept=new Map();
    for(const a of room.agents){
      const name=known(a)?.alias;
      if(name&&!settings.people?.[hash(a.id)]?.alias&&!usedNames.has(name)){kept.set(a,name);usedNames.add(name)}
    }
    const taken=jobs.map((_,j)=>room.agents.filter(a=>known(a)?.job===j).length);
    const seen=book.size>0;let jobIndex=0;
    const all=room.agents.map(a=>{
      const key=String(hash(a.id)),person=settings.people?.[key]||{};
      const look=decode(person.code)||decode(a.code)||generate(room.id+'|'+a.id);
      let auto=['lead','aide'].includes(a.role)?0:jobIndex++%jobs.length;
      if(jobs[known(a)?.job])auto=known(a).job;
      else if(seen&&!['lead','aide'].includes(a.role)){auto=taken.indexOf(Math.min(...taken));taken[auto]++}
      const job=[person.job,a.job,auto].find(j=>Number.isInteger(j)&&jobs[j]);
      const charm=charms[person.charm]?Number(person.charm):a.id==='keeper'?3:1+hash(key)%9;
      // A workplace chosen by hand. The trade and its craft stay the same anywhere.
      const place=Number.isInteger(person.place)&&person.place>=0&&person.place<capacity?person.place:null;
      const alias=person.alias||kept.get(a)||unique(a.alias||names[hash(a.id)%names.length],key);
      if(automatic)book.set(key,{alias:person.alias?known(a)?.alias||'':alias,job:auto});
      usedNames.add(alias);
      const role=person.role||(['lead','aide','crew'].includes(a.role)?a.role:undefined);
      return {...a,key,look,alias,job,charm,place,role,manualRole:!!person.role,
        model:a.model||person.model||'',effort:a.effort||person.effort||'',manualModel:person.model||'',manualEffort:person.effort||''};
    });
    // The embedded panel can give us pane links without explicit role labels.
    const counts=new Map();
    for(const a of all)if(a.parentId)counts.set(a.parentId,(counts.get(a.parentId)||0)+1);
    const linked=all.filter(a=>!a.parentId&&counts.has(a.id));
    // Links outrank an inferred pair. Never create a parent edge just to seat someone.
    const free=a=>!a.role&&a.place==null;
    const candidateRank=a=>/рецензент|reviewer|relecteur/i.test(a.title||'')?1:0;
    const eligible=all.filter(free).sort((a,b)=>candidateRank(a)-candidateRank(b)||
      (a.seatOrder??1e6)-(b.seatOrder??1e6)||a.key.localeCompare(b.key));
    const saved=settings.command||{};
    const terminal=a=>a.terminalId||a.handle?String(hash(a.terminalId||a.handle)):null;
    const matches=(a,role)=>a.key===saved[role]||!!terminal(a)&&terminal(a)===saved[role+'Terminal'];
    const previous=role=>eligible.find(a=>matches(a,role)&&free(a));
    const oldLead=previous('lead'),oldAide=previous('aide');
    // While the lead is away the advisor covers for them before any reviewer does.
    const others=eligible.filter(a=>a!==oldAide),crew=others.filter(a=>!candidateRank(a));
    // Whoever covers goes on covering, whatever order the team is listed in.
    // A reviewer gives way to anybody else who is free, and an advisor left alone is no lead.
    const cover=role=>eligible.find(a=>a.key===saved[role+'Cover']&&free(a)&&(a!==oldAide||others.length)&&
      (!candidateRank(a)||!eligible.some(b=>free(b)&&!candidateRank(b))));
    const standIn=cover('lead')||crew.find(a=>!a.parentId)||crew[0]||(others.length?oldAide:null)||others[0];
    const root=all.find(a=>a.manualRole&&a.role==='lead')||all.find(a=>a.role==='lead')||
      linked.filter(free).sort((a,b)=>Number(b===oldLead)-Number(a===oldLead)||
        counts.get(b.id)-counts.get(a.id)||a.key.localeCompare(b.key))[0]||
      (automatic&&(oldLead||standIn));
    if(root)root.role='lead';
    if(!all.some(a=>a.role==='aide')){
      const children=root?all.filter(a=>free(a)&&a.parentId===root.id):[];
      const peer=children.find(a=>a===oldAide)||children.find(a=>a.state==='working')||children[0]||
        (automatic&&(previous('aide')||cover('aide')||eligible.find(free)));
      if(peer)peer.role='aide';
    }
    for(const role of ['lead','aide']){
      const picks=all.filter(a=>a.role===role);
      const chosen=picks.find(a=>a.manualRole)||picks[0];
      for(const a of picks)if(a!==chosen)a.role='';
      if(chosen){chosen.slot=role==='lead'?18:19;chosen.pinned=true}
    }
    // A partial response may seat a substitute, but never evict the missing pair.
    if(automatic&&all.length){
      const memory={...saved};
      for(const role of ['lead','aide']){
        const occupant=all.find(a=>a.role===role);
        const former=all.find(a=>matches(a,role));
        delete memory[role+'Cover'];
        if(!former&&saved[role]&&!occupant?.manualRole){if(occupant)memory[role+'Cover']=occupant.key;continue}
        // An advisor who only covers for the missing lead keeps their own seat.
        if(role==='aide'&&former?.role==='lead'&&!former.manualRole&&!occupant?.manualRole&&!all.some(a=>matches(a,'lead'))){if(occupant)memory.aideCover=occupant.key;continue}
        if(!occupant){delete memory[role];delete memory[role+'Terminal'];continue}
        if(occupant.sessionId||!saved[role]||!matches(occupant,role))memory[role]=occupant.key;
        memory[role+'Terminal']=terminal(occupant)||former&&saved[role+'Terminal']||null;
      }
      settings.command=memory;
      // Agents that left stay in the book for a while: a branch may only be late to answer.
      const rows=[...book].map(([key,{alias,job}])=>[key,alias,job]),here=new Set(all.map(a=>a.key));
      for(let i=0;rows.length>120&&i<rows.length;)here.has(rows[i][0])?i++:rows.splice(i,1);
      settings.crew=rows;
    }
    const staff=all.filter(a=>!a.pinned);
    for(let i=0;i<staff.length;i+=capacity)assignSlots(staff.slice(i,i+capacity),all.length-staff.length);
    staff.forEach((a,i)=>a.page=Math.floor(i/capacity));
    return all;
  }
  function assignSlots(batch,leaders){
    const occupied=new Set();
    for(const a of batch)if(a.place!=null&&!occupied.has(a.place)){a.slot=a.place;occupied.add(a.slot)}
    // Count both leaders in the hall. Give it a one-seat head start, then
    // spread each page evenly across hall, forge, library, observatory and garden.
    const zones=[[0,1,2,3,4,5],[6,7,8],[11,12,13,10],[9,14,15],[16,17]];
    const home=[1,0,2,1,3,4,1,2];
    const free=batch.filter(a=>a.slot==null);
    const counts=zones.map(group=>group.filter(i=>occupied.has(i)).length);
    const quotas=zones.map(()=>0);
    // Reserve places before matching trades so a smith need not take the last
    // garden seat while a druid occupies the forge. Input order stays stable.
    const order=[...new Set([0,...free.map(a=>home[a.job]),1,2,3,4])];
    for(let i=0;i<free.length;i++){
      const load=z=>counts[z]+quotas[z]+(z===0?leaders-1:0);
      const z=order.filter(z=>counts[z]+quotas[z]<zones[z].length).sort((a,b)=>load(a)-load(b))[0];
      quotas[z]++;
    }
    const rank=a=>a.job>=6?0:a.job===1?1:2;
    free.sort((a,b)=>rank(a)-rank(b));
    while(free.length){
      const k=free.findIndex(a=>quotas[home[a.job]]>0);
      const a=free.splice(Math.max(k,0),1)[0];
      const z=quotas[home[a.job]]?home[a.job]:quotas.findIndex(n=>n>0);
      quotas[z]--;
      const target=a.job===6?8:a.job===7?10:a.job;
      a.slot=zones[z].includes(target)&&!occupied.has(target)?target:zones[z].find(i=>!occupied.has(i));
      occupied.add(a.slot);
    }
  }
  function cast(room,settings,page=0){
    return roster(room,settings).filter(a=>a.pinned||a.page===page);
  }
  return {modelName,equip,charms,capacity,regions,statuses,jobs,fields,keys,hash,encode,decode,generate,normalize,roomKey,cast,roster,demo,demoRooms};
})();
