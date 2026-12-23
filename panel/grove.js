// What the wind does to living things. Crowns, twigs, grass and loose leaves share one
// breeze; light spots and sparks sit on real foliage. Everything is a function of time, so
// a paused scene is simply still. Only what the view covers is drawn.
globalThis.GuildGrove=(()=>{
  const {sin,cos,PI,abs,min,max,round,floor,sqrt}=Math,tau=2*PI;
  const clip=x=>max(0,min(1,x));
  const hash=(a,b=0)=>{const n=sin(a*127.1+b*311.7+7.3)*43758.5453;return n-floor(n)};
  const night='#150c2a';
  // Small two-tone leaves at five turns: dark edge, body, light edge.
  const shapes=[['.33.','2332','.21.'],['..33','.332','221.'],['.3','32','21','1.'],['33..','233.','.122'],['3332','.211']]
    .map(rows=>rows.flatMap((s,y)=>[...s.matchAll(/(.)\1*/g)].filter(m=>m[1]!=='.').map(m=>[m.index-2,y-1,m[0].length,+m[1]-1])));
  const magic=['#e6c4ff','#bfa6ff','#ffd9a0'];

  // One sheet for each light. The world hands over pixels, the canvas keeps them.
  function plant(f=typeof document!=='undefined'&&HubWorld.foliage?.()){
    if(!f)return null;
    const sheet=document.createElement('canvas');sheet.width=f.width;sheet.height=f.height;
    const g=sheet.getContext('2d'),image=g.createImageData?.(f.width,f.height);
    if(!image?.data)return null;
    new Uint32Array(image.data.buffer).set(f.data);g.putImageData(image,0,0);
    // A few thin shafts fall past tall crowns that stand apart from each other.
    const beams=[];
    for(const c of [...f.crowns].sort((a,b)=>hash(a.id,9)-hash(b.id,9)))
      if(c.power>.6&&c.w>38&&c.foot[1]<960&&beams.length<9&&beams.every(b=>abs(b.x-c.x)+abs(b.y-c.y)>150))beams.push(c);
    return {sheet,crowns:f.crowns,grass:f.grass,beams};
  }
  // Between two lights the leaves need one sheet, not two passes over every crown.
  const mixed=(a,b,p)=>'#'+[1,3,5].map(i=>round(parseInt(a.substr(i,2),16)*(1-p)+parseInt(b.substr(i,2),16)*p).toString(16).padStart(2,'0')).join('');
  function blend(a,b,p,into){
    const sheet=into?.sheet||document.createElement('canvas');
    if(sheet.width!==b.sheet.width||sheet.height!==b.sheet.height){sheet.width=b.sheet.width;sheet.height=b.sheet.height}
    const g=sheet.getContext('2d');g.globalAlpha=1;g.drawImage(a.sheet,0,0);g.globalAlpha=p;g.drawImage(b.sheet,0,0);g.globalAlpha=1;
    return {...b,sheet,grass:b.grass.map((r,i)=>[r[0],r[1],r[2],mixed(a.grass[i][3],r[3],p),mixed(a.grass[i][4],r[4],p)])};
  }
  function drop(p){if(p){p.sheet.width=1;p.sheet.height=1}}

  function canopy(g,v,t,plan,wind,seen){
    const D=v.scale*(g.canvas?.width?g.canvas.width/v.w:1),oy=v.ty*D/v.scale,{sheet}=plan;
    g.imageSmoothingEnabled=false;
    for(const c of plan.crowns){
      if(!seen(c.x-6,c.y,c.w+12,c.h))continue;
      const w=wind(c.foot[0],t),amp=3.2*c.power,[lx,ly]=c.leaf;
      g.drawImage(sheet,...c.back,c.w,c.h,c.x,c.y,c.w,c.h);
      // Rows that lean by the same whole number of screen pixels travel together.
      // The tresses of a willow hang from a top that stays, and a slow wave runs down to their ends.
      // Seen from near by, neighbours do not swing together: the crown moves in upright strips.
      const strips=c.weeps&&v.scale>.9?max(2,round(c.w/15)):1;let own=0;
      const lean=j=>{
        const q=1-(j+2)/c.h;
        if(c.weeps)return round(((1-q)**1.4*(amp*1.2*(w-.1)+(.9+1.5*w)*sin(t*1.25-j*.055+c.id*1.7+own*1.1)+.45*w*sin(t*2.7-j*.09+own*2.3)))*D);
        return round((amp*q*(w-.1)+.5*c.power*q*(.3+w)*sin(t*1.6+j*.15+c.id))*D);
      };
      for(own=0;own<strips;own++)for(let j=0,x=round(c.w*own/strips),wide=round(c.w*(own+1)/strips)-x;j<c.h;){
        const d=lean(j);let n=j+4;
        while(n<c.h&&lean(n)===d)n+=4;
        n=min(n,c.h);
        const a=j?(round((c.y+j)*D+oy)-oy)/D-c.y:0,b=n<c.h?(round((c.y+n)*D+oy)-oy)/D-c.y:c.h;
        if(b>a)g.drawImage(sheet,lx+x,ly+a,wide,b-a,c.x+x+d/D,c.y+a,wide,b-a);
        j=n;
      }
      own=0;
      if(c.over)g.drawImage(sheet,...c.over,c.w,c.h,c.x,c.y,c.w,c.h);
      if(w>.22)c.twigs.forEach(([x,y,side],k)=>{
        const l=max(0,min(c.w-6,x-3)),u=max(0,min(c.h-5,y-2));
        const d=lean(y)+round((side*.6+sin(t*(2.3+k*.21)+k*2+c.id))*(w-.22)*1.7*D),e=round(sin(t*2.9+k*1.7)*(w-.22)*D);
        g.drawImage(sheet,lx+l,ly+u,6,5,c.x+l+d/D,c.y+u+e/D,6,5);
      });
    }
    g.imageSmoothingEnabled=true;
  }
  // Sun that finds its way through: glints on the lit side, slow spots on the shaded ground.
  function dapple(g,v,t,plan,wind,box,seen,sun,region){
    const warm=region==='lab'?'#fff3c4':'#ffe08a',spot=region==='lab'?'#d9ffe0':'#ffc873';
    for(const c of plan.crowns){
      if(!seen(c.x-20,c.y,c.w+60,c.h+50))continue;
      const w=wind(c.foot[0],t);
      c.glints.forEach(([x,y],k)=>{
        const a=sin(t*.55-c.x*.013+k*1.9)-.25;if(a<=0)return;
        const u=c.x+x+3.2*c.power*(1-y/c.h)*(w-.1);
        g.globalAlpha=sun*a*.5;box(g,u-1,c.y+y,3,1,warm);box(g,u,c.y+y-1,1,1,warm);
      });
      c.spots.forEach(([x,y,r],k)=>{
        const a=.55+.45*sin(t*.47+k*2.1+c.id);
        const u=x+(w-.1)*4+sin(t*.31+k)*1.5;
        g.globalAlpha=sun*a*.27;box(g,u-r,y,2*r+1,1,spot);box(g,u-r+1,y-1,2*r-1,3,spot);
      });
    }
    g.globalAlpha=1;
  }
  const shafts=new Map();
  function beams(g,v,t,plan,seen,sun,moon,region){
    if(sun<.05&&moon<.05)return;
    const tint=region==='lab'?'#dcfff0':'#ffe2a0';
    let shaft=shafts.get(tint);
    if(!shaft){
      shaft=document.createElement('canvas');shaft.width=32;shaft.height=128;
      const c=shaft.getContext('2d');
      for(const [x,w,a] of [[0,14,.55],[11,7,1],[21,11,.6]]){
        const side=c.createLinearGradient(x,0,x+w,0);
        side.addColorStop(0,'#ffffff00');side.addColorStop(.5,'#ffffff');side.addColorStop(1,'#ffffff00');
        c.globalAlpha=a;c.fillStyle=side;c.fillRect(x,0,w,128);
      }
      const fade=c.createLinearGradient(0,0,0,128);
      fade.addColorStop(0,'#00000000');fade.addColorStop(.22,'#000000');fade.addColorStop(1,'#00000000');
      c.globalAlpha=1;c.globalCompositeOperation='destination-in';c.fillStyle=fade;c.fillRect(0,0,32,128);
      c.globalCompositeOperation='source-in';c.fillStyle=tint;c.fillRect(0,0,32,128);
      shafts.set(tint,shaft);
    }
    for(const c of plan.beams){
      const x=c.x-14,y=c.y-26,n=c.h+96;
      if(!seen(x-10,y,n*.5+50,n))continue;
      g.save();g.translate(x,y);g.rotate(-.4);
      g.globalAlpha=(sun*.3+moon*.1)*(.7+.3*sin(t*.33+c.id));
      g.drawImage(shaft,0,0,32,128,0,0,30+c.w*.3,n);g.restore();
    }
  }
  function grass(g,t,plan,wind,box,seen){
    for(const [x,y,n,a,b] of plan.grass||[]){
      if(!seen(x-6,y-9,12,10))continue;
      const w=wind(x,t);
      for(let k=0;k<3;k++){
        const u=x-2+k*2,h=n-(k===1?0:2),d=(w-.05)*(1.6+h*.28)+sin(t*2.2+x+k)*.3*w+(k-1)*.6;
        box(g,u,y-h*.5,1,h*.5+1,a);box(g,u+d*.5,y-h*.8,1,h*.35,a);box(g,u+d,y-h,1,h*.3,b);
      }
    }
  }
  // How far the wind has carried something light that let go at x a while ago.
  function carried(wind,x,born,a){let sum=0;for(let i=0;i<10;i++)sum+=wind(x,born+a*(i+.5)/10);return sum*a/10}
  // Leaves let go of a real twig in a gust, follow the same wind that bends the crown, are
  // held up now and then, and lie still for a moment. Most of the time a tree lets none go.
  // Something painted stands nearer to the viewer than the line where the leaf will lie.
  const hidden=({depth:d},x,y,ground)=>!!d&&d.foot[(y>>1)*d.w+(x>>1)]>ground+2;
  function leaves(g,v,t,plan,wind,box,seen,anchors,ring){
    let count=0;
    for(const c of plan.crowns){
      if(c.power<.5||c.needles||!c.twigs.length||!seen(c.x-150,c.y-20,c.w+190,c.h+130))continue;
      for(let s=0;s<2;s++){
        const key=c.id*3+s,period=15+hash(key,1)*13,late=t+hash(key,2)*period,turn=floor(late/period),age=late-turn*period,born=t-age;
        const q=k=>hash(key*17+k,turn);
        if(wind(c.foot[0],born)<.34+q(1)*.22)continue;
        const [tx,ty]=c.twigs[floor(q(2)*c.twigs.length)],y0=c.y+ty,x0=c.x+tx;
        const ground=c.foot[1]+2+q(3)*30,fall=(ground-y0)/(8+q(4)*6);
        const drift=a=>carried(wind,x0,born,a)*(17+q(5)*10);
        const landing=x0+drift(fall),place=anchors.cover?.(landing,ground)||'ground';
        if(place==='floor'||place==='roof'||fall<1)continue;
        const wet=place==='water'&&!anchors.deckAt?.(landing,ground),rest=wet?5:3.4;
        if(age>fall+rest)continue;
        const air=min(1,age/fall),phase=q(6)*tau,swing=sin(age*2.1+phase);
        const eased=air-.1*sin(air*tau*1.5+phase)*sin(air*PI);
        const held=q(7)<.45?13*sin(PI*clip((air-.25)/.45))**2:0;
        let x=x0+drift(min(age,fall))+swing*5.5*sin(air*PI),y=y0+(ground-y0)*eased-held-abs(cos(age*2.1+phase))*1.6*(1-air);
        if(age>fall&&wet){x+=(age-fall)*4;y+=sin(t*2+key)*.7;if(age-fall<1.2)ring(g,landing,ground,(age-fall)/1.2,7)}
        if(!seen(x-4,y-4,8,8+ground-y)||hidden(anchors,x,y,ground))continue;
        if(++count>14)return;
        const gone=clip((fall+rest-age)/1.1),shape=shapes[age>fall?4:floor((swing*.5+.5)*3.99)];
        if(age<fall){g.globalAlpha=.1+.2*air;box(g,x-1+(ground-y)*.2,ground+1,2+round(air*2),1,night)}
        g.globalAlpha=gone*min(1,age*3);
        const big=q(8)>.72?1.4:1;
        for(const [a,b,w,k] of shape)box(g,x+a*big,y+b*big,w*big,big,c.tints[k]);
      }
    }
    g.globalAlpha=1;
  }
  // Fireflies are dark most of the time; each keeps its own slow pulse.
  function fireflies(g,t,anchors,box,seen,feather,dark,region){
    if(dark<.05)return;
    const tint=region==='lab'?'#7dffd2':region==='cave'?'#9beaff':'#e6ff83';
    (anchors.fireflies||[]).forEach(([u,b,w,h],n)=>{
      if(!seen(u,b,w,h))return;
      for(let k=0;k<4;k++){
        const i=n*7+k,pulse=max(0,sin(t*tau/(4.5+hash(i,1)*5)+hash(i,2)*tau))**4;if(pulse<.03)continue;
        const x=u+w*(.5+.34*sin(t*(.05+hash(i,3)*.05)+i*2.1)+.12*sin(t*.31+i)),y=b+h*(.5+.33*cos(t*(.06+hash(i,4)*.05)+i)+.1*sin(t*.43+i*3));
        const place=anchors.cover?.(x,y);if(place==='floor'||place==='roof'||!seen(x-8,y-8,16,16))continue;
        feather(g,x,y,9,8,tint,dark*pulse*.5);
        g.globalAlpha=dark*(.25+.75*pulse);box(g,x,y,2,1,tint);box(g,x,y-1,1,1,'#fbffe0');
      }
    });
    g.globalAlpha=1;
  }
  // The large leaves of a gust, every fifteen seconds. Each lets go of a twig on a tall tree,
  // falls no further than that tree is high and lies there for a moment. The painter gets the
  // line on the ground as well, so whatever stands in front of the tree also hides its leaves.
  function petals(t,plan,wind,anchors){
    const tall=plan.crowns.filter(c=>c.power>=.5&&!c.needles&&c.twigs.length&&c.foot[1]>90),list=[];
    for(let i=0;i<min(48,tall.length*1.4);i++){
      const late=t-i%7*.52-hash(i,31)*2.5,turn=floor(late/15),age=late-turn*15,born=t-age;
      const q=k=>hash(i*19+k,turn),c=tall[floor(q(1)*tall.length)],[tx,ty]=c.twigs[floor(q(2)*c.twigs.length)];
      const x0=c.x+tx,y0=c.y+ty,ground=c.foot[1]+3+q(3)*24,fall=(ground-y0)/(10+q(4)*5),rest=2.6;
      if(fall<1||age>fall+rest)continue;
      const drift=a=>carried(wind,x0,born,a)*(15+q(5)*9),landing=x0+drift(fall);
      if(['floor','roof'].includes(anchors.cover?.(landing,ground)))continue;
      const down=age>=fall,air=min(1,age/fall),turned=(born+min(age,fall))*2.3+i*4.7;
      const sway=(sin(turned*.62)-sin((born*2.3+i*4.7)*.62))*9*min(1,(1-air)*3);
      list.push({x:x0+drift(min(age,fall))+sway,y:y0+(ground-y0)*(air-.08*sin(air*tau*1.5+i)*sin(air*PI)),
        ground,angle:turned,down,tints:c.tints,alpha:min(1,age*4)*clip(fall+rest-age)});
    }
    return list;
  }
  // A single spark leaves an old book or a dim crystal, rises and is gone. Never over a head.
  function essence(g,t,anchors,box,seen,dark){
    const from=[...(anchors.archive?.shelves||[]).map(([x,y])=>[x,y,0]),...(anchors.lamps||[]).filter(l=>l[4]==='crystal').slice(0,14).map(([x,y])=>[x,y-4,1])];
    from.forEach(([x,y,kind],i)=>{
      if(!seen(x-14,y-40,28,44))return;
      const period=13+hash(i,5)*12,late=t+hash(i,6)*period,turn=floor(late/period),age=late-turn*period,p=age/5.5;
      if(p>=1)return;
      const a=x+(hash(i,turn)-.5)*22+sin(age*.9+i)*3,b=y-p*(24+hash(i,turn+9)*12),l=sin(p*PI)**1.5;
      g.globalAlpha=l*(.5+.25*dark);box(g,a,b,1,1,magic[(i+turn)%3]);
      if(kind===0&&p<.7){g.globalAlpha*=.4;box(g,a,b+2,1,2,magic[0])}
    });
    g.globalAlpha=1;
  }
  return {plant,blend,drop,canopy,dapple,beams,grass,leaves,petals,fireflies,essence};
})();
