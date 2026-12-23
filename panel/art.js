/* Draw in world coordinates. All sprite layers share the same pivot
   (feet) and integer coordinates, including the moving arms and tools. */
const Atelier = (() => {
  const tau=Math.PI*2, sin=Math.sin,cos=Math.cos,round=Math.round,max=Math.max,min=Math.min;
  const breaks=new Set(['gaze','coffee','notes','warm']);
  const ink='#20172e',deep='#35203c',ivory='#fff4c6',gold='#ffcd64',ice='#90ffff';
  const hairs=[
    ['#6f2940','#b7432e','#f16a31','#ffac48'],
    ['#50446e','#9786bc','#d4cdeb','#fff9f6'],
    ['#19192e','#292944','#404368','#62688e'],
    ['#502963','#924a99','#ce76d0','#f8aade'],
    ['#114155','#136675','#2ba4a4','#84f8d1'],
    ['#82432f','#bf6b32','#efa843','#ffe07e']
  ];
  const dyes=[
    ['#661f34','#a3323a','#e3533b','#ff914a'],
    ['#402567','#61329e','#9261e5','#d4a0ff'],
    ['#143456','#14617a','#18a5b3','#67f6e8'],
    ['#1a403d','#25694d','#60ac58','#b4dc75'],
    ['#80422b','#ba6426','#f1a520','#ffe376'],
    ['#212d62','#374fad','#5479ed','#90b5ff']
  ];
  const skins=[
    ['#c26c58','#f1a675','#ffda9d'],['#b85936','#e28447','#ffb874'],
    ['#853b37','#ae593f','#db8850'],['#502334','#7b3c36','#ac5940']
  ];
  let g;
  // The matrix of the current drawing in the world, and the pixel layer while one is open.
  let m=[1,0,0,1,0,0],px=null;
  // People, robots and their tools are painted for a warm hall. Vesper has so little light that they
  // would glow in it, so there every colour loses a third of its light and a part of its strength.
  const calm=[.68,.6].map(k=>Object.assign(new Map(),{k,by:[k*.98,k*.99,k*1.04],known:new Map()}));
  let hush=null;
  function low(c){
    if(!hush||!c)return c;
    let v=hush.known.get(c);
    if(!v){
      const p=[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)),l=p[0]*.3+p[1]*.59+p[2]*.11;
      v='#'+p.map((n,i)=>Math.round((n+(l-n)*.34)*hush.by[i]).toString(16).padStart(2,'0')).join('')+c.slice(7);
      hush.known.set(c,v);
    }
    return v;
  }
  // Signs and lights that have to be seen keep their colours.
  const lit=draw=>{const h=hush;hush=null;try{draw()}finally{hush=h}};
  const step=([a,b,c,d,e,f],x,y,s,q)=>{
    const u=cos(q)*s,v=sin(q)*s;
    return [a*u+c*v,b*u+d*v,c*u-a*v,d*u-b*v,a*x+c*y+e,b*x+d*y+f];
  };
  // Everything inside is drawn on a grid with hard steps. Without a size one unit is one pixel.
  function pixel(size,draw,whole=true,x=0,y=0,drop=0){
    if(px||!GuildPixels.ready())return draw();
    const [a,b,c,d,e,f]=m,q=a*d-b*c,unit=size||Math.hypot(a,b);
    if(!q)return;
    g.save();g.transform(d/q,-b/q,-c/q,a/q,(c*f-d*e)/q,(b*e-a*f)/q);
    GuildPixels.begin(unit,a*x+c*y+e,b*x+d*y+f+drop*unit,whole);px=GuildPixels;
    try{draw()}finally{px=null;GuildPixels.end(g);g.restore()}
  }
  // A line, a ring or a turned part outside of any layer gets a small layer of its own, in the
  // units it is drawn in but never finer than the map. So nothing on the map has smooth edges.
  function solo(x,y,draw){
    if(px||!GuildPixels.ready())return false;
    const fine=Math.hypot(m[0],m[1])<1;
    pixel(fine?1:0,draw,fine,round(x),round(y),64);
    return true;
  }
  // A part of the world around one place, on the grid of the map.
  function grid(x,y,draw){
    x=round(x);y=round(y);local(x,y,1,0,()=>pixel(1,()=>local(-x,-y,1,0,draw)));
  }
  function mirror(side,draw,x=0){
    const old=m,[a,b,c,d,e,f]=m;m=[a*side,b*side,c,d,a*x+e,b*x+f];
    if(px)draw();else{g.save();g.translate(x,0);g.scale(side,1);draw();g.restore()}
    m=old;
  }
  // A body in motion leans by whole rows of pixels, it is never turned.
  function tilt(angle,draw){
    if(!angle)return draw();
    const turn=()=>{const old=m,[a,b,c,d,e,f]=m;m=[a,b,c-a*angle,d-b*angle,e,f];draw();m=old};
    if(px)turn();else if(!GuildPixels.ready())draw();else pixel(0,turn,false);
  }
  function r(x,y,w,h,c){
    if(px)return px.rect(m,round(x),round(y),w,h,low(c),false,c===ink);
    g.fillStyle=low(c);g.fillRect(round(x),round(y),w,h);
  }
  function pill(x,y,w,h,c){
    if(px)return px.rect(m,round(x),round(y),w,h,low(c),true,c===ink);
    r(x+1,y,w-2,h,c);r(x,y+1,1,h-2,c);r(x+w-1,y+1,1,h-2,c);
  }
  function line(x,y,X,Y,c,w=1){
    if(px)return px.line(m,x,y,X,Y,low(c),w,c===ink);
    if(solo((x+X)/2,(y+Y)/2,()=>line(x,y,X,Y,c,w)))return;
    g.beginPath();g.moveTo(x,y);g.lineTo(X,Y);g.strokeStyle=low(c);g.lineWidth=w;g.stroke();
  }
  // A stroke antialiases inside the costume atlas and then gets magnified.
  function limb(x,y,X,Y,c,w){
    const n=Math.max(1,Math.abs(round(X-x)),Math.abs(round(Y-y)));
    for(let i=0;i<=n;i++)r(x+(X-x)*i/n-w/2,y+(Y-y)*i/n-w/2,w,w,c);
  }
  function poly(points,fill,stroke,w=1){
    if(!points.length)return;
    if(px)return px.poly(m,points,low(fill),low(stroke),w);
    if(solo(...points[0],()=>poly(points,fill,stroke,w)))return;
    g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();
    if(fill){g.fillStyle=low(fill);g.fill()}
    if(stroke){g.strokeStyle=low(stroke);g.lineWidth=w;g.stroke()}
  }
  function circle(x,y,a,b,fill,edge,w=1){
    if(px)return px.ellipse(m,x,y,a,b,low(fill),low(edge),w);
    if(solo(x,y,()=>circle(x,y,a,b,fill,edge,w)))return;
    g.beginPath();g.ellipse(x,y,a,b,0,0,tau);
    if(fill){g.fillStyle=low(fill);g.fill()}
    if(edge){g.strokeStyle=low(edge);g.lineWidth=w;g.stroke()}
  }
  function light(x,y,size,c){
    // Glow stays soft. It lies over everything that was drawn before it.
    if(px){px.end(g);const s=Math.hypot(m[0],m[1]);[x,y,size]=[m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5],size*s]}
    if(hush)c=low(c.slice(0,7))+c.slice(7);
    const radial=g.createRadialGradient(x,y,0,x,y,size);
    radial.addColorStop(0,c);radial.addColorStop(1,c.slice(0,7)+'00');
    g.fillStyle=radial;g.fillRect(round(x-size),round(y-size),size*2,size*2);
  }
  function sparkle(x,y,c,l=3){
    if(px)return px.star(m,x,y,low(c),l);
    circle(x,y,l*.52,l*.68,c);r(x-.5,y-.5,1,1,ivory);
  }
  function local(x,y,scale,angle,draw){
    if(angle&&solo(x,y,()=>local(x,y,scale,angle,draw)))return;
    const old=m;m=step(m,round(x),round(y),scale,angle);
    if(px)draw();else{g.save();g.translate(round(x),round(y));g.scale(scale,scale);if(angle)g.rotate(angle);draw();g.restore()}
    m=old;
  }
  function head(a,t){
    const {hair,color,extra,dye,skin}=a.look,H=hairs[color],D=dyes[dye],S=skins[skin];
    const tuft=(x,y,w,h)=>{
      pill(x,y,w,h,ink);pill(x+1,y+1,w-2,h-2,H[1]);
      pill(x+1,y+1,w-3,Math.max(3,h-4),H[2]);r(x+2,y+1,Math.max(1,w-5),1,H[3]);
    };
    // Back locks, braids, and ribbon
    if(hair===2){tuft(-14,-40,10,14);tuft(-16,-34,8,13);r(-9,-36,3,4,gold)}
    for(const s of [-1,1]){
      if(hair===1||hair===5)for(let j=0;j<4;j++){
        const x=s*(10+j%2)-3,y=-26+j*4;
        tuft(x,y,7,7);if(j===3)r(x+1,y+4,5,2,gold);
      }
      if(hair===3)tuft(s*9-3,-31,7,15);
    }
    pill(-10,-32,21,15,ink);pill(-8,-32,17,17,ink);r(-6,-16,13,2,ink);
    pill(-9,-30,19,12,S[0]);pill(-7,-29,15,13,S[1]);pill(-6,-25,13,9,S[2]);r(-4,-16,9,1,S[1]);
    for(const s of [-1,1]){
      const x=s*4+(a.gaze||0);
      pill(s*9-2,-24,5,6,ink);r(s*9-1,-23,3,3,S[1]);r(s*9,-20,1,2,gold);
      if(a.back)continue;
      if(blinks(a,t))r(x-1,-21,3,1,ink);
      else {r(x-1,-24,3,1,H[0]);r(x-1,-23,2,4,ink);r(x,-23,1,1,ivory);r(x-1,-20,1,1,D[1])}
      r(x-1,-19,3,1,S[0]);
    }
    if(a.back){ // seen from behind: hair down to the collar
      pill(-10,-31,21,14,ink);pill(-9,-30,19,12,H[0]);r(-8,-29,17,9,H[1]);
      for(let j=0;j<5;j++){r(-8+j*4,-29,2,8+(j*3)%4,H[2]);r(-7+j*4,-28,1,4,H[3])}
    }else r(0,-18,2,1,S[0]);
    // Stepped hair silhouette and highlights
    pill(-11,-33,23,9,ink);pill(-9,-36,19,9,ink);r(-5,-37,11,2,ink);
    pill(-10,-32,21,7,H[1]);pill(-8,-35,17,6,H[2]);r(-5,-36,10,2,H[2]);
    r(-7,-34,4,1,ivory);r(-3,-34,6,1,H[3]);r(-8,-33,4,1,H[3]);
    for(const s of [-1,1]){
      const x=s*9-1;
      r(x-1,-29,5,6,ink);r(x,-30,3,7,H[1]);r(x,-32,2,6,H[2]);r(x,-30,2,1,H[3]);
    }
    if(hair===0||hair===4){
      for(let j=0;j<5;j++){
        let x=-10+j*4,y=-35-((j*3+hair)%5);
        for(let i=0;i<6;i++){r(x+i-2,y+i,5,2,ink);r(x+i-1,y+i,3,3,H[2]);r(x+i,y+i,2,1,H[3])}
      }
      r(-10,-31,20,4,H[2]);
    }
    if(!a.back)for(let i=0;i<4;i++){
      const x=-8+i*4,h=[5,3,6,4,5,4][(i+hair)%6],y=-30;
      r(x,y,5,h,ink);r(x,y-1,4,h,H[1]);r(x,y-2,3,h-1,H[2]);r(x,y-2,2,1,H[3]);r(x,y+h-1,2,1,H[0]);
    }
    if(extra===1){
      r(-11,-32,23,3,'#683230');
      if(!a.back)for(const x of [-6,5]){
        pill(x-5,-35,10,8,ink);pill(x-4,-34,8,6,'#d48436');pill(x-3,-34,6,5,'#226174');
        r(x-2,-33,4,2,'#78d9ed');r(x-2,-33,2,1,ivory);r(x-3,-29,5,1,gold);
      }
    }else if(extra===2){
      for(let j=0;j<13;j++){
        const w=round(2+j*.76),x=round(7*(1-j/12)**2);
        r(x-w-1,-47+j,2*w+3,2,ink);r(x-w,-47+j,2*w+1,1,D[0]);
        r(x-w,-47+j,w+2,1,D[1]);r(x-w+1,-47+j,2,1,D[2]);
      }
      r(-10,-36,21,3,'#a55032');r(-10,-36,21,1,gold);
      pill(-16,-34,33,5,ink);pill(-14,-35,29,4,D[1]);r(-13,-35,26,1,D[3]);r(-13,-31,26,1,gold);
      sparkle(1,-36,gold,3);r(0,-37,2,2,ivory);r(9,-47,1,4,gold);sparkle(9,-43,ivory,2);
    }else if(extra===3){
      r(-8,-37,17,2,ink);r(-7,-37,14,1,D[3]);
      for(const s of [-1,1]){
        pill(s*11-3,-29,7,11,ink);pill(s*11-2,-28,5,9,D[1]);
        r(s*11-1,-27,3,6,D[3]);r(s*11,-26,1,4,ivory);
      }
      if(!a.back){r(9,-20,1,3,ink);r(4,-17,6,1,ink);r(4,-18,2,2,D[3])}
    }else if(extra===4){
      r(-9,-32,19,2,'#a14929');r(-9,-33,19,1,gold);
      for(let x=-8;x<=8;x+=4)r(x,-36-(x===0?2:0),2,x===0?6:4,gold);
      sparkle(1,-33,ivory,3);r(0,-34,2,3,'#fe5679');
    }else if(extra===7){
      for(const [x,y] of [[-9,-41],[8,-42],[0,-44]]){
        pill(x-6,y-5,13,11,ink);pill(x-5,y-4,11,10,ivory);
        r(x-3,y-3,7,4,'#ffffff');
      }
      pill(-11,-39,23,8,ink);r(-10,-39,21,7,ivory);
      for(let x=-8;x<10;x+=4)r(x,-39,1,4,'#dfb987');
      r(-10,-34,21,2,D[2]);
    }else if(extra===8){
      pill(-12,-42,26,10,ink);pill(-11,-41,24,8,D[2]);r(-9,-35,19,3,D[0]);
      r(4,-44,5,4,D[3]);r(-7,-40,14,2,D[3]);
      for(let i=0;i<10;i++)r(8+i*.7,-34-i,3,2,i%3?gold:ivory);
    }else if(extra===9){
      r(-11,-34,23,2,gold);r(0,-36,3,6,ice);
      for(const d of [-1,1])for(let j=0;j<4;j++)r(d*(10+j)-2,-33-2*j,5,2,j%2?ivory:D[3]);
    }else if(extra>=5)for(let s of [-1,1]){
      for(let i=0;i<9;i++){
        const w=extra===5?1+round(i/2):1+round(i/4),x=s*(11-round(i*.4)+(extra===6&&i<4?-2:0));
        r(x-w-1,-41+i,2*w+3,2,ink);r(x-w,-41+i,2*w+1,1,extra===5?H[3]:(i%3?ivory:gold));
        if(i>2&&extra===5)r(x-w+1,-41+i,2*w-1,1,'#fa8875');
      }
    }
  }
  // One texel per costume pixel. Reuse matching poses across ticks and portraits.
  const blinks=(a,t)=>{const n=Math.floor(t/2.9+a.seed*.31),u=t/2.9+a.seed*.31-n;return u<.045||u>.09&&u<.125&&n%3===0};
  const poses=new Map();
  let atlasPage,upright,nextPose=0;
  function person(a,t,p,lean=0){
    if(typeof document==='undefined'){paintPerson(a,t,p);return}
    const step=p.walk?round(2*sin(p.phase??t*13)):0;
    // How far the crown of the head moves aside. The rows below follow in whole pixels.
    const bob=p.walk?0:round(.65*sin(t*3+a.seed)),blink=blinks(a,t),shift=round(51*lean);
    const key=[shift,Hall.encode(a.look),a.gaze,a.back,a.tint,hush?.k,step,bob,blink,p.deskArm,p.left,p.right,p.bend,!!p.walk,!!p.sit,round(sin(t*2)*1.5)].join('|');
    let layer=poses.get(key);
    if(!layer){
      if(!atlasPage){
        atlasPage=document.createElement('canvas');atlasPage.width=60*12;atlasPage.height=56*10;
        upright=document.createElement('canvas');upright.width=60;upright.height=56;
      }
      const before=g,index=nextPose++%120;
      layer=[(index%12)*60,Math.floor(index/12)*56];
      const [u,v]=shift?[0,0]:layer,page=atlasPage.getContext('2d');
      g=shift?upright.getContext('2d'):page;
      g.save();g.clearRect(u,v,60,56);g.translate(u+30,v+52);
      paintPerson(a,t,p);
      if(a.tint){
        g.globalCompositeOperation='source-atop';
        r(-30,-52,60,56,a.tint);
      }
      g.restore();g=before;
      if(shift){
        const row=j=>round((52-j)/51*shift);
        page.clearRect(...layer,60,56);page.imageSmoothingEnabled=false;
        for(let j=0,k;j<56;j=k){
          const d=row(j),w=60-Math.abs(d);for(k=j+1;k<56&&row(k)===d;)k++;
          page.drawImage(upright,Math.max(0,-d),j,w,k-j,layer[0]+Math.max(0,d),layer[1]+j,w,k-j);
        }
      }
      if(poses.size>=120)poses.delete(poses.keys().next().value);
      poses.set(key,layer);
    }
    g.imageSmoothingEnabled=false;g.drawImage(atlasPage,layer[0],layer[1],60,56,-30,-52,60,56);
  }
  function paintPerson(a,t,p){
    const {coat,dye,skin}=a.look,D=dyes[dye],S=skins[skin];
    const walk=p.walk,step=walk?round(2*sin(p.phase??t*13)):0;
    const bob=(walk?-Math.abs(step):round(.65*sin(t*3+a.seed)))+(p.bend||0)+(p.sit?3:0);
    if((coat===1||coat===3)&&!p.sit){
      for(let j=0;j<14;j++){
        const w=7+Math.floor(j/3),x=round(j*sin(t*2)*.11);
        r(x-w,-16+j,2*w+1,2,ink);r(x-w+1,-16+j,2*w-1,1,D[0]);r(x-w+1,-16+j,2,1,D[2]);
      }
      r(-10,-4,20,1,gold);
    }
    if(p.sit)for(const s of [-1,1]){pill(s*6-4,-6,9,7,ink);r(s*6-3,-5,7,3,D[0]);r(s*6-3,-5,7,1,D[1]);r(s*6-3,-1,7,1,'#bc7440')}
    else for(const s of [-1,1]){
      const x=4*s-2+s*round(Math.abs(step)*.5),y=-6+Math.min(0,s*step);
      r(x,-9,5,6,ink);pill(x-1,y,7,7,ink);r(x,y+2,5,3,'#714033');r(x,y+1,5,1,gold);r(x,y+4,3,1,'#bc7440');
    }
    local(0,bob,1,0,()=>{
      pill(-7,-17,15,13,ink);pill(-6,-16,13,10,D[1]);r(-5,-15,9,7,D[2]);
      if(a.back){
        r(-5,-14,11,8,D[1]);r(0,-14,1,9,D[0]);r(-4,-13,1,6,D[2]);r(5,-13,1,6,D[0]);
      }else if(coat===0){
        r(-6,-14,13,5,'#5c4253');r(-5,-13,11,3,'#aa7880');r(-4,-13,7,1,ivory);
        for(const x of [-6,5])r(x,-15,2,7,'#82432d');
      }else if(coat===1){
        r(-2,-14,5,10,D[0]);r(-3,-14,1,9,gold);r(3,-14,1,9,gold);
      }else if(coat===2){
        r(-2,-14,5,8,ink);r(0,-13,1,5,D[3]);r(-6,-9,13,1,D[3]);
      }else{
        for(let i=0;i<7;i++)r(4-i,-15+i,3,2,ivory);
      }
      r(-6,-8,13,2,'#552535');if(!a.back){r(-1,-8,3,2,gold);r(0,-8,1,1,ivory)}
      pill(-7,-17,15,4,D[0]);r(-5,-16,11,2,D[2]);r(-4,-16,8,1,D[3]);if(!a.back)r(0,-15,2,2,gold);
      for(const s of [-1,1]){
        // The inner arm is painted in front of the desk, along with its tool.
        if(s===p.deskArm)continue;
        const target=s<0?p.left:p.right;
        const [x,y]=target||[s*9,-8+s*step];
        const dx=round((s*7+x)/2),dy=round((-13+y)/2)+1;
        for(const [w,c] of [[6,ink],[4,D[1]],[2,D[2]]]){
          limb(6*s,-14,dx,dy,c,w);limb(dx,dy,x,y,c,w);
        }
        pill(7*s-3,-15,7,5,ink);pill(7*s-2,-15,5,4,coat===0?'#9e6970':D[1]);
        r(7*s-2,-15,4,1,coat===0?ivory:D[3]);r(7*s-2,-12,5,1,coat===2?D[3]:gold);
        pill(x-2,y-2,5,5,ink);pill(x-1,y-1,3,3,S[1]);r(x-1,y-1,2,2,S[2]);
      }
      head(a,t);
    });
  }
  function portrait(ctx,a,w,h,bust=false) {
    g=ctx;m=[1,0,0,1,0,0];hush=null;g.clearRect(0,0,w,h);
    if(bust){local(w/2,h+22,2,0,()=>person({...a,seed:1},0,{}));return}
    // Whole multiples only: a costume texel never lands between two pixels.
    local(w/2,h*.97,Math.max(1,Math.floor(Math.min(w/36,h/50))),0,()=>person({...a,seed:1},0,{}));
    if(a.charm)familiar(a.charm,0,.83*w,.76*h,w/108);
  }
  function smithBack(t){
    light(61,-20,87,'#ff660054');
    circle(64,3,55,10,'#21132998');
    local(63,0,2,0,()=>{
      pill(-15,-13,31,14,ink);r(-14,-12,29,10,'#613338');
      for(let x=-13;x<14;x+=5){r(x,-12,3,11,'#995037');r(x,-12,1,9,'#de8340')}
      for(let y of [-10,-3]){r(-15,y,30,3,ink);r(-14,y+1,28,1,'#776071');for(let x=-11;x<13;x+=8)r(x,y+1,1,1,gold)}
      pill(-15,-17,30,6,ink);r(-13,-16,26,3,'#514157');
      for(let i=0;i<8;i++){
        let w=11-Math.min(i,6);
        r(-w,-23+i,2*w+1,1,ink);r(1-w,-23+i,w+2,1,'#554658');r(1-w,-23+i,2,1,'#9b8490');
      }
      for(let i=0;i<6;i++){
        r(-21+i*2,-26+i,44-i*3,1,ink);r(-19+i*2,-26+i,40-i*3,1,'#544760');
        r(-18+2*i,-26+i,6,1,'#92849e');
      }
      pill(-15,-28,32,6,ink);r(-14,-27,30,4,'#74718a');r(-14,-27,30,1,'#e2b796');r(-13,-26,12,1,'#ab9dac');
      r(-18,-30,32,3,'#fd4a24');r(-16,-30,31,2,'#ffbc25');r(-12,-30,20,1,ivory);
      r(-18,-32,2,7,gold);r(-25,-30,7,2,'#652839');r(-26,-30,2,2,gold);
    });
    light(61,-57,45,'#ff861191');
  }
  function smithPose(t){
    const k=t%1.8,down=k<.93?0:k<1.16?((k-.93)/.23)**2:k<1.32?1:1-((k-1.32)/.48)**.65;
    const angle=.16+down*1.01+.1*sin(t*4);
    return {right:[round(9+4*down),round(-27+10*down)],left:[-9,-7],bend:round(3*down),angle};
  }
  function hammer(t,p){
    const x=p.right[0]*2.6,y=(p.right[1]+p.bend)*2.6;
    local(x,y,2.2,p.angle,()=>{
      r(-2,-21,4,26,ink);r(-1,-19,2,23,'#a05432');r(-1,-17,1,13,gold);
      for(let i=-4;i<=4;i+=3)r(-2,i,4,1,'#542836');
      pill(-10,-23,20,11,ink);pill(-9,-22,18,9,'#514158');
      for(let i of [-9,5]){pill(i,-23,4,11,ink);r(i+1,-22,3,9,'#8c8793');r(i+1,-22,3,2,ivory);r(i+1,-16,3,1,gold)}
      r(-5,-21,10,1,'#d69255');sparkle(0,-18,gold,3);r(-1,-19,2,2,ivory);
    });
    const z=t%1.8-1.11;
    if(z>=0&&z<.63){
      light(63,-59,90,'#ffba4099');
      if(z<.18)sparkle(63,-60,ivory,17);
      for(let j=0;j<24;j++){
        const d=j*2.399,vel=80+j%7*30,X=63+cos(d)*vel*z,Y=-59-(.5+Math.abs(sin(d)))*vel*z+490*z*z;
        if(Y<0)line(X,Y,X+cos(d)*5,Y+4-35*z,j%3?gold:ivory,2);
      }
    }
  }
  function runeWheel(t){
    const c='#ffb4ff';
    light(0,-25,136,'#a644f093');circle(0,-5,100,28,'#9334e43d','#d899ff',2);
    for(let w of [69,91,96])circle(0,-5,w,w*.28,null,w===91?ivory:'#ed8cff',1.4);
    const at=(i,d)=>[cos(i)*d,-5+sin(i)*d*.28];
    for(let j=0;j<12;j++){
      const q=j*tau/12+t*.52;
      const [x,y]=at(q,80);
      if(j%2===0)line(...at(q,67),...at(q+tau/3,67),'#ffc1ff',1.6);
      sparkle(x,y,ivory,j%3?2:4);
    }
    local(0,-76,1,0,()=>{
      for(let size of [61,66])circle(0,0,size,size,null,'#f2a7ffb3',1.5);
      const pt=(q,d)=>[cos(q)*d,sin(q)*d];
      for(let i=0;i<24;i++){
        const q=i*tau/24-t*.2;
        line(...pt(q,66),...pt(q,i%3===0?76:69),c,1.9);
        if(i%3===0){line(...pt(q,61),...pt(q+tau*3/8,61),'#de85ffd9',1.2);sparkle(...pt(q,72),ivory,3)}
        if(i%3!==0)local(...pt(q,55),1,q,()=>{
          line(-3,0,3,0,ivory,1.3);line(0,0,2,3,ivory,1.3);
          line(0,0,i%2?2:-2,-3,ivory,1.3);
        });
      }
    });
  }
  function magic(t){
    for(let s of [-1,1]){
      const x=s*40,y=-40+sin(3*t+s)*7;
      light(x,y,27,'#f582fcdd');sparkle(x,y,ivory,6);
      for(let j=0;j<8;j++){
        const q=(j*.125+t*.48)%1;
        sparkle(x+s*24*sin(q*4+j),y-q*78,j%2?'#f3abff':ivory,1+(j%3));
      }
    }
    local(1,-32+sin(t*2)*4,1,0,()=>{
      for(let s of [-1,1]){
        poly([[0,3],[s*23,-2],[s*26,14],[0,20]],'#7e2b47',ink,3);
        poly([[0,0],[s*21,-5],[s*22,10],[0,16]],ivory,gold,2);
        for(let j=0;j<3;j++)line(s*4,3+j*3,s*17,-1+j*3,'#b16059',1.2);
      }
      r(-1,0,2,16,'#b5726c');r(6,12,3,10,'#ee3243');
    });
  }
  function holo(t){
    light(6,-62,127,'#00eaff31');
    for(let k of [-1,1]){
      local(59*k,-61+sin(t*2+k)*6,.97,k*.16,()=>{
        r(-25,-31,50,62,'#052c50b9');
        r(-25,-31,50,2,ice);r(-25,-31,1,62,ice);r(24,-31,1,62,ice);r(-25,30,50,1,ice);
        for(let j=0;j<10;j++)r(-19,-24+j*5,round(16+13*sin(t*2+j*8)),2,j%4?'#46d9e9':ice);
        for(let j=0;j<5;j++)r(17,-21+j*9,4,5,j===Math.floor(t*4)%5?gold:ice);
      });
    }
    local(4,-128+4*sin(t*3),1,0,()=>{
      const pts=[];
      for(let i=0;i<8;i++){
        const q=t*1.15+i%4*tau/4;
        pts.push([cos(q)*33,sin(q)*12+(i<4?-19:19)]);
      }
      light(0,0,65,'#16d3ffb0');
      for(let i=0;i<4;i++)poly([pts[i],pts[(i+1)%4],pts[(i+1)%4+4],pts[i+4]],'#31ffff16',ice,1.5);
      for(const [x,y] of pts)sparkle(x,y,'#ceffff',2);
      circle(0,0,46,15,null,'#54e6fc',1.7);sparkle(cos(t*2)*46,sin(t*2)*15,ivory,4);
    });
    circle(0,-21,57,14,'#0099dd59','#49ffff',2);
    circle(0,-21,44,10,null,'#a1ffff',1);
    for(let j=0;j<30;j++){
      const d=(t*.46+j*.171)%1;
      r(cos(5*j)*46,-22-d*84,1,2+j%6,'#68ffff9b');
    }
  }
  function bubble(kind,t){
    const y=-113+3*sin(t*3);
    local(46,y,2,0,()=>{
      const c=kind==='blocked'?'#ff9b87':kind==='done'?'#fff4ca':gold;
      pill(-9,-9,19,16,ink);pill(-8,-8,17,14,c);r(-2,7,5,2,ink);r(-1,6,3,2,c);
      if(kind==='done'){
        for(let x of [-4,0,4])r(x-1,-1,2,2,ink);
      }else if(kind==='unknown')r(-3,-1,7,2,ink);
      else if(kind==='blocked'){r(-1,-6,3,6,ink);r(-1,2,3,2,ink)}
      else{
        r(-3,-6,7,2,ink);r(-4,-5,2,3,ink);r(2,-5,3,4,ink);r(0,-2,4,2,ink);r(-1,-1,3,2,ink);r(-1,2,3,2,ink);
      }
    });
  }
  function book(x,y,t,scale=1,dye='#864085'){
    local(x,y,scale,0,()=>{
      for(const side of [-1,1])mirror(side,()=>{
        poly([[0,6],[1,-6],[7,-10],[18,-8],[18,7],[7,6],[1,9]],dye,ink,2);
        poly([[0,4],[0,-7],[7,-10],[16,-9],[16,4],[7,3],[1,6]],'#ffe5ac');
        for(let i=0;i<4;i++)r(4,-6+2*i,7+(i*7)%6,1,'#ad6751');
      });
      const p=t%2.6;
      if(p<.65){
        const x=17*cos(p*Math.PI/.65);
        poly([[0,-7],[x,-10-8*sin(p*4.83)],[x,3-8*sin(p*4.83)],[0,5]],ivory,'#b0775a');
      }
      r(-2,3,3,8,'#cc4256');
    });
  }
  function familiar(kind,t,x,y,s=1){
    if(!kind||s<=0)return;
    local(x+sin(t*1.9)*3,y+cos(t*3)*3,s,0,()=>pixel(0,()=>{
      if(kind===4){book(0,0,t,.48);return}
      if(kind===2){
        line(-6,7,7,-8,ink,3);
        for(let j=0;j<10;j++)r(-3+j,-1-j,4,5,j%3?'#62ccd1':ice);r(-5,5,2,3,gold);return;
      }
      const c=['','#ff7738',ice,'#d9b7ff',ivory,'#eb5b6e','#70de91','#b3daff',gold,'#ff8dd7'][kind];
      light(0,0,14,c+'8e');
      if(kind===1){
        for(let i=0;i<5;i++)r(i-3+sin(t*5+i),-5-round(sin(i*3+t*8)*3),3,7,c);
      }else if(kind===3){circle(-3,-3,7,7,'#eece56');circle(1,-6,6,6,'#53418c');sparkle(3,-7,ivory,2)}
      else if(kind===5){r(-3,0,7,6,ivory);pill(-7,-5,15,7,ink);pill(-6,-5,13,5,c);r(-4,-4,3,2,ivory);r(2,-3,2,2,ivory)}
      else if(kind===6){
        for(const d of [-1,1]){
          r(4*d-1,-7,3,6,gold);poly([[3*d,-1],[12*d,-3+sin(t*11)*4],[7*d,5],[2*d,1]],'#3db479',ink);
        }
      }else if(kind===7){
        for(let j=-1;j<=1;j++)circle(j*5,Math.abs(j)*2-3,5,4,ivory);
      }else if(kind===8){
        circle(0,0,10,10,'#74fff42e',ice);r(-5,-6,3,1,ivory);
        poly([[-3,0],[-9,-3+sin(t*5)],[-8,4]],'#ff7e37');
      }else if(kind===9)for(let j=0;j<4;j++)r(3*j-5+sin(t*5+j),1,2,6+round(sin(t*4+j)*2),c);
      if(kind!==5){pill(-6,-5,12,10,ink);pill(-5,-4,10,8,c);r(-3,-4,5,2,ivory)}
      for(const d of [-1,1])r(2*d-1,kind===5?2:-1,2,2,ink);
    },false));
  }
  function kitchen(t,a){
    // While the cook is out, knife, pan and ladle carry on by themselves.
    const alone=a?.vacant!=null,job=a&&!a.walking&&!alone?a.dest?.activity:null,runs=k=>alone||job===k;
    const beat=t%2.88,flip=GuildLife.clamp((beat-.68)/.83);
    const heat=runs('saute')?Math.pow(Math.max(0,sin(flip*Math.PI)),1.1):0;
    const foods=['#ed5732','#8dda48',gold,'#ffe7b6','#ce6430'];
    local(121,656,1,0,()=>{
      pill(-24,-6,50,12,ink);pill(-23,-5,48,9,'#c9783c');r(-21,-4,44,2,'#f2bf69');
      for(let j=0;j<6;j++)r(j*4-17,j%2-3,3,3,foods[j%3]);
      r(11,-6,10,5,'#f69530');r(19,-9,4,6,'#81c647');
      if(runs('chop')){
        const h=-6-11*Math.abs(sin(t*10));
        line(8,-14,7,h,ink,4);r(-5,h,14,6,ink);r(-4,h+1,11,4,'#93b2b9');r(-4,h+4,11,1,ivory);
        r(-9,h-1,3,3,'#f47135');
      }
    });
    if(alone){light(210,640,62,'#ff9a4a50');familiar(5,t,238,626,.9);steam(296,640,t,'#fff0cf',4,.6)}
    local(296,654,1,0,()=>{
      pill(-21,-9,42,6,ink);pill(-16,-11,32,18,ink);pill(-14,-10,28,14,'#47354e');
      r(-11,-6,3,8,'#997098');r(-16,-11,32,3,'#c97949');r(-13,-12,26,3,'#ffaf3e');
      for(let j=0;j<4;j++){
        const u=(t*.58+.23*j)%1;
        r(-10+6*j+sin(6*u+j)*3,-13-24*u,3+round(3*u),4,'#fff0cf68');
        r(-7+4*j+sin(8*t+j)*4,-14+sin(3*t+j),3,2,foods[j]);
      }
      if(runs('stir')){
        const x=sin(t*4)*11;
        line(x,-11,x+5,-32,ink,4);line(x,-12,x+5,-32,'#c17445',2);r(x+2,-28,6,5,'#ffb77b');
      }
    });
    local(210,654,1,0,()=>{
      const lift=runs('saute')?sin(flip*Math.PI)*6+2*sin(5*t):0;
      const y=-6-lift;
      r(-14,1,31,3,'#4ce8f4');light(4,y,25+heat*49,heat>.3?'#ff762a9d':'#ffa1194a');
      if(runs('saute'))for(let j=0;j<15;j++){
        const f=(t*2.1+j*.217)%1,dx=-14+(j*11)%31;
        const h=4+heat*(29+11*sin(t*16+j*2));
        const u=dx+heat*f*(9+4*sin(6*f+j));
        r(u,y+3-f*h,5,4+round(10*heat*(1-f)),f>.67?'#ff4427':f>.34?'#ff8f26':'#ffdf4b');
        if(heat>.08)r(u+1,y+3-f*h*.78,3,5,f>.6?gold:ivory);
      }
      if(heat>.15)for(let j=0;j<14;j++){
        const f=(t*1.7+j*.17)%1;
        r(14+sin(j*21+f)*22*f,y-54*f,2,2,j%2?gold:ivory);
      }
      if(runs('saute')&&!alone){
        const x=-24,b=y-6-7*sin(flip*tau);
        line(-23,-13,x,b,ink,8);line(-23,-13,x,b,'#ebf3da',6);
        pill(x-4,b-3,8,7,ink);r(x-3,b-2,6,5,'#fbaf77');
      }
      local(0,y,1,runs('saute')?.32*sin(flip*tau)+.07*sin(t*5):0,()=>{
        line(-11,-1,-27,-7,ink,5);line(-13,-1,-27,-7,'#b55b3a',2);
        pill(-17,-3,35,8,ink);pill(-13,0,26,8,ink);r(-12,3,24,3,'#424765');
        r(-16,-3,33,2,'#b0b5c4');r(-11,5,19,1,'#84849e');
        for(let j=0;j<9;j++){
          const f=GuildLife.clamp(1.35*flip-j*.032);
          const h=runs('saute')?sin(f*Math.PI)*(16+j*2):0;
          r(-12+(j*7)%25+h*.29,-5-h,4,3,foods[j%5]);
        }
      });
    });
  }
  function archive(t,keeper,reader,region){
    const hot=keeper?.dest?.activity==='chart'&&!keeper.walking;
    local(1325,350,1,0,()=>{
      light(0,0,68,region==='vesper'?'#8fa3c040':'#9c5bff52');
      for(let i=0;i<3;i++){
        const a=32+18*i,b=11+9*i,u=t*(.51-.08*i)+i*2;
        circle(0,0,a,b,null,'#ffe7aa5b');
        for(let j=0;j<4;j++){
          const x=cos(u+j*1.57)*a,y=sin(u+j*1.57)*b;
          if(j===i)sparkle(x,y,i%2?ice:gold,3);
          else r(x,y,2,2,ivory);
        }
      }
      sparkle(0,0,ivory,6);
    });
    if(hot){
      for(let i=0;i<5;i++){
        const u=t*.76+i*tau/5,x=1325+cos(u)*60,y=420+sin(u)*12;
        light(x,y,11,region==='vesper'?'#cfd8e880':'#dca7ff80');
        if(i%2)sparkle(x,y,ice,3);else book(x,y,t+i,.44);
      }
    }
    if(reader){
      const {at=9,left=9}=reader.dest;
      if(at<6||left<2){
        const q=GuildLife.clamp(at<6?(at-3)/3:left/2);
        if(q>0&&q<1)book(1417-115*q,379+163*q-36*sin(q*Math.PI),t,.74);
      }
    }
  }
  // Breaks away from the own place: a telescope, a fire, a cup on the sofa, notes on the knees.
  function pause(kind,t){
    if(kind==='gaze'){
      let px,py;
      for(let j=0;j<6;j++){
        const x=-40+j*16+sin(j*5)*5,y=-118+sin(j*17)*15,on=sin(t*2.2+j*1.3)>-.5;
        if(j)line(px,py,x,y,'#d9c5ff90',1);
        if(on)sparkle(x,y,j%2?ice:gold,3);px=x;py=y;
      }
    }else if(kind==='notes'){
      book(0,-21,t,.86);const x=9+sin(t*7)*6;line(x,-22,x+8,-42,ink,4);line(x,-22,x+8,-42,ivory,2);
    }else{
      const sip=max(0,sin(t*.9))**6;cup(27-13*sip,-30-24*sip,t);
      if(kind==='warm')for(let j=0;j<5;j++){const q=(t*.5+j*.2)%1;r(-34+j*17+sin(t*3+j)*4,-8-q*70,2,3,j%2?gold:'#ff9a4d')}
    }
  }
  function workbench(a,k,t){
    if(breaks.has(a.dest?.activity)){pause(a.dest.activity,t);return}
    if(a.dest?.activity==='taste'){
      circle(0,-21,29,9,ivory,ink,3);pill(-16,-33,33,13,'#cc5737');r(-13,-31,26,5,gold);
      const x=20+sin(t*4)*5,y=-36-14*Math.max(0,sin(t*4));
      line(28,-23,x,y,ivory,3);r(x-2,y-2,6,5,'#6aaa3c');
    }else if(k===7){
      book(0,-28,t,1.38);
      if(a.dest?.activity==='chart'){
        let px,py;
        for(let j=0;j<6;j++){
          const x=-36+j*15,y=-53+sin(j*17+t)*9;
          if(j)line(px,py,x,y,'#d9c5ff',1);
          sparkle(x,y,j%2?ice:gold,3);px=x;py=y;
        }
      }else if(k===7){
        const u=sin(t*4);
        if(a.dest?.activity==='shelf'){
          for(let i=0;i<4;i++){pill(-53,-13-8*i,29,8,ink);r(-51,-12-8*i,25,5,dyes[i][2])}
          book(-37,-53+u*10,t,.68);
        }else{line(10+u*8,-27,28+u*8,-56,ink,5);line(11+u*8,-29,29+u*8,-56,gold,3);pill(21+u*8,-60,10,16,ivory)}
      }
    }else if(k===6&&a.slot!==8){
      pill(-24,-26,48,16,ink);r(-21,-24,42,8,'#8a6490');r(-22,-28,44,5,'#f98c45');
      for(let j=0;j<5;j++)r(-12+j*6,-33+sin(t*5+j)*4,4,4,gold);
    }
  }
  // Desk duets and the six couriers use the same animation clock as the crew.
  function meeting(t,scene,region){
    const [bx,by]=HubWorld.anchors.command?.bell||[822,489];
    const nod=t-(scene.rung??-9),tilt=nod<1?round(2*sin(nod*19)*(1-nod)):0;
    if(scene.alert||scene.crash){
      light(bx,by,14+sin(7*t)*4,'#ffae3fa9');pill(bx-4+tilt,by-6,9,8,ink);r(bx-3+tilt,by-5,7,6,'#ff862c');
    }else{pill(bx-4+tilt,by-6,9,8,ink);r(bx-3+tilt,by-5,7,6,'#b07a3c');r(bx-2+tilt,by-5,2,4,'#e2b56c')}
    r(bx-5,by,11,2,gold);r(bx,by+2,2,2,ivory);
    if(!scene.lead&&!scene.aide)return;
    const plan=Math.floor(t/8)%9,beat=(t%8)/8,q=Math.sin(beat*Math.PI);
    const mail=scene.mail,d=mail?t-mail.at:9;
    const left=scene.lead?.state==='working'&&!scene.lead.away,right=scene.aide?.state==='working'&&!scene.aide.away;
    const tour=mail&&d<4.85,stamp=tour&&!mail.back&&d<1.4;
    const shine=scene.crash?'#ff6a62':stamp?gold:ice;
    const desk=HubWorld.anchors.command;
    for(const [x,y] of desk?.seals?.slice(0,scene.stamps)||[])sparkle(x,y,gold,2);
    if(left||right){
      light(767,478,45+7*q,shine+'45');
      for(const dir of [-1,1]){
        if(dir===-1?!left:!right)continue;
        const a=dir===-1?scene.lead:scene.aide;
        const u=GuildLife.clamp((beat-(dir>0?.06:0))*1.3);
        const reach=sin(Math.PI*u);
        const x=a.x-dir*(13+reach*(plan%2?13:9)),y=494-4*reach+sin(beat*25)*1.5;
        const arm=dyes[a.look.dye],sx=a.x-dir*9,sy=486+round((1-cos((t-(dir>0?.43:0))*1.57))*(dir<0?1:1.55))*1.5;
        const ex=sx-dir*4,ey=sy+5;
        for(const [width,c] of [[10,ink],[7,arm[1]],[3,arm[2]]]){
          limb(sx,sy,ex,ey,c,width);limb(ex,ey,x,y,c,width);
        }
        r(x+dir*3-1,y-3,2,6,gold);
        pill(x-4,y-4,8,8,ink);pill(x-3,y-3,6,6,skins[a.look.skin][2]);
        if(stamp&&mail.sender===a.id){
          const z=y+6-3*Math.abs(sin(d*3.85));
          pill(x-4,z-8,9,9,ink);pill(x-3,z-7,7,5,'#d54b3d');r(x-6,z,13,3,gold);
          if(d>.8)circle(x,z+2,1+(d-.8)*24,1+(d-.8)*8,null,'#fff9b5');
        }else if(dir===-1){
          const px=x+6+round(sin(beat*28)*2),py=y+6;
          const nib=region==='lab'?ice:region==='cave'?'#e6acff':gold;
          line(x-5,y-8,px,py,ink,4);line(x-5,y-8,px,py,nib,2);
          if(region==='guild')for(let j=0;j<5;j++)r(x-8+j,y-12+j,3,2,ivory);
          sparkle(px,py,nib,2);
        }else{
          const lx=x-7,ly=y-12+sin(t*4);
          line(x,y,lx,ly,gold,2);circle(lx,ly,6,6,'#58faff6a',ink,3);circle(lx,ly,6,6,null,gold);
          r(lx-3,ly-3,3,2,ivory);
        }
      }
    }
    if(!left||!right||tour||beat>.85)return;
    const x=767,y=473-11*q;
    if(plan>=6){
      const signal=region==='cave'?'#e9a1ff':region==='lab'?ice:gold;
      if(plan===6){
        // Plot a bearing. Two needles agree just before the dial sinks.
        circle(x,y,12,7,'#271d3b',signal);
        for(const d of [-1,1])line(x,y,x+d*10*cos(beat*5),y+d*6*sin(beat*5),d<0?signal:ivory,2);
        sparkle(x,y,ivory,2);
      }else if(plan===7){
        // Pass a sealed slip for countersigning.
        const u=x-15+30*GuildLife.clamp(beat*1.5),v=490-8*q;
        pill(u-9,v-6,19,13,ink);r(u-8,v-5,17,10,ivory);
        for(let j=0;j<3;j++)r(u-6,v-3+j*2,7-j,1,'#895144');
        if(beat>.4){pill(u+1,v-1,5,5,'#bd423b');sparkle(u+3,v,signal,2)}
      }else{
        // Align the two halves of a folding seal.
        for(const d of [-1,1]){
          const u=x+d*(3+10*(1-q));
          pill(u-3,y-8,7,16,ink);r(u-2,y-6,5,12,d<0?signal:ivory);
        }
        if(q>.88)sparkle(x,y,signal,6);
      }
    }else if(plan===0||plan===2){
      for(const side of [-1,1]){
        if(plan===0&&beat>.58&&side===1)continue;
        const col=side<0?gold:ice,l=side*14*cos(beat*Math.PI);
        line(x,489,x+l,y,col,1.5);line(x+l,y,x,y-9,col,1);
        sparkle(x+l,y,col,3);sparkle(x,y-9,ivory,3);
      }
    }else if(plan===1)book(x,y,t,.7);
    else if(plan===3)cup(789-46*GuildLife.clamp(beat*1.6),499,t);
    else if(plan===4){
      const shade=scene.sky?.look(t)==='rain'?ice:gold;
      light(x,y,25,shade+'79');pill(x-5,y-7,11,14,ink);pill(x-4,y-6,9,12,shade);r(x-1,y-5,3,8,ivory);
    }else{
      for(let i=0;i<6;i++)sparkle(x+cos(t+i*1.047)*16,y+sin(t+i*1.047)*9,i%2?gold:ice,2);
    }
  }
  function threads(actors,focus,t){
    const source=focus&&actors.find(a=>a.id===focus);
    if(!source)return;
    for(const a of actors){
      if(a.parentId!==focus&&source.parentId!==a.id)continue;
      const height=Math.min(110,Math.abs(a.x-source.x)*.25+39);
      // A thread of whole map pixels with a spark running along it.
      const n=Math.ceil(Math.hypot(a.x-source.x,a.y-source.y)/3)+24,run=Math.floor(t*n*.53)%n;let u,v;
      for(let i=0;i<=n;i++){
        const p=i/n,x=round(source.x+(a.x-source.x)*p),y=round(source.y+(a.y-source.y)*p-62-height*4*p*(1-p));
        if(x!==u||y!==v)r(x,y,2,2,'#ffd671a8');u=x;v=y;
        if(i===run)sparkle(x,y,ivory,2);
      }
    }
  }
  function courier(scene,t,actors){
    const m=scene.mail;
    if(!m)return;
    const a=actors.find(a=>a.id===m.sender),b=actors.find(a=>a.id===m.id);
    if(!a||!b)return;
    const h=t-m.at,p=GuildLife.clamp((h-.86)/2.95);
    const v=m.back?1-p:p;
    const x=a.x+(b.x-a.x)*v,y=a.y-30+(b.y-45-a.y)*v-81*4*v*(1-v);
    const c=m.back?ice:gold;
    if(h<.74)return;
    if(p===1){
      grid(x,y,()=>{
      const f=(h-3.81)/1.04;
      for(let j=0;j<7;j++){
        const u=j*tau/7;
        sparkle(x+cos(u)*(11+f*27),y+sin(u)*(8+f*21),j%2?c:ivory,2);
      }
      if(!m.back){
        if(b.job===1||b.job===4)circle(x,y,16+10*f,7+5*f,null,c);
        else if(b.job===5)familiar(6,t,x,y-14,.7);
        else if(b.job===3)circle(x,y-12,8,8,'#75ffbf5a',ice);
        else if(b.job===0){line(x,y,x+11,y-19,gold,3);pill(x+4,y-23,14,8,ink)}
        else if(b.job===7)book(x,y-12,t,.54);
        else if(b.job===6)familiar(1,t,x,y-14,.86);
        else{pill(x-12,y-6,24,13,ink);r(x-10,y-4,20,9,'#319da3');r(x-8,y-2,14,1,ice)}
      }
      });
      return;
    }
    light(x,y,23,c+'82');
    for(let j=1;j<=6;j++){
      const u=GuildLife.clamp(v+(m.back?1:-1)*j*.014);
      r(a.x+(b.x-a.x)*u,a.y-30+(b.y-45-a.y)*u-324*u*(1-u),2,2,j%2?c:ivory);
    }
    local(x,y,1,0,()=>pixel(1,()=>local(0,0,1,.15*sin(7*t),()=>{
      const w=sin(t*17)*7;
      if(m.kind===0){
        poly([[-13,-7],[13,0],[-11,7],[-6,0]],ivory,ink);
        poly([[-6,0],[-10,w-8],[9,0]],'#f3b35f',ink);
      }else if(m.kind===1)familiar(6,t,0,0,1.2);
      else if(m.kind===2)book(0,0,t,.68);
      else if(m.kind===3)familiar(8,t,0,0,1);
      else if(m.kind===4){
        for(const s of [-1,1])poly([[0,0],[s*12,w-4],[s*8,5]],ice,ink);
        sparkle(0,0,gold,5);
      }else{
        pill(-10,-6,20,13,ink);pill(-9,-5,18,11,ivory);
        line(-9,-5,0,2,'#a06535');line(9,-5,0,2,'#a06535');pill(-2,-1,5,5,'#f04c4e');
      }
    })));
  }


  // Where an agent belongs, and where its work goes on while it is away.
  function post(a){
    if(a.slot===8&&a.job!==6)return [121,716];
    const [x,y]=HubWorld.spots[a.slot];
    return a.state!=='working'?[x,y]:[x-(a.job===0?16:a.job>=3?9:0),y];
  }
  function position(a,t,crowd){
    if(a.pinned)return GuildLife.round(a,t)||{x:GuildLife.seats[a.role][0],y:507};
    // A new workplace comes first: straight there, breaks later.
    const fresh=t-a.called<26,visit=!fresh&&GuildLife.visit(a,t,crowd);
    if(visit)return visit;
    let [x,y]=post(a);
    if(a.slot===8&&a.job!==6)return {x,y};
    if(!fresh&&a.state==='done'){
      const phase=(t+a.seed%4)%32,turn=Math.floor((t+a.seed%4)/32),luck=k=>GuildPaths.dice(a.seed,turn,k);
      if(phase>8+2*luck(1)&&phase<22-2*luck(2)){
        if(a.slot===3)return {x:222,y:519};
        if(a.slot===5)return GuildLife.library(a,t,'rest'+turn,0,crowd);
        [x,y]=GuildPaths.settle(x+(luck(3)<.5?-1:1)*(28+22*luck(4)),y+24*(luck(5)-.5));
      }
    }
    return {x,y};
  }
  function advance(a,t,dt,snap=false,crowd){
    a.seed=Hall.hash(a.id)%401;
    a.size=a.pinned?.59:.52;
    const dest=position(a,t,crowd),gait=GuildPaths.gait(a);
    if(snap||a.x==null){
      gait.here=t-2;a.away=!!(a.pinned&&dest.activity);a.settled=true;a.vacant=null;
      a.x=dest.x;a.y=dest.y;a.walking=false;a.path=[];a.dest=dest;a.map=HubWorld.anchors.ground;return;
    }
    const map=HubWorld.anchors.ground;
    if(!a.dest||a.dest.x!==dest.x||a.dest.y!==dest.y||a.map!==map){
      if(!a.dest||a.dest.x!==dest.x||a.dest.y!==dest.y||a.path.length)a.path=GuildPaths.stroll(a,dest.x,dest.y);
      a.map=map;
    }
    a.dest=dest;
    GuildPaths.walk(a,dt,a.state==='done'?82:101,crowd);
    a.walking=a.path.length>0;
    if(a.walking)gait.here=t;
    a.away=!!(a.pinned&&(a.walking||dest.activity));
    // The work itself stays behind: from the first step away until the agent is back.
    const [hx,hy]=a.pinned?[a.x,a.y]:post(a),near=Math.hypot(a.x-hx,a.y-hy)<(stations(a)?96:16);
    if(a.state!=='working'||a.pinned||near&&(!a.walking||stations(a))){a.vacant=null;a.settled=near||a.settled&&a.state==='working'}
    else if(a.settled)a.vacant??=t;
  }
  // Cook and keeper have three stations in a row, all of them one workplace.
  const stations=a=>a.job===6&&a.slot===8||a.job===7&&a.slot===10;
  // A second craft motion breaks up long builds. Never changes the agent's state.
  function finishCraft(k,t,p){
    const wave=sin(p*Math.PI);
    if(k===0){
      // Inspect the edge of the blade above the anvil, then lower it.
      local(37,-30,1,-1.32+.93*wave,()=>{
        light(0,-47,38,'#ffb64370');
        poly([[-6,-13],[-5,-62],[0,-74],[6,-62],[6,-13]],'#9ebacb',ink,3);
        poly([[0,-14],[0,-72],[5,-61],[5,-14]],ivory);
        r(-14,-15,29,5,ink);r(-12,-15,25,3,gold);
        r(-3,-10,6,15,ink);r(-1,-9,3,12,'#c85241');r(-3,4,7,4,gold);
        sparkle(3,-19-40*wave,ivory,5);
      });
    }else if(k===1){
      // Weave two threads of light into a little familiar.
      for(let j=0;j<16;j++){
        const q=j/15;
        for(const dir of [-1,1])r(cos(q*6+t*4)*dir*44*(1-q),-41-q*82*wave,3,3,dir>0?ice:gold);
      }
      familiar(6,t,0,-45-82*wave,1+wave*.95);
    }else if(k===2){
      // Exploded view of a rotor, followed by alignment and a scan.
      for(let d=-1;d<=1;d++){
        const y=-118+d*22*wave;
        circle(0,y,34,10,'#149ab638',ice,2);
        for(let j=0;j<6;j++){
          const u=j*tau/6+t*(2+d);r(cos(u)*31-3,y+sin(u)*9-2,6,4,d?gold:ice);
        }
      }
      const scan=-104+86*p;
      r(-66,scan,132,2,'#a1ffedaa');light(0,scan,53,'#2bffee6a');
    }else if(k===3){
      local(42,-58,1,-1.7*wave,()=>{
        pill(-9,-21,19,20,ink);pill(-8,-20,17,17,'#c1549b');
        r(-4,-4,8,8,ivory);r(-7,-17,4,4,ivory);
      });
      if(wave>.62)for(let i=0;i<5;i++){
        const q=(t*2+.2*i)%1;
        r(47-16*q,-58+24*q,4,4,'#ff99c1');
      }
    }else if(k===4){
      for(let i=0;i<7;i++){
        const u=i*12-47,v=-96+sin(i*7+t*.6)*14*wave;
        if(i)line(u-12,-96+sin((i-1)*7+t*.6)*14*wave,u,v,'#d1a8ff',2);
        sparkle(u,v,gold,4);
      }
    }else if(k===5){
      for(let j=0;j<7;j++){
        const u=j*2.4;
        const x=36+cos(u)*21,y=-43+sin(u)*18+(1-wave)*8;
        if(j/10<wave){pill(x-5,y-5,11,10,j%2?'#ef5588':gold);r(x-2,y-2,5,5,ivory)}
      }
      familiar(2,t,38+sin(t*4)*23,-80,1.35);
    }
  }
  // The craft without its master: the whole set works on by itself and a small helper minds it.
  function flames(x,y,w,h,t,n=7){
    for(let j=0;j<n;j++){
      const q=(t*1.7+j*.37)%1,u=x-w/2+w*(j+.5)/n,k=h*(.55+.45*sin(t*9+j*2.4))*(1-abs(j-(n-1)/2)/n);
      r(u-3,y-k,6,k,'#ff5a26');r(u-2,y-k*.72,4,k*.72,'#ff9d2e');r(u-1,y-k*.4,2,k*.4,ivory);
      if(j%2)r(u+sin(q*9+j)*4,y-k-q*h*.9,2,3,q>.6?'#ff7038':gold);
    }
  }
  const abs=Math.abs;
  function steam(x,y,t,c='#fff3d6',n=5,s=1){
    for(let j=0;j<n;j++){const q=(t*.42+j/n)%1;circle(x+sin(q*7+j*2)*7*s,y-q*52*s,(4+q*9)*s,(3+q*7)*s,c+(q<.3?'70':q<.65?'48':'22'))}
  }
  function process(k,t,q){
    const w=GuildPaths.pulse(t,k*7+3).t,bob=sin(t*2.2)*4;
    if(k===0){
      smithBack(t);
      // A brazier with a blade in the coals, and the hammer that strikes on its own.
      pill(-46,-17,40,18,ink);r(-43,-15,34,12,'#4d3a4c');for(let j=0;j<5;j++)r(-41+j*7,-14,4,9,'#6d5060');
      light(-26,-30,64,'#ff7a2c70');flames(-26,-15,32,30,t);
      line(-26,-18,-48,-46,ink,6);line(-26,-18,-48,-46,'#ff9a3c',3);r(-52,-51,9,7,'#8d5136');
      r(48,-64,32,5,ink);r(49,-63,30,3,sin(t*5)>0?'#ff7b30':'#ffb04a');r(56,-63,14,2,ivory);
      const p=smithPose(w);hammer(w,p);familiar(1,t,p.right[0]*2.6-16,(p.right[1]+p.bend)*2.6-2,1.5*q);
      return;
    }
    if(k===1){
      // A pillar of light in even steps.
      for(let j=0;j<9;j++)r(-34,-150+j*16.3,68,17,'#d490ff'+(8+j*13).toString(16).padStart(2,'0'));
      runeWheel(t*1.5);magic(t);
      for(let j=0;j<12;j++){const v=(t*.5+j/12)%1,u=j*2.4+t*1.4;sparkle(cos(u)*(58-v*34),-8+sin(u)*14-v*126,j%3?'#f3abff':ivory,2+(1-v)*3)}
      familiar(6,t,cos(t*1.3)*52,-92+sin(t*1.3)*16,1.5*q);
      return;
    }
    if(k===2){
      holo(t);
      // A machine is put together from the inside out, over and over.
      const p=(t%9)/9,up=GuildLife.clamp(p*3),lock=GuildLife.clamp(p*3-1.2),run=GuildLife.clamp(p*3-1.9);
      pill(-34,-14,69,15,ink);r(-31,-12,63,9,'#28586c');r(-31,-12,63,2,ice);
      for(let i=0;i<3;i++)r(-24+i*20,-7,9,3,Math.floor(t*3)%3===i?gold:'#5fd3dd');
      local(0,-39,1,run*t*5,()=>{for(let i=0;i<8;i++)local(0,0,1,i*tau/8,()=>r(-3,-22-(1-lock)*16,7,9,i%2?'#e7a94c':'#ffd27a'));circle(0,0,16*up,16*up,'#b8743a',ink,3);circle(0,0,8*up,8*up,'#5fe9f2',ivory,2)});
      for(const d of [-1,1]){
        const x=d*(46+sin(t*1.7+d)*7),y=-52+cos(t*2.1+d*2)*12;
        r(x-9,y-8,19,2,sin(t*40)>0?'#dffcff':'#7bb7c4');pill(x-6,y-6,13,10,ink);r(x-4,y-4,9,6,'#f0a541');r(x-d*2-1,y-3,3,3,ice);
        if(run<.1){line(x-d*5,y+3,d*13,-39,'#8ffcff',1.6);light(d*13,-39,16,'#a8ffffb0');for(let j=0;j<5;j++){const f=(t*3+j*.2)%1;r(d*13+d*f*17+j*2-4,-39+f*f*26-j,2,2,j%2?gold:ivory)}}
      }
      return;
    }
    if(k===3){
      const hues=[['#48e98a','#b6ff9c'],['#ff6fb0','#ffc4dd'],['#55c8ff','#c8f4ff'],['#ffb340','#ffe9a0']],turn=Math.floor(t/4.5),f=t/4.5-turn,[c,hi]=hues[turn%4];
      circle(0,2,58,11,'#210f2d70');light(0,-34,92,c+'66');flames(0,0,46,17,t,8);
      for(const d of [-1,1])r(d*24-3,-10,6,12,ink);
      pill(-34,-38,69,32,ink);pill(-31,-36,63,27,'#4a4462');r(-27,-31,6,16,'#8580a6');r(-20,-12,40,3,'#332c49');
      pill(-38,-44,77,10,ink);r(-35,-42,71,6,'#6d6788');circle(0,-41,32,6,c,hi,1.5);
      for(let j=0;j<11;j++){const v=(t*.75+j*.17)%1,z=2+j%3*1.6;circle(sin(j*9+t)*25,-44-v*(26+j%4*13),z*(1+v),z*(1+v),c+'9c',hi,1.2)}
      if(f<.22)for(let j=0;j<14;j++){const u=j*tau/14;sparkle(cos(u)*(14+f*170),-58-f*120+sin(u)*(9+f*90),j%2?hi:ivory,4)}
      // Two flasks feed it through a glass coil.
      for(const d of [-1,1]){
        const x=d*57,y=-24+(d>0?bob:-bob)*.4,v=hues[(turn+(d>0?1:2))%4];
        pill(x-13,y+22,27,5,ink);r(x-1,y+8,3,15,'#8a5a44');circle(x,y,14,14,'#dffcff35','#e9ffff',2);circle(x,y+5,11,7,v[0]+'e0');pill(x-4,y-24,9,12,'#e4fbff70');r(x-5,y-26,11,3,gold);
        line(x,y-26,x*.86,-72,'#cfeff5',2);line(x*.86,-72,d*18,-66,'#cfeff5',2);line(d*18,-66,d*14,-48,'#cfeff5',2);
        const m=(t*.8+(d>0?.5:0))%1;m<.5?r(x-d*m*16-1,y-26-m*92,4,5,v[1]):r(d*(49-(m-.5)*66)-1,-72+(m-.5)*44,4,5,v[1]);
      }
      steam(0,-52,t,hi,4,.9);familiar(8,t,30,-100+bob,1.3*q);
      return;
    }
    if(k===4){
      light(0,-58,118,'#ffd06a55');circle(0,-3,84,22,'#1f2368b0','#8f9cff',2);circle(0,-3,64,16,null,'#5d6be0',1.2);
      for(let j=0;j<12;j++){const u=j*tau/12+t*.1;line(cos(u)*66,-3+sin(u)*17,cos(u)*82,-3+sin(u)*21,j%3?'#8f9cff':gold,j%3?1:2)}
      // Planets go round a small sun: the far half of an orbit lies behind it.
      const globe=[[31,.9,'#ff9c6a',5],[48,.55,'#7fe6ff',7],[67,.34,'#d6a4ff',8]];
      for(const [d] of globe)circle(0,-46,d,d*.36,null,'#ffe0918c',1.4);
      const ball=front=>{for(const [d,v,c,z] of globe){const u=t*v*2+d;if(sin(u)>0!==front)continue;const x=cos(u)*d,y=-46+sin(u)*d*.36;light(x,y,z*2.6,c+'90');circle(x,y,z,z,c,ink,2);r(x-z*.5,y-z*.6,z*.6,2,ivory);if(z===8)circle(x,y,14,4,null,'#ffe3a8',1.6)}};
      ball(false);light(0,-46,44,'#ffcf5cc8');circle(0,-46,15+sin(t*3),15+sin(t*3),'#ffb23e',ivory,2.5);circle(-3,-49,7,7,'#fff0b0');ball(true);
      r(-3,-31,7,26,ink);r(-1,-31,3,26,gold);
      // A constellation is found star by star.
      const p=(t%8)/8*8.5,at=j=>[-66+j*22+sin(j*5)*5,-122+sin(j*17)*17];
      for(let j=0;j<7;j++){if(j>p)break;const [x,y]=at(j);if(j){const [u,v]=at(j-1),f=GuildLife.clamp(p-j);line(u,v,u+(x-u)*f,v+(y-v)*f,'#cdb7ff',2)}sparkle(x,y,j%2?ice:gold,4+(p-j<.5?6:0))}
      familiar(3,t,62,-88+bob,1.5*q);
      return;
    }
    if(k===5){
      const p=(t%10)/10,grow=GuildLife.clamp(p*2.1),bloom=GuildLife.clamp(p*3-1.5),fade=GuildLife.clamp(p*7-6);
      light(0,-40,104,'#8dff7a4c');circle(0,-3,78,20,'#2f8f4a5c','#b9ff8c',2);
      for(let j=0;j<10;j++){const u=j*tau/10-t*.35;local(cos(u)*78,-3+sin(u)*20,1,u,()=>{r(-5,-2,10,4,'#5fc25a');r(-3,-2,6,1,'#d2ff9a')})}
      pill(-27,-22,55,24,ink);r(-24,-20,49,18,'#a4583a');r(-24,-20,49,4,'#e08a52');r(-21,-23,43,4,'#4f3028');
      const h=72*grow,stem=j=>sin(j*.05+t*1.1)*j*.07;
      for(let j=0;j<h;j+=3)r(stem(j)-2,-24-j,5,4,j%2?'#3f9a48':'#6cc65a');
      for(let j=0;j<5;j++){const y=12+j*13;if(h<y)break;const n=min(1,(h-y)/12)*(17-j*2),d=j%2?1:-1,x=stem(y);poly([[x,-24-y],[x+d*n*.6,-32-y],[x+d*n,-27-y+sin(t*3+j)*2],[x+d*n*.5,-22-y]],j%2?'#7ed45c':'#4cae50','#1c5a35',1.5)}
      const top=stem(h),y=-26-h;
      if(bloom>0)for(let j=0;j<8;j++){const u=j*tau/8+t*.3,d=13*bloom+fade*34;circle(top+cos(u)*d,y+sin(u)*d*.9+fade*fade*26,7*bloom*(1-fade*.6),6*bloom*(1-fade*.6),j%2?'#ff8bc2':'#ffb9da','#a53d78',1.4)}
      if(grow>.6)circle(top,y,6,6,gold,'#a0601f',1.5);
      // The can tips by itself while the plant is still small.
      const pour=p<.5?1:0,cx=48,cy=-86+bob;
      local(cx,cy,1,-.55*pour,()=>{pill(-12,-9,25,20,ink);r(-10,-7,21,15,'#4fa7c4');r(-10,-7,21,3,'#b5f0ff');line(-11,2,-25,-7,ink,6);line(-11,2,-25,-7,'#4fa7c4',3);circle(13,0,7,8,null,ink,3)});
      if(pour)for(let j=0;j<9;j++){const v=(t*1.8+j/9)%1;r(cx-27-v*13+j%3*3,cy+8+v*58,2,5,'#9beaff')}
      for(const d of [-1,1]){const x=d*(44+sin(t*1.3+d)*14),b=-58+cos(t*1.7+d*2)*24,z=3+abs(sin(t*10+d))*6;poly([[x,b],[x-z,b-6],[x-z,b+4]],d>0?gold:'#ff9ad0',ink,1);poly([[x,b],[x+z,b-6],[x+z,b+4]],d>0?gold:'#ff9ad0',ink,1);r(x-1,b-4,2,8,ink)}
      familiar(6,t,-46,-98+bob,1.4*q);
      return;
    }
    if(k===6){
      circle(0,2,62,11,'#210f2d70');light(0,-28,92,'#ff93406a');
      for(const d of [-1,1]){line(d*42,2,d*30,-92,ink,6);line(d*42,2,d*30,-92,'#94583c',3)}line(-33,-90,33,-90,ink,6);line(-33,-90,33,-90,'#c0794a',3);line(0,-88,0,-56,'#8d8799',2);
      for(let j=-1;j<2;j++){pill(j*15-11,-4,23,8,ink);r(j*15-9,-3,19,4,'#7a4630')}
      flames(0,-3,50,30,t,9);
      pill(-31,-54,63,32,ink);pill(-28,-52,57,27,'#3f3a52');r(-24,-47,6,16,'#7f789b');pill(-35,-58,71,9,ink);r(-32,-56,65,5,'#6a6484');circle(0,-55,29,5,'#e2813c','#ffcf74',1.4);
      for(let j=0;j<6;j++)r(-20+j*8+sin(t*3+j)*3,-58+sin(t*4+j*2)*2,5,4,['#ed5732','#8dda48',gold][j%3]);
      const u=sin(t*2.6)*19;line(u,-56,u*.5+9,-98,ink,6);line(u,-56,u*.5+9,-98,'#d59457',3);
      for(let j=0;j<4;j++){ // vegetables jump into the pot one after another
        const v=((t*.62+j*.25)%1),x=-62+62*v*1.05,y=-8-sin(v*PI2)*96+v*-40;if(v<.93){const c=['#ed5732','#8dda48','#ffb03a','#f7e7b6'][j];pill(x-5,y-5,11,11,ink);r(x-3,y-3,7,7,c);r(x-1,y-8,3,4,'#5fae3e')}else sparkle(3,-62,ivory,7)
      }
      pill(-80,-14,32,14,ink);r(-78,-12,28,10,'#b57442');r(-78,-12,28,2,'#f0b36c');for(let j=0;j<5;j++)r(-76+j*5,-17+j%2,5,5,['#ed5732','#8dda48','#ffb03a'][j%3]);
      steam(0,-62,t,'#fff3d6',6,1.15);familiar(5,t,40,-104+bob,1.5*q);
      return;
    }
    // The archive: a grimoire writes itself while other volumes find their place.
    light(0,-52,104,'#c99bff55');circle(0,-3,74,19,'#4a2c8a6e','#d9b0ff',2);circle(0,-3,56,14,null,'#ffe08a90',1.2);
    pill(-17,-9,35,11,ink);r(-14,-7,29,6,'#8a5638');r(-4,-36,9,28,ink);r(-2,-36,5,28,'#b3754a');pill(-25,-43,51,9,ink);r(-22,-41,45,4,'#d89a5a');
    book(0,-54,t,1.9);
    const x=-20+((t*13)%40),y=-68+Math.floor(t*13/40)%3*6;
    line(x,y,x+13,y-27,ink,5);line(x+1,y-2,x+13,y-27,ivory,3);r(x+9,y-31,9,10,'#f6eaff');sparkle(x,y,gold,4);
    for(let j=0;j<9;j++){const v=(t*.4+j/9)%1;local(sin(j*7+v*4)*32,-70-v*66,1,sin(j+v*3)*.5,()=>{const c=j%2?gold:'#e4c4ff';if(j%3===0){r(-3,-4,2,8,c);r(-1,-1,3,2,c);r(2,-4,2,8,c)}else if(j%3===1){r(-3,-4,7,2,c);r(0,-4,2,8,c)}else{r(-3,-4,2,8,c);r(-3,-4,6,2,c);r(-3,2,6,2,c)}})}
    for(let j=0;j<4;j++){const u=t*.9+j*tau/4,d=64+sin(t+j)*5;const by=-52+sin(u)*19;light(cos(u)*d,by,18,'#dca7ff70');book(cos(u)*d,by,t+j,.72)}
    for(const [d,n] of [[-1,4],[1,3]])for(let i=0;i<n;i++){pill(d*52-14,-8-7*i,29,8,ink);r(d*52-12,-7-7*i,25,5,dyes[(i+(d>0?2:0))%6][2]);r(d*52-8,-7-7*i,3,5,gold)}
    familiar(9,t,34,-108+bob,1.4*q);
  }
  const PI2=Math.PI;
  // The set stands in the same spot with its master and without. Forge, circle and hologram
  // surround the master, everything else has its place on the right.
  // One pixel of a craft is one pixel of the map.
  const grain=globalThis.__grain||1;
  function setup(a,t,q){
    const side=a.job>2&&!stations(a);
    pixel(grain,()=>local(side?46:0,0,side?.84:1,0,()=>process(a.job,t+a.seed*.31,q)));
  }
  function drawProcess(a,t){
    const [x,y]=post(a);
    local(x,y,.52,0,()=>{if(a.job<3)pixel(grain,()=>circle(0,2,50,11,'#210f2d70'));setup(a,t,GuildLife.clamp((t-a.vacant)/.7))});
  }
  function drawActor(a,t,company,scene,region){
    const mood=scene?.sky?.look(t);
    a.tint=hush?null:mood==='night'?'#7560dd1c':mood==='rain'?'#468ada14':null;
    a.gaze=a.pinned&&sin((t+(a.role==='lead'?.35:0))*1.57)>-.33?(a.role==='lead'?1:-1):0;
    const top=a.dest?.thing?.act==='board'&&!a.walking; // a companion does not hide the board
    if(a.charm)familiar(a.charm,t+a.seed,a.x+(top?25:a.role==='aide'?31:-31),a.y-(top?84:43),.94);
    local(a.x,a.y,a.size,0,()=>{
      circle(0,2,43,10,'#210f2d89');
      if(a.pinned&&!a.away){
        const side=a.role==='lead'?1:-1;
        const beat=t-(side<0?.43:0),busy=a.state==='working';
        const wave=busy&&scene?.mail?.sender===a.id&&t-scene.mail.at<1.65;
        const bend=busy?round((1-cos(beat*1.57))*(side===1?1:1.55)):0;
        local(0,0,2.6,0,()=>person(a,t,{bend,deskArm:busy?side:0,
          right:[12,wave?-23:-10+round(sin(beat*3)*2)],left:[-12,wave?-23:-10+round(sin(beat*3)*2)]},.025*side*bend));
        if(a.state!=='working')lit(()=>bubble(a.state,t));
        return;
      }
      const mobile=a.state==='working'&&!a.pinned&&(a.walking||a.dest?.activity==='errand');
      const activity=a.dest?.activity,guest=(activity==='browse'||activity==='read'||activity==='taste'||activity==='curio'||breaks.has(activity))&&!a.walking;
      const k=mobile||a.walking||guest||a.state!=='working'?-1:a.job;
      const gait=a.gait||{},stepping=a.walking&&!(gait.v<9),work=GuildPaths.pulse(t,a.seed),w=work.t;
      let p={walk:stepping,phase:(gait.step||0)*.128};
      // Eyes follow the way, a stop is for looking round, and going away shows the back.
      a.back=a.walking?!!gait.up&&stepping:guest&&(activity==='gaze'||activity==='warm'&&a.y<500);
      a.gaze=a.back?0:a.walking?(stepping?(Math.abs(gait.hx)>.4?Math.sign(gait.hx):0):gait.look):work.idle?work.look:GuildPaths.glance(t,a.seed);
      const lean=stepping?.05*gait.hx*min(1,gait.v/100)+.018*sin(gait.step*.064):0;
      if(k===0){pixel(grain,()=>smithBack(t));p=smithPose(w)}
      if(k===1){pixel(grain,()=>runeWheel(t));p={left:[-14,round(-16+sin(w*3)*3)],right:[14,round(-16+cos(w*2.3)*3)]}}
      if(k===2)p={left:[-11,-14],right:[13,round(-18+sin(w*3)*4)]};
      if(k>=3)p={right:[12,round(-14+sin(w*3)*2+sin(w*1.3))]};
      if(k===6){
        const tossing=a.dest?.activity==='saute';
        p={bend:round(1.2+sin(t*6)),left:[-12,-12+round(3*sin(t*5))],right:[13,-12+round(5*sin(t*(tossing?5:7)))]};
      }
      if(k===7||guest)p={left:[-10,-11],right:[10,-12+round(2*sin(w*4))],bend:2};
      const thing=guest&&a.dest.thing,age=t-(gait.here??t),left=(a.dest?.until??t+9)-t,look=thing&&[(thing.look[0]-a.x)/(a.size*2.6),(thing.look[1]-a.y)/(a.size*2.6)];
      if(guest&&activity==='browse'){
        a.gaze=age<1.4?(age<.7?-1:1):0;a.back=age>1.4;
        p={right:[10,-12-round(14*max(0,sin((age-1.4)*2.24)))],bend:1};
      }
      if(guest&&activity==='read'){
        a.gaze=t%2.6<.65?1:0;
        p={sit:age>.28,bend:2+round(sin(t*2)),left:[-10,-10],right:[10,-10-round(3*max(0,cos(t*2.42)))]};
      }
      if(thing){p=GuildCurios.pose(thing,age,left,w,...look);a.back=!!p.back;a.gaze=p.back?0:p.gaze||0}
      if(stepping&&gait.hail>0)p.right=[13,-25+round(2*sin(t*13))];
      if(guest&&breaks.has(activity)){
        const sip=max(0,sin(t*.9))**6;
        p=activity==='gaze'?{right:[13,-21],left:[-9,-12],bend:round(sin(t*1.3))}:activity==='notes'?{sit:true,left:[-9,-9],right:[round(8+sin(t*7)*2),-10],bend:1}
          :{sit:activity==='coffee',left:[-9,-8],right:[round(10-4*sip),round(-11-9*sip)]};
      }
      if(!guest&&k<0&&!a.walking&&a.state!=='done')p.right=[12,-21+round(sin(t*5)*2)];
      const phase=(t+4*k+a.seed*2.3)%19;
      const finishing=k>=0&&k<6&&phase>=14.5;
      if(finishing)p={left:[-13,-14],right:[15,-14-round(4*sin(Math.PI*(phase-14.5)/4.5))]};
      if(k>=3&&!stations(a))setup(a,t,0);
      local(0,0,2.6,0,()=>person(a,t,p,k===6?.065+.06*sin(t*5):lean));
      if(thing){
        if(thing.act==='gaze')pixel(grain,()=>pause('gaze',t));else local(0,0,2.6,0,()=>pixel(0,()=>GuildCurios.draw(kit,thing,age,left,t,...look,region),false));
        return;
      }
      pixel(grain,()=>{
      if(activity==='browse'&&guest){
        if(age>1.75)book(23,-54+25*GuildLife.clamp((age-1.75)/.9),t,.72);
        return;
      }
      if(activity==='read'&&a.walking){pill(12,-42,22,28,ink);r(14,-40,18,24,'#923357');r(16,-39,2,22,gold);r(20,-35,10,3,ivory);return}
      if(mobile&&a.job!==6)carry(a.job,t);
      if(mobile&&a.job===6){
        pill(10,-20,26,11,ink);pill(12,-18,22,7,'#bb6640');r(17,-23,10,6,gold);r(25,-22,6,4,'#a7dd61');
      }
      if(k===0&&!finishing)hammer(w,p);
      if(k===1&&!finishing)magic(t);
      if(k===2&&!finishing)holo(t);
      if(finishing)finishCraft(k,t,(phase-14.5)/4.5);
      if(k>=6||guest)workbench(a,k,t);
      });
      if(guest)return;
      if(k<0&&!a.walking&&!mobile){
        if(a.state!=='done')lit(()=>bubble(a.state,t));
        else if(company&&((Math.floor(t/2)+a.slot)%2===0))lit(()=>bubble('done',t));
        else{
          r(17,-24,14,12,ink);r(18,-23,11,9,ivory);r(19,-22,9,2,'#784032');
          for(let i=0;i<4;i++)r(28+sin(t*2+i)*3,-30-i*4,2,3,'#ffedc489');
        }
      }
    });
  }
  // Small encounters in the outlying rooms. Only draw a sprite near the viewport.
  // Only linked or designated team members take the two command seats.
  function cup(x,y,t){
    r(x-5,y-1,11,3,ink);pill(x+2,y-7,5,5,gold);
    pill(x-5,y-8,10,8,ink);pill(x-4,y-7,8,6,ivory);
    r(x-3,y-7,6,2,'#8e3934');r(x-3,y-3,2,2,'#ce7650');
    for(let j=0;j<6;j++)r(x+sin(t*4+j)*2,y-10-j*1.5,2,2,'#fff7cb99');
  }
  function bot(x,y,t,type,loaded=false){
    local(x,y,1.22,0,()=>{
      const trash=type==='bin',broom=type==='clean';
      const p=trash?['#733b4e','#e27344','#ffd069']:broom?['#216477','#59bab1','#d4ffe2']:['#915136','#ffb647','#fff6c7'];
      circle(0,0,15,4,'#28173685');
      for(const side of [-1,1]){
        const dx=side*8;
        pill(dx-4,-7,8,8,ink);r(dx-2,-6,4,6,'#52405a');
        r(dx-2,-5+Math.floor(t*11)%4,4,1,'#a3988d');
      }
      let v=-2+round(Math.sin(t*6));
      local(0,v,1,0,()=>{
        pill(-10,-15,21,13,ink);pill(-8,-14,17,11,p[0]);pill(-7,-13,15,8,p[1]);
        for(let x of [-12,9])pill(x,-13,4,8,ink);
        pill(-12,-24,24,17,ink);pill(-10,-23,20,14,p[1]);r(-8,-23,15,2,p[2]);
        pill(-9,-19,18,9,'#202337');r(-7,-19,14,1,p[0]);
        for(let j of [-4,3])pill(j-1,-16,3,sin(t*3)>.95?1:4,loaded?gold:ice);
        r(-1,-5,3,2,ivory);
        if(trash){
          pill(-14,-28,28,7,ink);r(-12,-25,24,3,gold);r(-10,-27,20,2,'#583348');
          if(loaded)r(-4,-29,9,3,ivory);
        }else if(broom){
          r(-1,-30,2,8,ink);pill(-3,-32,6,5,'#ff8160');
          r(10,-11,6,4,p[1]);
          const b=17+sin(t*14)*3;
          line(14,-15,b,1,gold,2);pill(b-7,-1,14,4,ink);r(b-6,0,12,2,ice);
        }else{
          pill(-11,-28,20,6,ink);r(-9,-27,17,3,'#b93842');r(-6,-29,11,2,gold);
          for(const side of [-1,1])r(side*4-2,-8,5,4,'#d93936');
          r(12,-14,5,4,gold);r(11,-16,17,3,ink);r(11,-16,17,1,gold);
          cup(19,-17,t);
        }
      });
    });
  }
  // The five zones on the map of the command desk, in the places they have in the hub:
  // the hall in the middle, the forge and the library beside it, the observatory above, the yard below.
  const plots=[[-13,-28,27,7],[-30,-28,16,7],[15,-28,16,7],[-22,-32,45,3],[-22,-20,45,3]];
  function deskMap(t,zones,region){
    const [idle,wall]=region==='lab'?['#2b4a63','#6fa9c4']:region==='cave'?['#4d3a63','#a47fc4']:['#d3a662','#8d5a34'];
    plots.forEach(([x,y,w,h],i)=>{
      const state=zones?.[i]?.state,pulse=.5+.5*sin(t*4.2);
      if(state==='waiting')light(x+w/2,y+h/2,13+3*pulse,'#ffb23c77');
      r(x-1,y-1,w+2,h+2,wall);
      r(x,y,w,h,state==='waiting'?(pulse>.35?'#ffb43e':'#e2822b'):state==='working'?'#3fbf87':state==='done'?'#6f8ad6':idle);
      if(state)r(x,y,w,1,state==='waiting'?'#ffe9ae':state==='working'?'#a5f3cb':'#b8c8ff');
      // One light for everybody at work there, running along the plot.
      for(let j=0;state==='working'&&j<min(4,zones[i].working);j++)r(x+1+round((t*5+j*w/4+i*3)%(w-3)),y+(h>4?3:1),2,h>4?2:1,'#f2fff4');
      if(state==='waiting'&&h>4){r(x+(w>>1),y+1,2,3,ink);r(x+(w>>1),y+5,2,1,ink)}
    });
  }
  function atlas(t,scene,region){
    const {lerp,clamp}=GuildLife;
    const phase=t%18;
    local(766,526,1,0,()=>{
      const lab=region==='lab',cave=region==='cave';
      const [base,edge,top,trim,lamp]=lab?['#19334c','#43567a','#233d54','#9fc9de',ice]:
        cave?['#302340','#604565','#4b314d','#c492af','#eca8ff']:['#542333','#ad5333','#a55632',gold,'#a7f8bc'];
      circle(0,2,90,15,'#1b123482');
      for(const x of [-77,-65,59,71]){
        pill(x,-10,10,18,ink);r(x+2,-9,6,14,base);r(x+2,0,6,2,trim);
      }
      pill(-84,-28,168,28,ink);pill(-82,-25,164,23,base);
      for(let j=-76;j<=56;j+=22){
        pill(j,-14,19,10,edge);r(j+1,-13,17,7,base);
        if(lab){
          for(let i=0;i<4;i++)r(j+3+i*3,-11,2,3,i<2+sin(t*2+j)?lamp:edge);
        }else if(cave){
          for(let i=-2;i<=2;i++)r(j+8-Math.abs(i),-9+i,3+Math.abs(i)*2,1,i<0?lamp:trim);
        }else{r(j+7,-11,5,2,gold);r(j+9,-10,1,3,trim)}
      }
      pill(-88,-34,176,18,ink);r(-86,-32,172,14,edge);r(-85,-31,170,11,top);
      r(-84,-31,168,1,trim);r(-85,-19,170,1,trim);
      for(const j of [-82,77]){r(j,-19,5,17,ink);r(j+1,-20,3,16,trim);r(j+2,-18,1,13,edge)}
      pill(-35,-33,72,18,ink);r(-33,-32,68,15,lab?'#112437':cave?'#362342':'#ffdf98');
      if(lab){
        // A scanning table with two banks of keys.
        for(let j=-30;j<34;j+=6)r(j,-31,1,13,'#32506a');
        for(const x of [-69,45]){
          pill(x,-31,24,11,ink);
          for(let j=0;j<12;j++)r(x+2+(j%6)*3,-29+Math.floor(j/6)*4,2,2,j===Math.floor(t*4)%12?ice:trim);
        }
      }else if(cave){
        for(const x of [-56,56]){
          pill(x-10,-28,21,9,ink);
          for(let j=-2;j<=2;j++){
            const h=14-3*Math.abs(j)+round(sin(t*2+j));
            r(x+4*j,-25-h,4,h,base);r(x+4*j,-24-h,2,h-2,lamp);r(x+4*j,-25-h,1,3,ivory);
          }
        }
      }else{
        for(let j=0;j<3;j++){pill(-60-j,-30-j*2,22,11,ink);r(-59-j,-29-j*2,20,9,ivory)}
        for(let j=0;j<3;j++)r(-58,-32+2*j,7+j*2,1,'#a36842');
        pill(-74,-35,7,9,ink);r(-73,-32,5,3,'#824eb9');cup(57,-26,t);
        for(const x of [-35,34]){r(x,-34,4,18,'#e19c4e');r(x+1,-34,2,17,ivory)}
      }
      deskMap(t,scene.zones,region);
      // Projection is stowed when the pair are using a physical instrument.
      if(Math.floor(t/8)%9<3&&(scene.lead||scene.aide)){
        light(1,-35,34,lamp+'56');
        for(let j=0;j<3;j++){
          const x=j*16-16,y=-33-8*(j%2)+sin(t*2)*2;
          line(x,-23,x,y,lamp+'ad',1);sparkle(x,y,j===Math.floor(t)%3?ivory:lamp,3);
        }
      }
    });
    meeting(t,scene,region);
    if(!scene.lead||scene.lead.state!=='working'||scene.lead.away)return;
    if(phase>5.3&&phase<7.9){
      const y=438+sin(t*4)*2;light(724,y,20,'#ffd452a0');
      pill(718,y-8,13,13,ink);pill(719,y-7,11,11,gold);pill(723,y-6,5,6,ivory);r(722,y+4,6,4,ink);r(723,y+5,4,1,gold);
      for(let i=-2;i<=2;i++)r(724+sin(i*.8)*12,y-cos(i*.8)*12,2,3,ivory);
    }
  }
  function incident(scene,t){
    if(!scene.crash)return;
    const {x,y,at}=scene.crash,p=t-at;
    const radius=GuildLife.clamp(p*2)*GuildLife.clamp((5.1-p)/1.9);
    if(radius>.02){
      circle(x,y,23*radius,6*radius,'#411a43a5');
      circle(x,y-1,20*radius,5*radius,'#75d9db',ice);
      for(let j=0;j<6;j++)r(x+sin(j*11)*19*radius,y+cos(j*9)*7*radius,4,2,ivory);
    }
    if(p<1.2){
      for(let j=0;j<11;j++)r(x+cos(j*13)*p*30,y-(16+j*2)*sin(p*2.6),3,3,j%2?ice:gold);
      sparkle(x,y-32,ivory,6);
    }
    if(p>.6){
      const d=1-Math.min(GuildLife.clamp((p-.6)/2),GuildLife.clamp((6.6-p)/1.6));
      bot(x-19-90*d,y+9+36*d,t,'clean');
      if(p>2.6&&p<5.1)for(let j=0;j<5;j++)sparkle(x+sin(j+t*8)*18,y+cos(j+t*6)*7,ivory,2);
    }
  }
  // One leaf of a gust in the colours of its tree. It tumbles, casts a small shadow and lies down.
  function petal({x,y,ground,angle,down,tints:[dark,body,bright],alpha}){
    const high=ground-y;
    const covered=GuildPaths.behind(g,x,ground,18,high+10);
    g.save();
    if(!down){g.globalAlpha=alpha*(.3-.2*Math.min(1,high/50));r(x+high*.2-2,ground+1,4,1,ink)}
    g.globalAlpha=alpha;
    if(down)local(x,y,1,0,()=>{r(-3,0,7,1,dark);r(-3,-1,6,1,body);r(-1,-2,3,1,bright)});
    else local(x,y,1,.9*sin(angle)+.6,()=>{
      const w=Math.ceil(3*Math.abs(cos(angle)));
      r(-1,1,1,4,dark);r(-w,-2,2*w+1,4,body);r(-w+1,-3,2*w-1,5,body);
      r(0,-4,1,5,ivory);r(1,-1,2,2,bright);
    });
    g.restore();
    if(covered)g.restore();
  }
  // Leaves that the gate of the guild lets in. Each has its line on the floor too, so people hide them.
  function gusts(t,region,scene,queue){
    const p=['#fe8136','#ffd452','#ec4942','#ffad38'],gust=t-scene?.gust;
    // Every other world has a show of its own.
    if(globalThis.GuildTouch?.own(region))return GuildTouch.show(kit,gust,region,queue);
    if(gust>=0&&gust<6)for(let i=0;i<26;i++){
      const f=(gust-.045*i)/4.8;
      if(f<0||f>1)continue;
      const x=768+sin(i*16.5)*f*(150+i%5*42)+cos(1.8*t+i)*23;
      const y=358+f*(140+i%7*24)+sin(4*t+i)*5;
      queue.push([y+8+46*(1-f),()=>local(x,y,1+i%3*.15,sin(i+t*3),()=>{
        const c=p[i%4];
        r(-3,-2,6,4,c);r(-1,-4,2,8,c);r(-4,-1,9,2,c);r(0,-4,1,8,ivory);
      })]);
    }
  }
  function autumn(t,view,region,scene){
    const flare=t-scene?.fire;
    if(flare>=0&&flare<2){
      const intensity=sin(flare*1.57);
      light(211,376,95,'#ff843969');
      for(let i=0;i<24;i++){
        const v=(flare*1.4+i*.33)%1;
        r(211+sin(i*9+v*2)*16,375-v*85*intensity,2,3,i%2?gold:ivory);
      }
    }
    if(scene?.sky&&scene.sky.weight('night',t)<.2)return;
    for(let i=0;i<24;i++){
      const x=32+(i*373)%1480+18*sin(.65*t+i),y=(i%2?302:921)+80*sin(.38*t+7*i);
      if(!view.covers({x,y})||sin(t*1.7+i)<-.28)continue;
      light(x,y,8,'#f4ff725b');r(x,y,2,2,ivory);
    }
    if(scene?.sky)return;
    const anchors=HubWorld.anchors||{};
    if(anchors.waterfall&&view.covers({x:768,y:320})){
      const [x,y,w,h]=anchors.waterfall;
      for(let j=0;j<16;j++)r(x+(j*23)%w,y+(t*52+j*9)%(h-5),j%2+1,5,'#cdfffbb0');
      for(let i=0;i<3;i++)circle(x+w*.5,y+h+1,1+(t*10+i*7)%21,1+(t*3+i*2)%4,null,'#bcfff379');
    }
    if(anchors.tea){
      const [x,y]=anchors.tea;
      for(let j=0;j<8;j++)r(x+sin(t*3+j*.7)*3,y-j*2,3,3,'#ffeac77d');
    }
    for(const [x,y] of anchors.lamps||[])if(view.covers({x,y}))light(x,y,18+4*sin(x+t*2),'#ffb63747');
  }
  function carry(job,t){
    local(43,-23,.84,0,()=>{
      light(0,-7,28,job===0?'#ff935682':'#62feff74');
      if(!job){
        pill(-11,-13,22,5,ink);r(-7,-8,13,7,ink);r(-10,-4,19,5,'#66404c');
        r(-9,-12,18,3,'#ff9541');r(-4,-14,12,2,ivory);
        line(-10,-12,2,-21+sin(t*8)*5,gold,3);r(-3,-24+sin(t*8)*5,10,6,ink);
      }else if(job===1||job===4){
        circle(0,-10,14,14,'#ce6bff4d','#ffcdff');
        for(let j=0;j<4;j++)sparkle(13*sin(t*2+j*1.57),-10+13*cos(t*2+j*1.57),gold);
      }else{
        pill(-14,-20,29,19,ink);pill(-12,-18,25,15,'#14697a');r(-10,-17,21,2,ice);
        for(let j=0;j<5;j++)r(j*4-10,-11+round(sin(j+t*4)*3),3,4,ice);
      }
    });
  }
  // Three small moons of the planet in the observatory. Each one turns, has a light and a dark side and
  // leaves something behind on its way: the first carries a ring, the second glows from inside and
  // loses embers, the third drags a tail of ice. The far half of every orbit runs behind the planet.
  const moonInks=[
    [['#7a4326','#c97b2f','#ffc65c','#fff2b8'],['#3a1626','#8d2f36','#f0693f','#ffd48a'],['#235a86','#4fb0d8','#a6efff','#ffffff']],
    [['#4b2670','#8a4cc0','#d49bff','#fbe6ff'],['#5c1740','#b7356f','#ff86b4','#ffe0ec'],['#0f5a5c','#2aa39a','#83f0d8','#f0fff8']],
    [['#2c5670','#5f9fb4','#c3ecf2','#ffffff'],['#6b2f1c','#c9612e','#ffb35c','#fff0c4'],['#1d4c8a','#3c8fe0','#8fe0ff','#f4ffff']]
  ];
  function moons(t,region,turned){
    const kind=region==='cave'?1:region==='lab'?2:0,cx=768,cy=150,rush=turned<1?Math.sin(turned*Math.PI):0;
    const turn=turned*turned*(3-2*turned),chance=k=>{const n=sin(k*127.1+7.3)*43758.5453;return n-Math.floor(n)};
    const way=(i,q)=>{const d=34+i*15;return [cx+d*cos(q),cy-3+d*(.38*sin(q)-.29*cos(q)),sin(q)>0]};
    // A dot of the path or the tail. What lies behind the planet is not drawn.
    const spot=(x,y,front,c,alpha,w=1,h=1)=>{
      x=round(x);y=round(y);if(alpha<=.02||!front&&Math.hypot(x-cx,y-cy)<18)return;
      g.globalAlpha=Math.min(1,alpha);r(x,y,w,h,c);
    };
    const one=(i,a)=>{
      const [X,Y,front]=way(i,a),x=round(X),y=round(Y),c=moonInks[kind][i],R=front?4:3,roll=t*(1.1+i*.35)+rush*4;
      // Its shadow glides over the planet while it passes in front.
      if(front)for(let j=-3;j<=3;j++)for(let k=-3;k<=3;k++)if(j*j+k*k<11&&Math.hypot(x+3+k-cx,y+4+j-cy)<14.5){g.globalAlpha=.34;r(x+3+k,y+4+j,1,1,'#0c1c3c')}
      g.globalAlpha=1;
      if(front||Math.hypot(x-cx,y-cy)>19)light(x,y,14+3*sin(t*2+i*2)+6*rush,c[2]+(front?'70':'40'));
      const put=(u,v,tone,flat)=>{if(!front&&Math.hypot(u-cx,v-cy)<17.5)return;r(u,v,1,1,flat||c[Math.max(0,Math.min(3,round(tone)))])};
      const ring=near=>{
        if(i||kind===2)return;
        for(let q=0;q<44;q++){const e=q/44*2*Math.PI;if(sin(e)>0!==near)continue;const u=round(cos(e)*(R+4)),v=round(sin(e)*2-cos(e)*1.6),hot=Math.abs((q/44-t*.35%1+1.5)%1-.5)<.06;put(x+u,y+v,hot?3:front?2:1)}
      };
      ring(false);
      if(kind===1){ // a cut stone that turns: its facets take the light one after another
        for(let j=-R-2;j<=R+2;j++){const b=(R+1)*(1-Math.abs(j)/(R+3)),n=round(b),e=sin(roll)*b;for(let k=-n-1;k<=n+1;k++)put(x+k,y+j,0,Math.abs(k)>n?ink:c[Math.max(0,Math.min(3,round((k<e?2.4:1.1)-(j>0?.8:0)+(Math.abs(k-e)<.6?1:0)-(front?0:.7))))])}
      }else{
        for(let j=-R-1;j<=R+1;j++)for(let k=-R-1;k<=R+1;k++){
          const d=Math.hypot(j,k);if(d>R+1.05)continue;if(d>R+.35){put(x+k,y+j,0,ink);continue}
          // Longitude on the turning ball gives every moon a face of its own.
          const flat=Math.sqrt(Math.max(.01,1-(j/(R+.6))**2)),lon=Math.asin(Math.max(-1,Math.min(1,k/(R+.6)/flat)))+roll,mark=sin(lon*2+j*1.3+i)+sin(lon*3-j*.9+i*2);
          let tone=1.9-(k+j)*.28-(front?0:.6);
          if(i===1&&kind===0){put(x+k,y+j,mark>.75?2.2+.8*sin(t*3+k)-(front?0:.6):Math.min(1.3,tone-.7));continue}
          put(x+k,y+j,tone-(mark>.9?.9:0));
        }
        if(kind===2&&i===0){ // a probe unfolds two sails and blinks
          for(const e of [-1,1]){for(let k=R+1;k<R+3;k++)put(x+e*k,y,1);for(let k=R+3;k<R+8;k++)for(let j=-2;j<=2;j++)put(x+e*k,y+j,0,Math.abs(j)===2||k===R+7?'#17344f':(k+j)&1?'#3f86c8':'#79c6f0')}
          if(t%1.4<.35)put(x,y-R-2,0,'#ff7d6d');else put(x,y-R-2,0,'#7c3b45');
        }
      }
      ring(true);
      // A star of light on its bright side, now and then.
      const flash=sin(t*.9+i*2.3);if(front&&flash>.9){const n=flash>.97?3:2,u=x-2,v=y-2;for(let k=-n;k<=n;k++){put(u+k,v,3);put(u,v+k,3)}}
    };
    const list=[0,1,2].map(i=>{const a=t*(.33+i*.15)+i*2+Math.PI*2*turn;return {i,a,front:sin(a)>0}}).sort((p,q)=>p.front-q.front||sin(p.a)-sin(q.a));
    g.save();
    for(const {i,a} of list){
      const c=moonInks[kind][i];
      // The path is a fine row of dots, brighter where the moon has just been.
      for(let k=0;k<48;k++){const q=k/48*2*Math.PI,[x,y,front]=way(i,q),gone=((a-q)/(2*Math.PI)%1+1)%1;spot(x,y,front,c[2],(front?.2:.1)+.4*Math.max(0,1-gone*3)+.25*rush)}
      const long=[10,16,26][i]+round(18*rush);
      for(let k=1;k<=long;k++){
        const f=k/long,[x,y,front]=way(i,a-(5.5+k*1.15)/(34+i*15)),n=chance(k*7+i*31+Math.floor(t*(i===1?5:8)));
        if(i===1){ // embers swell, sink and go out
          if(k%2)spot(x+(n-.5)*3*f,y+f*f*7+(n-.5)*2,front,f<.3?c[3]:f<.65?c[2]:c[1],(1-f)*(.5+.5*n),f<.35?2:1,1);
        }else if(i===2){ // ice: a bright core that thins out, with flakes to both sides
          const wide=f<.3?2:1;spot(x,y,front,f<.25?c[3]:f<.6?c[2]:c[1],(1-f)*.95,wide,wide);
          if(n>.72)spot(x+(n-.86)*22*f,y+(chance(k+Math.floor(t*6))-.5)*9*f,front,c[3],(1-f)*.9);
        }else if(k%3===Math.floor(t*6)%3)spot(x,y-f*1.5,front,c[3],(1-f)*.8);
      }
      g.globalAlpha=1;one(i,a);
    }
    g.restore();
  }
  function wildlife(t,view,scene,region){
    if(view.covers({x:768,y:148}))lit(()=>moons(t,region,GuildLife.clamp((t-(scene?.spin??-10))/3)));
    // A bookshop cat on the top shelf, with one flicking ear and tail.
    const [cx,cy]=HubWorld.anchors.archive.cat;
    if(view.covers({x:cx,y:cy})){
      local(cx,cy,1,0,()=>{
        const elapsed=t-scene?.cat,k=elapsed>=0&&elapsed<2.8?sin(elapsed*Math.PI/2.8):0;
        if(k){
          const b=-25-round(k*8);
          for(const [x,y,w,h] of [[-3,0,3,1],[1,0,3,1],[-4,1,9,3],[-3,4,7,1],[-2,5,5,1],[-1,6,3,1],[0,7,1,1]])r(x-9,b+y,w,h,'#ff87a7');
        }
        GuildFauna.cat(kit,0,0,t,k);
      });
    }
  }
  // While a workplace is being chosen the hub dims and every place shows its ring.
  function places(t,pick){
    r(0,0,HubWorld.width,HubWorld.height,'#0c081c70');
    HubWorld.spots.forEach(([x,y],i)=>{
      const hot=i===pick.spot,own=i===pick.agent?.slot,c=hot?'#fff0b8':own?gold:ice;
      if(hot){light(x,y-18,118,'#ffcf6bb0');light(x,y,66,'#fff2c0c0')}else light(x,y,46,own?'#ffcf6b60':'#7feaff44');
      circle(x,y,40,14,hot?'#ffe08a66':'#1b143555',c,hot?3:2);
      for(let j=0;j<8;j++){const q=j*tau/8+t*(hot?.9:.25);r(x+cos(q)*40-2,y+sin(q)*14-1,4,3,c)}
      if(!hot)return;
      // Corner brackets around the whole workplace.
      const grow=round(sin(t*5)*1.5),w=50+grow,top=y-78-grow,low=y+20+grow;
      for(const s of [-1,1])for(const [b,d] of [[top,1],[low,-1]]){
        const u=x+s*w;r(min(u,u-s*15)-1,b-2,17,5,ink);r(u-2,min(b,b+d*15)-1,5,17,ink);
        r(min(u,u-s*15),b-1,15,3,gold);r(u-1,min(b,b+d*15),3,15,gold);
      }
    });
  }
  // What other modules need to paint people in the same style.
  const kit={hush:()=>hush,g:()=>g,r,pill,limb,line,circle,light,sparkle,local,grid,tilt,book:(x,y,t,s,c)=>book(x,y,t,s*.5,c),flip:(d,draw)=>d<0?mirror(-1,draw,1):draw()};
  function draw(ctx,actors,t,region,view,focus,scene){
    // A frame that failed half-way must not turn the next ones.
    g=ctx;m=[1,0,0,1,0,0];hush=null;g.clearRect(0,0,view.w,view.h);
    g.save();g.translate(view.tx,view.ty);g.scale(view.scale,view.scale);
    if(region!=='lab'){
      for(let x of [211,552]){
        light(x,x===211?376:391,44+sin(t*7)*6,'#ff952845');
        for(let j=0;j<9;j++){
          const f=(t*.85+j*.22)%1;
          r(x+sin(j*14+t)*13,(x===211?380:396)-f*30,1,2,gold);
        }
      }
    }
    if(scene?.sky)GuildWeather.animate(g,view,t,scene,region);
    if(region==='vesper')hush=calm[scene?.sky?.look(t)==='night'?1:0];
    wildlife(t,view,scene,region);
    GuildFauna.below(kit,view,t,region,scene);
    if(view.covers({x:1325,y:450}))grid(1325,480,()=>archive(t,actors.find(a=>a.slot===10),actors.find(a=>a.dest?.activity==='read'&&a.slot<6),region));
    const pick=scene?.pick;
    lit(()=>{if(pick)places(t,pick);else threads(actors,focus,t)});
    const visible=actors.filter(a=>view.covers(a));
    const resting=visible.filter(a=>a.state==='done'&&!a.walking);
    const pair=resting.length>1?[resting[Math.floor(t/5)%resting.length],resting[(Math.floor(t/5)+1)%resting.length]]:[];
    // One order from back to front for people, robots and the furniture that is drawn live.
    const queue=visible.map(a=>[a.y,()=>{
      if(focus===a.id)lit(()=>{
        grid(a.x,a.y,()=>circle(a.x,a.y,32,9,'#ffcc7136',gold,1));
        light(a.x,a.y-20,54,'#ffdd7e58');
        const v=a.y-85+sin(t*5)*2;
        grid(a.x,v,()=>poly([[a.x-6,v],[a.x+6,v],[a.x,v+6]],gold,ink,1));
      });
      const hidden=(!a.pinned||a.away)&&GuildPaths.behind(g,a.x,a.y);
      if(a.flag!=null)GuildSignals.pennant(kit,a.x+(a.role==='aide'?15:a.pinned?-31:19),a.y-(a.pinned?103:82),a.flag,t);
      const reading=a.dest?.activity==='read'&&!a.walking;
      if(reading)grid(a.x,a.y,()=>{
        pill(a.x-14,a.y-24,29,28,ink);pill(a.x-12,a.y-22,25,25,'#904236');
        r(a.x-10,a.y-21,21,2,gold);pill(a.x-10,a.y-17,21,17,'#286052');
      });
      drawActor(a,t,pair.includes(a),scene,region);
      if(hidden)g.restore();
      if(reading)grid(a.x,a.y,()=>{
        const u=GuildLife.clamp((t-a.gait.here)*2),reach=a.dest.desk?19:24;
        for(const s of [-1,1]){
          const x=a.x+s*13,y=a.y-11+round((reach-7)*u);
          line(x,a.y-12,x+s*2,y,ink,6);line(x,a.y-12,x+s*2,y,'#985646',4);
          pill(x+s*2-2,y,5,4,'#ffce91');
        }
        book(a.x-1,a.y-12+reach*u,t,.86);
      });
    }]);
    for(const a of actors)if(a.vacant!=null&&!(a.job===6&&a.slot===8)){
      const [x,y]=post(a);if(view.covers({x,y}))queue.push([y-1,()=>drawProcess(a,t)]);
    }
    // Fires and clocks belong to the room, its painter has already given them their light.
    const from=queue.length;GuildMotion.enqueue(queue,kit,view,t,region);
    for(const one of queue.slice(from)){const show=one[1];one[1]=()=>lit(show)}
    // A preview of the agent stands where nobody else does.
    if(pick?.agent&&pick.spot>=0){
      const [x,y]=HubWorld.spots[pick.spot],busy=actors.some(a=>!a.walking&&Math.hypot(a.x-x,a.y-y)<34);
      if(!busy)queue.push([y,()=>{g.save();g.globalAlpha=.72;local(x,y,.52*2.6,0,()=>person(pick.agent,t,{}));g.restore()}]);
    }
    if(view.covers({x:210,y:645}))queue.push([692,()=>grid(210,650,()=>kitchen(t,actors.find(a=>a.slot===8&&a.state==='working')))]);
    if(scene){
      if(globalThis.GuildTrophies&&view.covers({x:1066,y:380}))queue.push([404.5,()=>GuildTrophies.shelf(kit,scene,t,region,actors)]);
      if(view.covers({x:768,y:500}))queue.push([526,()=>lit(()=>grid(766,540,()=>atlas(t,scene,region)))]);
      if(view.covers({x:662,y:440}))queue.push([470.5,()=>grid(662,440,()=>GuildCurios.board(kit,t,scene,region,hairs))]);
      GuildService.layers(kit,scene,actors,t,region,view,queue);
    }
    if(scene?.folk)queue.push(...GuildFolk.layers(kit,scene,t,region,view));
    if(globalThis.GuildVillage)queue.push(...GuildVillage.layers(kit,scene,t,region,view));
    if(globalThis.GuildFleet)for(const [y,show] of GuildFleet.layers(view,t,region,scene?.sky))queue.push([y,()=>show(g)]);
    queue.push(...GuildFauna.layers(kit,scene,t,region,view));
    // Loose leaves take their place among people and furniture by the line they fall to.
    const plants=scene?.sky?.plants;
    if(plants)for(const leaf of GuildGrove.petals(t,plants,GuildWeather.wind,HubWorld.anchors))
      if(view.covers(leaf))queue.push([leaf.ground,()=>lit(()=>petal(leaf))]);
    gusts(t,region,scene,queue);
    for(const [,show] of queue.sort((a,b)=>a[0]-b[0]))show();
    GuildFauna.above(kit,view,t,region,scene);
    if(scene){
      courier(scene,t,actors);
      globalThis.GuildTrophies?.prize(kit,scene,t);
      if(scene.crash)grid(scene.crash.x,scene.crash.y,()=>incident(scene,t));
    }
    autumn(t,view,region,scene);
    if(pair.length&&t%5<1.7){
      const [a,b]=pair,z=t%5/1.7;
      const x=a.x+(b.x-a.x)*z,y=a.y+(b.y-a.y)*z-55-66*sin(z*Math.PI);
      local(x,y,1,.23*cos(z*tau),()=>{
        light(0,0,23,'#ffde6599');pill(-10,-7,21,15,ink);r(-9,-6,19,13,ivory);
        line(-9,-6,0,1,'#a25a42',1.5);line(0,1,9,-6,'#a25a42',1.5);r(-2,0,5,4,'#e75640');
      });
    }
    hush=null;
    if(scene?.hot)globalThis.GuildTouch?.aim(kit,scene.hot,t,region);
    g.restore();
  }
  return {advance,draw,portrait,post};
})();
