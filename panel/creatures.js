// Small pixel puppets. Each animal has a silhouette, pivot and animation.
// The path of the leader doubles as a short history that younger animals follow.
globalThis.GuildFauna=(()=>{
  const {sin,cos,PI,abs,round,max,min,floor}=Math;
  const ink='#271936',cream='#fff5ce',pink='#fa997b',sky='#97f5f9',sun='#ffca54';
  let g,shade=null,heaven=null,now=0;
  // Fur and feathers take the light of the hour, like the ground under them.
  function pixel(x,y,w,h,c){g.fillStyle=shade?GuildWeather.dye(c,shade):c;g.fillRect(round(x),round(y),round(w),round(h))}
  function block(x,y,w,h,c,edge=ink){
    pixel(x+1,y,w-2,h,edge);pixel(x,y+1,w,h-2,edge);
    pixel(x+1,y+1,w-2,h-2,c);
  }
  function tail(x,y,u,d,c,tip,n=6){
    for(let j=n;j>=0;j--){
      const k=j/n;
      const b=y+k*u-2*sin(PI*k);
      block(x-j-2,b-2,d,d,j>=n-1?tip:c);
    }
  }
  const land={
    stag:['#ba6043','#ffbe6d'],fawn:['#d27f48','#ffd595'],fox:['#d44326','#ff8a30'],
    hare:['#b9a5a2',cream],squirrel:['#9b402a','#f48b38'],badger:['#484060','#a0a0b0'],
    raccoon:['#594151','#9a7980'],hedgehog:['#834850','#ffb883'],boar:['#623750','#a7674a'],
    panda:['#9d3027','#fb7538'],bear:['#713433','#c3753e'],wolf:['#4b6082','#8babba'],
    snail:['#914174','#fa8d94'],frog:['#3b934a','#a4e565'],slime:['#34849d','#5df0cc'],
    mushroom:['#b25f6d','#ff6052'],golem:['#625580','#a0a1c9'],gecko:['#3a9d95','#bfff64'],
    tortoise:['#1c776a','#87be3a'],otter:['#813d33','#bf8147'],crab:['#ba333e','#f86442'],
    ram:['#a78a89',cream],axolotl:['#e06992','#ffbdc7'],snowsprite:['#6797c8','#c2fcff'],
    beetle:['#523694','#8574df'],robot:['#306887','#78e6e8'],mole:['#493851','#765469']
  };
  function animal(k,t,move,nod=false){
    const [a,b]=land[k],step=sin(t*13)*move,head=nod?2:0;
    if(k==='snail'){
      block(-8,-3,16,4,b);block(-7,-11,11,10,a);block(-5,-9,7,6,sun);pixel(-3,-7,3,2,a);
      for(let s of [4,8]){pixel(s,-7,1,5,b);pixel(s,-8,2,2,ink)}
    }else if(k==='slime'||k==='snowsprite'){
      const h=10+round(sin(t*5)*2);
      block(-8,-h,16,h,a);block(-5,-h-2,11,h,b,a);
      pixel(-4,-h,4,2,cream);pixel(0,-6,2,2,ink);pixel(5,-6,2,2,ink);
      if(k==='snowsprite')for(let i=-1;i<=1;i++)pixel(3*i-1,-h-6+2*abs(i),3,5,sky);
    }else if(k==='frog'||k==='crab'){
      for(const s of [-1,1]){
        const y=k==='crab'?-8+round(sin(t*5+s)*2):-4;
        block(s*9-3,y,6,5,a);pixel(s*8,-4,2,4,b);
        if(k==='crab')pixel(s*9-1,y-1,2,3,ink);
      }
      block(-8,-8,16,8,a);pixel(-5,-4,11,3,b);
      for(const x of [-6,2]){block(x,-10,5,5,b);pixel(x+2,-9,2,2,ink)}
      pixel(-1,-4,4,1,ink);
    }else if(k==='mushroom'||k==='golem'||k==='robot'){
      const w=k==='golem'?15:11;
      block(-5,-9,11,8,k==='mushroom'?cream:a);
      for(const d of [-1,1])block(d*3-2,-3+step*d,5,4,a);
      if(k==='mushroom'){
        block(-9,-14,18,7,a);block(-6,-17,12,6,b,b);pixel(-4,-16,4,2,cream);pixel(3,-13,3,2,cream);
        for(const x of [0,3])pixel(x,-6,1,2,ink);
      }else{
        block(-w/2,-16,w,10,b);pixel(-w/2+2,-13,w-4,5,ink);
        for(const d of [-1,1]){pixel(d*3,-12,2,2,sky);block(d*7-2,-8+step*d,4,6,b)}
        if(k==='robot'){pixel(0,-20,1,5,a);pixel(-1,-21,3,3,sun)}
        else{block(-5,-20,6,6,a);pixel(1,-18,4,3,b)}
      }
    }else{
      if(k==='fawn')g.scale(.78,.84);
      if(k==='bear'||k==='boar')g.scale(1.07,1.14);
      const low=['tortoise','hedgehog','mole','axolotl','gecko','beetle'].includes(k);
      const tall=k==='stag'||k==='fawn',legs=tall?7:low?2:4;
      const y=-legs-6;
      for(let i=0;i<4;i++){
        const stride=i===1||i===2?1:-1;
        const x=(i<2?-6:2)+i%2*3+round(stride*step),dy=min(0,round(stride*move*cos(t*13)*2));
        block(x-1,y+3,4,legs+4+dy,i%2?b:a);
        pixel(x,dy-1,3,2,ink);pixel(x,dy-1,2,1,i%2?cream:b);
      }
      switch(k){
        case 'panda': case 'raccoon':case 'fox':case 'wolf':case 'squirrel':
          tail(-7,y+1,(k==='squirrel'?-10:-3)+sin(t*4)*2,6,b,cream,7);
          if(k==='panda'||k==='raccoon')for(let j=1;j<4;j++)pixel(-8-2*j,y-2,1,4,a);
          break;
        case 'gecko':case 'axolotl':case 'otter':tail(-6,y+3,2+sin(t*5)*2,4,b,a,8);break;
        case 'hare':case 'stag':case 'fawn':block(-10,y+2,6,5,cream);break;
      }
      if(k==='hedgehog')for(let i=0;i<5;i++)pixel(-9+i*3,y-6+i%2,2,7,ink);
      if(k==='bear')block(-9,y-3,14,10,a);
      if(k==='wolf')for(let j=0;j<5;j++)pixel(j-1,y-3+abs(j-3),3,6,b);
      if(k==='panda')tail(-8,y+3,-6,6,b,cream,6);
      if(k==='boar')for(let j=0;j<4;j++)pixel(-6+2*j,y-2-j%2,2,4,a);
      block(-8,y,16,8,a);pixel(-6,y+1,12,4,b);pixel(-4,y+6,8,1,cream);pixel(-5,y+1,6,1,cream);pixel(-6,y+4,11,2,a);pixel(-5,y+5,5,1,b);
      if(tall)for(let i=0;i<3;i++)pixel(-5+i*3,y+1+i%2,2,1,cream);
      if(['beetle','tortoise','hedgehog'].includes(k)){
        block(-8,y-3,14,9,a);pixel(-5,y-2,7,2,b);pixel(-3,y-1,2,5,b);
        if(k==='beetle'){pixel(6,y-5,2,6,a);pixel(10,y-6,1,6,a)}
      }
      const m=y+(low?2:tall?-8:-4)+head;
      if(tall){
        block(3,m+1,6,10,a);pixel(6,m+4,2,7,b);
        if(k==='stag')for(let j=0;j<2;j++){
          pixel(4+j*5,m-8,2,9,sun);pixel(1+j*5,m-6,5,2,sun);pixel(1+j*5,m-9,1,5,cream);
        }
      }
      if(!low)for(const j of [1,8]){
        const h=k==='hare'?10:['fox','wolf'].includes(k)?6:4;
        if(k==='ram')block(j-1,m-2,6,6,sun);
        else{block(j,m-h+2,4,h+1,a);pixel(j+1,m-h+3,2,h-2,pink)}
      }
      block(2,m,10,8,b);pixel(7,m+5,6,3,cream);pixel(4,m+1,4,1,cream);pixel(3,m+5,3,2,a);
      if(k==='badger'||k==='raccoon'||k==='panda')pixel(3,m+2,8,3,a);
      if(k==='badger')pixel(5,m,2,6,cream);
      if(k==='boar'){block(9,m+3,6,5,pink);pixel(9,m+3,1,4,cream)}
      if(k==='axolotl')for(let j=0;j<3;j++)pixel(j-1,m-2+j*3,5,2,'#f04887');
      if(k==='ram'){block(0,m-3,8,7,sun);pixel(2,m,4,2,a);pixel(2,m-1,2,2,cream)}
      if(k==='gecko'){block(5,m-3,6,6,sun);pixel(8,m-1,1,3,ink)}
      if(k==='wolf'||k==='fox'){pixel(10,m+3,5,3,b);pixel(14,m+3,2,2,ink)}
      if(k==='fox')for(let j=0;j<4;j++)pixel(3+j,m-6+j,1,j+2,b);
      if(k==='raccoon'){pixel(0,m+2,4,3,ink);pixel(10,m+2,3,3,ink)}
      pixel(8,m+2,2,2,ink);pixel(12,m+4,2,2,k==='mole'?pink:ink);
    }
  }
  const wings={
    finch:'#e78139',bluejay:'#3296d0',kingfisher:'#2fbca3',raven:'#564780',swallow:'#596784',
    bat:'#a76bca',drake:'#46c18f',phoenix:'#ff6c32',wyvern:'#8987fa',kestrel:'#b76b46',
    butterfly:'#ffa14b',moth:'#98f9ee',bee:'#ffc542',dragonfly:'#6cb1e3',sprite:'#fac6ff',firefly:'#edff81',drone:'#52f4ff'
  };
  function flier(k,t){
    if(k==='raven')g.scale(1.15,1.32);
    if(k==='finch')g.scale(.85,.88);
    const b=wings[k],u=sin(t*(['wyvern','kestrel','drake','phoenix'].includes(k)?7:19));
    if(['butterfly','moth','bee','dragonfly','sprite','firefly'].includes(k)){
      const n=k==='dragonfly'?9:k==='bee'?5:4;
      block(-n,-2,n+3,4,b);pixel(1,-1,2,1,ink);
      if(k==='bee'){pixel(-3,-1,1,2,ink);pixel(-1,-1,1,2,ink)}
      if(k==='firefly'){pixel(-4,-1,3,2,cream);return}
      for(const d of [-1,1]){
        const h=2+round(abs(u)*(k==='dragonfly'?7:4)),y=d>0?1:-h;
        block(-4,y,5,h+1,k==='bee'?sky:b);pixel(-3,y+1,2,1,cream);
        if(k==='butterfly'||k==='moth')block(-6,y,4,4,pink);
      }
      if(k==='sprite'){block(-3,-4,6,6,cream);pixel(0,-2,2,1,ink)}
      if(k==='moth'){pixel(-3,-4,2,2,cream);pixel(-1,1,2,3,sky)}
      if(k==='butterfly'){pixel(1,-4,1,3,sun);pixel(2,-5,1,2,cream);pixel(-1,3,1,2,pink)}
      return;
    }
    if(k==='drone'){
      block(-6,-4,12,8,b);pixel(-4,-2,8,4,ink);pixel(1,-1,2,2,sky);
      for(let d of [-1,1]){pixel(7*d,-5,2,6,b);pixel(7*d-4,-5,9,1,cream)}
      return;
    }
    const dragon=['wyvern','drake','phoenix'].includes(k);
    if(dragon)tail(-4,0,3*sin(t*5),4,b,sun,11);
    else{pixel(-11,-2,8,3,ink);pixel(-10,-2,6,1,b)}
    block(-6,-3,13,7,b);pixel(-3,1,8,2,cream);
    if(k==='bat'||dragon)for(let j=0;j<2;j++)pixel(2+5*j,-9,2,5,k==='bat'?b:sun);
    block(1,-6,8,7,b);pixel(6,-4,2,2,ink);pixel(8,-2,dragon?5:3,2,k==='bat'?cream:dragon?b:sun);
    if(k==='kingfisher'){pixel(7,-2,9,2,ink);pixel(9,-2,6,1,sun);pixel(1,-6,5,2,sky)}
    if(k==='bluejay')for(let j=0;j<5;j++)pixel(j-1,-9+j,j+1,3,b);
    if(k==='swallow')for(let j=0;j<7;j++)for(const d of [-1,1])pixel(-9-j,d*round(j*.55)-1,2,2,b);
    if(k==='raven'){pixel(7,-3,6,3,ink);pixel(5,-4,1,1,cream);pixel(1,-7,4,2,b)}
    if(k==='bat'||k==='wyvern'){
      for(let j=0;j<9;j++)pixel(3-j,-4+round(u*1.2*j),4,4+j%3,k==='bat'?'#683f91':'#6576cb');
    }
    if(k==='drake'){block(6,-2,8,6,b);pixel(11,0,1,1,ink);pixel(1,4,2,3,sun)}
    if(k==='phoenix')for(let i=0;i<3;i++)pixel(2+i*2,-11+i,2,6,sun);
    if(k==='kestrel'){pixel(9,-2,2,4,sun);pixel(7,-5,2,1,cream)}
    const wing=dragon||k==='bat'?10:k==='kestrel'?11:7;
    for(let j=0;j<wing;j++){
      const y=round(u*(1+j)-2),w=j>wing-3?4:6;
      pixel(-j-3,y,w+1,4,ink);pixel(-j-2,y+1,w-1,2,j%3===2&&k!=='bat'?cream:b);
    }
    if(k==='phoenix')for(let j=0;j<5;j++)pixel(-14-j*2,sin(t*7+j)*3,2,2,j%2?sun:pink);
  }
  const water={duck:cream,duckling:sun,swan:'#fffafa',koi:'#ff8655',perch:'#67cbab',ray:'#9875ca',
    seahorse:'#ffc454',eel:'#88f1ff',puffer:'#ffdd8c',whale:'#57b0e3',salamander:'#fe8b98',carp:'#e5adc7'};
  // calm: 0 swimming, 1 at rest. A resting duck dabbles, a swan bends its neck to preen.
  function swimmer(k,t,calm=0){
    if(k==='duckling')g.scale(.76,.76);
    const c=water[k],f=sin(t*7),busy=calm>.8&&sin(t*1.15)>.1;
    if(busy&&(k==='duck'||k==='duckling')){
      const u=round(sin(t*9));
      block(-5,-13,10,13,c);block(-3,-17,6,6,c);pixel(-2,-10,5,6,k==='duckling'?pink:'#d4ac97');
      pixel(-7+u,-3,3,2,'#ff932c');pixel(4-u,-3,3,2,'#ff932c');
    }else if(busy&&k==='swan'){
      block(-9,-7,16,9,c);for(let j=0;j<5;j++)pixel(-11+j*2,-9+j,3,6,cream);
      block(2,-13,6,8,c);const n=round(sin(t*5));block(-4,-12+n,8,6,c);pixel(-2,-10+n,2,2,ink);pixel(-7,-9+n,4,2,'#ff932c');
    }else if(k==='duck'||k==='duckling'||k==='swan'){
      const swan=k==='swan',h=swan?19:10;
      if(swan)block(2,-16,5,15,c);
      block(-9,-6,16,8,c);block(1,-h,8,8,c);pixel(6,2-h,2,2,ink);
      pixel(8,5-h,4,2,'#ff932c');pixel(-6,-4,6,3,k==='duckling'?pink:'#d4ac97');
      if(swan)for(let j=0;j<5;j++)pixel(-11+j*2,-9+j,3,6,cream);
    }else if(k==='seahorse'){
      block(-3,-15,8,8,c);pixel(3,-12,5,2,sun);pixel(2,-13,2,2,ink);
      block(-3,-9,6,7,c);block(-5,-5,6,5,sun);pixel(-7,-8+f,5,3,pink);
    }else if(k==='ray'){
      for(let j=-9;j<10;j++)pixel(-5+abs(j)*.5,-1+j*(.62+.25*f),12-abs(j),2,c);
      tail(-4,0,3*f,3,c,sky,8);pixel(2,-3,2,1,ink);pixel(2,1,2,1,ink);
    }else{
      const h=k==='puffer'?12:k==='whale'?10:7;
      if(k==='eel')tail(-4,-3,f*4,4,c,sky,13);
      else{pixel(-11,-4+f,5,6,c);pixel(-11,-2+f,2,2,ink)}
      block(-7,-h+2,16,h,c);pixel(5,-h+4,2,2,ink);pixel(-3,0,9,1,cream);
      if(k==='carp'||k==='koi')for(const j of [-4,1])pixel(j,-4,2,4,k==='koi'?cream:'#b36691');
      if(k==='carp')for(let j=0;j<5;j++)pixel(7+j,round(j*.55),1,1,sun);
      if(k==='perch')for(let j=0;j<5;j++)pixel(-4+2*j,-7+round(j*.5),1,3,sky);
      if(k==='koi'){pixel(-13,-5+f,6,2,pink);pixel(-13,1+f,5,2,pink)}
      if(k==='salamander')for(const d of [-1,1])pixel(d*4,0,3,3,pink);
      if(k==='puffer')for(let j=-4;j<=4;j+=4)pixel(j,-12,1,4,c);
      if(k==='salamander')for(let j=0;j<3;j++)pixel(-j,-7+j*3,4,1,cream);
      if(k==='whale'&&t%7<1.4){
        const p=t%7/1.4;for(let i=-2;i<=2;i++)pixel(i*p*5,-8-40*p*(1-p),1,2,sky);
      }
    }
    if(calm>.5){const w=11+round(t*3%5);pixel(-w,2,5,1,'#9cdff9');pixel(w-5,2,5,1,'#9cdff9');pixel(-4,4,9,1,'#6eabc8');return}
    pixel(-13,2,9,1,'#9cdff9');pixel(5,1,6,1,'#ade8da');pixel(-17,4,5,1,'#6eabc8');
  }
  // These carry a light of their own.
  const glows={firefly:1,phoenix:.8,sprite:.8,slime:.45,snowsprite:.45,robot:.35,drone:.35,moth:.3};
  function puppet(v,k,x,y,facing,z,t,speed=1,hop=0,nod=false,calm=0){
    if(!v.covers({x,y}))return;
    shade=heaven?GuildWeather.tint(heaven,now,x,y,glows[k]||0):null;
    g.save();g.translate(round(x),round(y));g.scale(z*facing,z);
    if(land[k]){
      pixel(-9,0,18,2,'#200d3591');pixel(-6,2,12,1,'#270f3e70');
      g.translate(0,-round(hop));animal(k,t,speed,nod);
    }else if(wings[k])flier(k,t);
    else swimmer(k,t,calm);
    g.restore();shade=null;
  }
  // Free grazing: a few steps to another spot along a bent line, then a rest of its own
  // length. A pure function of time, so nothing jumps when the map comes back into view.
  function roam(t,seed,w,h,pace=26){
    const B=5.4,T=t/B+seed*.373,n=floor(T),u=T-n,dice=GuildPaths.dice;
    const spot=k=>{const a=dice(seed,k,1)*PI*2,r=Math.sqrt(dice(seed,k,2));return [cos(a)*r*w,sin(a)*r*h]};
    const [x,y]=spot(n),[X,Y]=spot(n+1),d=Math.hypot(X-x,Y-y),go=min(.9,.08+d/pace/B),late=(1-go)*dice(seed,n,3);
    const q=max(0,min(1,(u-late)/go)),e=q*q*(3-2*q),bend=(dice(seed,n,4)-.5)*min(14,d*.5)*sin(q*PI);
    return {x:x+(X-x)*e,y:y+(Y-y)*e+bend*h/(w+h)*1.4,dir:X<x?-1:1,moving:q>0&&q<1};
  }
  // Families emerge from opposite edges of the trees, slow down to feed and
  // turn around. Pairs stop on a shared clock, with a lag for their young.
  const herds=[
    [['stag','fawn'],['ram','ram'],['boar','boar'],['fox','fox'],['bear','bear']],
    [['wolf','wolf'],['golem','slime'],['mushroom','mushroom'],['badger','mole'],['snowsprite','snowsprite']],
    [['panda','panda'],['robot','robot'],['axolotl','gecko'],['tortoise','snail'],['beetle','beetle']]
  ];
  const games=[
    [['fox','hare'],['squirrel','hedgehog'],['raccoon','badger'],['hare','hare'],['panda','squirrel']],
    [['slime','slime'],['beetle','mushroom'],['mole','hedgehog'],['wolf','fox'],['ram','boar']],
    [['robot','gecko'],['tortoise','frog'],['gecko','beetle'],['otter','crab'],['axolotl','snail']]
  ];
  // Only one of the two clearings has visitors at a time, unless somebody leaves berries.
  function clearing(v,t,index,region,night,rain,feed){
    const east=index===1,x=east?1196:340,y=200;
    if(!v.covers({x,y}))return;
    const pool=(east?games:herds)[region];
    const visit=floor((t+6)/28),phase=(t+6)%28,period=28;
    const pair=pool[(visit>>1)%pool.length];
    const food=feed>=0&&feed<7,empty=visit%2!==index;
    if(empty&&!food)return;
    const side=east?-1:1;
    const blend=food?min(1,feed/1.3,(7-feed)/1.6):0;
    if(food){
      for(let j=0;j<8;j++)pixel(x+sin(j*17)*13,y+4+cos(j)*4,3,2,j%2?sun:pink);
    }
    for(let j=0;j<2;j++){
      const u=phase-j*.86;
      if(!food&&(u<0||u>period-1))continue;
      const m=u/(period-1);
      const forage=!east&&m>.3&&m<.66;
      // The east clearing is for a game of tag, the west one for grazing.
      const own=east?roam(t-j*.7,visit+40,58,15,62):roam(t,visit*2+j,17,8),wide=forage?sin((m-.3)/.36*PI):0;
      const path=east?own.x:m<.3?-82+270*m:m<.66?-1+own.x*wide:240*(m-.66);
      const dx=(path-j*16)*(1-blend)+blend*(j?18:-18);
      const dy=(east?own.y+j*5:j*16-9+own.y*wide)*(1-blend)+j*6*blend;
      const dir=blend>.55?(j?-1:1):east||forage&&wide>.3?own.dir*(east?side:1):1;
      const pause=east?!own.moving:forage&&!own.moving||blend>.9;
      const gait=pause?0:1;
      const hop=gait*abs(sin(u*6.5))*(pair[j]==='hare'||pair[j]==='slime'?7:east?3:1.4);
      const fade=empty?blend:max(blend,min(1,u,(period-1)-u));
      g.save();g.globalAlpha=fade;
      puppet(v,pair[j],x+side*dx,y+dy,dir*side,j?1.18:1.72,t+j,gait,hop,pause&&sin(t*4-j)>.15);
      g.restore();
    }
    // The insect hovers, then one animal jumps after it.
    const k=night?'firefly':rain?'dragonfly':east?'butterfly':'bee';
    puppet(v,k,x+sin(t*.76)*58,y-29+sin(t*2.3)*9,cos(t*.76)>0?1:-1,1.25,t);
  }
  const flybys=[
    ['bluejay','swallow','finch','phoenix','kestrel','kingfisher'],
    ['bat','wyvern','raven','sprite','moth','firefly'],
    ['drake','drone','dragonfly','bee','butterfly','moth']
  ];
  function flock(v,t,region,night){
    for(let j=0;j<3;j++){
      const u=t+11*j+7,pass=floor(u/26),x=(u%26)/26*1700-82;
      if((pass+j)%3===2||j===1&&pass%2)continue; // an empty sky between visits
      const k=night&&j===0?'bat':flybys[region][(pass+j*2)%6];
      const dir=j===1?-1:1;
      const yy=j===0?64:j===1?872:249;
      if(j!==1&&x>451&&x<1085)continue;
      for(let n=0;n<(['phoenix','wyvern','drake','drone','kestrel'].includes(k)?1:2);n++){
        const a=u-.39*n;
        const px=(dir<0?1536-x:x)-dir*n*26+17*sin(u*.83+pass*2+n),py=yy+13*sin(u*.41+pass*1.7)+sin(a*1.04)*11+(n===1?10:-5);
        puppet(v,k,px,py,dir,n?1:1.36,t+n*.3);
      }
    }
  }
  // One family tours the river. It comes out from under the middle bridge, rounds the
  // piers and boats on open water, rests at a few places and returns below the bridge.
  // The way is found on the lagoon map, so every theme has its own clear course.
  const calls=[[768,1047],[704,1041],[640,1027,7],[578,1018],[546,1006,6],[518,1016],[494,1042],[372,1040],[354,1052,4],[374,1064],[480,1064],[606,1057,3],[704,1041],[768,1047,3],
    [872,1040],[930,1028],[985,1036,4],[1000,1012],[1012,994,6],[1034,998],[1046,1018],[1036,1042],[1000,1054,3],[880,1048],[768,1047]];
  const pace=17,ramp=1.6,away=9;
  let water0=null,course=null;
  function voyage(){
    const m=HubWorld.anchors.lagoon;if(!m||m===water0)return course;
    water0=m;const pts=[],marks=[];
    calls.forEach(([x,y],i)=>{
      const line=i&&abs(x-768)>40&&abs(calls[i-1][0]-768)>40?GuildPaths.route(calls[i-1][0],calls[i-1][1],x,y,m):[[x,y]];
      for(const [a,b] of line){
        const [u,w]=pts[pts.length-1]||[a,b],n=max(1,round(Math.hypot(a-u,b-w)/4));
        for(let q=pts.length?1:n;q<=n;q++)pts.push([u+(a-u)*q/n,w+(b-w)*q/n]);
      }
      marks.push(pts.length-1);
    });
    // Round the corners as far as the open water allows.
    for(let r=0;r<40;r++)for(let i=1;i<pts.length-1;i++){
      const x=(pts[i-1][0]+pts[i][0]+pts[i+1][0])/3,y=(pts[i-1][1]+pts[i][1]+pts[i+1][1])/3;
      if(abs(x-768)<70||GuildPaths.free(x,y,m))pts[i]=[x,y];
    }
    const far=[0];for(let i=1;i<pts.length;i++)far.push(far[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
    const legs=[];let from=0,at=0;
    calls.forEach(([,,rest=0],i)=>{
      if(!i||!rest&&i<calls.length-1)return;
      const to=far[marks[i]],n=to-from,time=n/pace+ramp;legs.push([at,from,n,time,rest]);at+=time+rest;from=to;
    });
    return course={pts,far,legs,total:at};
  }
  const along=({pts,far},d)=>{
    d=max(0,min(far[far.length-1],d));let a=0,b=far.length-1;while(b-a>1){const k=a+b>>1;if(far[k]<=d)a=k;else b=k}
    const q=(d-far[a])/(far[b]-far[a]||1);return [pts[a][0]+(pts[b][0]-pts[a][0])*q,pts[a][1]+(pts[b][1]-pts[a][1])*q];
  };
  // Distance covered and calm at a moment of the tour.
  function progress(c,t){
    const leg=c.legs.filter(l=>l[0]<=t).pop()||c.legs[0],[at,from,n,time,rest]=leg,u=t-at;
    if(u>=time)return [from+n,rest?min(1,u-time,at+time+rest-t):0];
    return [from+(u<ramp?pace*u*u/(2*ramp):u>time-ramp?n-pace*(time-u)**2/(2*ramp):pace*(u-ramp/2)),0];
  }
  const families=[['swan','swan'],['duck','duckling','duckling'],['whale']];
  function family(t,region){
    const c=voyage();if(!c)return [];
    const n=c.total+away,u=t+14,tour=floor(u/n),[d,calm]=progress(c,min(c.total,u%n));
    const who=families[(tour+region)%3],gap=who[0]==='swan'?34:25;
    return who.map((k,i)=>{
      const s=d-i*gap*(1+.1*sin(t*.19+i*2.1)),[x,y]=along(c,s),[a]=along(c,s-7),[b]=along(c,s+7);
      const turn=abs(b-a)>1.5?b-a:along(c,s+34)[0]-along(c,s-1)[0];
      return {k,x,y:y+sin(t*2+i)*.8+1.6*sin(t*.37+i*2.6),facing:turn<0?-1:1,calm:s<=0?0:calm,z:i&&k==='duckling'?1.25:1.65,hidden:abs(x-768)<80};
    });
  }
  function river(v,t,region,rain,night,scene){
    if(!v.covers({x:v.x,y:1013}))return;
    const level=(x,r)=>{
      const [lo,hi]=HubWorld.anchors.riverAt?.(x)||[977,1067];
      return lo+(hi-lo)*r;
    };
    // Fish are under water, so piers and boats hide them.
    g.save();
    if(HubWorld.anchors.openWater){g.beginPath();HubWorld.anchors.openWater(g);g.clip('evenodd')}
    const school=['koi','perch','ray','seahorse','eel','puffer','salamander','carp'];
    for(let j=0;j<3;j++){
      const turn=t+j*11,k=school[(floor(turn/22)+region*3+j)%school.length],left=turn%22;
      g.globalAlpha=min(1,left/1.4,(22-left)/1.4);
      for(let i=0;i<(['koi','perch','carp'].includes(k)?3:j<2?1:0);i++){
        const p=(t-i*.42+j*3.2)*.36;
        const x=[992,596,1196][j]+[52,72,46][j]*sin(p);
        const y=level(x,[.52,.56,.62][j])+sin(p*7)*3+(i%2)*7;
        puppet(v,k,x,y,cos(p)>0?1:-1,i?1:1.3,t+i*.34);
      }
    }
    g.restore();
    // Birds are on the surface. Only the bridge that they come from stands over them.
    for(const b of family(t,region).sort((a,b)=>a.y-b.y)){
      if(b.hidden){g.save();g.beginPath();g.rect(500,900,225,260);g.rect(811,900,225,260);g.clip()}
      puppet(v,b.k,b.x,b.y,b.facing,b.z,t,1,0,false,b.calm);
      if(b.hidden)g.restore();
    }
    const k=night?'snowsprite':rain?'frog':['hedgehog','slime','robot'][region];
    for(let j=0;j<2;j++){
      // Seeds from the gardener call both to one place, where they peck side by side.
      const p=roam(t-j*1.3,71,32,10,24),near=roam(t,83,8,4,12),f=scene?.forage,age=f?t-f.at-.6-j*.5:-1;
      const q=age>0&&age<f.time?min(1,age/1.4,(f.time-age)/1.4):0,ease=q*q*(3-2*q);
      const x=688+p.x+(j?near.x-p.dir*17:0),y=905+p.y+(j?near.y+5:0),still=!p.moving,goal=f?f.x+(j?13:-13):x;
      puppet(v,k,x+(goal-x)*ease,y+((f?f.y+j*3:y)-y)*ease,q>.7?(j?-1:1):p.dir,j?1.03:1.35,t-j,q>.9||still&&!q?0:1,(q>.9||still&&!q?0:1)*max(0,sin(t*6-j))*(j?6:4),(q>.9||still)&&sin(t*(q>.9?5:2.3)+j*2)>.2);
      if(q>.2&&!j)for(let i=0;i<7;i++)pixel(f.x+sin(i*17)*12,f.y+3+cos(i*5)*4,2,2,i%2?sun:cream);
    }
    // The otter waits for its share while the fisher stands on the bank.
    const p=t*.69,w=scene?.treat,age=w?t-w.at:99,q=w&&age<w.time?min(1,age/.8,(w.time-age)/1.2):0,own=roam(t,19,16,2,15),here=shore[0]+own.x;
    puppet(v,rain?'crab':'otter',here+(shore[0]-8-here)*q,shore[1],q>.4?-1:own.dir,1.4,t,q>.9||!own.moving&&!q?0:1,q>.9&&age>1.6&&age<2.3?6*sin((age-1.6)*4.5):0,q>.9&&age>2.4&&sin(t*7)>0);
    if(night||rain)puppet(v,night?'moth':'dragonfly',687+sin(p*2)*38,877+cos(p*4)*8,cos(p*2)>0?1:-1,1,t);
  }
  const shore=[372,948]; // open bank between the pier and the hay
  function draw(ctx,v,t,theme,scene){
    g=ctx;heaven=scene?.sky;now=t;
    const region=theme==='cave'?1:theme==='lab'?2:0;
    const mood=scene?.sky?.look(t),night=mood==='night',rain=mood==='rain';
    if(v.covers({x:v.x,y:200})){
      clearing(v,t,0,region,night,rain,t-scene?.feed);
      clearing(v,t,1,region,night,rain,t-scene?.play);
    }
    flock(v,t,region,night);river(v,t,region,rain,night,scene);
    const guest=scene?.guest;
    if(guest){
      const {k,x,y,at}=guest,age=t-at;
      if(age>14){scene.guest=null;return}
      const u=age*.95;
      const free=land[k]&&roam(age+3,floor(at)%997,groups[2].includes(k)?16:36,groups[2].includes(k)?2:9,34);
      const dx=free?free.x:sin(u)*(wings[k]?67:46),dy=free?free.y:wings[k]?sin(t*3)*9:cos(u*2)*4;
      const z=land[k]?1.95:2.1;
      const facing=free?free.dir:cos(u)>0?1:-1;
      const xx=x+dx,yy=y+dy;
      if(!v.covers({x:xx,y:yy}))return;
      g.save();g.globalAlpha=min(1,14-age);
      for(let i=0;i<6;i++){
        const a=i*PI/3+u*2,px=xx+cos(a)*27,py=yy+sin(a)*9+(wings[k]?20:0);
        pixel(px-2,py,5,1,sun);pixel(px,py-2,1,5,cream);
      }
      // A swimmer invited to the river passes under piers and boats like the others.
      if(water[k]&&HubWorld.anchors.openWater){g.beginPath();HubWorld.anchors.openWater(g);g.clip('evenodd')}
      puppet(v,k,xx,yy,facing,z,t,free&&!free.moving?0:1,free&&!free.moving?0:3*abs(sin(t*6)),free&&!free.moving&&sin(t*3)>0);
      g.restore();
    }

  }
  const names={
    stag:['Олень','Stag'],fawn:['Оленёнок','Fawn'],fox:['Лиса','Fox'],hare:['Заяц','Hare'],
    squirrel:['Белка','Squirrel'],badger:['Барсук','Badger'],raccoon:['Енот','Raccoon'],hedgehog:['Ёж','Hedgehog'],
    boar:['Кабан','Boar'],panda:['Малая панда','Red panda'],bear:['Медведь','Bear'],wolf:['Волк','Wolf'],
    snail:['Улитка','Snail'],frog:['Лягушка','Frog'],slime:['Слизень','Slime'],mushroom:['Грибёнок','Mushling'],
    golem:['Голем','Golem'],gecko:['Геккон','Gecko'],tortoise:['Черепаха','Tortoise'],otter:['Выдра','Otter'],
    crab:['Краб','Crab'],ram:['Баран','Ram'],axolotl:['Аксолотль','Axolotl'],snowsprite:['Дух снега','Snow spirit'],
    beetle:['Жук','Beetle'],robot:['Робот','Robot'],mole:['Крот','Mole'],
    finch:['Зяблик','Finch'],bluejay:['Сойка','Blue jay'],kingfisher:['Зимородок','Kingfisher'],raven:['Ворон','Raven'],
    swallow:['Ласточка','Swallow'],bat:['Летучая мышь','Bat'],drake:['Дракончик','Drake'],phoenix:['Феникс','Phoenix'],
    wyvern:['Виверна','Wyvern'],kestrel:['Пустельга','Kestrel'],butterfly:['Бабочка','Butterfly'],moth:['Мотылёк','Moth'],
    bee:['Пчела','Bee'],dragonfly:['Стрекоза','Dragonfly'],sprite:['Фея','Sprite'],firefly:['Светлячок','Firefly'],drone:['Дрон','Drone'],
    duck:['Утка','Duck'],duckling:['Утёнок','Duckling'],swan:['Лебедь','Swan'],koi:['Кои','Koi'],
    perch:['Окунь','Perch'],ray:['Скат','Ray'],seahorse:['Морской конёк','Seahorse'],eel:['Угорь','Eel'],
    puffer:['Иглобрюх','Pufferfish'],whale:['Китёнок','Whale calf'],salamander:['Саламандра','Salamander'],carp:['Карп','Carp']
  };
  const groups=[
    'stag fawn fox hare squirrel raccoon bear panda badger hedgehog boar ram wolf mole slime mushroom golem snowsprite beetle snail gecko tortoise axolotl robot',
    'finch bluejay kingfisher swallow kestrel phoenix raven wyvern sprite bat drake drone butterfly bee moth firefly',
    'duck duckling swan whale koi perch carp eel ray seahorse puffer salamander otter crab frog dragonfly'
  ].map(list=>list.split(' '));
  // One reliable sighting per animal. Invited visitors can appear in every theme.
  function hint(k){
    if(k==='frog'||k==='crab'||k==='dragonfly')return 'Дождь у реки';
    if(k==='otter')return 'У пристани';
    if(k==='snowsprite'||k==='moth')return 'Ночью в саду';
    if(k==='bat'||k==='firefly')return 'Ночью в лесу';
    if(k==='bee'||k==='butterfly')return 'Золотой час';
    if(water[k])return 'В реке';
    const id=wings[k]?flybys.findIndex(a=>a.includes(k)):herds.findIndex(a=>a.flat().includes(k));
    if(id!==-1)return Hall.regions[['guild','cave','lab'][id]];
    return Hall.regions[['guild','cave','lab'][games.findIndex(a=>a.flat().includes(k))]];
  }
  function habitat(k){
    if(land[k]&&groups[2].includes(k))return shore.slice();
    return water[k]?[636,1030]:wings[k]?[1196,150]:[340,204];
  }
  function portrait(ctx,k,t){
    g=ctx;heaven=null;
    g.clearRect(0,0,104,74);
    const high=k==='stag'||k==='fawn'||k==='robot'||k==='ram';
    const height=wings[k]?37:water[k]?52:62;
    const size=['moth','butterfly','sprite','firefly','bee'].includes(k)?4:['stag','phoenix','wyvern','drake','swan','duckling'].includes(k)?2:high?2:3;
    puppet({covers:()=>true},k,k==='phoenix'?63:51,height,1,size,t,.78,land[k]?abs(sin(t*6.5)):0);
  }
  return {draw,family,shore,species:groups.flat(),groups,names,portrait,hint,habitat};
})();
