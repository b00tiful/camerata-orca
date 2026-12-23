// A week of locally observed completions. No titles, task bodies, terminal
// output or provider session identifiers are written to storage.
globalThis.HearthLedger=(()=>{
  const week=7*24*3600000;
  const recent=(entry,now)=>entry.at>now-week&&entry.at<=now;
  function prune(settings,now=Date.now()){
    const book=settings.ledger;
    if(!book)return false;
    const before=book.items.length;
    if(book.items.some(row=>!recent(row,now)))book.items=book.items.filter(row=>recent(row,now));
    let dirty=before!==book.items.length;
    for(const [hero,row] of Object.entries(book.running))if(!recent(row,now)){delete book.running[hero];dirty=true}
    return dirty;
  }
  function examples(team,now){
    if(!team.length)return [];
    return Array.from({length:14},(_,i)=>{
      const a=team[(i*3)%team.length],turns=1+(i*7)%3;
      return {key:'demo-'+i,hero:a.key,parent:team.find(b=>b.id===a.parentId)?.key,job:a.job,turns,grade:turns-1,min:3+i*2,at:now-(i*11+1)*3600000};
    });
  }
  function observe(settings,team,sample=false,now=Date.now()){
    let dirty=prune(settings,now);
    if(!settings.ledger){
      settings.ledger={items:sample?examples(team,now):[],running:{}};
      dirty=sample;
    }
    const book=settings.ledger;
    // Only anonymous counts survive beyond the weekly trophy window.
    if(!Number.isSafeInteger(book.completed)){book.completed=book.items.length;dirty=true}
    const keys=new Map(team.map(a=>[a.id,a.key]));
    for(const a of team){
      const hero=a.key,prev=book.running[hero];
      const key=hero+'-'+Hall.hash(a.taskId||a.rawTitle||a.title||a.id);
      const at=a.stateStartedAt>now-week&&a.stateStartedAt<=now?a.stateStartedAt:now;
      if(a.state==='working'){
        if(prev?.start&&prev.key===key)continue;
        book.running[hero]={key,start:at,spent:prev?.key===key?prev.spent:0,at:now};dirty=true;
      }else if(prev&&a.state==='done'){
        delete book.running[hero];dirty=true;
        if(a.failure)continue;
        const end=at>=prev.start&&at>=prev.at?at:now;
        const prior=book.items.find(row=>row.key===prev.key);
        if(prior&&prior.at>=end)continue;
        const turns=(prior?.turns||0)+1;
        const min=(prior?.min||0)+(prev.spent+(prev.start?Math.max(0,end-prev.start):0))/60000;
        if(!prior)book.completed++;
        const trophy={key:prev.key,hero,parent:keys.get(a.parentId),job:a.job,at:end,min,turns,grade:Math.min(2,turns-1)};
        book.items=[trophy,...book.items.filter(row=>row!==prior)].sort((a,b)=>b.at-a.at).slice(0,160);
      }else if(prev?.start&&['waiting','blocked'].includes(a.state)){
        prev.spent+=Math.max(0,at-prev.start);prev.start=0;dirty=true;
      }
    }
    return dirty;
  }
  return {prune,observe};
})();
