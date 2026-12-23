// The shelf in the hall. Every finished turn leaves an object there, shaped by the craft and
// made of bronze, silver or gold. The list comes from outside: {key,hero,job,at,min,turns,grade}.
globalThis.GuildTrophies=(()=>{
  const {sin,PI,min,max,round}=Math;
  // Metal by grade, dark to light. Letters are the colours of the craft.
  const metals=[['#3b1c20','#7d3e2a','#bb683b','#e59d5f','#ffd6a8'],['#272b42','#586280','#92a1b9','#cbd7e4','#ffffff'],['#4c2a12','#a0611a','#e09f28','#ffd354','#fff8c9']];
  const crafts=[['#c4431f','#ff8a3d','#ffd28a'],['#6f3cc4','#c07cff','#f3d4ff'],['#12707f','#38cbd8','#c9fcff'],['#1f8a55','#4fe08a','#d2ffd0'],['#3a49b8','#7f9bff','#dfe6ff'],['#2f7d36','#76cf52','#dcf79a'],['#a83226','#f2684b','#ffd0a4'],['#8c2648','#e0567a','#ffd3dc']];
  // Nine by eleven pixels. 1-5 metal, a-c craft.
  const forms=[
    ['.1111111.','134444331','145555321','123333211','.111a111.','...1b1...','...1b1...','...1a1...','..1ab11..','.1344321.','111111111'],
    ['...111...','..1bba1..','.1bccba1.','.1bcbba1.','.1bbbaa1.','..1baa1..','.1111111.','..13421..','...141...','..13421..','.1111111.'],
    ['...111...','.1114111.','.1454321.','114111311','1451b1321','11411131.','.1433221.','.1113111.','...141...','..13421..','.1111111.'],
    ['..11111..','..14431..','...1c1...','...1c1...','..1c.a1..','.1cbbba1.','1cbcbbba1','1bbbbbaa1','1abbbaaa1','.1343321.','..11111..'],
    ['.........','...111..1','..1bb1141','.1bcbb141','.1bbb141.','11ab141..','1414aa1..','141111...','.1.141...','..13421..','.1111111.'],
    ['..11.11..','.1cb1bc1.','.1bab1b1.','..11ab1..','....a....','.1111111.','1454333.1','.143321.1','..1321111','...131...','..11111..'],
    ['...c.c...','..c.c....','...111...','.1144311.','.1111111.','115443211','1.144321.','..14332..','..13321..','.1a1b1a1.','..11111..'],
    ['..111111.','.1bbbba1.','1cbbbbba1','1cb454ba1','1cb343ba1','1cbb4bba1','1cbbbbba1','1c55555a1','11444441.','.11c111..','...c.....']
  ];
  const names=[
    ['Молот мастера','Master\'s hammer','Marteau de maître'],['Сфера чар','Orb of spells','Orbe des sorts'],
    ['Вечная шестерня','Perpetual gear','Engrenage perpétuel'],['Удачный эликсир','Fine elixir','Élixir réussi'],
    ['Карманная планета','Pocket planet','Planète de poche'],['Росток в кубке','Sprout in a cup','Pousse en coupe'],
    ['Котелок шефа','Chef\'s pot','Marmite du chef'],['Книга свершений','Book of deeds','Livre des exploits']
  ];
  const WIDE=9,TALL=11,at={x:1066,y:404,w:58,h:72},rows=4,columns=5;
  const kind=n=>(n%8+8)%8||0,level=n=>max(0,min(2,n|0));
  // Every form as runs of one colour: [x, y, length, colour].
  const cache=new Map();
  function runs(job,grade){
    const id=kind(job)*3+level(grade);let list=cache.get(id);
    if(!list){
      const metal=metals[level(grade)],craft=crafts[kind(job)];
      list=forms[kind(job)].flatMap((row,y)=>[...row.matchAll(/([1-5a-c])\1*/g)].map(m=>[m.index,y,m[0].length,m[1]>'9'?craft[m[1].charCodeAt(0)-97]:metal[m[1]-1]]));
      cache.set(id,list);
    }
    return list;
  }
  // The object on its own canvas, always in whole pixels.
  function canvas(job,grade,size=44){
    const c=document.createElement('canvas'),k=max(1,round(size*(globalThis.devicePixelRatio||1)/TALL));
    c.width=WIDE*k;c.height=TALL*k;
    c.style.width=round(size*WIDE/TALL)+'px';c.style.height=size+'px';c.style.imageRendering='pixelated';
    const g=c.getContext('2d');for(const [x,y,w,color] of runs(job,grade)){g.fillStyle=color;g.fillRect(x*k,y*k,w*k,k)}
    return c;
  }
  const cell=i=>{const row=Math.floor(i/columns);return [at.x-24+(i%columns)*9.75+4.5,at.y-7-(rows-1-row)*14.75]};
  function put(kit,x,y,item,k=1){for(const [u,v,w,c] of runs(item.job,item.grade))kit.r(x+(u-WIDE/2)*k,y+(v-TALL)*k,w*k,k,c)}
  const same=(a,b)=>a.key===b.key&&a.turns===b.turns;
  // The latest twenty stand on the shelf, the newest on top on the left.
  function shelf(kit,scene,t,region,actors,now=Date.now()){
    const list=(scene.trophies||[]).slice(0,rows*columns);
    if(scene.trophies!==scene.shelved){
      const before=scene.onShelf,fresh=before&&list[0]&&now-list[0].at<2e4&&!before.some(o=>same(o,list[0]))?list[0]:null;
      if(fresh)scene.prize={item:fresh,at:t,hero:actors.find(a=>a.key===fresh.hero||a.id===fresh.hero)};
      scene.shelved=scene.trophies;scene.onShelf=list;
    }
    if(!list.length)return; // the painted cabinet stays until there is something to show
    const {r,light}=kit,l=at.x-at.w/2,top=at.y-at.h;
    const [wood,back,board,edge]=region==='lab'?['#24456a','#0d2036','#4f86a8','#b9f2ff']:region==='cave'?['#3a2a5e','#150f2b','#6a4d9c','#d9b2ff']:['#5a2f2a','#24131f','#9a5a37','#ffcf7a'];
    if(region==='lab'){r(l-1,top-1,at.w+2,at.h+1,'#0c1c30');r(l,top,at.w,at.h-1,wood);r(l,top,at.w,2,'#8fd3e6')}
    r(l+4,top+5,at.w-8,at.h-10,back);
    for(let k=0;k<rows;k++){const y=at.y-7-k*14.75;r(l+4,y,at.w-8,1,edge+(region==='lab'?'':'90'));r(l+4,y+1,at.w-8,2,board)}
    light(at.x,top+9,30,edge+'48');
    const flying=scene.prize&&t-scene.prize.at<2.6?scene.prize:null;
    list.forEach((item,i)=>{
      const [x,y]=cell(i);if(flying&&same(item,flying.item)&&t-flying.at<1.9)return;
      put(kit,x,y,item);
      // A glint walks over the metal, gold catches it more often.
      const beat=(t*.55+i*.37+item.grade*.2)%(item.grade>1?3:6);if(beat<.4)kit.sparkle(x-1+beat*6,y-8+beat*4,'#fffbe0',1+2*sin(beat/.4*PI));
    });
    if(region==='lab')for(let j=0;j<5;j++)r(l+8+j,top+8+j*3,1,3,'#d9fbff38');
  }
  // On its way from the hero to its place.
  function prize(kit,scene,t){
    const p=scene.prize;if(!p)return;
    const age=t-p.at;if(age>2.9||age<0){scene.prize=null;return}
    const i=(scene.onShelf||[]).findIndex(o=>same(o,p.item));if(i<0)return;
    const [x1,y1]=cell(i),x0=p.hero?.x??x1,y0=(p.hero?.y??y1+60)-46,q=max(0,min(1,(age-.45)/1.45)),e=q*q*(3-2*q);
    const x=x0+(x1-x0)*e,y=y0+(y1-y0)*e-70*sin(PI*e),k=age<.45?1+age*3.2:2.45-1.45*e;
    if(age<1.9){kit.light(x,y-6*k,26,'#ffe28aa8');for(let j=1;j<6;j++)kit.sparkle(x-(x1-x0)*.02*j+sin(t*9+j)*3,y+j*3,'#ffd76a',2);put(kit,x,y,p.item,k)}
    else for(let j=0;j<9;j++){const u=j*PI*2/9,d=(age-1.9)*26;kit.sparkle(x1+Math.cos(u)*d,y1-6+sin(u)*d*.8,j%2?'#ffd76a':'#fffbe0',3*(2.9-age))}
  }
  return {spot:[1066,366,30],limit:rows*columns,names,canvas,shelf,prize};
})();
