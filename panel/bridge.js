// Where agents come from: Orca's panel frame, the Linux window or the demo.
// The viewer and optional progress bubbles never send terminal input.
const RoomSource = (() => {
  const orca=window.orca?.host?.call?window.orca:null;
  const native=window.webkit?.messageHandlers?.hearth;
  const type=orca?'panel':native?'window':'demo';
  const key='hearth-v1';
  async function load() {
    try{
      return (orca?(await orca.host.call('storage.get',{key})).value:JSON.parse(localStorage.getItem(key)))||{};
    }catch{return {}}
  }
  async function save(value) {
    if(orca)await orca.host.call('storage.set',{key,value});
    else localStorage.setItem(key,JSON.stringify(value));
  }
  function connect(receive,progress){
    if(native&&!orca){
      window.hearthData=(data)=>receive(data);
      const request=()=>native.postMessage('refresh');
      request();return request;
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
        const reply=await orca.host.call('plugin.request',{name:'hearth.team',input:{progress:progress()},timeoutMs:14000});
        if(reply?.output===undefined)throw {code:'unavailable'};
        const team=reply.output;
        if(!team)return {};
        return {room:team,warning:team.missing||team.truncated?'Часть веток недоступна.':''};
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
        const {room,warning='',code}=await read();
        // One empty answer may only mean that Orca is between two projects. Ask again first.
        if(at===moved&&!room&&active&&!empty)empty=again=true;
        else if(at===moved){
          empty=false;active=room||null;scope=new Set(room?.members||[]);
          for(const e of patches)patch(e);
          notes={warning,code};receive({...notes,rooms:active?[active]:[]});shown();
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
        if(scope.size&&from.length&&!from.some(id=>scope.has(id)))return;
        if(busy)patches.push(e);
        if(patch(e))receive({...notes,rooms:[active]});
        enqueue();
      });
    }catch{receive({error:'Подписка Orca недоступна. Используй «Обновить».'})}
    setInterval(()=>{if(progress()&&!busy&&!timer)refresh()},6500);
    // A .hearth file opens the live room. It reports ready once the first list is on the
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
  window.hearthLines=(n,answer)=>{if(reader?.n===n)reader.finish(answer)};
  const readable=a=>type==='panel'?!!(a.workspace&&a.terminalId):!!(native&&a.handle);
  async function tail(a){
    if(!readable(a))return {reason:'gone'};
    if(type==='panel'){
      const input={workspace:a.workspace,sessionId:a.sessionId||null,terminalId:a.terminalId};
      try{return (await orca.host.call('plugin.request',{name:'hearth.tail',input,timeoutMs:8000})).output||{reason:'gone'}}
      catch(e){return {reason:'error',code:String(e?.code||'error').slice(0,40)}}
    }
    return new Promise(resolve=>{
      const n=++seq;
      const timeout=setTimeout(()=>window.hearthLines(n,{reason:'error',code:'timeout'}),4200);
      reader={n,finish:answer=>{reader=null;clearTimeout(timeout);resolve(answer||{reason:'error'})}};
      native.postMessage('tail:'+JSON.stringify({n,handle:a.handle}));
    });
  }
  return {type,load,save,connect,tail,readable};
})();
