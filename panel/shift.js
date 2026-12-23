// The day of the team as a list of changes: [time, hero, state]. No titles, no words, no
// session ids. The rows of one project live for a day and are only kept on this computer.
globalThis.HearthShift=(()=>{
  const HOUR=3600000,DAY=24*HOUR,GAP=12*60000,SAVE=5*60000,MOST=480;
  // 0 rests, 1 works, 2 waits for a person, 3 is not known or has left.
  const code=state=>state==='working'?1:state==='waiting'||state==='blocked'?2:state==='done'?0:3;
  // With a partial answer nobody is said to have left.
  function note(settings,team,now=Date.now(),first=false,partial=false){
    const book=settings.shift??={at:now,rows:[]},last=new Map();
    let rows=book.rows,dirty=false;
    // The clock of the computer may be set back.
    if(rows.some(row=>row[0]>now)){rows=rows.map(([t,key,s])=>[Math.min(t,now),key,s]);dirty=true}
    for(const row of rows)last.set(row[1],row);
    const add=(t,key,s)=>{const row=[t,key,s];rows.push(row);last.set(key,row);dirty=true};
    // Nobody looked for a while: what happened then is not known, unless the agent says so below.
    const paused=new Set();
    if(first&&now-book.at>GAP)for(const [key,row] of [...last])if(row[2]!==3){add(Math.max(row[0],book.at),key,3);paused.add(key)}
    const here=new Set();
    for(const {key,state,stateStartedAt:start} of team){
      if(here.has(key))continue;here.add(key);
      const s=code(state),prev=last.get(key);
      if(prev?prev[2]===s:s===3)continue;
      const dated=start>0&&start<=now;
      // An agent that kept its state through a pause also fills the pause.
      add(dated&&(!prev||start>=prev[0])?start:dated&&paused.has(key)?prev[0]:now,key,s);
    }
    if(!partial)for(const [key,row] of [...last])if(row[2]!==3&&!here.has(key))add(now,key,3);
    rows=rows.map((row,i)=>[row,i]).sort((a,b)=>a[0][0]-b[0][0]||a[1]-b[1]).map(([row])=>row);
    // Of everything older than a day, or beyond the limit, only the state at the start stays.
    const count=rows.length,extra=count>MOST?rows[count-MOST+new Set(rows.map(row=>row[1])).size]?.[0]??now:0;
    const from=Math.max(now-DAY,extra),old=new Map();
    for(const row of rows)if(row[0]<from)old.set(row[1],row[2]);
    if(old.size)rows=[...[...old].filter(([,s])=>s!==3).map(([key,s])=>[from,key,s]),...rows.filter(row=>row[0]>=from)];
    rows=rows.slice(-MOST);
    if(rows.length!==count)dirty=true;
    book.rows=rows;
    if(!dirty&&Math.abs(now-book.at)<SAVE)return false;
    book.at=now;return true;
  }
  function lanes(shift,now=Date.now()){
    const rows=(shift?.rows||[]).filter(row=>row[0]<=now);
    const from=Math.min(now-HOUR,Math.max(now-DAY,rows[0]?.[0]??now)),heroes=new Map();
    for(const row of rows){if(!heroes.has(row[1]))heroes.set(row[1],[]);heroes.get(row[1]).push(row)}
    const out=[];
    for(const [key,list] of heroes){
      const parts=[];
      list.forEach(([t,,s],i)=>{
        const a=Math.max(from,t),b=i+1<list.length?Math.max(from,list[i+1][0]):now,prev=parts.at(-1);
        if(s===3||b<=a)return;
        if(prev?.[0]===s&&prev[2]===a)prev[2]=b;else parts.push([s,a,b]);
      });
      if(parts.length)out.push({key,parts});
    }
    return {from,to:now,rows:out};
  }
  // The very end still belongs to the last part: that is "now".
  const stateAt=(lane,time)=>(lane.parts.find(([,a,b])=>time>=a&&time<b)||lane.parts.findLast(([,,b])=>time===b))?.[0]??3;
  // Hours in which nobody was seen take no time in the replay.
  function clock(view,p){
    const spans=[];
    for(const [,a,b] of view.rows.flatMap(row=>row.parts).sort((x,y)=>x[1]-y[1])){
      const top=spans.at(-1);
      if(top&&a<=top[1])top[1]=Math.max(top[1],b);else spans.push([a,b]);
    }
    p=Math.max(0,Math.min(1,p));
    if(!spans.length)return view.from+(view.to-view.from)*p;
    let left=p*spans.reduce((n,[a,b])=>n+b-a,0);
    for(const [a,b] of spans){if(left<b-a)return a+left;left-=b-a}
    return spans.at(-1)[1];
  }
  // The other way round: where the replay stands at a time of the day.
  function progress(view,time){
    let lo=0,hi=1;
    for(let i=0;i<30;i++){const mid=(lo+hi)/2;if(clock(view,mid)<time)lo=mid;else hi=mid}
    return hi;
  }
  function tally(view,trophies=[]){
    let work=0,wait=0,top=null,best=0;
    for(const {key,parts} of view.rows){
      let mine=0;
      for(const [s,a,b] of parts)if(s===1)mine+=b-a;else if(s===2)wait+=b-a;
      work+=mine;if(mine>best){best=mine;top=key}
    }
    return {done:trophies.filter(row=>row.at>=view.from&&row.at<=view.to).length,work,wait,top};
  }
  // A day for the demo: everybody starts in the morning and ends in the state they have now.
  function sample(team,now=Date.now()){
    const rows=[],M=60000;
    team.forEach((a,i)=>{
      const dice=n=>Hall.hash(a.key+'-'+n)%1000/1000,end=Math.min(now,a.stateStartedAt>now-8*HOUR?a.stateStartedAt:now-(6+i%5*4)*M);
      let t=now-9*HOUR+(i*7+dice(0)*20)*M,n=1,s=1;
      while(t<end-6*M){
        rows.push([Math.round(t),a.key,s]);
        t+=(s===1?24+dice(n)*62:s===2?5+dice(n)*16:9+dice(n)*28)*M;
        s=s===1?dice(n+100)<.42?2:0:1;n++;
      }
      const now_=code(a.state);
      if(now_!==3)rows.push([Math.round(Math.max(end,now-9*HOUR)),a.key,now_]);
    });
    return {at:now,rows:rows.sort((a,b)=>a[0]-b[0])};
  }
  return {note,lanes,stateAt,clock,progress,tally,sample};
})();
