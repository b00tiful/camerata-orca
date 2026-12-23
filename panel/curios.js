// Things in the rooms that can be touched. The map lists every painted object, so each theme
// offers its own: somebody lifts a flask to the light, tries a sword, turns the globe, writes on
// a board or pets the cat. Agents and the people of the hub share the same gestures.
// Units are costume texels: x to the right, y = 0 at the feet.
globalThis.GuildCurios=(()=>{
  const {sin,cos,PI,abs,round,max,min,floor,hypot}=Math;
  const ink='#20172e',ivory='#fff4c6',gold='#ffcd64',ice='#90ffff';
  const kinds={
    flask:['shelf','larder','tank','crucible'],blade:['rack'],polish:['armor','statue','anvil','drone'],
    book:['bookrow','tallcase','tome','piles','scrolls'],globe:['globe','orrery','moonphase'],glass:['hourglass','clock'],
    draw:['board','easel','menu'],scan:['console','rackmount','holo','battery','rover','dish','arm','tower','solar'],
    plant:['pot','bloom','planter','greenhouse'],rune:['altar','crystal','skull','toadstool'],chest:['chest','hoard'],
    coin:['well','birdbath','pool','trough'],bird:['birdhouse'],gaze:['telescope'],warm:['hearth','fire','forge']
  };
  const actOf=new Map(Object.entries(kinds).flatMap(([act,list])=>list.map(k=>[k,act])));
  let map=null,rooms=null;
  // Things of a room with a free place to stand: in front of the thing, or else at its side.
  function around(){
    const {ground,sites={},archive}=HubWorld.anchors;
    if(map===ground&&rooms)return rooms;
    map=ground;rooms=[[],[],[],[],[]];
    const homes=[...HubWorld.spots,[1280,579],[296,716],[1258,722]];
    // A column or a tall case in front would hide the scene.
    const seen=(x,y)=>{
      const d=HubWorld.anchors.depth;let hidden=0;if(!d)return true;
      for(let j=8;j<72;j+=8)for(let i=-12;i<=12;i+=6)hidden+=d.foot[floor((y-j)/2)*d.w+floor((x+i)/2)]>y+2;
      return hidden<(x>1141?14:3); // the maze is narrow, other rooms are not
    };
    const stand=(x,y,tries)=>{
      for(const [i,j] of tries){
        const at=[x+i,y+j];
        if(GuildPaths.free(...at)&&seen(...at)&&homes.every(([u,v])=>hypot(u-at[0],(v-at[1])*.55)>30))return at;
      }
    };
    // Shelves are faced. Whatever a figure would hide is touched from the side.
    const front=[[0,14],[-9,16],[9,16],[-26,6],[26,6],[0,24],[-34,2],[34,2]];
    const wide={orrery:52,moonphase:0,board:40,easel:32,menu:28,telescope:24,fire:38,well:38,trough:36,pool:46,birdbath:28,planter:36,greenhouse:0,altar:32,statue:30,hoard:32,chest:28};
    // The eyepiece of a telescope is at its low end.
    const aside=(kind,v)=>{const d=(wide[kind]??27)*(kind==='telescope'&&v===2?-1:1);return [[-d,5],[d,5],[-d,-2],[d,-2],[-d-8,9],[d+8,9],[-d+5,13],[d-5,13]]};
    const facing=new Set(['flask','blade','book','scan','glass','bird']);
    for(const kind in sites){
      const usual=actOf.get(kind);if(!usual)continue;
      for(const [x,y,v] of sites[kind]){
        // Variant 1 of these two holds embers or lava, not water.
        const act=v===1&&(kind==='pool'||kind==='trough')?'warm':usual;
        const zone=HubWorld.zone(x,y),at=stand(x,y,facing.has(act)||kind==='hearth'||kind==='forge'||wide[kind]===0?front:[...aside(kind,v),...front]);
        if(!at||y<292&&(x<490||x>1046)||y>960)continue;
        const tall={flask:44,blade:34,book:34,draw:36,scan:32,gaze:28,bird:52,polish:30,globe:24}[act]||16;
        rooms[zone].push({act,kind,at,look:[x,y-tall],seed:round(x*7+y)});
      }
    }
    const [cx,cy]=archive.cat,cat=GuildPaths.settle(cx-38,cy+56);
    rooms[2].push({act:'pet',kind:'cat',at:cat,look:[cx,cy-6],seed:3});
    const [mx,my]=HubWorld.anchors.meadows[2],lawn=GuildPaths.settle(mx-54,my+2);
    rooms[4].push({act:'pet',kind:'herd',at:lawn,look:[mx-22,my+4],seed:5});
    return rooms;
  }
  // A thing for somebody at [x, y]: near, by chance, and not where another one stands or goes.
  function pick(zone,x,y,luck,crowd,self,reach=360,last,own){
    const list=around()[zone].filter(c=>c!==last&&hypot(c.at[0]-x,c.at[1]-y)<reach&&hypot(c.at[0]-x,c.at[1]-y)>18&&
      !(crowd||[]).some(o=>o!==self&&hypot((o.dest?.x??o.task?.at?.[0]??o.x)-c.at[0],(o.dest?.y??o.task?.at?.[1]??o.y)-c.at[1])<34));
    if(!list.length)return null;
    // Every kind of thing has the same chance, however many shelves there are.
    const acts=[...new Set(list.map(c=>c.act))],act=acts.includes(own)?own:acts[floor(luck(1)*acts.length)],same=list.filter(c=>c.act===act);
    return same[floor(luck(2)*same.length)];
  }

  // ── Gestures ───────────────────────────────────────────────────────────
  // age: seconds since arrival, left: seconds until leaving, w: time with its own rhythm.
  const steady=new Set(['warm','watch','draw','polish','rune','globe','gaze','coin','chest','bird','plant','pet','board']);
  function pose(c,age,left,w,dx,dy){
    const s=dx<-7?-1:1,over=dy<-14,reaching=age<1||left<1,arm=(x,y)=>s<0&&abs(dx)>7?{left:[-x,y]}:{right:[x,y]};
    if(c.act==='board'){
      const study=(age%8)>5.4;
      return study?{back:false,gaze:-1,right:[4,-17],left:[-8,-9],bend:round(sin(w*1.6))}:{back:true,left:[-13+round(2*sin(w*3.1)),-23+round(4*sin(w*2.3))],right:[8,-9]};
    }
    if(c.act==='watch')return (age%7)>4?{back:true,left:[-13,-20],right:[8,-9]}:{gaze:-1,right:[4,-17],left:[-8,-9],bend:round(sin(w*1.2))};
    if(c.act==='warm')return {back:over&&abs(dx)<14,gaze:s,...arm(11,-14+round(1.5*sin(w*1.7)))};
    if(!steady.has(c.act)&&reaching||c.act==='draw'||c.act==='polish'){
      const rub=reaching&&c.act!=='draw'&&c.act!=='polish'?0:3;
      return {back:over,gaze:over?0:s,...arm(11+round(rub*cos(w*3.3)),(over?-24:-15)+round(rub*sin(w*4.1)))};
    }
    switch(c.act){
      case 'flask':return {left:[-4,-13],right:[10,-19+round(2*sin(w*2.6))],gaze:1};
      case 'blade':{const cut=age>3.2&&age<4.1;return {left:[cut?6:-2,-14],right:[11,cut?-14:-18],bend:cut?1:0,gaze:1}}
      case 'book':return {left:[-9,-11],right:[10,-12+round(sin(w*2))],bend:2};
      case 'glass':return {left:[-6,-10],right:[11,-14+round(sin(w*1.4))],gaze:1};
      case 'scan':return {left:[4,-14+round(2*sin(w*5))],right:[12,-17+round(2*cos(w*4.3))],gaze:1};
      case 'gaze':return {back:true,...arm(12,-22),bend:round(sin(w*1.3))};
      case 'globe':case 'rune':return {back:over&&abs(dx)<8,gaze:s,...arm(13,-18+round(3*sin(w*2.7)))};
      case 'coin':return {gaze:s,...arm(12,age%4<.5?-24:-13),bend:age%4<.5?-1:1};
      case 'bird':return {gaze:s,...arm(15,-23)};
      case 'chest':return {back:over&&abs(dx)<8,gaze:s,bend:3,...arm(11,-8)};
      case 'plant':return {gaze:s,bend:1+round(1.4+1.4*sin(w*1.1)),...arm(12,-13)};
      case 'pet':return {back:over&&abs(dx)<8,gaze:s,bend:over?0:3,...arm(13,over?-23:-7+round(2*sin(w*6)))};
    }
    return {};
  }
  function draw(K,c,age,left,t,dx,dy,region){
    const {r,pill,line,circle,light,sparkle,local,book}=K,id=region==='lab'?2:region==='cave'?1:0;
    const s=dx<-7?-1:1,held=age>=1&&left>=1,q=min(1,(age-1)*2.5,(left-1)*2.5),hue=['#e3533b','#60ac58','#9261e5','#18a5b3','#f1a520','#ce76d0'][c.seed%6];
    const far=max(-34,min(34,dx));
    switch(c.act){
      case 'flask':{
        if(!held)return;
        local(11,-27,1,.32*sin(t*2.3),()=>{
          r(-2,-9,5,6,ink);r(-1,-8,3,5,'#cfe9ef');r(-2,-10,5,2,'#a56a4b');pill(-6,-4,13,12,ink);pill(-5,-3,11,10,'#cfe9ef');
          const h=5+round(sin(t*2.3));pill(-4,7-h,9,h,hue);r(-4,-2,2,4,'#ffffff');
        });
        for(let j=0;j<4;j++){const u=(t*.7+j*.25)%1;r(10+3*sin(t*3+j*2),-34-20*u,2,2,u>.7?ivory:hue)}
        if(age>3&&age<4){const u=age-3;for(let j=0;j<7;j++)circle(11+cos(j*.9)*(3+13*u),-42-10*u+sin(j*.9)*(2+8*u),3-2*u,3-2*u,hue+'b0');sparkle(11,-46,gold,4)}
        return;
      }
      case 'blade':{
        if(!held)return;
        const cut=age>3.2&&age<4.1,u=cut?(age-3.2)/.9:0,a=cut?-.9+2.5*u*u:.12+.07*sin(t*1.7);
        const steel=[['#8ba0b4','#dce9f2'],['#8a5cc9','#e6c8ff'],['#35a7c8','#e4ffff']][id];
        if(cut)for(let j=0;j<7;j++){const b=a-j*.14;r(11+sin(b)*24,-17-cos(b)*24,3,3,j%2?steel[1]+'90':'#ffffff70')}
        local(11,-17,1,a,()=>{
          r(-1,0,3,7,ink);r(0,1,1,5,'#c17445');pill(-5,-3,11,4,ink);r(-4,-2,9,2,gold);
          r(-3,-26,7,24,ink);r(-1,-28,3,3,ink);r(-2,-25,5,23,steel[0]);r(-2,-25,2,23,steel[1]);r(0,-27,1,3,steel[1]);
          const g=-4-(t*13)%22;if(!cut){r(-2,g,5,2,'#ffffff');if(g<-20)sparkle(0,-26,ivory,4)}
        });
        return;
      }
      case 'book':
        if(!held)return;
        book(0,-13,t,.8,hue);
        for(let j=0;j<3;j++){const u=(t*.5+j/3)%1;r(-8+j*8+3*sin(t+j),-28-18*u,2,2,u>.6?gold:ivory)}
        return;
      case 'glass':{
        if(!held)return;
        const n=floor(age/2.6),u=min(1,(age%2.6)*1.8),sand=(age%2.6)/2.6;
        local(12,-24,.9,PI*(n+u*u*(3-2*u)),()=>{
          pill(-6,-10,13,4,ink);pill(-6,7,13,4,ink);r(-5,-9,11,2,gold);r(-5,8,11,2,gold);
          for(let j=0;j<7;j++){const w=5-j*.7;r(-w,-6+j,2*w+1,1,'#d7f3f7');r(-w,6-j,2*w+1,1,'#d7f3f7')}
          const h=round(5*(1-sand));for(let j=0;j<h;j++)r(-1-j*.6,1-1-j,3+j*1.2,1,'#f1a520');for(let j=0;j<5-h;j++)r(-4+j*.6,6-j,9-j*1.2,1,'#f1a520');
        });
        return;
      }
      case 'scan':
        if(!held)return;
        light(24,-27,24,'#38e6ff70');
        local(24,-29,q,0,()=>{
          pill(-12,-11,25,21,'#0c3f57e0');r(-11,-10,23,1,ice);r(-11,8,23,1,ice);
          for(let j=0;j<5;j++){const h=3+round(7*abs(sin(t*1.4+j*1.1+c.seed)));r(-9+j*4,6-h,3,h,j%3?ice:gold)}
          r(-10,-8+((t*7)%15),21,1,'#ffffffa0');
        });
        line(13,-18,17,-21,'#8ff0e2a0',1);
        return;
      case 'draw':{
        // The line grows under the hand, point by point.
        const n=min(6,age*.9),px=[],w={board:14,easel:9,menu:7}[c.kind]||12;
        for(let j=0;j<7;j++)px.push([dx-w+j*w/3,dy+(c.kind==='board'?1:.7)*(((c.seed*(j+3)*7)%15)-7)]);
        for(let j=0;j<n;j++){const u=min(1,n-j);line(px[j][0],px[j][1],px[j][0]+(px[j+1][0]-px[j][0])*u,px[j][1]+(px[j+1][1]-px[j][1])*u,id===2?ice:id?'#ffc1ff':ivory,1.4);sparkle(px[j][0],px[j][1],gold,2)}
        for(let j=0;j<3;j++){const u=(t*1.3+j/3)%1;r(8+j*3,-24+u*14,1,1,ivory)}
        return;
      }
      case 'polish':
        for(let j=0;j<4;j++)if(sin(t*3+j*1.9)>.2)sparkle(dx+cos(j*2.1+c.seed)*9,dy+sin(j*1.7+c.seed)*11,j%2?ivory:gold,3);
        return;
      case 'globe':{
        const u=min(1,age)*min(1,left);
        light(dx,dy+3,20,'#7fd8ff60');
        for(let j=0;j<3;j++){const a=t*3.4+j*2.1;r(dx+cos(a)*15*u,dy+3+sin(a)*5*u,2,2,j?ice:gold);r(dx+cos(a-.3)*15*u,dy+3+sin(a-.3)*5*u,1,1,ivory)}
        return;
      }
      case 'warm':
        for(let j=0;j<4;j++){const u=(t*.5+j*.25)%1;r(far+cos(j*2.3)*8+3*sin(t*2+j),dy+8-30*u,1,2,j%2?gold:'#ff9a4d')}
        return;
      case 'rune':{
        const c1=id===1?'#e39bff':'#9ff4ff';light(dx,dy,26+6*sin(t*2.2),c1+'80');
        for(let j=0;j<6;j++){const a=t*1.4+j*PI/3,d=12+3*sin(t*2+j);r(dx+cos(a)*d,dy+sin(a)*d*.6,2,2,j%2?c1:ivory)}
        return;
      }
      case 'chest':
        light(dx,dy+6,19,'#ffc95080');
        for(let j=0;j<5;j++){const u=(t*.8+j*.2)%1;r(dx+cos(j*2.4)*9,dy+4-26*u*(1-u)*2-4*u,3,3,j%2?gold:hue);r(dx+cos(j*2.4)*9,dy+4-26*u*(1-u)*2-4*u,1,1,ivory)}
        return;
      case 'coin':{
        const u=age%4,p=(u-.5)/.9;
        if(p>0&&p<1){const x=12*s+(far-12*s)*p,y=-22+(dy+22)*p-20*sin(p*PI);r(x-1,y-1,4,4,ink);r(x,y,2,2,floor(t*12)%2?gold:ivory)}
        else if(p>=1&&p<2.4){const f=p-1;circle(far,dy+2,4+13*f,1.5+4*f,null,'#bdf6ff',1);for(let j=0;j<4;j++)r(far+cos(j*1.6)*8*f,dy-14*f*(1.4-f)*1.6,2,2,'#bdf6ff');sparkle(far,dy-24*f,gold,3)}
        return;
      }
      case 'bird':{
        // Comes to the hand, hops, sings two notes and leaves.
        const go=min(1,max(0,(age-.6)/1.3)),off=left<1.3?1-left/1.3:0,e=go*go*(3-2*go),x=(1-e)*far+e*16*s+off*40*s,y=(1-e)*dy+e*-30-off*46,fly=go<1||off>0;
        const hop=fly?0:abs(round(2*sin(t*7)))*(floor(t)%2);
        r(x-4,y-3-hop,8,6,ink);r(x-3,y-2-hop,6,4,'#5479ed');r(x-2,y-hop,4,2,'#ffb874');r(x+(s>0?-6:4),y-3-hop,3,2,ink);r(x-1,y-2-hop,1,1,ivory);
        if(fly){const f=round(4*sin(t*22));r(x-1,y-4-f,3,4,'#90b5ff')}
        else for(let j=0;j<2;j++){const u=(t*.6+j*.5)%1;r(x+4+5*sin(t*2+j),y-9-14*u,2,3,j?gold:ice);r(x+5+5*sin(t*2+j),y-11-14*u,1,3,j?gold:ice)}
        return;
      }
      case 'plant':
        for(let j=0;j<5;j++){const u=(t*.35+j*.2)%1;r(far+cos(j*2.2)*9+4*sin(t*1.4+j),dy-4-24*u,2,2,j%3?hue:ivory)}
        if(age>2)local(far+13*sin(t*1.2),dy-18+5*sin(t*2.1),1,0,()=>{const f=abs(sin(t*11))*4;r(-1-f,-2,f+1,4,'#ff9ec6');r(1,-2,f+1,4,'#ff9ec6');r(0,-2,1,5,ink)});
        return;
      case 'pet':
        for(let j=0;j<3;j++){const u=(t*.45+j/3)%1,x=far*.7+6*sin(t*1.7+j*2),y=min(dy,-12)-6-20*u;if(age>.6){r(x-3,y-2,3,3,'#ff87a7');r(x+1,y-2,3,3,'#ff87a7');r(x-2,y+1,5,2,'#ff87a7');r(x,y+3,1,1,'#ff87a7')}}
    }
  }

  // ── The big board ──────────────────────────────────────────────────────
  // Real things only: who gave work to whom, every status, and the time spent in it.
  const lines=[['#b8323f','#3a2b35','#f7e2b4'],['#c79bff','#efe2ff','#221a4d'],['#38c7e6','#dffbff','#0d3348']];
  const tint={working:'#35c98d',waiting:'#ffb02e',blocked:'#ff6a4a',done:'#7f9cff',unknown:'#a79bb0'};
  function board(K,t,scene,region,hairs){
    const {wall:[x,y,w,h]}=HubWorld.anchors.command,{r,line,light,sparkle,pill}=K,id=region==='lab'?2:region==='cave'?1:0,[cord,text,paper]=lines[id];
    const team=scene.team||[],crew=team.filter(a=>!a.pinned).slice(0,18),lead=team.find(a=>a.role==='lead'),aide=team.find(a=>a.role==='aide');
    const state=scene.board||{page:0,at:-99},busy=t-state.at<14,q=busy?min(1,(t-state.at)/8):1,page=state.page%3;
    if(busy||scene.hot?.key==='board')light(x+w/2,y+h/2,64,scene.hot?.key==='board'?'#ffe08a80':'#ffe9b050');
    r(x,y,w,h,paper);
    const head=(a,u,v,big)=>{
      const p=hairs[a.look.color];r(u-3,v-3,big?8:6,big?7:5,ink);r(u-2,v-2,big?6:4,big?5:3,p[2]);r(u-2,v-2,big?6:4,1,p[3]);
      r(u-2,v+(big?2:1),big?6:4,big?2:1,'#ffd9a0');r(u-3,v+(big?5:3),big?8:6,1,tint[a.state]||tint.unknown);
    };
    const shown=n=>q*(crew.length+1)>n;
    if(page===0){
      // Strings from the two leaders to those they gave work to.
      const L=[x+w*.36,y+7],A=[x+w*.64,y+7],cols=6;
      crew.forEach((a,i)=>{
        if(!shown(i))return;
        const n=min(cols,crew.length-floor(i/cols)*cols),u=x+w/2+(i%cols-(n-1)/2)*11.5,v=y+20+floor(i/cols)*9.5,from=a.parentId&&a.parentId===aide?.id?A:lead?L:aide?A:null;
        if(from){
          line(from[0],from[1]+3,u,v-2,a.parentId===aide?.id?(id===0?'#2a8f9a':'#8ff0e2'):cord,1);
          if(a.state==='working'){const f=(t*.45+i*.23)%1;r(from[0]+(u-from[0])*f,from[1]+3+(v-5-from[1])*f,2,2,text)}
        }
      });
      crew.forEach((a,i)=>{if(shown(i)){const n=min(cols,crew.length-floor(i/cols)*cols);head(a,round(x+w/2+(i%cols-(n-1)/2)*11.5),round(y+20+floor(i/cols)*9.5))}});
      if(lead)head(lead,round(L[0]),L[1],true);if(aide)head(aide,round(A[0]),A[1],true);
    }else if(page===1){
      // Time in the present status, the longest first.
      const now=Date.now(),rows=team.map(a=>({a,m:max(0,now-(a.since||a.stateStartedAt||now))/60000})).sort((p,o)=>o.m-p.m).slice(0,8),top=Math.log2(2+(rows[0]?.m||1));
      rows.forEach(({a,m},i)=>{
        const v=y+4+i*4.9,u=max(2,(w-20)*Math.log2(1+m)/top*min(1,q*2.2-i*.14));if(q*2.2<i*.14)return;
        r(x+4,v,4,3,hairs[a.look.color][2]);r(x+11,v,w-17,3,text+'22');r(x+11,v,u,3,tint[a.state]||tint.unknown);r(x+11,v,u,1,'#ffffff60');
      });
    }else{
      // The team as a constellation: everyone has a star, those who wait for you pulse.
      const star=a=>[x+6+(Hall.hash(a.id+'x')%997)/997*(w-12),y+6+(Hall.hash(a.id+'y')%991)/991*(h-12)],all=[...crew].sort((a,b)=>star(a)[0]-star(b)[0]);
      all.forEach((a,i)=>{if(i&&shown(i)){const [u,v]=star(all[i-1]),[m,n]=star(a);line(u,v,m,n,cord,1)}});
      all.forEach((a,i)=>{if(!shown(i))return;const [u,v]=star(a),call=a.state==='waiting'||a.state==='blocked';sparkle(u,v,tint[a.state],call?3+round(1.5*sin(t*4)):2);r(u,v,1,1,id===0?ink:'#ffffff')});
    }
    if(id===0)for(const [u,v] of [[2,2],[w-4,2],[2,h-4],[w-4,h-4]]){r(x+u,y+v,2,2,'#b24457')}
    if(id===2)r(x,y+((t*9)%h),w,1,'#ffffff35');
    if(busy&&q<1){const u=x+w-4-10*abs(sin(t*2)),v=y+h*.45+8*sin(t*3.1);sparkle(u,v,ivory,3)}
  }
  return {around,pick,pose,draw,board,tint,acts:Object.keys(kinds)};
})();
