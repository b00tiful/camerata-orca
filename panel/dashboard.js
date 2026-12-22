// Local, bounded history. No conversation text or event history is persisted.
globalThis.HubLog=(()=>{
  const group=state=>state==='blocked'?'waiting':state;
  const verbs={working:'в работе',waiting:'ждёт ответа',blocked:'нужна помощь',done:'ход завершён',unknown:'статус неизвестен'};
  const icon={working:'#6cf9c0',waiting:'#ffcf70',blocked:'#ff8e6a',done:'#abc4ff',unknown:'#b6aebd'};
  const stamp=(at,now)=>typeof at==='number'&&at>0&&at<=now?at:null;
  class Journal{
    constructor(){this.rooms=new Map()}
    observe(id,entries,now=Date.now()){
      if(this.rooms.size>=36&&!this.rooms.has(id))this.rooms.delete(this.rooms.keys().next().value);
      const log=this.rooms.get(id)||{rows:new Map(),events:[]};
      const next=new Map();
      const push=(a,text,at)=>log.events.unshift({id:a.id,state:a.state,name:a.rawAlias||a.alias,text,at});
      for(const a of entries){
        const prev=log.rows.get(a.id),same=prev&&prev.state===a.state;
        const date=stamp(a.stateStartedAt,now);
        a.since=date||(same?prev.since:now);
        a.observed=!date&&(!same||prev.observed);
        if(!same)push(a,verbs[a.state],a.since);
        else if(prev.title!==(a.rawTitle??a.title))push(a,'новая задача',now);
        else if(date&&date!==prev.since&&!prev.observed)push(a,verbs[a.state],date);
        next.set(a.id,{id:a.id,alias:a.rawAlias||a.alias,state:a.state,title:a.rawTitle??a.title,since:a.since,observed:a.observed});
      }
      for(const prev of log.rows.values())if(!next.has(prev.id))push(prev,'сессия исчезла из списка',now);
      log.events.sort((a,b)=>b.at-a.at);
      log.events.length=Math.min(log.events.length,50);
      log.rows=next;this.rooms.set(id,log);
      return log.events;
    }
  }
  function elapsed(a,now=Date.now()){
    const m=Math.floor(Math.max(0,now-a.since)/60000);
    if(globalThis.GuildText?.lang==='en'){
      const value=!m?'< 1 min':m<60?m+' min':Math.floor(m/60)+' h '+m%60+' min';
      return a.observed?'obs. '+value:value;
    }
    const duration=!m?'< 1 мин':m<60?m+' мин':Math.floor(m/60)+' ч '+m%60+' мин';
    return a.observed?'набл. '+duration:duration;
  }
  return {Journal,group,elapsed,icon};
})();
