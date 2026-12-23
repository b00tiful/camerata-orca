// The book of everybody who was ever seen. Only portrait data crosses into it: never task
// titles, log lines, terminal handles or raw session identifiers.
// Nobody is ever struck out. The book is kept in pages, and only a page that changed is written.
globalThis.GuildDirectory=(()=>{
  const PAGE=100,LATE=150000;
  const token=id=>Hall.hash(id).toString(36)+'-'+Hall.hash('portrait/'+id).toString(36);
  const seat=key=>String(parseInt(key,36)); // the part before the dash, as the settings of a room know it
  const sign=r=>r.project+'|'+r.key;
  const sound=r=>r&&typeof r.key==='string'&&typeof r.project==='string'&&typeof r.alias==='string'&&typeof r.name==='string'&&Number.isFinite(r.first)&&Number.isFinite(r.last);
  function open(store,mode){
    const rows=[],index=new Map(),place=new Map(),dirty=new Set(),gone=new Set();
    let present=new Map(),lost=()=>false,saving=Promise.resolve();
    const file=n=>'hall-agents-'+mode+'-'+n,touch=r=>dirty.add(Math.floor(place.get(r)/PAGE));
    function add(row){index.set(sign(row),row);place.set(row,rows.length);rows.push(row);return row}
    // Another window may have written the same page: whoever it met is taken over.
    function merge(list,fresh){
      for(const r of Array.isArray(list)?list:[]){
        if(!sound(r)||gone.has(sign(r)))continue;
        const own=index.get(sign(r));
        if(!own){add({...r});if(fresh)touch(rows[rows.length-1])}
        else{const first=Math.min(own.first,r.first);if(r.last>own.last)Object.assign(own,r);own.first=first}
      }
    }
    async function load(old){
      try{for(let n=0;;n++){const list=await store.read(file(n));if(!Array.isArray(list)||!list.length)break;merge(list)}}catch{/* saving tells about it */}
      merge(old,true);book.ready=true;
    }
    function save(){
      return saving=saving.catch(()=>{}).then(async()=>{
        // First take over what others wrote, then write from the last page on: a row that moved
        // to a later page is safe there before its old place is used again.
        const met=new Set();
        for(let n;(n=[...dirty].find(n=>!met.has(n)))!==undefined;){met.add(n);merge(await store.read(file(n)),true)}
        for(const n of [...dirty].sort((a,b)=>b-a)){
          dirty.delete(n);
          try{await store.write(file(n),rows.slice(n*PAGE,(n+1)*PAGE))}catch(e){dirty.add(n);throw e}
        }
      });
    }
    // Orca may tell the session of a new agent some seconds after its terminal. It is the same agent.
    function find(project,a,now){
      const row=index.get(project+'|'+token(a.id));if(row)return row;
      for(const id of a.former||[]){
        const old=index.get(project+'|'+token(id));if(!old||old.agent!==a.agent||now-old.last>LATE)continue;
        gone.add(sign(old));index.delete(sign(old));old.was=seat(old.key);old.key=token(a.id);index.set(sign(old),old);touch(old);return old;
      }
    }
    // Names, trades and looks come from the book, so nobody is renamed when a teammate leaves
    // or when a project is opened for the first time. settings is completed in place.
    function recall(project,agents,settings,now=Date.now()){
      const known=new Set((settings.crew||[]).map(c=>c[0]));settings.people??={};
      for(const a of agents){
        const row=find(project,a,now),key=String(Hall.hash(a.id));if(!row||known.has(key))continue;
        settings.crew=[...(settings.crew||[]),[key,row.alias,row.job]];
        if(row.was&&settings.people[row.was]&&!settings.people[key]){settings.people[key]=settings.people[row.was];delete settings.people[row.was]}
        const own=settings.people[key]||{},look=own.code||a.code||row.code===Hall.encode(Hall.generate(project+'|'+a.id))?null:row.code;
        const charm=own.charm!==undefined||row.charm===1+Hall.hash(key)%9?null:row.charm;
        if(look||charm!==null)settings.people[key]={...own,...(look?{code:look}:{}),...(charm!==null?{charm}:{})};
      }
      return settings;
    }
    // absent tells of which projects the answer of Orca says nothing.
    function observe(projects,absent=()=>false,now=Date.now()){
      present=new Map();lost=absent;
      for(const {id,name,agents} of projects)for(const a of agents){
        if(/^slot-\d+$/.test(a.id))continue; // nothing tells such an agent from the next one
        let row=find(id,a,now);
        if(!row){row=add({key:token(a.id),project:id,first:now,last:0});touch(row)}
        present.set(row,a.state);
        const data={name,alias:a.alias,code:Hall.encode(a.look),charm:a.charm,job:a.job,agent:a.agent,
          model:a.model||row.model||'',effort:a.effort||row.effort||'',branch:a.branch||row.branch||''};
        if(!row.last||now-row.last>=60000||Object.keys(data).some(k=>data[k]!==row[k])){Object.assign(row,data,{last:now});touch(row)}
      }
      return dirty.size>0;
    }
    const status=r=>present.has(r)?'now':lost(r.project)?'unknown':'past';
    function select(project,period,query,called=r=>r.alias){
      const terms=query.toLowerCase().trim().split(/\s+/);
      return rows.filter(r=>(!project||r.project===project)&&(!period||status(r)===period)&&
        terms.every(t=>[r.alias,called(r),r.name,r.agent,r.model,r.effort,r.branch].some(v=>v?.toLowerCase().includes(t))))
        .sort((a,b)=>Number(present.has(b))-Number(present.has(a))||b.last-a.last||a.name.localeCompare(b.name)||called(a).localeCompare(called(b)));
    }
    const book={ready:false,rows,load,save,recall,observe,select,status,state:r=>present.get(r),get size(){return present.size}};
    return book;
  }
  return {open};
})();
