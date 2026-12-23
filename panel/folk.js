// People of the hub who are not agents: a gardener, a lamplighter, a fisher and the
// old keeper of the library. They never appear on the dashboard and know nothing about
// sessions. Each one walks the same floor as the crew and works on what the map holds.
globalThis.GuildFolk=(()=>{
  const {sin,cos,PI,abs,round,max,min,floor,hypot}=Math;
  const ink='#20172e',ivory='#fff4c6',gold='#ffcd64',ice='#90ffff';
  const near=(a,b)=>hypot(a.x-b.x,a.y-b.y);

  // ── Daily rounds ───────────────────────────────────────────────────────
  // A stop: at [x, y] to stand on, act, time in seconds, look [x, y] at the work.
  const sites=(kind,test=()=>true)=>(HubWorld.anchors.sites?.[kind]||[]).filter(([x,y])=>test(x,y));
  const garden=(x,y)=>y>800&&y<960;
  // Free ground next to a thing: at its side, where the work can be seen, or in front of it.
  function beside(x,y,look,act,time,more={},wide=24){
    for(const [i,j] of [[-wide,4],[wide,4],[-wide,12],[wide,12],[0,14],[-wide-10,2],[wide+10,2],[0,24]])
      if(GuildPaths.free(x+i,y+j))return {at:[x+i,y+j],look:look||[x,y-10],act,time,...more};
    return null;
  }
  const lampAt=(x,y)=>(HubWorld.anchors.lamps||[]).filter(([a,b])=>abs(a-x)<12&&b<y&&b>y-90).sort((a,b)=>abs(a[0]-x)-abs(b[0]-x))[0];
  const lightUp=([x,y])=>{const l=lampAt(x,y);return beside(x,y,l?[l[0],l[1]]:[x,y-30],'light',4.5)};
  // A stop without work: somewhere open, to stretch and look at the day.
  const look=(x,y,w,h)=>({near:[x,y,w,h],act:'idle',time:4});
  // Something in a room to look at closely, picked when its turn comes.
  const touch=room=>({room,act:'curio',time:8});
  // Each plan is a list of errands. Their order is thrown anew every round.
  const plans={
    gardener(n){
      const beds=sites('planter',garden),shrubs=[...sites('bush',garden),...sites('bloom',garden)].filter(([x])=>x>820&&x<1320);
      const glass=sites('greenhouse',garden).pop()||sites('toadstool',garden).pop(),well=sites('well',garden)[0],hall=sites('pot',(x,y)=>y>740&&y<770&&x>660&&x<880);
      const bed=k=>{const b=beds[(n+k)%beds.length];return b&&beside(b[0],b[1],[b[0],b[1]-12],'water',6,{tool:'can'},44)};
      const lawn=HubWorld.anchors.meadows[2],bush=shrubs[n%shrubs.length];
      return [
        [well&&beside(well[0],well[1],null,'fill',4,{tool:'can'}),bed(0),bed(1)],[bed(2)],[look(990,900,260,70)],[touch(4)],[touch(4)],
        [bush&&beside(bush[0],bush[1],[bush[0],bush[1]-14],'trim',6,{},30)],
        [{at:[lawn[0]+52,lawn[1]+4],look:[lawn[0],lawn[1]+6],act:'feed',time:9}],
        hall.map(([x,y])=>beside(x,y,null,'water',4,{tool:'can'})),
        [glass&&beside(glass[0],glass[1],[glass[0],glass[1]-12],'pick',6,{load:'basket'},1),
        {at:[250,724],look:[250,690],act:'deliver',time:4,load:''}]
      ];
    },
    lighter(n){
      const posts=sites('post',(x,y)=>y>800&&y<940),hall=[...sites('lampion'),...sites('candles',(x,y)=>y>590&&y<760)],fire=sites('fire',garden)[0];
      const out=[];for(let k=0;k<5&&posts.length;k++)out.push([lightUp(posts[(n*5+k*(k&1?5:7))%posts.length])]);
      out.push([look(560,890,300,60)],[touch(4)],[touch(0),touch(0)]);
      if(fire)out.push([{at:[fire[0]+38,fire[1]+6],look:[fire[0],fire[1]-8],act:'sit',time:14}]);
      for(const p of hall.slice(0,3))out.push([lightUp(p)]);
      return out;
    },
    fisher(n){
      const fire=sites('fire',garden)[0],pier=sites('dock').sort((a,b)=>a[0]-b[0])[0];
      if(!pier)return [];
      const cast={at:[pier[0]-8,pier[1]+34],look:[pier[0]-14,pier[1]+74],act:'fish',time:24},otter=GuildFauna.shore();
      return [[cast,{at:[otter[0]-34,otter[1]],look:[otter[0]-10,otter[1]],act:'toss',time:6,load:'pail'}],
        [{...cast,time:20}],[look(430,900,220,60)],[touch(4)],[touch(4)],[fire&&{at:[fire[0]-38,fire[1]+6],look:[fire[0],fire[1]-8],act:n%2?'sit':'grill',time:15,load:n%2?'':'pail'}]];
    },
    keeper(n){
      const a=HubWorld.anchors.archive,all=a.stops||[],out=[[{at:a.desk,look:[a.desk[0],a.desk[1]+4],act:'write',time:17}],[]];
      for(let k=0;k<4&&all.length;k++){
        const [x,y,u,v]=all[(n*5+k*7)%all.length];
        out[1].push({at:GuildPaths.settle(x,y),look:[u,v],act:'shelve',time:5.5,cart:true});
      }
      out.push([{...touch(2),cart:true}]);
      out.push([n%2?{act:'lend',time:4,cart:true}:{at:GuildPaths.settle(a.cat[0]-38,a.cat[1]+56),look:[a.cat[0],a.cat[1]-6],act:'pet',time:5,cart:true}]);
      return out;
    }
  };
  const casts=[['gardener',54],['lighter',50],['fisher',47],['keeper',34]];
  const topics={gardener:'leaf',lighter:'spark',fisher:'fish',keeper:'book'};

  class Crew{
    constructor(){this.map=null;this.people=[]}
    // Everyone starts at a different point of the round, so the hub is alive at once.
    settle(t){
      this.map=HubWorld.anchors.ground;this.talked=t;
      this.people=casts.map(([kind,pace],i)=>{
        const one={kind,pace,seed:i*37+5,round:0,next:0,path:[],trail:[],load:'',dir:1};
        this.plan(one);
        // The day starts with something that already has a place.
        const first=one.tasks.findIndex(s=>s.at),task=one.tasks[first];
        if(!task)return null;
        one.next=first+1;
        [one.x,one.y]=task.at;this.begin(one,task,t-2-i);one.cart=kind==='keeper'?{x:one.x+58,y:one.y+34,held:false}:null;
        return one;
      }).filter(Boolean);
    }
    plan(one){
      const list=plans[one.kind](one.round),luck=()=>GuildPaths.roll(one);
      for(let i=list.length-1;i>0;i--){const k=floor(luck()*(i+1));[list[i],list[k]]=[list[k],list[i]]}
      one.tasks=list.flat().filter(s=>s&&(s.act==='lend'||s.near||s.at||s.room!=null)).map(s=>{
        if(s.near){const [x,y,w,h]=s.near,at=GuildPaths.settle(x+(luck()-.5)*w,y+(luck()-.5)*h);s={...s,at,look:[at[0]+(luck()<.5?-40:40),at[1]-10]}}
        return {...s,time:s.time*(.75+.65*luck())};
      });
    }
    begin(one,task,t){
      one.task=task;one.since=t;one.until=t+task.time;one.walking=false;one.load=task.load??one.load;
      if(task.look&&abs(task.look[0]-one.x)>3)one.dir=task.look[0]<one.x?-1:1;
    }
    // A reader who stays in the library may be handed a book.
    guest(actors){
      const a=actors.find(a=>!a.walking&&a.x>1150&&a.y>380&&a.y<720&&a.slot!==10);
      const spot=a&&[[-34,6],[34,6],[-30,-8],[30,-8]].map(([i,j])=>[a.x+i,a.y+j]).find(p=>GuildPaths.free(...p));
      return spot?{at:spot,look:[a.x,a.y-34],act:'lend',time:4,cart:true}:null;
    }
    // Nobody walks to a place where someone already stands.
    taken(one,[x,y],actors){
      return actors.some(a=>hypot((a.dest?.x??a.x)-x,(a.dest?.y??a.y)-y)<30)||
        this.people.some(o=>o!==one&&o.task?.at&&hypot(o.task.at[0]-x,o.task.at[1]-y)<30);
    }
    choose(one,actors,t){
      for(let tries=0;tries<12;tries++){
        if(one.next>=one.tasks.length){one.next=0;one.round++;this.plan(one)}
        let task=one.tasks[one.next++];
        if(task?.act==='lend')task=this.guest(actors);
        if(task?.room!=null){
          const thing=GuildCurios.pick(task.room,one.x,one.y,()=>GuildPaths.roll(one),[...actors,...this.people],one,task.room===2?420:620,one.thing);
          one.thing=thing;task=thing&&{...task,at:thing.at,look:thing.look,thing};
        }
        if(!task||this.taken(one,task.at,actors))continue;
        const path=GuildPaths.stroll(one,...task.at);
        if(path.lost)continue;
        one.task=task;one.path=path;one.walking=true;one.since=t;one.until=Infinity;
        if(one.cart)one.cart.held=!!task.cart||one.cart.held;
        return;
      }
      one.until=t+5;
    }
    step(scene,actors,t,dt){
      if(!HubWorld.anchors.ground)return;
      if(this.map!==HubWorld.anchors.ground)this.settle(t);
      const crowd=[...actors,...this.people,scene.waiter];
      for(const one of this.people){
        if(one.chat){
          if(t<one.chat.until)continue;
          one.until+=one.walking?0:t-one.chat.at;one.chat=null;
        }
        if(!one.path.length){
          if(t>=one.until)this.choose(one,actors,t);
          else this.effects(one,scene,t);
        }
        if(one.path.length){
          GuildPaths.walk(one,dt,one.pace,crowd);
          const g=one.gait;one.up=g.up;
          if(g.v<6)one.dir=g.look;else if(abs(g.hx)>.3)one.dir=g.hx<0?-1:1;
          if(!one.path.length)this.begin(one,one.task,t);
        }
        if(one.cart)this.pull(one);
      }
      this.meet(t);
    }
    // The cart rolls exactly where its owner walked, so it never cuts a corner.
    pull(one){
      const c=one.cart,last=one.trail[0];
      if(!c.held){one.trail=[];return}
      if(!last||hypot(last[0]-one.x,last[1]-one.y)>2)one.trail.unshift([one.x,one.y]);
      if(one.trail.length>40)one.trail.pop();
      let left=36,[x,y]=[one.x,one.y];
      for(const [u,v] of one.trail){
        const d=hypot(u-x,v-y);if(d>=left){x+=(u-x)*left/d;y+=(v-y)*left/d;left=0;break}
        left-=d;x=u;y=v;
      }
      if(left>0&&one.trail.length<8){const d=near(one,c);if(d>36){c.x+=(one.x-c.x)*(d-36)/d;c.y+=(one.y-c.y)*(d-36)/d}}
      else{c.x=x;c.y=y}
      if(one.task.act==='write'&&one.path.length<2&&one.path.length&&hypot(one.x-one.task.at[0],one.y-one.task.at[1])<46)c.held=false;
    }
    effects(one,scene,t){
      const age=t-one.since,{act,look}=one.task;
      if(act==='feed'&&age<.3)scene.forage={x:look[0],y:look[1],at:t,time:one.task.time};
      if(act==='toss'&&age<.3)scene.treat={x:one.x,at:t,time:one.task.time};
      if(act==='pet'&&age>.8&&age<1.1&&!(t-scene.cat<3))scene.cat=t;
      if(act==='light'&&age>1.4&&age<1.7)scene.kindled={x:look[0],y:look[1],at:t};
    }
    // Two of them who pass each other stop for a word, but not every time.
    meet(t){
      if(t-this.talked<24)return;
      for(const a of this.people)for(const b of this.people){
        if(a===b||a.chat||b.chat||near(a,b)>46||!a.walking&&!b.walking)continue;
        this.talked=t;
        for(const [one,other,k] of [[a,b,0],[b,a,1]]){one.chat={at:t,until:t+4.6,turn:k,topic:topics[other.kind]};one.dir=other.x<one.x?-1:1}
        return;
      }
    }
  }

  // ── Figures ────────────────────────────────────────────────────────────
  // Four tones each, dark to light: coat, trim, hat, for the guild, the cave and the lab.
  const green=['#1a403d','#25694d','#60ac58','#b4dc75'],straw=['#7a4a2a','#bd8038','#edc05c','#ffe9a0'],navy=['#1b2347','#2f3f78','#5068b0','#8fa8ea'];
  const wine=['#4a1830','#7d2743','#b24457','#e98274'],violet=['#332056','#5a358c','#8b5cc9','#d0a6ff'],teal=['#123e52','#1b6b7c','#34a9ae','#8ff0e2'];
  const brown=['#3c2430','#6b3f3c','#a56a4b','#dda36a'],sun=['#7d4320','#c77a22','#f5b732','#ffe58a'],pearl=['#54607f','#93a5c2','#d3dfee','#ffffff'],rose=['#6b2350','#a83d72','#e06a98','#ffb3c8'];
  const wear={
    gardener:[[green,straw,straw],[violet,teal,rose],[pearl,green,green]],
    lighter:[[navy,sun,brown],[brown,violet,violet],[navy,teal,pearl]],
    fisher:[[teal,sun,sun],[wine,teal,teal],[sun,navy,teal]],
    keeper:[[wine,sun,wine],[violet,sun,violet],[teal,sun,pearl]]
  };
  const face={gardener:['#c26c58','#f1a675','#ffda9d'],lighter:['#853b37','#ae593f','#db8850'],fisher:['#b85936','#e28447','#ffb874'],keeper:['#b9705c','#e8ab84','#ffdcb0']};
  const white=['#8f86a3','#cfc6d8','#f3eef2','#ffffff'];
  let K,tone,shade=null;
  // Night and rain cool the clothes as they do for the crew.
  const cooled=new Map();
  function dye(c){
    if(shade)c=GuildWeather.dye(c,shade);
    if(!tone)return c;
    const key=tone+c;let v=cooled.get(key);
    if(!v){const p=s=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16)),[a,b]=[p(c),p(tone)];v='#'+a.map((n,i)=>round(n*.86+b[i]*.14).toString(16).padStart(2,'0')).join('');cooled.set(key,v)}
    return v;
  }
  const r=(x,y,w,h,c)=>K.r(x,y,w,h,c.length===7?dye(c):c),pill=(x,y,w,h,c)=>K.pill(x,y,w,h,dye(c));
  const limb=(x,y,X,Y,c,w)=>K.limb(x,y,X,Y,dye(c),w);
  function arm(s,[x,y],D,S){
    const dx=round((s*7+x)/2),dy=round((-13+y)/2)+1;
    for(const [w,c] of [[6,ink],[4,D[1]],[2,D[2]]]){limb(6*s,-14,dx,dy,c,w);limb(dx,dy,x,y,c,w)}
    pill(x-2,y-2,5,5,ink);pill(x-1,y-1,3,3,S[1]);r(x-1,y-1,2,2,S[2]);
  }
  function skull(S,back,blink){
    pill(-10,-32,21,15,ink);pill(-8,-32,17,17,ink);r(-6,-16,13,2,ink);
    pill(-9,-30,19,12,S[0]);pill(-7,-29,15,13,S[1]);pill(-6,-25,13,9,S[2]);r(-4,-16,9,1,S[1]);
    for(const s of [-1,1]){pill(s*9-2,-24,5,6,ink);r(s*9-1,-23,3,3,S[1])}
    if(back)return;
    for(const x of [-3,5]){if(blink)r(x-1,-21,3,1,ink);else{r(x-1,-23,2,4,ink);r(x,-23,1,1,ivory)}r(x-1,-19,3,1,S[0])}
    r(1,-18,2,1,S[0]);
  }
  function spectacles(x,y){ // round rims with a glint
    for(const a of [-4,4]){r(x+a-2,y,4,1,gold);r(x+a-2,y+5,4,1,gold);r(x+a-3,y+1,1,4,gold);r(x+a+2,y+1,1,4,gold);r(x+a-2,y+1,4,4,'#d8fbff70');r(x+a-1,y+1,1,2,'#ffffff')}
    r(x-1,y+2,2,1,gold);
  }
  function headOf(k,id,H,S,back,reading,blink){
    if(k==='keeper'){
      // A bald crown, a white fringe and a long beard.
      skull(S,back,blink);pill(-9,-35,19,9,ink);pill(-7,-37,15,5,ink);r(-4,-38,9,2,ink);
      pill(-8,-34,17,8,S[1]);pill(-6,-36,13,4,S[1]);r(-3,-37,7,1,S[1]);pill(-6,-35,11,6,S[2]);r(-4,-34,4,1,ivory);r(-5,-33,2,1,ivory);
      if(back){pill(-10,-28,21,12,ink);pill(-9,-27,19,10,white[1]);for(let j=-8;j<9;j+=3)r(j,-26,2,7,white[2]);r(-7,-14,2,1,gold);r(6,-14,2,1,gold);return}
      for(const s of [-1,1]){pill(s*10-3,-30,7,12,ink);pill(s*10-2,-29,5,10,white[1]);r(s*10-1,-28,2,7,white[3])}
      for(const x of [-6,3])r(x,-25,5,2,white[3]);
      pill(-8,-19,17,8,ink);pill(-6,-14,13,8,ink);r(-3,-8,7,4,ink);
      for(let j=0;j<12;j++){const w=j<4?7:7-(j-3)*.62;r(-w,-18+j,2*w+1,1,white[j<2?3:j<8?2:1]);if(j%3===1)r(-w+2+j%4,-18+j,3,1,white[3])}
      r(-1,-17,4,1,'#9d4a50');
      if(reading){
        spectacles(1,-24);
        for(const s of [-1,1])for(const [a,b] of [[9,-22],[11,-20],[12,-17],[11,-14],[9,-12]])r(s*a,b,1,2,a===12?ivory:gold);
      }else{ // off the nose they rest on the chain
        for(const s of [-1,1])for(const [a,b] of [[8,-14],[8,-12],[7,-10],[6,-8]])r(s*a,b,1,2,b%4?gold:ivory);
        for(const a of [-3,3]){pill(a-2,-7,5,5,ink);r(a-1,-6,3,3,'#c9f7ff');r(a-1,-6,1,1,'#ffffff');r(a-2,-7,5,1,gold)}r(-1,-6,2,1,gold);
      }
      return;
    }
    skull(S,back,blink);
    if(k==='gardener'){
      const h=['#6b3328','#a5532f','#d98443'];
      for(const s of [-1,1])for(let j=0;j<4;j++){pill(s*10-3+(j&1),-25+j*4,7,6,ink);pill(s*10-2+(j&1),-24+j*4,5,4,h[1]);r(s*10-1+(j&1),-24+j*4,2,1,h[2])}
      if(back){pill(-9,-30,19,12,h[0]);r(-7,-29,14,9,h[1])}else{pill(-9,-31,19,5,h[0]);r(-7,-30,6,3,h[1]);r(2,-30,6,3,h[1]);for(const x of [-7,7])r(x,-20,2,1,'#ff8f7a')}
      for(const s of [-1,1])r(s*10-1,-11,4,2,H===straw?'#e3533b':gold);
      if(id===1){for(let j=0;j<9;j++){const w=5+j*1.25;r(-w-1,-44+j,2*w+3,2,ink);r(-w,-44+j,2*w+1,1,H[j<3?3:j<7?2:1])}for(const [a,b] of [[-7,-39],[2,-42],[8,-38],[-1,-37]])r(a,b,3,2,ivory)}
      else if(id===2){pill(-11,-38,23,9,ink);pill(-10,-37,21,7,H[1]);r(-8,-37,15,2,H[2]);pill(-14,-32,29,4,ink);r(-13,-31,27,2,H[2]);for(const s of [-1,1])for(let j=0;j<4;j++)r(s*(2+j)-1,-40-j,3,2,H[3])}
      else{pill(-9,-41,19,10,ink);pill(-8,-40,17,8,H[1]);r(-6,-40,11,3,H[2]);r(-5,-40,5,1,H[3]);r(-8,-35,17,3,'#c23c3a');pill(-17,-33,35,5,ink);pill(-16,-32,33,3,H[1]);r(-14,-32,27,1,H[3]);for(let j=-13;j<14;j+=4)r(j,-31,2,1,H[2]);if(!back){K.sparkle(7,-34,ivory,1)}}
    }
    if(k==='lighter'){
      const h=['#2a2438','#453a54'];if(back)pill(-9,-30,19,12,h[0]);
      for(const s of [-1,1]){pill(s*9-2,-29,5,10,ink);r(s*9-1,-28,3,8,h[1])}
      if(!back){r(-4,-18,3,2,h[0]);r(4,-18,3,2,h[0]);r(-2,-18,7,1,h[1])}
      if(id===2){pill(-10,-37,21,8,ink);pill(-9,-36,19,6,H[1]);r(-7,-36,13,2,H[2]);r(-12,-31,25,3,ink);r(-11,-31,23,1,ice);pill(9,-30,5,8,ink);r(10,-29,3,6,ice)}
      else{pill(-9,-46,19,16,ink);pill(-8,-45,17,14,H[1]);r(-7,-45,6,12,H[2]);r(-6,-44,2,9,H[3]);r(-8,-35,17,3,id?ice:gold);pill(-14,-33,29,4,ink);r(-13,-32,27,2,H[1]);r(-12,-32,13,1,H[2]);if(id)K.sparkle(0,-35,'#ffb3ff',2)}
    }
    if(k==='fisher'){
      const h=['#5b3a34','#96603f','#c98a52'];if(back)pill(-9,-30,19,12,h[0]);
      if(!back){pill(-6,-19,13,5,ink);r(-5,-18,11,3,h[1]);r(-5,-18,4,1,h[2]);r(0,-16,2,2,'#7b2f35');pill(-8,-17,17,5,ink);r(-7,-16,15,3,h[1]);r(-5,-16,5,1,h[2]);r(-1,-16,4,1,'#8a3a3a')}
      pill(-9,-41,19,12,ink);pill(-8,-40,17,10,H[1]);r(-7,-40,13,3,H[2]);r(-5,-40,6,1,H[3]);r(0,-40,2,10,H[1]);
      pill(-13,-33,27,5,ink);r(-12,-32,25,3,H[1]);r(-12,-32,23,1,H[3]);
      if(id===1){r(6,-46,1,6,ink);r(6,-46,5,1,ink);pill(10,-46,5,5,ink);r(11,-45,3,3,ice)}else r(5,-36,4,2,'#e3533b');
    }
  }
  function body(one,k,id,D,A,S,p,t){
    const step=p.walk?round(2*sin((one.gait?.step||0)*(k==='keeper'?.24:.2))):0,robe=k==='keeper'||k==='lighter';
    if(p.sit){for(const s of [-1,1]){pill(s*6-4,-6,9,7,ink);r(s*6-3,-5,7,4,D[0]);r(s*6-3,-1,7,1,'#bc7440')}}
    else for(const s of [-1,1]){const x=4*s-2+s*round(abs(step)*.5),y=-6+min(0,s*step);r(x,-9,5,6,ink);pill(x-1,y,7,7,ink);r(x,y+2,5,3,k==='fisher'?A[1]:'#714033');r(x,y+1,5,1,k==='fisher'?A[3]:gold)}
    const bob=(p.walk?-abs(step):round(.6*sin(t*2.4+one.seed)))+(p.bend||0)+(p.sit?3:0);
    K.local(0,bob,1,0,()=>{
      if(robe&&!p.sit)for(let j=0;j<(k==='keeper'?14:10);j++){const w=7+floor(j/4);r(-w,-15+j,2*w+1,2,ink);r(-w+1,-15+j,2*w-1,1,D[j%5===4?0:1]);r(-w+1,-15+j,3,1,D[2])}
      if(k==='keeper'&&!p.sit)r(-9,-3,19,1,gold);
      pill(-7,-17,15,13,ink);pill(-6,-16,13,11,D[1]);r(-5,-15,9,8,D[2]);
      if(p.back){
        if(k==='gardener'){for(let j=0;j<7;j++){r(-5+j,-15+j,2,1,A[2]);r(5-j,-15+j,2,1,A[2])}r(-6,-7,13,2,A[1]);r(-1,-6,3,3,A[2])}
        if(k==='lighter'){pill(-7,-18,15,5,ink);r(-6,-17,13,3,A[2]);r(0,-12,1,9,D[0])}
        if(k==='fisher'){r(-5,-14,11,9,A[1]);r(0,-14,1,9,A[0]);r(-5,-14,11,1,A[2])}
        if(k==='keeper'){r(-6,-8,13,1,gold);r(0,-13,1,10,D[0])}
      }else if(k==='gardener'){r(-5,-13,11,10,ink);r(-4,-12,9,8,A[1]);r(-4,-12,9,1,A[3]);r(-2,-9,5,3,A[0]);r(-1,-10,1,2,'#e3533b');for(const x of [-5,5])r(x,-16,1,5,A[2])}
      else if(k==='lighter'){r(0,-15,1,11,D[0]);for(const y of [-13,-10,-7])r(2,y,1,1,gold);pill(-7,-18,15,5,ink);r(-6,-17,13,3,A[2]);r(-6,-17,13,1,A[3]);r(3,-14,3,7,A[1])}
      else if(k==='fisher'){for(let j=0;j<4;j++)r(-5,-14+j*3,11,1,D[3]);r(-6,-15,3,10,A[1]);r(4,-15,3,10,A[1]);r(-5,-11,2,2,ivory);r(5,-9,1,2,'#e3533b')}
      else if(k==='keeper'){r(-1,-15,3,12,A[1]);r(-1,-15,1,12,A[3]);r(-6,-8,13,1,gold)}
      for(const s of [-1,1])arm(s,(s<0?p.left:p.right)||[s*9,-8+s*step],D,S);
      headOf(k,id,p.hat,S,p.back,p.reading,GuildPaths.dice(one.seed,floor(t*7))<.035);
      p.over?.();
    });
  }

  // ── Tools and work ─────────────────────────────────────────────────────
  // Local pixels of the figure: x grows towards the work, y = 0 at the feet.
  function can(id,x,y,tip){
    const c=[['#3a5e66','#6fa3a0','#c2e6cf'],['#4d2b74','#8f5cc2','#e0b4ff'],['#35607e','#7fc7d8','#e4ffff']][id];
    pill(x-6,y-6,12,10,ink);pill(x-5,y-5,10,8,c[1]);r(x-4,y-5,3,6,c[2]);r(x-4,y+1,8,1,c[0]);
    limb(x+4,y-1,x+11,y-6+tip,ink,4);limb(x+4,y-1,x+11,y-6+tip,c[1],2);r(x+10,y-8+tip,3,4,c[2]);r(x-3,y-8,6,1,ink);
  }
  function shears(x,y,open,id){
    const c=id===2?ice:'#cfd9e2';
    for(const s of [-1,1]){limb(x,y,x+10,y+s*open-3,ink,3);limb(x,y,x+10,y+s*open-3,c,1);r(x-4,y+s*2-1,4,2,'#c9552f')}r(x,y-1,2,2,gold);
  }
  function basket(x,y,id){
    pill(x-7,y-6,15,8,ink);pill(x-6,y-5,13,6,'#a8683a');for(let j=-5;j<6;j+=3)r(x+j,y-4,2,3,'#dda055');
    const f=[['#e3533b','#f1a520','#60ac58'],['#ce76d0','#90ffff','#ffb3c8'],['#60ac58','#b4dc75','#ff8f5a']][id];
    for(let j=0;j<5;j++){pill(x-6+j*3,y-10+(j&1)*2,4,5,f[j%3]);r(x-5+j*3,y-9+(j&1)*2,1,1,ivory)}
  }
  function pail(x,y){pill(x-5,y-7,11,9,ink);pill(x-4,y-6,9,7,'#8794a8');r(x-3,y-6,2,6,'#d2dde6');r(x-3,y-8,7,2,'#ff8655');r(x-1,y-10,2,3,'#ffd0a0');limb(x-4,y-7,x,y-12,ink,1);limb(x+4,y-7,x,y-12,ink,1)}
  function pole(id,x,y,n,t){
    const c=[['#6b3f3c','#c17445'],['#4d2b74','#b98cff'],['#54607f','#d3dfee']][id],f=[['#ff862c','#ffd267'],['#d07bff','#ffe3ff'],['#35c8e8','#e4ffff']][id];
    limb(x,y+7,x,y-n,ink,3);limb(x,y+7,x,y-n,c[1],1);r(x-2,y-n-2,5,3,c[0]);const k=round(sin(t*11));
    r(x-1,y-n-7+k,3,5-k,f[0]);r(x,y-n-5,1,3,f[1]);
  }
  function volume(x,y,c,a=0){const [p,q,s]=[['#7d2743','#b24457','#ffd0a0'],['#1b6b7c','#34a9ae','#e4ffff'],['#7d4320','#f1a520','#fff4c6'],['#5a358c','#9261e5','#ffe3ff']][c%4];
    K.local(x,y,1,a,()=>{r(-5,-7,10,13,ink);r(-4,-6,8,11,p);r(-3,-6,6,11,q);r(-2,-4,4,1,s);r(-2,2,4,1,s);r(4,-5,1,10,ivory)})}
  function emote(kind,x,y){
    pill(x-9,y-8,19,15,ink);pill(x-8,y-7,17,13,'#fff4ca');r(x-2,y+6,5,2,ink);r(x-1,y+6,3,1,'#fff4ca');
    if(kind==='leaf'){r(x-3,y-3,6,5,'#60ac58');r(x,y-5,4,4,'#8fd06a');r(x-5,y+2,3,2,'#6b3f3c')}
    if(kind==='spark'){r(x-1,y-5,3,9,'#ff862c');r(x-3,y-2,7,5,'#ffb84a');r(x,y,1,3,ivory)}
    if(kind==='fish'){r(x-4,y-3,8,5,'#34a9ae');r(x+3,y-5,3,3,'#1b6b7c');r(x+3,y+1,3,3,'#1b6b7c');r(x-3,y-2,1,1,ink)}
    if(kind==='book'){r(x-5,y-4,5,7,'#b24457');r(x+1,y-4,5,7,'#b24457');r(x-4,y-3,4,5,ivory);r(x+1,y-3,4,5,ivory)}
    if(kind==='heart'){r(x-4,y-4,4,4,'#e3533b');r(x+1,y-4,4,4,'#e3533b');r(x-3,y,7,2,'#e3533b');r(x-1,y+2,3,2,'#e3533b')}
  }
  function umbrella(k,id){
    const c=k==='gardener'?green:k==='fisher'?sun:id===2?teal:violet;
    r(8,-52,2,40,ink);r(8,-51,1,38,'#c17445');
    for(let j=0;j<10;j++){const w=round(19*Math.sqrt(1-((9-j)/10)**2));r(-w+8,-60+j,2*w+2,2,ink);r(-w+9,-60+j,2*w,1,c[j<3?3:j<7?2:1]);if(j>3)for(const a of [-10,0,10])r(9+a*(j/9),-60+j,1,1,c[0])}
  }
  // The keeper's helper: a cart in the guild, books that follow a staff in the cave,
  // a hovering tray with a gripper in the lab. x, y is its place on the floor.
  function helper(c,t,id){
    K.local(c.x,c.y,1.352,0,()=>{
      K.r(-12,-1,25,3,'#1b123470');
      if(id===0){
        for(const a of [-8,8]){pill(a-3,-6,7,7,ink);r(a-2,-5,5,5,'#a56a4b');r(a-1,-4,3,3,gold)}
        pill(-12,-26,25,22,ink);r(-11,-25,23,3,'#dda36a');r(-11,-22,23,1,'#6b3f3c');r(-11,-7,23,2,'#a56a4b');r(-11,-16,23,2,'#a56a4b');
        for(let j=0;j<7;j++){r(-10+j*3,-14+(j%3===1?1:0),2,7,['#b24457','#34a9ae','#f1a520','#9261e5'][j%4]);r(-9+j*3,-22+(j%2),2,6,['#5068b0','#e98274','#60ac58','#f5b732'][j%4])}
        for(let j=0;j<3;j++){r(-9+j*2,-29-j*3,15,3,ink);r(-8+j*2,-29-j*3,13,2,['#b24457','#34a9ae','#f1a520'][j])}
      }else if(id===1){
        K.light(0,-20,26,'#c07bff66');
        for(let j=0;j<4;j++){const q=t*.9+j*PI/2;volume(round(cos(q)*13),round(-20+sin(q)*5+sin(t*2+j)*2),j,.2*sin(t+j))}
        K.sparkle(0,-34+sin(t*3)*2,'#ffe3ff',2);
      }else{
        const u=round(sin(t*2.6)*1.5);K.light(0,-4,20,'#54e6fc66');for(const a of [-7,6])r(a,-6+u,3,5-u,'#8ff0e2');
        pill(-13,-14+u,27,8,ink);pill(-12,-13+u,25,6,'#93a5c2');r(-11,-13+u,23,2,'#ffffff');r(-9,-9+u,19,1,ice);
        for(let j=0;j<4;j++){r(-10+j*5,-23+(j&1)+u,4,10,ink);r(-9+j*5,-22+(j&1)+u,3,8,['#34a9ae','#f5b732','#8fa8ea','#e98274'][j])}
        limb(12,-13+u,16,-24+u,ink,3);limb(12,-13+u,16,-24+u,'#d3dfee',1);limb(16,-24+u,9,-29+u,ink,3);limb(16,-24+u,9,-29+u,'#d3dfee',1);r(6,-31+u,3,2,ice);r(6,-28+u,3,2,ice);
      }
    });
  }

  function figure(one,t,id,scene){
    const {kind:k,task,walking,chat}=one,act=walking||chat?'':task.act,age=t-one.since,clock=t,S=face[k],[D,A,H]=wear[k][id];
    const [u,v]=task.look||[one.x,one.y],z=1.352,lx=(u-one.x)/z*one.dir,ly=(v-one.y)/z; // the work in local pixels
    const beat=GuildPaths.pulse(t,one.seed),halted=walking&&one.gait?.v<6;t=beat.t;
    const p={walk:walking&&!chat&&!halted,hat:H,reading:false};
    const away=['shelve','light','water','trim','pick','deliver','fill'].includes(act)&&v<one.y-12&&abs(u-one.x)<18;
    p.back=away&&!beat.idle||walking&&!chat&&!halted&&one.up;
    const wet=scene?.sky?.look(clock)==='rain'&&['ground','water'].includes(HubWorld.anchors.cover(one.x,one.y));
    let after=null;
    if(chat){const mine=(floor((clock-chat.at)/1.55)&1)===chat.turn;p.right=mine?[12,-19+round(sin(t*7)*3)]:[9,-8]}
    if(act==='water'){const w=max(0,min(1,age,task.time-age));p.right=[12,round(-13+w)];p.over=()=>can(id,13,-11,round(4*w));
      after=()=>{for(let j=0;j<9;j++){const q=(t*1.7+j*.11)%1,x=25+(max(28,min(46,lx))-25)*q,y=-14-7*sin(q*PI)+q*8;if(w>.8)r(x,y,2,3,j%3?'#8fe6ff':'#e4ffff')}}}
    if(act==='fill'){p.bend=2;p.right=[12,-9+round(sin(t*3)*3)];p.left=[-6,-10];p.over=()=>can(id,13,-6+round(sin(t*3)*3),0)}
    if(act==='trim'){const o=2+abs(round(sin(t*6)*4));p.right=[10,-16];p.left=[4,-14];p.over=()=>shears(11,-17,o,id);
      after=()=>{for(let j=0;j<7;j++){const q=(t*.6+j*.143)%1;r(12+j*4+sin(t*3+j)*3,-28+q*27,3,2,['#60ac58','#b4dc75',id?'#ffb3c8':'#f1a520'][j%3])}}}
    if(act==='pick'){p.bend=2+round(sin(t*2.4)*2);p.right=[12,-10+round(sin(t*2.4)*4)]}
    if(act==='deliver'){p.right=[13,-15];p.left=[-8,-13];after=()=>{if(age>.8)basket(lx>8?16:0,-26,id)}}
    if(act==='feed'){const q=(t*.8)%1;p.right=[round(8+6*sin(q*PI)),round(-12-8*sin(q*PI))];p.left=[-7,-10];
      p.over=()=>{pill(-12,-13,10,8,ink);pill(-11,-12,8,6,'#a8683a');r(-10,-12,6,2,'#ffe58a')};
      after=()=>{for(let j=0;j<6;j++){const f=(q+j*.05)%1;if(f>.35)r(12+(lx-14)*(f-.35)*1.4+j*2,-18-20*sin((f-.35)*4.4)+(f-.35)*28,2,2,'#ffe58a')}}}
    if(act==='light'){const n=max(12,min(66,-ly-12));p.right=[8,-22];p.over=()=>pole(id,9,-22,age<1.4?n*age/1.4:n,t)}
    if(act==='sit'||act==='grill'){p.sit=true;p.right=[12,-9+round(sin(t*2))];p.left=[8,-7];
      if(act==='grill')p.over=()=>{limb(12,-9,27,-14,ink,2);limb(12,-9,27,-14,'#c17445',1);r(22,-19,9,5,ink);r(23,-18,6,3,'#ff8655');r(29,-19,2,5,'#ffd0a0')};
      else p.over=()=>{pill(11,-13,7,7,ink);pill(12,-12,5,5,ivory);r(13,-12,3,1,'#8e3934');for(let j=0;j<3;j++)r(14+sin(t*2+j)*2,-17-j*3,1,2,'#fff4ca90')}}
    if(act==='fish'){
      const n=task.time,bite=age>n-4.5,pullUp=age>n-2.6,q=pullUp?min(1,(age-n+2.6)/1.1):0,b=sin(t*2.1)*1.2+(bite&&!pullUp?3*abs(sin(t*9)):0);
      p.right=[11,round(-13-7*q)];p.left=[5,round(-11-5*q)];
      const tx=round(22-6*q),ty=round(-34-12*q),fx=lx+(8-lx)*q,fy=ly+b+(-24-ly)*q;
      p.over=()=>{limb(9,-11-7*q,tx,ty,ink,3);limb(9,-11-7*q,tx,ty,'#c17445',1)};
      after=()=>{
        const m=14;for(let j=0;j<=m;j++){const f=j/m;r(tx+(fx-tx)*f,ty+(fy-ty)*f+6*sin(f*PI)*(1-q),1,1,'#fff4ca')}
        if(q){r(fx-3,fy,6,9,ink);r(fx-2,fy+1,4,7,'#ff8655');r(fx-1,fy+2,1,4,'#ffd0a0');r(fx-3+round(sin(t*20)),fy+8,6,3,'#ff8655');if(q<1)for(let j=0;j<4;j++)r(lx+j*5-8,ly-9*sin(q*PI)+j%2*2,2,2,'#bdf6ff')}
        else{r(fx-1,fy-3,3,2,'#e3533b');r(fx-1,fy-1,3,2,ivory);const w=6+round(t*4%6);r(fx-w,fy+2,4,1,'#9cdff9');r(fx+w-3,fy+2,4,1,'#9cdff9')}
      }}
    if(act==='toss'){const q=(age-.9)/.9;p.right=q<0?[4,-22]:[13,-14];p.left=[-9,-8];
      after=()=>{const f=max(0,min(1,q));if(f<1&&age>.3){const x=8+(lx-8)*f,y=-24-22*sin(f*PI)+f*20;r(x-4,y-2,8,5,ink);r(x-3,y-1,6,3,'#8fb8d8');r(x+3,y-2,2,5,'#5b86ad')}}}
    if(act==='write'){
      const turn=t%7;p.reading=true;p.bend=2+(turn>5.4?-1:round(sin(t*5)*.6));p.right=turn>5.4?[10,-15]:[round(8+sin(t*7)*2),-9];p.left=[-9,-9];
      p.over=()=>{const x=round(8+sin(t*7)*2);if(turn<5.4){limb(x,-10,x+6,-20,ivory,2);r(x+5,-22,3,4,'#ffffff')}else volume(9,-19,floor(t/7))}}
    if(act==='shelve'){const q=(t*.55)%1;p.reading=true;p.right=[round(7+3*q),round(-10-13*sin(q*PI))];p.left=[-9,-12];
      after=()=>{const x=9+(max(-4,min(4,lx))-9)*q,y=-20+(ly+10)*q-9*sin(q*PI);volume(round(x),round(y),floor(t*.55),q*1.5);if(q>.86)K.sparkle(max(-4,min(4,lx)),ly+8,id===2?ice:gold,3)}}
    if(act==='idle'){const q=(clock+one.seed)%5.2;if(q<1.5)p.right=p.left=null,p.right=[10,-27+round(sin(clock*9))];else if(q>3.4){p.right=[13,-24];p.left=[-13,-24];p.bend=-1}}
    if(act==='curio'){
      const left=one.until-clock;Object.assign(p,GuildCurios.pose(task.thing,age,left,t,lx,ly));p.back=!!p.back;
      after=()=>GuildCurios.draw(K,task.thing,age,left,clock,lx,ly,['guild','cave','lab'][id]);
    }
    if(act==='pet'){p.right=[13,-20+round(sin(t*5)*2)];after=()=>{const q=(t*.7)%1;emote('heart',4,-54-round(q*3))}}
    if(act==='lend'){const q=max(0,min(1,(age-.8)/1.2));p.right=[13,-16];p.reading=age<.8;after=()=>volume(round(13+(lx-16)*q),round(-20-8*sin(q*PI)),one.round,0)}
    if(k==='keeper'){p.bend=(p.bend||0)+1;if(id===1&&!act)p.over=()=>{limb(12,-1,12,-31,ink,3);limb(12,-1,12,-31,'#b98cff',1);K.light(12,-35,16,'#d07bff88');r(10,-38,5,6,ink);r(11,-37,3,4,'#ffe3ff')}}
    if(k==='lighter'&&!act&&!wet)p.over=()=>pole(id,-11,-8,26,t);
    if(walking&&!chat&&one.load==='basket')p.over=()=>basket(11,-9,id);
    if(walking&&!chat&&one.load==='pail')p.over=()=>pail(12,-5);
    if(walking&&!chat&&task.tool&&!one.load)p.over=()=>can(id,12,-5,0);
    K.local(one.x,one.y,z,0,()=>{
      K.circle(0,1,15,4,'#210f2d80');
      const g=one.gait,lean=p.walk?.045*abs(g.hx)*min(1,g.v/50)+.02*sin(g.step*.1):0,facing=beat.idle&&age>1&&['idle','write','trim'].includes(act)?beat.look:one.dir;
      K.flip(facing,()=>K.tilt(lean,()=>body(one,k,id,D,A,S,p,t)));
      K.flip(one.dir,()=>after?.());
      if(wet&&!['light','fish','sit','grill'].includes(act))K.flip(one.dir,()=>umbrella(k,id));
      if(chat&&(floor((clock-chat.at)/1.55)&1)===chat.turn)emote(chat.topic,one.dir*8,-58+round(sin(t*4)));
    });
  }
  // Layers for the common back-to-front order: [ground line, draw].
  function layers(kit,scene,t,region,view){
    const crew=scene?.folk,id=region==='lab'?2:region==='cave'?1:0,out=[];
    if(!crew)return out;
    const mood=scene.sky?.look(t),use=(x,y,fn)=>()=>{
      const out=['ground','water'].includes(HubWorld.anchors.cover?.(x,y));
      K=kit;shade=out?GuildWeather.tint(scene.sky,t,x,y,.3):null;tone=out||kit.hush?.()?'':mood==='night'?'#7560dd':mood==='rain'?'#468ada':'';
      const hidden=GuildPaths.behind(kit.g(),x,y,26,96);fn();if(hidden)kit.g().restore();
    };
    for(const one of crew.people){
      if(view.covers(one))out.push([one.y,use(one.x,one.y,()=>figure(one,t,id,scene))]);
      if(one.cart&&view.covers(one.cart))out.push([one.cart.y,use(one.cart.x,one.cart.y,()=>helper(one.cart,t,id))]);
    }
    const k=scene.kindled;
    if(k&&t-k.at<3.2&&view.covers(k))out.push([k.y+90,()=>{
      const q=(t-k.at)/3.2;kit.light(k.x,k.y,30+40*sin(q*PI),['#ffb347','#d07bff','#54e6fc'][id]+'70');
      for(let j=0;j<6;j++)kit.r(k.x+cos(j*1.05+q)*(5+16*q),k.y+sin(j*1.05+q)*(4+12*q),2,2,j%2?gold:ivory);
    }]);
    return out;
  }
  return {Crew,layers,casts};
})();
