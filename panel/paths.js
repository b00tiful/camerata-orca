// Where feet may go and what stands in front of a figure. The map records both while
// it is painted, so furniture that moves in world.js moves here as well.
//   anchors.ground  {size, w, h, cost}   0 blocked, 1 floor, more: only when the way leads there
//   anchors.depth   {w, h, foot}         half size: ground line of the object seen at a pixel
globalThis.GuildPaths=(()=>{
  const {floor,round,min,max,abs,hypot,sin,PI,SQRT2}=Math;
  const around=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
  let map=null,known=new Map();
  function ground(){
    const next=globalThis.HubWorld?.anchors.ground;
    if(next!==map){map=next;known=new Map()}
    return map;
  }
  const cell=(m,x,y)=>min(m.h-1,max(0,floor(y/m.size)))*m.w+min(m.w-1,max(0,floor(x/m.size)));
  const middle=(m,c)=>[(c%m.w+.5)*m.size,(floor(c/m.w)+.5)*m.size];
  const free=(x,y,m=ground())=>{return !m||x>=0&&y>=0&&x<m.w*m.size&&y<m.h*m.size&&m.cost[cell(m,x,y)]===1};
  // Nearest open cell. A figure that works at a bench reaches it from there.
  function nearest(m,x,y,limit){
    const c=cell(m,x,y),X=c%m.w,Y=floor(c/m.w);let best=-1,far=1e9;
    for(let r=0;r<18;r++){
      if(best>=0&&(r-1)*m.size>far)break;
      for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i+=abs(j)===r?1:max(1,2*r)){
        const a=X+i,b=Y+j;if(a<0||b<0||a>=m.w||b>=m.h)continue;
        const k=b*m.w+a,v=m.cost[k];if(!v||v>limit)continue;
        const [u,w]=middle(m,k),d=hypot(u-x,w-y);if(d<far){far=d;best=k}
      }
    }
    return best;
  }
  function settle(x,y){
    const m=ground();if(!m||free(x,y))return [x,y];
    const c=nearest(m,x,y,1);return c<0?[x,y]:middle(m,c);
  }
  function clear(m,x,y,X,Y,limit){
    const n=max(1,Math.ceil(hypot(X-x,Y-y)));
    let prev=cell(m,x,y);
    for(let i=0;i<=n;i++){
      const k=cell(m,x+(X-x)*i/n,y+(Y-y)*i/n),v=m.cost[k];
      if(!v||v>limit)return false;
      // Wheels cannot clip either corner when a sample crosses two grid edges.
      if(m.wheels&&abs(k-prev)>1&&abs(k-prev)!==m.w){
        const dx=k%m.w-prev%m.w;
        if(m.cost[prev+dx]!==1||m.cost[k-dx]!==1)return false;
      }
      prev=k;
    }
    return true;
  }
  function search(m,from,to){
    const n=m.w*m.h,best=new Float32Array(n).fill(Infinity),back=new Int32Array(n).fill(-1),heap=[],tx=to%m.w,ty=floor(to/m.w);
    const guess=c=>{const a=abs(c%m.w-tx),b=abs(floor(c/m.w)-ty);return max(a,b)+(SQRT2-1)*min(a,b)};
    const push=(f,c)=>{let i=heap.length;heap.push([f,c]);while(i){const p=i-1>>1;if(heap[p][0]<=f)break;heap[i]=heap[p];i=p}heap[i]=[f,c]};
    const pop=()=>{
      const top=heap[0],last=heap.pop();if(!heap.length)return top;
      let i=0;for(;;){let k=2*i+1;if(k>=heap.length)break;if(k+1<heap.length&&heap[k+1][0]<heap[k][0])k++;if(heap[k][0]>=last[0])break;heap[i]=heap[k];i=k}
      heap[i]=last;return top;
    };
    best[from]=0;push(guess(from),from);const done=new Uint8Array(n);
    while(heap.length){
      const [,c]=pop();if(c===to)break;if(done[c])continue;done[c]=1;
      const x=c%m.w,y=floor(c/m.w);
      for(const [i,j] of around){
        const a=x+i,b=y+j;if(a<0||b<0||a>=m.w||b>=m.h)continue;
        const k=b*m.w+a,v=m.cost[k];if(!v||i&&j&&(!m.cost[y*m.w+a]||!m.cost[b*m.w+x]))continue;
        const d=best[c]+v*(i&&j?SQRT2:1);if(d<best[k]){best[k]=d;back[k]=c;push(d+guess(k),k)}
      }
    }
    if(back[to]<0&&to!==from)return null;
    const out=[];for(let c=to;c>=0;c=back[c])out.push(c);
    return out.reverse();
  }
  // Points after the start. The last one is exactly the goal.
  function route(x,y,X,Y,m=ground()){
    if(!m)return [[X,Y]];
    const top=1e3,on=c=>m.cost[c]===1?1:top;
    const a=nearest(m,x,y,m.cost[cell(m,x,y)]>1?top:1),b=nearest(m,X,Y,m.cost[cell(m,X,Y)]>1?top:1);
    const lost=()=>Object.assign([[X,Y]],{lost:true});
    if(a<0||b<0)return lost();
    const key=a*m.w*m.h+b;let line=m===map?known.get(key):undefined;
    if(line===undefined){
      const cells=search(m,a,b);line=null;
      if(cells){
        line=cells.map(c=>middle(m,c));
        // Pull the string tight: keep only the corners that a straight walk needs.
        const limit=max(on(a),on(b)),out=[line[0]];
        for(let i=0;i<line.length-1;){
          let k=line.length-1;while(k>i+1&&!clear(m,...line[i],...line[k],limit))k--;
          out.push(line[k]);i=k;
        }
        line=out;
      }
      if(known.size>600)known.clear();
      if(m===map)known.set(key,line);
    }
    if(!line)return lost();
    const out=line.map(p=>p.slice()),limit=max(on(a),on(b));
    // Skip the first and last cell centres where the way is open without them.
    if(out.length>1&&clear(m,x,y,...out[1],limit))out.shift();
    if(out.length>1&&clear(m,...out[out.length-2],X,Y,limit))out.pop();
    else if(out.length===1&&clear(m,x,y,X,Y,limit))out.pop();
    const [u,v]=out[out.length-1]||[NaN,NaN];
    if(u!==X||v!==Y)out.push([X,Y]);
    return out;
  }
  // Limits drawing to the pixels that nothing nearer covers. Returns false when all are free.
  function behind(g,x,y,wide=30,tall=84){
    const d=globalThis.HubWorld?.anchors.depth;if(!d||!g.clip||!g.rect)return false;
    const x0=max(0,floor((x-wide)/2)),x1=min(d.w,Math.ceil((x+wide)/2)),y0=max(0,floor((y-tall)/2)),y1=min(d.h,Math.ceil((y+7)/2)),line=y+2;
    let hit=false;
    for(let j=y0;j<y1&&!hit;j++)for(let i=x0,o=j*d.w;i<x1;i++)if(d.foot[o+i]>line){hit=true;break}
    if(!hit)return false;
    g.save();g.beginPath();
    // Sparks and tools reach further than the figure and stay visible around it.
    g.rect(x0*2-400,y0*2-400,(x1-x0)*2+800,400);g.rect(x0*2-400,y1*2,(x1-x0)*2+800,400);
    g.rect(x0*2-400,y0*2,400,(y1-y0)*2);g.rect(x1*2,y0*2,400,(y1-y0)*2);
    let open=[],at=y0;
    const flush=j=>{for(const [a,b] of open)g.rect(a*2,at*2,(b-a)*2,(j-at)*2)};
    for(let j=y0;j<y1;j++){
      const now=[],o=j*d.w;
      for(let i=x0;i<x1;){while(i<x1&&d.foot[o+i]>line)i++;const a=i;while(i<x1&&d.foot[o+i]<=line)i++;if(i>a)now.push([a,i])}
      if(now.length!==open.length||now.some((s,i)=>s[0]!==open[i][0]||s[1]!==open[i][1])){flush(j);open=now;at=j}
    }
    flush(y1);g.clip();
    return true;
  }

  // ── Living motion ──────────────────────────────────────────────────────
  // Chance with a memory: the same question gets the same answer until the next start.
  let salt=0;
  const shuffle=n=>{salt=n>>>0};
  function dice(...keys){
    let h=salt^2166136261;
    for(const k of keys){h=Math.imul(h^(k|0)+1013,16777619);h=Math.imul(h^h>>>15,2246822519)}
    return ((h^h>>>13)>>>0)/4294967296;
  }
  const gait=one=>one.gait||={v:0,step:0,hx:0,hy:1,up:false,halt:0,wait:3,dodge:0,look:1,n:0};
  const roll=one=>dice(one.seed||0,gait(one).n++,77);
  const length=line=>{let d=0;for(let i=1;i<line.length;i++)d+=hypot(line[i][0]-line[i-1][0],line[i][1]-line[i-1][1]);return d};
  // A way that a person would take: now and then round the other side, never along a
  // ruler, with soft corners. Every point is checked against the floor plan.
  function stroll(one,X,Y){
    const {x,y}=one,m=ground();let line=route(x,y,X,Y);
    if(!m||line.lost)return line;
    const all=length([[x,y],...line]);
    if(all>150&&roll(one)<.75){
      let left=all*(.3+.4*roll(one)),a=[x,y];
      for(const b of line){
        const d=hypot(b[0]-a[0],b[1]-a[1]);
        if(d<left){left-=d;a=b;continue}
        const swing=(roll(one)-.5)*min(170,all*.55),u=a[0]+(b[0]-a[0])*left/d,v=a[1]+(b[1]-a[1])*left/d;
        const by=settle(u-(b[1]-a[1])/d*swing,v+(b[0]-a[0])/d*swing),one1=route(x,y,...by),two=route(...by,X,Y);
        if(!one1.lost&&!two.lost&&length([[x,y],...one1,...two])<all*1.2+24)line=[...one1,...two];
        break;
      }
    }
    // The stage is walked only by those who start or end on it.
    const lim=max(m.cost[cell(m,x,y)],m.cost[cell(m,X,Y)])>1?1e3:1;
    const pts=[[x,y]],total=length([[x,y],...line]),wide=4+9*roll(one),wave=48+60*roll(one),shift=roll(one)*7;
    let far=0,from=[x,y];
    line.forEach((to,i)=>{
      const d=hypot(to[0]-from[0],to[1]-from[1]),n=max(1,round(d/20));
      for(let k=1;k<=n;k++){
        far+=d/n;const u=from[0]+(to[0]-from[0])*k/n,v=from[1]+(to[1]-from[1])*k/n;
        if(i===line.length-1&&k===n){pts.push([u,v]);break}
        const off=wide*(sin(far/wave*2+shift)+.6*sin(far/wave*5.3+shift*3))*min(1,far/50,(total-far)/50),last=pts[pts.length-1];
        const pick=[1,.5,-.5,0].map(q=>[u-(to[1]-from[1])/(d||1)*off*q,v+(to[0]-from[0])/(d||1)*off*q]).find(p=>clear(m,...last,...p,lim));
        // Back to the plain line where the last side step cannot see the next point.
        if(!pick&&k+i>1)pts.push([u-(to[0]-from[0])/n,v-(to[1]-from[1])/n]);
        pts.push(pick||[u,v]);
      }
      from=to;
    });
    for(let k=0;k<4;k++)for(let i=1;i<pts.length-1;i++){
      const q=[0,1].map(j=>(pts[i-1][j]+2*pts[i][j]+pts[i+1][j])/4);
      if(clear(m,...pts[i-1],...q,lim)&&clear(m,...q,...pts[i+1],lim))pts[i]=q;
    }
    return pts.slice(1);
  }
  // One moment of walking. The pace breathes, a walk starts and ends softly, people stop
  // to look around and step aside for whoever comes towards them.
  const rates=new Map(Object.entries({minimal:.78,low:.86,medium:1.04,high:1.18,xhigh:1.36,max:1.4,ultra:1.4}));
  function tempo(one){
    if(one.slot==null||!one.state)return 1;
    if(one.state!=='working')return one.state==='done'?.78:.76;
    const level=String(one.effort||'').toLowerCase();
    return rates.get(level)||1;
  }
  function walk(one,dt,pace,crowd=[]){
    const drive=tempo(one);
    pace*=drive;
    const s=gait(one),path=one.path;
    if(!path.length){s.v=0;s.halt=0;return}
    let rest=0,a=[one.x,one.y];for(const b of path){rest+=hypot(b[0]-a[0],b[1]-a[1]);a=b;if(rest>90)break}
    s.wait-=dt;s.dodge-=dt;s.halt-=dt;s.hail=max(0,(s.hail||0)-dt);
    if(s.halt<=0&&s.wait<0&&rest>80&&s.v>pace*.6&&roll(one)<dt*.16/(drive*drive)){s.halt=.6+1.5*roll(one);s.wait=5+6*roll(one);s.look=roll(one)<.5?-1:1}
    if(s.dodge<0&&s.v>5&&rest>50)for(const o of crowd){
      if(o===one||o.x==null)continue;
      const u=o.x-one.x,v=o.y-one.y,ahead=u*s.hx+v*s.hy,side=s.hx*v-s.hy*u;
      if(ahead<4||ahead>56||abs(side)>22)continue;
      const turn=side>3?-1:1,to=[one.x+s.hx*34-s.hy*26*turn,one.y+s.hy*34+s.hx*26*turn];
      let k=0;while(k<path.length-1&&hypot(path[k][0]-one.x,path[k][1]-one.y)<72)k++;
      if(free(...to)&&clear(ground(),one.x,one.y,...to,1)&&clear(ground(),...to,...path[k],1)){path.splice(0,k,to);if(roll(one)<.6)s.hail=1}
      else if(o.path?.length&&(o.seed||0)<(one.seed||0))s.halt=.5+.5*roll(one);
      s.dodge=1.1;break;
    }
    s.far=(s.far||0)+s.v*dt;
    const beat=.93+.13*sin(s.far/70+(one.seed||0))+.07*sin(s.far/23+(one.seed||0)*2);
    const goal=s.halt>0?0:min(pace*beat,Math.sqrt(440*rest)+9);
    s.v+=max(-430*dt,min(260*dt,goal-s.v));if(s.v<0)s.v=0;
    let budget=s.v*dt,hx=0,hy=0;s.step+=budget;
    while(path.length&&budget>0){
      const [x,y]=path[0],dx=x-one.x,dy=y-one.y,d=hypot(dx,dy);
      if(d<=budget){one.x=x;one.y=y;path.shift();budget-=d}
      else{one.x+=dx*budget/d;one.y+=dy*budget/d;budget=0}
      if(d>.01){hx=dx/d;hy=dy/d}
    }
    if(hx||hy){const q=min(1,dt*6);s.hx+=(hx-s.hx)*q;s.hy+=(hy-s.hy)*q}
    s.up=s.hy<(s.up?-.5:-.72);
    if(!path.length){s.v=0;s.halt=0}
  }
  // Work has a rhythm of its own. Time runs a little faster or slower, and in some of the
  // nine-second stretches it stands still while the person looks up. Never negative.
  function pulse(t,seed){
    const L=9,off=(seed%97)*1.31,n=floor((t+off)/L),u=(t+off)/L-n,key=k=>dice(seed,n,k);
    const swing=v=>v+(key(3)-.5)*.9*sin(2*PI*v)/(2*PI);
    if(key(1)>.5)return {t:(n+swing(u))*L,idle:false,look:0};
    // The pause always falls between two strokes of 1.8 seconds.
    const from=n*L,at=max(from+1.2,min(from+L-1.2,Math.ceil((from+L*(.2+.5*key(2)))/1.8)*1.8)),a=(at-from)/L*.86,h=.14;
    const T=u<a?from+(at-from)*u/a:u<a+h?at:at+(from+L-at)*(u-a-h)/(1-a-h);
    return {t:T,idle:u>=a&&u<a+h,look:key(4)<.5?-1:1};
  }
  const glance=(t,seed)=>{const n=floor(t/1.7+seed*.37);return dice(seed,n,5)<.2?(dice(seed,n,6)<.5?-1:1):0};
  return {tempo,free,settle,route,behind,shuffle,dice,roll,gait,stroll,walk,pulse,glance};
})();
