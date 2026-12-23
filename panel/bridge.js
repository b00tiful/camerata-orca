// Where agents come from: Orca's panel frame, GTK, a localhost browser session or the demo.
// The viewer and optional progress bubbles never send terminal input.
const RoomSource = (() => {
  const orca=window.orca?.host?.call?window.orca:null;
  const native=window.webkit?.messageHandlers?.hall;
  const link=window.location?.hostname==='127.0.0.1'&&window.location.hash.match(/^#hall=([\w-]{43})&interval=(\d+)$/);
  const type=orca?'panel':native?'window':link?'web':'demo';
  const key='hall-v1';
  // Orca's plugin log gets the name of a refused call and its code, never the data.
  async function ask(name,params,patience=3){
    try{return await orca.host.call(name,params)}
    catch(e){
      if(e?.code==='rate_limited'&&patience){
        await new Promise(done=>setTimeout(done,Math.min(1e4,Math.max(200,Number(e.retryAfterMs)||0))));
        return ask(name,params,patience-1);
      }
      console.warn(name+' '+String(e?.code||'error').slice(0,40));throw e;
    }
  }
  const stored=async key=>orca?(await ask('storage.get',{key})).value:JSON.parse(localStorage.getItem(key));
  // Before 1.0 every key began with another word. What was saved then is still found, and stays where it is.
  const read=async key=>await stored(key)??stored(key.replace(/^hall-/,'hearth-'));
  async function write(key,value){
    // Orca refuses a value with a single undefined in it. JSON drops such fields, as localStorage does.
    if(orca)await ask('storage.set',{key,value:JSON.parse(JSON.stringify(value))});
    else localStorage.setItem(key,JSON.stringify(value));
  }
  // Orca takes at most 64 KiB in one message, so there every room has a key of its own.
  const place=id=>'hall-room-'+[id,'room/'+id].map(s=>Hall.hash(s).toString(36)).join('-');
  const kept=new Map(),unread=new Set();
  async function load(){
    let db;try{db=await read(key)||{}}catch{return {}}
    if(orca)for(const id of Object.keys(db.config||{}))if(db.config[id]===1){
      delete db.config[id];
      try{const room=await read(place(id));if(room){db.config[id]=room;kept.set(id,JSON.stringify(room))}}catch{unread.add(id)}
    }
    return db;
  }
  async function save(db){
    if(!orca)return write(key,db);
    const config={};for(const id of unread)config[id]=1; // not known, so not overwritten
    for(const [id,room] of Object.entries(db.config||{})){
      config[id]=1;const text=JSON.stringify(room);
      if(!unread.has(id)&&kept.get(id)!==text){await write(place(id),room);kept.set(id,text)}
    }
    await write(key,{...db,config});
  }
  function connect(receive,progress,live=()=>true){
    if(native&&!orca){
      window.hallData=(data)=>receive(data);
      const request=()=>native.postMessage('refresh');
      request();return request;
    }
    if(type==='web'){
      let busy=false;
      async function refresh(){
        if(busy||document.hidden||!live())return;
        busy=true;
        try{
          const res=await fetch('/team',{headers:{Authorization:'Bearer '+link[1]},cache:'no-store',redirect:'error'});
          if(!res.ok)throw Error();
          const data=await res.json();
          if(live())receive(data);
        }catch{if(live())receive({error:'Не удалось получить статусы Orca. Проверь права панели.'})}
        finally{busy=false}
      }
      document.addEventListener('visibilitychange',refresh);
      setInterval(refresh,Math.max(5,Number(link[2]))*1000);refresh();return refresh;
    }
    if(!orca)return ()=>{};
    // One request at a time. Events that arrive meanwhile are applied on top of the
    // answer, so a busy team can neither starve the list nor be set back by it.
    let timer,active=null,scope=new Set(),busy=false,again=false,moved=0,started=0,empty=false,patches=[],notes={};
    let shown;const first=new Promise(done=>shown=done);
    const code=e=>String(e?.code||'error').slice(0,40);
    async function single(ctx){
      const {agents}=await orca.host.call('agents.list',{});
      return {id:ctx.workspaceId||ctx.displayName,name:ctx.displayName||'Orca',members:[ctx.workspaceId],agents:agents.map(a=>({...a}))};
    }
    async function read(){
      const ctx=await orca.host.call('workspace.readContext',{});
      if(!ctx)return {};
      try{
        const reply=await ask('plugin.request',{name:'hall.team',input:{progress:progress(),directory:true},timeoutMs:14000});
        if(reply?.output===undefined)throw {code:'unavailable'};
        const team=reply.output;
        if(!team)return {};
        return {room:team,directory:team.directory,incomplete:team.incomplete,warning:team.missing||team.truncated?'Часть веток недоступна.':''};
      }catch(e){
        // The map stays useful, and the notice says what is missing and why.
        return {room:await single(ctx),warning:'Видна только открытая ветка: команда проекта не загрузилась.',code:code(e)};
      }
    }
    async function refresh(){
      clearTimeout(timer);timer=null;
      if(busy){again=true;return}
      busy=true;again=false;patches=[];started=Date.now();
      const at=moved;
      try{
        const {room,warning='',code,directory,incomplete}=await read();
        // One empty answer may only mean that Orca is between two projects. Ask again first.
        if(at===moved&&!room&&active&&!empty)empty=again=true;
        else if(at===moved){
          empty=false;active=room||null;scope=new Set(room?.members||[]);
          for(const e of patches)patch(e);
          notes={warning,code,directory,incomplete};receive({...notes,rooms:active?[active]:[]});shown();
        }
      }catch(e){empty=false;if(at===moved){receive({error:'Не удалось получить статусы Orca. Проверь права панели.',code:code(e)});shown()}}
      busy=false;
      if(again||at!==moved)enqueue();
    }
    function enqueue(wait=900){
      if(!timer)timer=setTimeout(refresh,Math.max(140,Math.min(wait,started+wait-Date.now())));
    }
    function patch(e){
      const row=active?.agents.find(a=>(e.sessionId&&a.sessionId===e.sessionId)||(e.terminalId&&e.terminalId===a.terminalId));
      if(!row||(row.sessionId&&e.sessionId&&row.sessionId!==e.sessionId))return false;
      if(e.title!==undefined)row.title=e.title;
      if(e.state!==undefined&&row.state!==e.state)row.stateStartedAt=e.mainAgent?.stateStartedAt||e.stateStartedAt||null;
      if(e.mainAgent?.outcome==='failure')row.failure='turn-'+(e.mainAgent.stateStartedAt||e.receivedAt);
      else if(e.state==='working'||e.mainAgent?.outcome==='success')row.failure='';
      if(e.state!==undefined)row.state=e.state;
      return true;
    }
    try{
      orca.on('workspace.changed',()=>{moved++;scope=new Set();clearTimeout(timer);timer=null;enqueue(140)});
      orca.on('agent.status.changed',e=>{
        const from=[e.workspaceListId,e.workspaceId].filter(Boolean);
        if(scope.size&&from.length&&!from.some(id=>scope.has(id))){enqueue();return}
        if(busy)patches.push(e);
        if(patch(e))receive({...notes,rooms:[active]});
        enqueue();
      });
    }catch{receive({error:'Подписка Orca недоступна. Используй «Обновить».'})}
    setInterval(()=>{if(!document.hidden&&live()&&!progress()&&!busy&&!timer)refresh()},20000);
    setInterval(()=>{if(progress()&&!busy&&!timer)refresh()},6500);
    // A .camerata file opens the live room. It reports ready once the first list is on the
    // map: opening the file moves the focus, so the first answer may be thrown away.
    if(orca.document?.onDidChange){
      let initial=true,subscribed=false;
      const ready=()=>{
        if(subscribed)return;
        subscribed=true;
        orca.document.onDidChange(()=>{if(!initial)enqueue();initial=false});
      };
      // An off-screen editor may have no animation frames, and Orca waits five seconds.
      first.then(()=>{requestAnimationFrame(()=>requestAnimationFrame(ready));setTimeout(ready,350)});
      setTimeout(ready,4000);
    }
    refresh();
    return refresh;
  }
  // Every answer is {lines} or {reason}: the viewer always says why it is empty.
  let reader,seq=0;
  window.hallLines=(n,answer)=>{if(reader?.n===n)reader.finish(answer)};
  const readable=a=>type==='panel'?!!(a.workspace&&a.terminalId):!!(native&&a.handle);
  async function tail(a){
    if(!readable(a))return {reason:'gone'};
    if(type==='panel'){
      const input={workspace:a.workspace,sessionId:a.sessionId||null,terminalId:a.terminalId};
      try{return (await orca.host.call('plugin.request',{name:'hall.tail',input,timeoutMs:8000})).output||{reason:'gone'}}
      catch(e){return {reason:'error',code:String(e?.code||'error').slice(0,40)}}
    }
    return new Promise(resolve=>{
      const n=++seq;
      const timeout=setTimeout(()=>window.hallLines(n,{reason:'error',code:'timeout'}),4200);
      reader={n,finish:answer=>{reader=null;clearTimeout(timeout);resolve(answer||{reason:'error'})}};
      native.postMessage('tail:'+JSON.stringify({n,handle:a.handle}));
    });
  }
  return {type,load,read,write,save,connect,tail,readable};
})();
