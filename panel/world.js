// A 96 × 72 tile map. Each theme is painted once into a pixel buffer, lit in
// one pass and copied to the canvas. No images, no dependencies: every object
// below is drawn by code, and a stable seed keeps the scene identical.
globalThis.HubWorld=(()=>{
  const width=1536,height=1152,center=[768,540];
  const spots=[
    [558,496],[651,653],[977,491],[535,665],[856,666],[984,661],
    [134,501],[295,501],[210,661],[768,238],
    [1325,501],[1420,579],[1234,661],[1400,661],
    [635,187],[893,187],[540,918],[996,918]
  ];
  const zones=[
    ['Большой зал','Кузница','Библиотека','Обсерватория','Лунный сад'],
    ['Святилище','Лавовый цех','Зал кристаллов','Звёздный грот','Подземная река'],
    ['Центр управления','Ангар','Биоцентр','Планетарий','Гидропоника']
  ];
  const zone=(x,y)=>y<295?3:y>790?4:x<414?1:x>1122?2:0;
  const names=region=>zones[region==='lab'?2:region==='cave'?1:0];
  const destinations=[center,[220,536],[1316,536],[768,180],[768,952]];
  const places={kitchen:[210,655],archive:[1325,470]};
  // Open ground where the settlement may grow, in the order in which it does: the middle of
  // the foot of something up to 40 by 40 pixels, off every path, seat and bank.
  const growth={
    guild:[[664,862],[546,836],[602,920],[334,910],[1094,884],[846,914],[402,178],[1234,168],[295,179],[1158,174]],
    cave:[[664,864],[546,838],[602,922],[310,854],[1094,898],[846,922],[339,173],[1254,166],[289,179],[1166,176]],
    lab:[[662,870],[546,834],[602,934],[326,930],[1106,870],[846,922],[402,178],[1234,168],[295,179],[1158,174]]
  };

  // ── Painter ────────────────────────────────────────────────────────────
  const W=width,H=height,{round,floor,min,max,abs,sin,cos,sqrt,PI,hypot,imul}=Math;
  let px,em,sun,E=0,seed=98,lamps=[],ambient=[],log=null,T,kept=null,wade=null,raft=null,tag=0,leaf=null,under=null,used=null,crowns=[],deep=null,base=null,foot=0,reach=0,plate=0,pads=[]; // wade: solid pixels above the river
  let PW=W,PH=H,OX=0,OY=0,thin=false,loop=false; // the buffer in work and where it lies: the map, the sky or a strip beyond the map, thin if it has gaps, a loop if its sides meet
  const SKY=213,FAR=214,WET=2; // tags in the glow map: open sky, distant land, paving that shines in the rain
  const inks=new Map(),ashes=new Map();
  // Whatever gives no light of its own in Vesper loses its colour: reds keep the most of it, then
  // wood and brass, while greens, blues and violets turn to ash.
  function mourn(r,g,b){
    const l=.3*r+.59*g+.11*b,k=r>g*1.4&&r>b*1.15?.66:r>g&&g>b?.4:.16,q=.76;
    return [r,g,b].map((v,i)=>min(255,round((l+(v-l)*k)*q*[.98,1,1.05][i])));
  }
  function ink(c){
    const pale=T?.gothic&&E<150,known=pale?ashes:inks;let k=known.get(c);
    if(!k){
      const n=parseInt(c.slice(1,7),16),a=c.length>7?parseInt(c.slice(7),16):255;let r=n>>16,g=n>>8&255,b=n&255;
      if(pale)[r,g,b]=mourn(r,g,b);
      k={r,g,b,a,v:(255<<24|b<<16|g<<8|r)>>>0};
      known.set(c,k);
    }
    return k;
  }
  const rnd=n=>{seed=seed*16807%2147483647;return floor(seed*n/2147483647)};
  const pick=a=>a[rnd(a.length)];
  // Paints something new without moving the dice for everything painted after it.
  function apart(rolls,fn){const at=seed;fn();seed=at;while(rolls-->0)rnd(1)}
  const clamp=(v,a,b)=>v<a?a:v>b?b:v;
  function h2(x,y,s=0){
    let n=imul(x,374761393)+imul(y,668265263)+imul(s,982451653)|0;
    n=imul(n^n>>>13,1274126177);return((n^n>>>16)>>>0)/4294967296;
  }
  function noise(x,y,k,s){
    x/=k;y/=k;const X=floor(x),Y=floor(y);let u=x-X,v=y-Y;u*=u*(3-2*u);v*=v*(3-2*v);
    const a=h2(X,Y,s),b=h2(X+1,Y,s),c=h2(X,Y+1,s),d=h2(X+1,Y+1,s);
    return a+(b-a)*u+(c-a+(a-b-c+d)*u)*v;
  }
  function box(x,y,w,h,c){
    x=round(x);y=round(y);w=round(w);h=round(h);
    if(log)log(x,y,w,h,c);
    x-=OX;y-=OY;
    if(loop&&(x<0||x+w>PW)){loop=false;box(x+OX+(x<0?PW:-PW),y+OY,w,h,c);loop=true}
    const l=max(0,x),t=max(0,y),r=min(PW,x+w),b=min(PH,y+h);
    if(l>=r||t>=b)return;
    const k=ink(c);
    if(leaf){if(tag)claim(l,t,r,b);else if(k.a===255)hide(l,t,r,b)}
    if(deep&&k.a===255)stand(l,t,r,b);
    if(raft&&k.a===255)for(let j=max(t,bandTop);j<min(b,bandLow);j++)raft.fill(1,(j-bandTop)*W+l,(j-bandTop)*W+r);
    for(let j=t;j<b;j++){
      let i=j*PW+l;const e=j*PW+r;
      if(k.a===255){
        if(e-i>24){px.fill(k.v,i,e);em.fill(E,i,e)}
        else for(;i<e;i++){px[i]=k.v;em[i]=E}
      }else for(const a=k.a/255,n=1-a;i<e;i++){
        const p=px[i];if(thin&&!p)continue;
        px[i]=(255<<24|((p>>16&255)*n+k.b*a)<<16|((p>>8&255)*n+k.g*a)<<8|(p&255)*n+k.r*a)>>>0;
      }
    }
  }
  // Foliage is painted like everything else, but remembers what it covers. The wind can
  // then bend a crown and show the real scenery behind it, with the trunk standing still.
  function claim(l,t,r,b){
    for(let j=t;j<b;j++){
      used[j]=1;
      for(let i=j*W+l,e=j*W+r;i<e;i++)if(leaf[i]!==tag){under[i]=(px[i]&0xffffff|em[i]<<24)>>>0;leaf[i]=tag}
    }
  }
  function hide(l,t,r,b){ // something solid stands in front of a crown
    for(let j=t;j<b;j++)if(used[j])for(let i=j*W+l,e=j*W+r;i<e;i++)if(leaf[i])leaf[i]|=0x8000;
  }
  // Remembers the ground line of every object, and the strip where it touches the floor.
  function stand(l,t,r,b){
    for(let j=t;j<b;j++){
      deep.fill(foot||plate,j*W+l,j*W+r);
      if(!foot)base.fill(0,j*W+l,j*W+r); // a floor laid over it
      else if(j>=foot-reach&&j<=foot+3)base.fill(1,j*W+l,j*W+r);
    }
  }
  function solid(y,d,fn){const old=[foot,reach];[foot,reach]=[max(0,round(y)),d];fn();[foot,reach]=old}
  // x, y is the foot of the plant; power 1 is a tall tree in the open.
  function living(x,y,power,fn){
    if(log||!leaf||tag)return fn();
    crowns.push({x0:round(x),y0:round(y),power});tag=crowns.length;fn();tag=0;
  }
  const dot=(x,y,c)=>box(x,y,1,1,c);
  function lit(e,fn){const old=E;E=e;fn();E=old}
  function cut(x,y,w,h,c){box(x+1,y,w-2,1,c);box(x,y+1,w,h-2,c);box(x+1,y+h-1,w-2,1,c)}
  function oval(x,y,a,b,c){
    for(let i=-round(b);i<=b;i++){const n=round(sqrt(max(0,1-(i/(b+.3))**2))*a);box(x-n,y+i,n*2+1,1,c)}
  }
  function hoop(x,y,a,b,c,w=1){
    const n=round((a+b)*3.6);
    for(let i=0;i<n;i++){const q=i*2*PI/n;box(x+cos(q)*a,y+sin(q)*b,w,1,c)}
  }
  function diamond(x,y,a,b,c){
    for(let i=-b;i<=b;i++){const n=round(a*(1-abs(i)/b));box(x-n,y+i,n*2+1,1,c)}
  }
  function line(x,y,X,Y,c,w=1){
    const n=max(1,round(max(abs(X-x),abs(Y-y))));
    for(let i=0;i<=n;i++)box(x+(X-x)*i/n-(w>>1),y+(Y-y)*i/n-(w>>1),w,w,c);
  }
  function shine(x,y,c,n=2){oval(x,y,n*.62,n*.76,c);dot(x,y,paper)}
  // Pixel stencil. Digits index a six-tone ramp, dot leaves the background.
  function art(x,y,rows,p,flip=false){
    rows.forEach((s,j)=>{for(let i=0;i<s.length;i++){
      const c=s[flip?s.length-1-i:i];if(c!=='.')dot(x+i,y+j,p[+c]);
    }});
  }
  function shade(x,y,a,b=min(7,a*.36),c='#150c2458'){oval(x+a*.18,y+1,a*1.12,b,c);oval(x+a*.1,y,a*.86,b*.66,c)}
  function cast(x,y,w,l=9){for(let j=0;j<l;j++)box(x+j*.6,y+j,w,1,'#150c24'+['66','62','5c','54','4a','40','34','28','1c','12','0c'][min(10,floor(j*11/l))])}
  // Shaded primitives, lit from the upper left.
  function ball(x,y,a,b,p,o=0){
    for(let j=-round(b);j<=b;j++)for(let i=-round(a);i<=a;i++){
      const u=i/(a+.35),v=j/(b+.35),d=u*u+v*v;if(d>1)continue;
      const l=-u*.5-v*.62+sqrt(1-d)*.62;
      dot(x+i,y+j,p[d>.86&&l<.45?0:clamp(round(1.7+l*3+o+((i+j)&1)*.22),1,5)]);
    }
  }
  function row(x,y,b,p,n=1){
    b=round(b);box(x-b,y,2*b+1,n,p[2]);
    box(x-b*.66,y,b*1.1,n,p[3]);box(x-b*.55,y,max(1,b*.4),n,p[4]);
    box(x+b*.55,y,max(1,b*.45),n,p[1]);box(x-b,y,1,n,p[0]);box(x+b,y,1,n,p[0]);
  }
  function tube(x,y,b,h,p){row(x,y-h,b,p,h);box(x-b,y-1,2*b+1,1,p[0])}
  // The last value marks daylight: it fades with the hour while real lamps grow.
  function lamp(x,y,r,k=1,c=T.glow,day=0){lamps.push([x,y,r,k,c,day])}
  function room(x,y,w,h,c){ambient.push([x,y,w,h,c])}
  // Sunlight is stored apart from colour, so grain and shadows stay visible.
  function ray(x,y,w,h,skew,v){
    for(let j=0;j<h;j++){
      const f=1-j/h,n=v*(.25+.75*f);
      for(let i=0;i<w;i++){
        const u=round(x+i+j*skew),q=(y+j)*W+u;if(u<0||u>=W||y+j>=H)continue;
        const e=min(1,(min(i,w-1-i)+1)/(3+j*.085)),m=noise(u,y+j,7,31)>.8?.55:1;
        sun[q]=max(sun[q],n*e*m);
      }
    }
  }
  // The painted scene stays unlit. A mood only changes light, so another hour of
  // the day is one pass over the same pixels: ambient, sun, lamps, then bloom.
  const moods={
    dusk:{out:[1,.95,.94],in:[.8,.82,.95],sun:1.5,moon:0,lamp:.96,haze:1,bloom:.5,wet:0,day:1},
    rain:{out:[.5,.64,.8],in:[.68,.72,.86],sun:0,moon:.08,lamp:1.24,haze:1.2,bloom:.62,wet:1,day:.36},
    night:{out:[.25,.33,.6],in:[.47,.48,.68],sun:0,moon:.8,lamp:1.42,haze:1.3,bloom:.85,wet:0,day:.12},
    dawn:{out:[.86,.84,1.02],in:[.7,.74,.95],sun:.8,moon:.16,lamp:1.05,haze:1.15,bloom:.56,wet:0,day:.62,far:[1,.98,1.12]},
    day:{out:[1.2,1.3,1.16],in:[.92,.97,1.04],sun:1.25,moon:0,lamp:.72,haze:.8,bloom:.4,wet:0,day:1,far:[.98,1.42,1.36]}
  };
  const moonlight=[.3,.44,.74];
  // One scene at a time: the map, or a strip beyond its edge. px carries the glow in its alpha byte.
  // The work comes in short steps, so that a slow change of light never holds up a frame.
  // With open the sky stays clear, and whatever moves behind the horizon shows through.
  function* expose(S,mood,to,open){
    const M=moods[mood]||moods.dusk,{px,sun,lamps,ambient,T,w:W,h:H,x:X0=0,y:Y0=0}=S,C=4,w=W/C+2,h=H/C+2,n3=w*h*3;
    const L=new Float32Array(n3),Z=new Float32Array(n3),above=open?none:new Int32Array(heaven(mood,T).buffer);
    // The hours keep their brightness in Vesper, but hardly any of their colour.
    const grey=T.gothic?c=>{const l=.3*c[0]+.59*c[1]+.11*c[2];return c.map(v=>l+(v-l)*.34)}:c=>c;
    const out0=grey(M.out),in0=grey(M.in),moon=grey(moonlight),air=c=>c.map((v,i)=>v*(c===T.dusk?out0:in0)[i]),[ar,ag,ab]=air(T.dusk);
    const [fr,fg,fb]=S.air?.[mood]||T.dusk.map((v,i)=>v*(M.far||M.out)[i]);
    for(let i=0;i<n3;i+=3){L[i]=ar;L[i+1]=ag;L[i+2]=ab}
    for(const [x,y,a,b,c] of ambient){
      const [r,g,u]=air(c);
      for(let j=floor(y/C);j<(y+b)/C;j++)for(let i=floor(x/C);i<(x+a)/C;i++){const o=(clamp(j,0,h-1)*w+clamp(i,0,w-1))*3;L[o]=r;L[o+1]=g;L[o+2]=u}
    }
    yield;let spent=0;
    for(const [x,y,r,k0,c,day] of lamps){
      const k=k0*(day?M.day:M.lamp),R=r/C,X=(x-X0)/C,Y=(y-Y0)/C,z0=k*T.haze*M.haze,i0=max(0,floor(X-R)),i1=min(w-1,X+R),[cr,cg,cb]=c;
      for(let j=max(0,floor(Y-R));j<=min(h-1,Y+R);j++)for(let i=i0,v=((j-Y)*1.18)**2;i<=i1;i++){
        const d=((i-X)**2+v)/(R*R);if(d>=1)continue;
        const f=(1-d)*(1-d)*k,o=(j*w+i)*3,u=1-d*3.4,z=u>0?u*u*z0:0;
        L[o]+=f*cr;L[o+1]+=f*cg;L[o+2]+=f*cb;Z[o]+=z*cr;Z[o+1]+=z*cg;Z[o+2]+=z*cb;
      }
      if((spent+=R*R)>4e4){spent=0;yield}
    }
    // Everything that glows feeds a soft halo at a quarter of the resolution. It is the same at any hour.
    if(!S.halo){
      const B=new Float32Array(n3);
      for(let y=0;y<H;y++){gleam(px,B,y*W,W,(y>>2)*w);if(y%96===95)yield}
      blur(B,w,h,3);yield;blur(B,w,h,2);S.halo=B;yield;
    }
    for(let i=0,B=S.halo;i<n3;i++)Z[i]+=B[i]*M.bloom;
    const [sr,sg,sb]=T.sun.map((v,i)=>(v*M.sun+moon[i]*M.moon*.5)/255);
    const from=new Int32Array(px.buffer),out=new Int32Array(to.buffer,to.byteOffset,to.length),dim=new Uint8Array(W);
    const light=new Float32Array(W*3),halo=new Float32Array(W*3),day=new Uint8Array(W);
    const leaves=S.foliage,to2=leaves&&new Int32Array(leaves.width*leaves.height);
    for(let y=0;y<H;y++){
      const at=(y>>2)*w*3,v=(y&3)/C;
      spread(L,light,at,w*3,v,W);spread(Z,halo,at,w*3,v,W);
      const lit=sun&&y>=sun.y&&y<sun.b&&sun.r>sun.x;
      if(lit)day.set(sun.data.subarray((y-sun.y)*(sun.r-sun.x),(y-sun.y+1)*(sun.r-sun.x)),sun.x);
      tint(from,out,above,y*W,y,light,halo,lit?day:dim,sr,sg,sb,fr,fg,fb,M.wet,0,W,0,0);
      if(y%40===39)yield;
      if(!to2)continue;
      const {runs,rows,covered}=leaves;
      for(let q=rows[y];q<rows[y+1];q+=6){
        const x=runs[q],n=runs[q+1],m=y*W+x,o=runs[q+2],a=runs[q+3];
        to2.set(out.subarray(m,m+n),o);
        if(a>=0)tint(covered,to2,above,y*W,y,light,halo,lit?day:dim,sr,sg,sb,fr,fg,fb,M.wet,x,x+n,runs[q+4]-m,a-m);
      }
    }
    if(to2){
      leaves.data=new Uint32Array(to2.buffer);
      const shade=(m,c)=>'#'+[0,8,16].map(k=>min(255,round(c[k]*min(1.6,(to[m]>>k&255)/max(8,px[m]>>k&255)))).toString(16).padStart(2,'0')).join('');
      const [low,high]=[T.soil[4],T.soil[5]].map(c=>{const k=ink(c);return {0:k.r,8:k.g,16:k.b}});
      leaves.blades=leaves.grass.map(([x,y,n])=>[x,y,n,shade(y*W+x,low),shade(y*W+x,high)]);
    }
  }
  const none=new Int32Array(0);
  function develop(mood,to){for(const _ of expose(kept,mood,to));}
  function gleam(px,B,m,W,q){
    for(let x=0;x<W;x++,m++){
      const p=px[m],e=p>>>24;if(e<200||e===SKY||e===FAR)continue;
      const o=(q+(x>>2))*3,k=(e-180)/1200;B[o]+=(p&255)*k;B[o+1]+=(p>>8&255)*k;B[o+2]+=(p>>16&255)*k;
    }
  }
  // Both helpers handle a single row. Small functions that run a thousand times
  // are compiled at once by every engine; one long loop stays slow in WebKit.
  function spread(a,to,at,next,v,W){
    for(let x=0,o=at,n=0;x<W;x+=4,n+=9)for(let c=0;c<3;c++,o++,n++){
      const p=a[o]+(a[o+next]-a[o])*v,q=(a[o+3]+(a[o+3+next]-a[o+3])*v-p)*.25;
      to[n]=p;to[n+3]=p+q;to[n+6]=p+q*2;to[n+9]=p+q*3;
    }
  }
  const tone=t=>t>228?t>292?255:228+(t-228)*.42:t;
  const press=v=>v>1.25?1.25+(v-1.25)*.45:v;
  function tint(from,out,above,row,y,light,halo,day,sr,sg,sb,ar,ag,ab,wet,x0,x1,df,dt){
    for(let x=x0,m=row+x0,n=x0*3;x<x1;x++,m++,n+=3){
      const p=from[m+df],t=p>>>24;
      if(t===SKY||!p){out[m+dt]=p&&m<above.length?above[m]:0;continue}
      if(t===FAR){out[m+dt]=-16777216|min(255,(p>>16&255)*ab)<<16|min(255,(p>>8&255)*ag)<<8|min(255,(p&255)*ar);continue}
      const e=t/255,a=1-e*.7,s=day[x],zr=halo[n],zg=halo[n+1],zb=halo[n+2];
      let r=light[n]+s*sr,g=light[n+1]+s*sg,b=light[n+2]+s*sb,q=0;
      if(wet&&t===WET){const u=(m*7+(y>>1)*13)%11<4?1.5:.8;r=r*.86+zr*.012*u;g=g*.9+zg*.012*u;b=b*.98+zb*.012*u;q=u*7}
      r=press(r);g=press(g);b=press(b);
      out[m+dt]=-16777216|tone((p>>16&255)*(b+(1-b)*e)+zb*a+q*1.2)<<16|tone((p>>8&255)*(g+(1-g)*e)+zg*a+q*.9)<<8|tone((p&255)*(r+(1-r)*e)+zr*a+q*.7);
    }
  }
  // Turns the tags left by claim() and hide() into one sheet with three cells for each
  // crown: the foliage, the scenery it covers and whatever stands in front of it.
  // rows[y] points at runs of six: x, length, sheet index, covered cell, covered pixel, crown.
  function gather(){
    const list=crowns.map((c,i)=>({...c,tag:i+1,x:W,y:H,r:0,b:0,n:0,front:0,edge:new Map()})),raw=[];
    for(let y=0;y<H;y++)if(used[y])for(let x=0,m=y*W;x<W;){
      const v=leaf[m+x];let e=x+1;while(e<W&&leaf[m+e]===v)e++;
      if(v){
        const c=list[(v&0x7fff)-1],front=v>0x7fff;
        raw.push([y,x,e-x,c,front]);
        if(front)c.front+=e-x;
        else{
          c.x=min(c.x,x);c.r=max(c.r,e);c.y=min(c.y,y);c.b=max(c.b,y+1);c.n+=e-x;
          const row=c.edge.get(y);
          if(row){row[1]=e}else c.edge.set(y,[x,e]);
        }
      }
      x=e;
    }
    const live=list.filter(c=>c.n>=70);
    if(!live.length)return null;
    const width=1024;let X=0,Y=0,shelf=0;
    const cell=(w,h)=>{
      if(X+w+1>width){X=0;Y+=shelf;shelf=0}
      const at=[X,Y];X+=w+1;shelf=max(shelf,h+1);return at;
    };
    for(const c of [...live].sort((a,b)=>b.b-b.y-(a.b-a.y))){
      c.w=c.r-c.x;c.h=c.b-c.y;c.leaf=cell(c.w,c.h);c.back=cell(c.w,c.h);c.over=c.front?cell(c.w,c.h):null;
    }
    const height=Y+shelf,rows=new Int32Array(H+1),out=[],covered=new Int32Array(live.reduce((n,c)=>n+c.n,0));
    let at=0,row=0;
    for(const [y,x0,n0,c,front] of raw){
      while(row<=y)rows[row++]=out.length;
      if(!c.w)continue;
      const x=max(x0,c.x),n=min(x0+n0,c.r)-x;if(n<=0||y<c.y||y>=c.b)continue;
      const to=([a,b])=>(b+y-c.y)*width+a+x-c.x;
      if(front)out.push(x,n,to(c.over),-1,0,0);
      else{
        out.push(x,n,to(c.leaf),to(c.back),at,0);
        for(let i=0;i<n;i++)covered[at++]=under[y*W+x+i]|0;
      }
    }
    while(row<=H)rows[row++]=out.length;
    // Fixed points on real foliage: loose twigs on the outline, glints on the lit side,
    // and spots of sun on open ground around the foot.
    live.forEach((c,i)=>{
      const q=k=>h2(c.x0*7+k,c.y0,61),own=(x,y)=>leaf[y*W+x]===c.tag;
      c.id=i;c.twigs=[];c.glints=[];c.spots=[];
      for(let k=0;k<7;k++){
        const y=c.y+floor(c.h*(.12+.8*q(k))),row=c.edge.get(y);if(!row)continue;
        c.twigs.push([(k&1?row[1]-3:row[0]+2)-c.x,y-c.y,k&1?1:-1]);
      }
      for(let k=0;k<9;k++){
        const y=c.y+floor(c.h*(.08+.5*q(k+20))),row=c.edge.get(y);if(!row)continue;
        const x=round(row[0]+(row[1]-row[0])*(.16+.5*q(k+30)));if(own(x,y))c.glints.push([x-c.x,y-c.y]);
      }
      if(c.power>.55)for(let k=0;k<9;k++){
        const a=q(k+40)*2*PI,d=sqrt(q(k+50)),x=round(c.x0+8+cos(a)*d*34*c.power),y=round(c.y0+3+sin(a)*d*11*c.power);
        if(x>4&&x<W-4&&y>0&&y<H-3&&!leaf[y*W+x]&&!leaf[y*W+x+4]&&cover(x,y)==='ground')c.spots.push([x,y,2+floor(q(k+60)*4)]);
      }
      delete c.edge;
    });
    // Tufts of grass on bare soil. Their two tones follow the light of that spot.
    const bare=new Set(T.soil.map(c=>ink(c).v&0xffffff)),grass=[];
    for(let i=0;i<2600&&grass.length<230;i++){
      const x=8+floor(h2(i,1,83)*(W-16)),y=96+floor(h2(i,2,83)*(H-110)),m=y*W+x;
      if(cover(x,y)!=='ground'||[0,-3,3,-5*W,-5*W-3,-5*W+3].some(d=>leaf[m+d]||!bare.has(px[m+d]&0xffffff)))continue;
      grass.push([x,y,5+floor(h2(i,3,83)*4)]);
    }
    return {width,height,rows,grass,runs:Int32Array.from(out),covered,crowns:live.map(({x,y,w,h,x0,y0,power,needles,weeps,leaf,back,over,id,twigs,glints,spots})=>({id,x,y,w,h,needles,weeps,foot:[x0,y0],power,leaf,back,over,twigs,glints,spots}))};
  }
  // The sheet for the current light, handed over once so that only the canvas keeps it.
  function foliage(){
    const f=kept?.foliage;if(!f?.data)return null;
    const {width,height,crowns,data}=f;f.data=null;
    for(const c of crowns){
      const tones=[];
      for(let i=0;i<60;i++){
        const v=data[(c.leaf[1]+floor(h2(i,c.id,3)*c.h))*width+c.leaf[0]+floor(h2(i,c.id,4)*c.w)];
        if(v>>>24)tones.push([(v&255)*3+(v>>8&255)*4+(v>>16&255),v]);
      }
      tones.sort((a,b)=>a[0]-b[0]);
      c.tints=[.28,.62,.9].map(q=>{const v=tones[floor(q*(tones.length-1))]?.[1]||0;return '#'+((v&255)<<16|v&0xff00|v>>16&255).toString(16).padStart(6,'0')});
    }
    return {width,height,crowns,data,grass:f.blades};
  }
  function patch(a){
    let x=W,r=0,y=H,b=0;
    for(let j=0,m=0;j<H;j++)for(let i=0;i<W;i++,m++)if(a[m]){if(i<x)x=i;if(i>=r)r=i+1;if(j<y)y=j;b=j+1}
    x&=~3;r=min(W,r+3&~3);if(r<=x)return {x:0,y:0,r:0,b:0,data:a.slice(0,0)};
    const data=new Uint8Array((r-x)*(b-y));for(let j=y;j<b;j++)data.set(a.subarray(j*W+x,j*W+r),(j-y)*(r-x));
    return {x,y,r,b,data};
  }
  function blur(a,w,h,r){ // running box blur, both directions
    const k=1/(2*r+1),t=new Float32Array(a.length);
    const pass=(from,to,n,m,sn,sm)=>{
      for(let j=0;j<m;j++)for(let c=0;c<3;c++){
        const o=j*sm+c;let s=0;for(let i=0;i<=r;i++)s+=from[o+i*sn];
        for(let i=0;i<n;i++){to[o+i*sn]=s*k;if(i+r+1<n)s+=from[o+(i+r+1)*sn];if(i-r>=0)s-=from[o+(i-r)*sn]}
      }
    };
    pass(a,t,w,h,3,w*3);pass(t,a,h,w,w*3,3);
  }
  function show(g,mood){
    if(typeof g.createImageData==='function'){
      const image=g.createImageData(W,H);
      if(image?.data){develop(mood,new Uint32Array(image.data.buffer));g.putImageData(image,0,0)}
      return;
    }
    // Plain rectangles for contexts without pixel access, such as the GJS preview.
    const out=new Uint32Array(W*H),hex=new Map();develop(mood,out);
    for(let y=0;y<H;y++)for(let x=0;x<W;){
      const v=out[y*W+x]&0xfcfcfc;let n=x+1;
      while(n<W&&(out[y*W+n]&0xfcfcfc)===v)n++;
      let c=hex.get(v);
      if(!c)hex.set(v,c='#'+((v&255)<<16|v&0xff00|v>>16).toString(16).padStart(6,'0'));
      g.fillStyle=c;g.fillRect(x,y,n-x,1);x=n;
    }
  }

  // ── Palettes ───────────────────────────────────────────────────────────
  // Six tones each: outline, deep, shadow, base, light, highlight.
  const R={
    wood:['#2a1626','#502832','#7a3d39','#a65a40','#cd7f4b','#f0b06c'],
    walnut:['#1f1322','#38202e','#573239','#7b4840','#a2684c','#cf9763'],
    oak:['#3a2230','#6e4038','#9c6644','#c78f55','#e6b973','#fbe0a2'],
    stone:['#221d33','#3e374c','#5d5364','#80727a','#a89788','#d3c2a4'],
    slate:['#151630','#262a4a','#3b4468','#576487','#7f8fac','#b6c5d3'],
    gold:['#472430','#87492d','#c27d2f','#ebb040','#ffd96b','#fff4b8'],
    iron:['#1a1829','#2f2d42','#4a4a62','#6d718c','#9ca6ba','#dde6e6'],
    copper:['#351a2c','#6d2f35','#a84f3a','#d67a48','#f2a765','#ffd9a0'],
    crimson:['#33122a','#661c38','#9c2c3e','#cc4541','#ec6f4b','#ffab6e'],
    orange:['#40192c','#803032','#bd5630','#e58433','#fbb145','#ffe07e'],
    amber:['#46262c','#875329','#c1852f','#e8b43d','#fdd85e','#fff3a4'],
    willow:['#1b2a2c','#35502f','#577537','#829a40','#adb953','#dedc92'],
    olive:['#1c2632','#33453a','#54673b','#7e8c42','#adb055','#e0d684'],
    green:['#12232e','#1f423d','#326643','#53894a','#86b157','#c6d97b'],
    pine:['#0f1e2d','#183a40','#24564f','#36755a','#5b9a66','#9ac481'],
    teal:['#0e2033','#153f4e','#1f626b','#318b87','#5fbba1','#aee6bf'],
    blue:['#161838','#26316a','#38529b','#5180c6','#82b0e6','#c6e6fd'],
    violet:['#1f1539','#3b2564','#5e3b90','#8a5bbd','#ba8adf','#ecc6fb'],
    pink:['#38163c','#6e2759','#ab4076','#dc6a92','#f79eae','#ffd8d2'],
    cream:['#4b3341','#87654f','#bd976c','#e2c38e','#f7e4b5','#fffce4'],
    plaster:['#3a2130','#6f4340','#9a6549','#c08a5c','#dcae78','#f3d3a0'],
    basalt:['#14102a','#251d41','#3b2f5b','#564675','#7a6896','#aa9cbd'],
    ice:['#122540','#1d4a69','#2c7c95','#4db6bd','#95e5d8','#e6fff2'],
    hull:['#141b33','#2a3858','#465b7d','#6d87a3','#a2bccb','#e4f1ee'],
    panel:['#1a2340','#31415f','#56698a','#8398b0','#b9cad4','#f0f7f2'],
    lava:['#3a0f27','#7c1b2b','#c93a24','#f77522','#ffb534','#fff3a0'],
    bark:['#221526','#402733','#614040','#86604f','#ad8a68','#dcc296'],
    // Vesper. The veil takes a quarter of their light.
    ash:['#0d0e13','#1b1d25','#2c2f39','#424651','#676c79','#a6acb8'],
    flint:['#0f1115','#202329','#343840','#4b5059','#70767f','#afb4ba'],
    ebony:['#131010','#2a211f','#443530','#634d42','#8d705b','#c4a688'],
    pewter:['#1c1814','#40352a','#6d5a42','#9a7f5b','#c6ab7e','#eddcb6'],
    blood:['#1b090d','#46121a','#7a1e24','#a8302e','#cc5243','#ea9272'],
    pall:['#101117','#1f2129','#31343f','#484c59','#6f7482','#abb0bc'],
    yew:['#0b0f0e','#141c1a','#212c28','#313f38','#4c5d52','#7c8e80'],
    wither:['#100e0f','#231d1b','#3a2e29','#544238','#776152','#a8937f'],
    ember:['#19090c','#3a1217','#601c21','#8a2b2c','#b14a3f','#d98768'],
    limb:['#090a0c','#15171b','#24272d','#393d45','#5f646d','#a0a5ab'],
    bone:['#24262b','#494c52','#73767b','#9b9d9f','#c0c0bd','#e6e4dc'],
    birch:['#33283b','#6a5a66','#a3938f','#d3c5b2','#f0e8d0','#fffdf0']
  };
  const paper='#fff3cc',gilt='#ffd96b',night='#1a1228';
  const themes={
    guild:{
      id:0,wood:R.wood,frame:R.walnut,trim:R.gold,stone:R.stone,wall:R.plaster,top:R.orange,
      cloth:[R.crimson,R.teal,R.orange],seat:R.teal,soil:['#22333c','#35503f','#456140','#5b7343','#8c9049','#cdb65e'],
      water:['#122a4a','#1a4865','#25707f','#439c98','#8ccfb0','#f3efc0'],
      leaf:[R.crimson,R.orange,R.amber,R.pine,R.olive],path:R.stone,flame:R.lava,
      dusk:[.8,.72,.84],inside:[.72,.63,.66],glow:[1,.62,.27],haze:20,sun:[.62,.45,.2],
      paper:[R.amber,R.orange,R.crimson],floor:['#66393b','#855041','#a0654b','#b47855','#c98e62','#e6b57d']
    },
    cave:{
      id:1,wood:R.basalt,frame:R.basalt,trim:R.copper,stone:R.basalt,wall:R.basalt,top:R.violet,
      cloth:[R.violet,R.ice,R.pink],seat:R.violet,soil:['#130f29','#1d1939','#2b264c','#3e3763','#5a5080','#8478a6'],
      water:['#0d1f4a','#123c70','#1b6c96','#31a7b4','#7be3d0','#e8fff0'],
      leaf:[R.pink,R.ice,R.violet,R.teal,R.blue],path:R.slate,flame:R.lava,
      dusk:[.76,.72,.92],inside:[.84,.74,.86],glow:[.92,.5,.62],haze:20,sun:[.2,.42,.52],
      paper:[R.ice,R.pink,R.violet],floor:['#2f2647','#42365d','#544670','#655681','#796996','#9c8bb2']
    },
    lab:{
      id:2,wood:R.hull,frame:R.hull,trim:R.ice,stone:R.hull,wall:R.panel,top:R.blue,
      cloth:[R.blue,R.teal,R.orange],seat:R.orange,soil:['#0f2238','#173a4a','#22565a','#357668','#5b9a78','#a0cc94'],
      water:['#102a55','#174b7b','#2079a0','#3fafc0','#8fe6dc','#f0fff4'],
      leaf:[R.pink,R.teal,R.ice,R.amber,R.green],path:R.panel,flame:R.ice,
      dusk:[.72,.76,.94],inside:[.86,.84,.92],glow:[.5,.78,.82],haze:17,sun:[.3,.44,.5],
      paper:[R.ice,R.amber,R.pink],floor:['#33425f','#46587a','#586d8c','#69809d','#8198b0','#aabfca']
    }
  };
  growth.vesper=growth.guild;
  themes.vesper={...themes.guild,gothic:true,wood:R.ebony,frame:R.ash,trim:R.pewter,stone:R.flint,wall:R.flint,top:R.ash,
    cloth:[R.blood,R.pall,R.blood],seat:R.blood,soil:['#0f1114','#16191b','#1f2325','#2b3031','#424846','#6d736f'],
    water:['#090b0f','#0f1318','#171d24','#232c35','#4a5661','#a9b4ba'],
    leaf:[R.ember,R.yew,R.pall,R.yew,R.wither],path:R.flint,
    dusk:[.72,.74,.82],inside:[.84,.84,.9],glow:[1,.5,.24],haze:12,sun:[.16,.17,.2],
    floor:['#121318','#212329','#31343b','#42454d','#5b5f67','#8b8f96']
  };
  // What Vesper sets up in place of the harvest of the guild.
  const mourning={hay:['grave',3],scarecrow:['mourner',0],statue:['mourner',0],fence:['railing',0],pumpkin:v=>v===1?null:['grave',v%3]};
  const amberGlow=[1,.62,.27];

  // ── Objects ────────────────────────────────────────────────────────────
  // x is the middle and y the ground line. v selects a distinct variant.
  // put() is the only way onto the map, so inventory() can count real objects.
  let count=null;
  function put(kind,x,y,v=0,...more){
    if(count)count(kind,x,y,v);
    if(kind==='lily')pads.push([x,y]);
    if(!count)(anchors.sites[kind]||=[]).push(kind==='boat'?[round(x),round(y),v,...more]:[round(x),round(y),v]);
    const other=T.gothic&&!count&&mourning[kind],swap=typeof other==='function'?other(v):other;
    if(kind==='boat')return ghost(()=>P.boat(x,y,v)); // boats.js moves them, only their light stays on the water
    const low=open.has(kind)||flat.has(kind);
    plate=low&&kind!=='lawn'?1:0; // hides nobody, yet no animal walks over it
    solid(low?0:y,kind==='bookend'?more[0]:girth[kind]||10,()=>swap?P[swap[0]](x,y,swap[1]+(kind==='statue'?v:0),...more):P[kind](x,y,v,...more));plate=0;
  }
  // Rows of [kind,x,y,variant,...] are painted back to front, floor pieces first.
  const flat=new Set(['site','carpet','bed','starfloor','braid','lawn','mat','rug','pad','pool','rails','dais','pavilion','lily']);
  // Walked over or hung on a wall. Everything else is solid for its lowest 10 px, or more if it is deep.
  const open=new Set(['dock','deck','banner','valance','curtain','web','herbs','chart','dome','moonphase']);
  const girth={greenhouse:44,tent:26,forge:16,worktop:16,counter:14,readdesk:14,sofa:14,settee:14,mossbed:14,cart:16,tallcase:14,stacks:16,well:14,fire:14};
  const depth=r=>r[2]-(flat.has(r[0])?W:0);
  function scene(rows,gone){rows.slice().sort((a,b)=>depth(a)-depth(b)).forEach(r=>gone?.has(r)?ghost(()=>P[r[0]](...r.slice(1))):put(...r))}
  // Throws the dice of an object without painting it, so that everything after it stays as it was.
  function ghost(fn){const w=PW,l=leaf;PW=0;leaf=null;fn();PW=w;leaf=l}
  // Wild growth gives way to what was set by hand: no bush stands in a bench, no trunk in a fence,
  // and no crown in front hides a tent or a willow. Half widths and heights, as they are painted.
  const bulk={bench:[25,29],tent:[36,62],logs:[19,28],hay:[18,30],statue:[14,50],birdbath:[16,26],sign:[15,38],cart:[20,36],barrel:[12,34],barrow:[22,30],scarecrow:[19,57],fire:[19,27],
    greenhouse:[44,72],well:[31,70],cottage:[46,80],mill:[46,110],arch:[40,82],easel:[19,53],hive:[13,28],solar:[30,39],battery:[19,37],turbine:[12,100],mast:[13,110],tower:[14,72],dish:[20,60],
    crate:[14,25],drip:[16,30],altar:[18,40],crystal:[17,28],pool:[46,20],grove:[50,90],bush:[21,24],rock:[15,20],bloom:[18,20],toadstool:[11,15],post:[10,60],birdhouse:[10,60]};
  function givesWay(wild,set){
    const low=new Set(['bush','rock','bloom','toadstool','post','fence','birdhouse','lawn','lily','reeds','planter']),gone=new Set(),kept=[];
    const half=r=>r[0]==='tree'?9*(r[4]||1):r[0]==='fence'||r[0]==='planter'||r[0]==='pool'?(r[4]||60)/2+(r[0]==='pool'?r[4]/2:0):(bulk[r[0]]||[14])[0];
    const meets=(a,b)=>abs(a[2]-b[2])<10&&abs(a[1]-b[1])<half(a)+half(b)-3;
    // The share of b that the crown, or the bulk, of a hides.
    const hides=(a,b)=>{
      if(a[2]<=b[2]||low.has(b[0])||b[0]==='tree'&&b[3]!==7)return 0;
      const k=a[4]||1,[l,t]=b[0]==='tree'?[36*(b[4]||1),66*(b[4]||1)]:bulk[b[0]]||[14,30],[w,top,foot]=a[0]==='tree'?[31*k,82*k,28*k]:[half(a),(bulk[a[0]]||[0,24])[1],0];
      return max(0,min(a[1]+w,b[1]+l)-max(a[1]-w,b[1]-l))*max(0,min(a[2]-foot,b[2])-max(a[2]-top,b[2]-t))/(2*l*t);
    };
    for(const r of wild)if(set.some(o=>o!==r&&(meets(r,o)||hides(r,o)>(o[0]==='tree'?.07:.22)))||r[0]!=='tree'&&kept.some(o=>meets(r,o)))gone.add(r);else kept.push(r);
    return gone;
  }

  const bookInks=[R.crimson,R.teal,R.orange,R.violet,R.blue,R.green,R.amber,R.pink];
  function books(x,y,w,h){
    for(let i=x;i<x+w-2;){
      const p=pick(bookInks),n=min(x+w-i,2+rnd(4)),t=h-rnd(4),lean=rnd(9)===0;
      if(rnd(11)===0){flask(i+3,y,rnd(5));i+=8;continue}
      if(lean&&i+7<x+w){for(let k=0;k<t;k++)box(i+floor(k/3),y-k-1,3,1,k%5===3?p[4]:p[3]);i+=6;continue}
      box(i,y-t,n,t,p[2]);box(i,y-t,1,t,p[4]);box(i,y-t,n,1,p[4]);
      if(n>2){box(i,y-t+2,n,1,gilt);if(rnd(2))box(i+1,y-3,n-1,1,p[5])}
      i+=n;if(rnd(8)===0)i+=2;
    }
  }
  function flask(x,y,v=0){
    const p=[R.teal,R.pink,R.green,R.amber,R.violet,R.crimson,R.blue][v%7],s=v%3;
    if(s===0){box(x-1,y-9,3,4,p[1]);box(x-1,y-9,2,3,'#dff2e6a0');cut(x-3,y-6,7,6,p[0]);cut(x-2,y-5,5,4,p[3]);box(x-2,y-5,2,1,p[5])}
    if(s===1){box(x-1,y-11,3,11,p[0]);box(x-1,y-8,2,7,p[3]);box(x-1,y-8,1,5,p[5])}
    if(s===2){cut(x-3,y-8,6,8,p[0]);box(x-2,y-6,4,5,p[2]);box(x-2,y-6,1,4,p[4]);box(x-2,y-7,4,1,p[5])}
    box(x-1,y-(s===1?12:s?9:10),2,1,R.wood[4]);
  }
  function wax(x,y,h=7){
    lit(150,()=>{box(x-2,y-h,4,h,'#8a5a48');box(x-1,y-h,2,h,'#f3d9a4');box(x-1,y-h,1,h,paper)});
    lit(255,()=>{box(x-1,y-h-4,2,3,'#ff9a35');dot(x,y-h-5,'#ffcf5c');box(x-1,y-h-2,2,1,'#fff6c8')});
    lamp(x,y-h-2,26,.5,amberGlow);
    if(!count)glow(x,y-h-2,16,'candle');
  }
  function clump(x,y,r,level,p){
    for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i++){
      const d=i*i+j*j*1.25;if(d>r*r+.8)continue;
      const X=round(x)+i,Y=round(y)+j;
      if(d>(r-1.4)**2&&h2(X,Y,7)>.62)continue;
      const t=level-j/r*1.15-i/r*.5+(h2(X>>1,Y,5)-.5)*.9;
      dot(X,Y,p[clamp(round(t),j>r*.5?1:1,5)]);
    }
  }
  // Leaf masses: dark silhouette first, then overlapping lit tufts.
  function crown(x,y,lobes,p,size=6){
    for(const [a,b,r] of lobes)oval(x+a,y+b+1,r+2,r*.9+2,p[0]);
    for(const [a,b,r] of lobes)oval(x+a,y+b,r,r*.86,p[1]);
    const all=[];
    lobes.forEach(([a,b,r],k)=>{
      for(let i=0;i<r*r/size/1.5;i++){
        const q=i*2.4+k,d=sqrt((i+.5)/(r*r/size/1.5))*(r-size*.35);
        const u=cos(q)*d,v=sin(q)*d*.86;
        all.push([x+a+u,y+b+v,2.25-v/r*1.25-u/r*.55+(rnd(10)-5)*.05,b]);
      }
    });
    all.sort((a,b)=>a[2]-b[2]);
    for(const [a,b,l] of all)clump(a,b,size-1+rnd(2),l,p);
    for(const [a,b,l] of all)if(l>2.7&&rnd(3)===0){box(a-2,b-3,2,1,p[5]);dot(a+1,b-1,p[5])}
  }
  function litter(x,y,a,b,n,ps){
    for(let i=0;i<n;i++){
      const q=rnd(628)/100,d=sqrt(rnd(1000)/1000),u=round(x+cos(q)*a*d),v=round(y+sin(q)*b*d),p=pick(ps);
      if(rnd(3)){box(u,v,2,1,p[3]);dot(u,v-1,p[4])}
      else{box(u,v,3,1,p[3]);box(u+1,v-1,1,3,p[4]);dot(u+1,v+1,p[2])}
    }
  }
  // A weeping willow: a leaning trunk forks into a few boughs, every bough ends in a dome of its own
  // height, and from the domes long tresses of narrow leaves hang down in tiers. The tresses are few
  // and wide, with dark gaps between them, so each one can be followed from the top to its tip.
  function weeping(x,y,R1,H,p){
    const k=H/94,z=R1/45,s=round(x)*7+round(y),hang=[];
    shade(x+5*k,y,R1*1.02,R1*.24);
    // [across, top, half width, height of the dome, distance to the front, how far down it hangs]
    const domes=[[-2,95,25,20,-1,.52],[-23,80,19,17,-.6,.2],[22,83,20,18,-.5,.16],[-36,60,13,14,.1,.06],[37,62,13,14,.15,.1],[-14,71,17,15,.55,.26],[13,68,18,15,.6,.3]];
    domes.forEach(([a,b,w,t,front,stop],d)=>{
      const n=max(4,round(w*z/2.9));
      for(let i=0;i<=n;i++){
        const u=(i/n*2-1),e=h2(i,s+d,1),f=h2(i,s+d,2),v=sqrt(max(0,1-u*u)); // over the round of the dome
        const X=x+a*z+u*w*z,Y=y-b*k+(1-v*.94)*t*k*1.1+(1-abs(u))*t*k*.34;
        // Over the trunk the curtain opens like a gate.
        const gate=max(0,1-abs(X-x+1)/(17*z))*(front>0?.34:.1);
        const low=(e>.84&&front>-.2&&abs(X-x)>15*z?.05:stop+.03+e*.17+(i&1?.08:0)+gate)*H*(1-.25*abs(u));
        hang.push({x0:x+a*z+u*w*z*.34,y0:y-b*k+(1-sqrt(1-u*u*.12))*t*k,X,Y,end:y-max(3,low)+front*3*k,wide:(1.8+f*1.5)*sqrt(k),front:front+.2*v-abs(u)*.1,u,seed:floor(e*97)+i,d});
      }
    });
    // A few young shoots leave the top and bend over later than the others.
    for(const [a,b,to] of [[-9,97,-17],[6,98,15],[-30,79,-41],[31,82,43]])hang.push({x0:x+a*z,y0:y-b*k,X:x+to*z,Y:y-(b-7)*k,end:y-(b-19-h2(a,s)*8)*k,wide:.9*sqrt(k),front:-1.2,u:to<0?-.7:.7,seed:b,d:9});
    hang.sort((a,b)=>a.front-b.front);
    const tress=(q,mode)=>{
      const {x0,y0,X,Y,end,wide,front,u,seed}=q,arc=max(3,round((Y-y0)+abs(X-x0)*.55)),fall=max(4,end-Y),N=arc+fall;
      for(let j=0;j<N;j++){
        const f=min(1,j/arc),g=max(0,j-arc)/fall,cx=x0+(X-x0)*sin(f*PI/2)+sin(j*.06+seed)*1.1*g+u*2.4*sin(g*PI*.5),cy=j<arc?y0+(Y-y0)*(1-cos(f*PI/2)):Y+j-arc;
        const half=j<3?wide*.7:wide*(1-g**2.2*.82)*(.92+.16*sin(j*.22+seed)),l=round(cx-half),r=round(cx+half),R=round(cy);
        const reach=(j+seed)%5===0?1:0,left=(j+seed)%5===2?1:0;
        if(mode){box(l-1-left,R-(j?0:1),r-l+3+left+reach,j>N-2?2:1,p[front<-.7?0:front<.2?0:1]);continue}
        const deep=front<-.7?-1.15:front<-.1?-.45:.35;
        for(let c=l-left;c<=r+reach;c++){
          const t=(c-cx)/max(1,half),leaf=((j+round(abs(c-cx)*1.5)+seed)%5+5)%5;
          const m=2.65+deep-t*.95-u*.5+(1-f)*.75+(j<arc?.35:0)-g*(1-g)*1.5+(leaf===0?1:leaf===3?-.95:0);
          dot(c,R,p[clamp(round(m),1,5)]);
        }
      }
    };
    // Behind the trunk hangs the far side of the crown, in its own shade. It does not move, all the rest does.
    for(let i=0;i<13;i++){
      const u=i/6-1,e=h2(i,s,8),X=x+u*31*z+e*2,top=y-(62+e*8)*k,low=y-(13+e*13+abs(u)*9+(i&1)*7)*k;
      for(let j=top;j<low;j++){const w=(3.1-2.3*((j-top)/(low-top))**2.4)*sqrt(k);box(X-w,j,2*w+1,1,p[0]);if((round(j)+i*2)%5<2)box(X-w+1,j,max(1,w),1,p[1])}
    }
    // Trunk and boughs
    const B=R.bark,wood=(pts,w0,w1)=>{let n=0;for(let i=0;i<pts.length-1;i++){const [a,b]=pts[i],[c,d]=pts[i+1],m=max(1,round(max(abs(c-a),abs(d-b))));for(let j=0;j<m;j++,n++){const q=(i+j/m)/(pts.length-1),e=max(.7,(w0+(w1-w0)*q)),cx=a+(c-a)*j/m,cy=b+(d-b)*j/m;box(cx-e-1,cy,2*e+2,1,B[0]);for(let o=-e;o<=e;o++){const t=o/e;dot(cx+o,cy,B[clamp(round(2.9-t*1.5+(h2(round(o+cx*.2),floor(cy/4),s)-.5)*1.5),1,4)])}}}};
    const P=(a,b)=>[x+a*z,y-b*k];
    wood([P(1,40),P(-8,56),P(-24,70)],3.2*k,1.3*k);wood([P(1,38),P(12,54),P(24,71)],3*k,1.3*k);wood([P(0,44),P(-1,60),P(3,78)],3.4*k,1.6*k);
    wood([P(2,46),P(3.5,30),P(-1,15),P(-2,0)],4.4*k,7.2*k);
    for(const [a,b,c] of [[-6,-15,1.5],[4,13,2.2],[-2,-6,3.4],[1,5,3.8]])wood([P(a,5),P((a+b)/2,2.4),P(b,-c+1)],2.7*k,1*k);
    for(const [a,b,r] of [[-3.4,22,2.4],[-5,8,2.8],[2.6,3,2.4]])clump(x+a*z,y-b*k,max(1.6,r*k),2.4,R.green);
    living(x,y,1.1*k,()=>{if(tag)crowns[tag-1].weeps=true;for(const q of hang)tress(q,1),tress(q,0)});
  }
  function trunk(x,y,w,h,p,lean=0){
    for(let j=0;j<h;j++){
      const b=w/2+(j<5?(5-j)*.8:0),u=x+lean*j/h;
      box(u-b-1,y-j,2*b+2,1,p[0]);box(u-b,y-j,2*b,1,p[2]);box(u-b,y-j,b*.9,1,p[3]);
      box(u-b+1,y-j,max(1,b*.3),1,p[4]);if(h2(round(x),y-j,3)>.6)box(u+b*.2,y-j,2,1,p[1]);
    }
  }
  const emblems={
    leaf:['.....3.....','.....3.....','..3.343.3..','..3334333..','3..34443..3','33334543333','.333444333.','..3334333..','.33.343.33.','.....3.....','.....2.....'],
    flame:['....3......','....33.....','...3433....','...34433.3.','.3.344433..','.334454333.','3344554433.','3445555443.','3445555443.','.34455443..','..333333...'],
    star:['.....4.....','.....4.....','....343....','....343....','..3344433..','44444544444','..3344433..','....343....','....343....','.....4.....','.....4.....'],
    moon:['...3333....','..344333...','.3443......','.344.......','3443....4..','3443...454.','3443....4..','.344.......','.34433...3.','..3444333..','...33333...'],
    gear:['....333....','.3.34443.3.','.334444433.','..4433344..','33443.34433','344 3.34443'.replace(' ','.'),'33443.34433','..4433344..','.334444433.','.3.34443.3.','....333....'],
    drop:['.....3.....','....343....','....343....','...34443...','...34443...','..3445443..','..3444443..','..3444443..','..3344433..','...33333...','...........']
  };
  const marks=['leaf','flame','star','moon','gear','drop'];

  const P={
    // Storage
    basket(x,y,v){
      shade(x,y,11,4);
      for(let j=0;j<10;j++){row(x,y-j-1,8+j*.3,R.oak);for(let i=-7;i<8;i+=4)dot(x+i+(j&1)*2,y-j-1,R.oak[1])}
      box(x-11,y-12,23,3,R.oak[0]);box(x-10,y-11,21,1,R.oak[5]);
      if(v===0)for(const a of [-6,-1,5])ball(x+a,y-14,3,3,R.crimson);
      if(v===1)for(const a of [-5,0,6]){ball(x+a,y-14,4,3,R.cream);box(x+a-2,y-16,3,1,R.oak[4])}
      if(v===2)for(let i=0;i<5;i++)mush(x-7+i*4,y-11,3,i%2?R.crimson:R.oak);
      if(v===3)for(const [a,p] of [[-6,R.crimson],[0,R.teal],[6,R.amber]]){ball(x+a,y-14,4,4,p);line(x+a-3,y-15,x+a+2,y-12,p[5])}
      if(v===4)for(let i=0;i<5;i++)clump(x-7+i*4,y-14,3,3.4,T.leaf[i%3]);
    },
    sack(x,y,v){
      const p=[R.oak,R.cream,R.olive][v%3];
      shade(x,y,11,4);ball(x,y-8,10,9,p);box(x-8,y-1,17,1,p[0]);
      ball(x,y-19,5,3,p);box(x-4,y-17,9,2,T.cloth[v%3][3]);
      if(v===0)art(x-3,y-11,['..1..','.111.','11111','..1..'],p);
      if(v===1)for(let i=0;i<9;i++)dot(x-10+rnd(21),y+rnd(3),R.amber[4]);
      if(v===2)for(const a of [-3,2])box(x+a,y-24,2,5,R.green[3]);
    },
    // Shelves and tables
    table(x,y,v,w=70){
      const p=v%3===2?R.oak:v%3?T.frame:T.wood,l=x-(w>>1),t=y-17;
      cast(l,y-2,w,9);
      for(const a of [l+6,l+w-7])turned(a,y+1,15,p,3);box(l+9,y-5,w-18,2,p[2]);
      slab(l,y-12,w,5,15,p);box(l+2,y-9,w-4,1,p[1]);for(let i=l+9;i<l+w-9;i+=9)dot(i,y-14,T.trim[4]);
      const z=t-5;
      if(v===0){ // route map
        cut(x-22,t-16,40,14,R.cream[1]);cut(x-21,t-16,38,13,R.cream[4]);line(x-17,t-7,x-4,t-12,R.crimson[3]);line(x-4,t-12,x+9,t-6,R.crimson[3]);
        box(x+8,t-8,3,3,R.crimson[2]);box(x-14,t-13,6,3,R.teal[4]);wax(l+w-8,z,8);
      }
      if(v===1){ // alchemy
        for(let i=0;i<4;i++)flask(l+9+i*9,z-i%2*3,i);box(l+w-26,z-4,16,4,R.iron[2]);ball(l+w-18,z-9,6,6,R.teal,1);box(l+w-19,z-19,3,5,R.ice[4]);line(l+w-17,z-18,l+w-6,z-11,R.ice[3]);
      }
      if(v===2){ // tea
        ball(x-14,z-5,6,5,R.teal,1);line(x-20,z-6,x-24,z-9,R.teal[3],2);box(x-16,z-11,4,2,R.gold[4]);
        for(const a of [2,14]){box(x+a-3,z-4,7,4,R.cream[2]);box(x+a-3,z-4,7,1,R.cream[5]);box(x+a+4,z-3,2,2,R.cream[3])}oval(x+25,z-1,6,2,R.cream[2]);oval(x+25,z-3,4,2,R.orange[3]);
      }
      if(v===3){ // open tome
        cut(x-13,t-15,26,13,R.crimson[1]);box(x-12,t-16,11,11,R.cream[4]);box(x+1,t-16,11,11,R.cream[5]);box(x-1,t-16,2,12,R.cream[1]);
        for(let i=0;i<4;i++){box(x-10,t-14+i*2,7,1,R.cream[1]);box(x+3,t-14+i*2,5+i%2*2,1,R.cream[1])}wax(l+8,z,9);books(l+w-18,z,13,9);
      }
      if(v===4){ // mechanisms
        for(const [a,r] of [[-20,6],[-9,4],[14,7]]){hoop(x+a,t-9,r,r*.7,R.gold[2],2);hoop(x+a,t-10,r-1,r*.7-1,R.gold[4]);dot(x+a,t-10,paper)}
        line(x+1,t-5,x+6,t-14,R.iron[4],2);box(x+24,t-15,5,10,T.water[4]);box(x+24,t-15,2,3,paper);
      }
      if(v===5){ // supper
        gourd(x-20,z,7,R.orange);oval(x,z-3,10,4,R.cream[1]);oval(x,z-4,9,3,R.orange[3]);for(const a of [-5,0,5])line(x+a-2,z-6,x+a+2,z-2,R.oak[4]);
        box(x+16,z-9,6,8,R.oak[1]);box(x+17,z-9,4,7,R.oak[3]);box(x+16,z-10,6,2,paper);oval(x+29,z-2,4,2,R.crimson[3]);
      }
      if(v===6){ // jewels and lens
        cut(x-20,t-15,18,11,R.violet[1]);for(let i=0;i<3;i++)gem(x-16+i*5,t-6,5,[R.teal,R.crimson,R.amber][i]);hoop(x+12,t-11,6,5,R.gold[3],2);oval(x+12,t-11,4,3,R.ice[4]);line(x+12,t-6,x+20,t-1,R.gold[2],2);wax(l+7,z,7);
      }
      if(v===7){ // seedlings
        for(let i=0;i<5;i++){const a=l+9+i*13;box(a-3,z-5,7,5,R.copper[2]);box(a-3,z-5,7,1,R.copper[4]);clump(a,z-9,3+i%2,3,[R.green,R.olive,R.pine][i%3]);if(i%2)dot(a,z-11,R.pink[4])}
      }
    },
  };
  function gourd(x,y,r,p){
    oval(x,y-r*.8,r+1,r*.85+1,p[0]);
    for(const [a,b] of [[-.55,.5],[.55,.5],[0,.55]])ball(x+a*r,y-r*.8,b*r,r*.8,p,.2);
    box(x,y-r*1.8-1,2,3,R.green[2]);dot(x+1,y-r*1.8-2,R.green[4]);
  }
  function gem(x,y,h,p){
    for(let j=0;j<h;j++){const b=max(0,min(h-j-1,floor(h*.35)));box(x-b-1,y-j,2*b+3,1,p[0]);box(x-b,y-j,2*b+1,1,p[3]);box(x-b,y-j,b,1,p[5])}
  }
  function mush(x,y,r,p,e=0){
    box(x-1,y-r,3,r,R.cream[2]);box(x-1,y-r,1,r,R.cream[4]);
    for(let j=0;j<=r*.8;j++){const b=round(sqrt(1-(j/(r*.8+.4))**2)*r);box(x-b,y-r-j,2*b+1,1,j<1?p[1]:p[3]);box(x-b+1,y-r-j,b,1,p[4])}
    dot(x-r*.4,y-r*1.4,paper);dot(x+r*.4,y-r*1.25,paper);
  }

  Object.assign(P,{
    // Plants. Twelve potted species share three planters.
    pot(x,y,v){
      const q=[R.copper,T.cloth[1],R.stone][v%3];shade(x,y,10,4);
      const top=y-12;
      const leaf=(a,b,c,p)=>{line(x,top,x+a,top+b,p[1],3);line(x,top,x+a,top+b,p[c]);};
      if(v===0)for(const [a,b] of [[-14,-6],[-11,-14],[-5,-19],[2,-21],[8,-17],[13,-11],[15,-4]]){leaf(a,b,3,R.green);for(let k=3;k<9;k+=2)box(x+a*k/9-1,top+b*k/9-1,3,1,R.green[4])}
      if(v===1){trunk(x,top+1,4,12,R.bark,-4);crown(x-3,top-14,[[-6,0,7],[6,-3,8],[0,-8,7]],R.crimson,4)}
      if(v===2)crown(x,top-9,[[-5,2,7],[5,1,7],[0,-6,8]],T.leaf[3],4);
      if(v===3)for(let i=-3;i<4;i++){line(x+i,top,x+i*3,top-13-(i&1)*4,R.green[2]);for(let k=0;k<4;k++)box(x+i*3-(k&1),top-13-(i&1)*4-k*2,2,2,R.violet[3+(k&1)])}
      if(v===4)for(const [a,b] of [[-7,-14],[1,-22],[8,-12]]){line(x+a*.3,top,x+a,top+b,R.green[2],2);box(x+a*.6,top+b*.5,4,2,R.green[4]);oval(x+a,top+b,5,5,R.amber[2]);oval(x+a,top+b,4,4,R.amber[4]);oval(x+a,top+b,2,2,R.walnut[2])}
      if(v===5){tube(x,top+2,5,17,R.green);oval(x,top-15,4,2,R.green[4]);box(x-10,top-10,3,6,R.green[2]);box(x-10,top-5,6,3,R.green[2]);box(x+6,top-8,6,3,R.green[2]);box(x+9,top-13,3,7,R.green[3]);for(let i=0;i<7;i++)dot(x-3+i%3*3,top-12+i*2,paper);shine(x,top-18,R.pink[4],2)}
      if(v===6)for(const [a,b] of [[-10,-9],[-6,-18],[4,-20],[11,-11],[1,-10]]){line(x,top,x+a,top+b,R.green[1]);oval(x+a,top+b,5,4,R.pine[1]);oval(x+a-1,top+b-1,4,3,R.pine[3]);box(x+a-3,top+b-2,4,1,R.pine[5]);box(x+a+1,top+b,3,1,R.pine[1])}
      if(v===7){crown(x,top-8,[[-5,1,7],[5,1,7],[0,-5,7]],R.pine,4);for(let i=0;i<9;i++){const a=x-8+rnd(17),b=top-14+rnd(14);box(a,b,2,2,R.crimson[3]);dot(a,b,R.crimson[5])}}
      if(v===8)for(const a of [-6,-3,0,3,6]){const h=15+(a&1)*6;for(let j=0;j<h;j++)box(x+a+a*j/h*.5-1,top-j,j>h-4?1:3,1,R.green[j%4?3:1]);box(x+a+a*.3-1,top-h*.8,1,h*.7,R.green[5])}
      if(v===9)for(const [a,b,c] of [[-6,0,5],[1,-4,7],[7,0,5]])mush(x+a,top+b+2,c,c>5?R.crimson:R.orange);
      if(v===10){trunk(x,top,3,9,R.bark);crown(x,top-14,[[0,0,10]],R.green,4);for(const [a,b] of [[-5,-1],[2,-5],[5,2],[-1,4]])ball(x+a,top-14+b,2,2,R.orange)}
      if(v===11){crown(x,top-6,[[-4,1,6],[4,1,6]],R.pine,4);for(const [a,b] of [[-7,-7],[0,-11],[6,-6],[-1,-4]]){oval(x+a,top+b,3,2,R.pink[2]);oval(x+a,top+b-1,2,2,R.cream[5]);dot(x+a,top+b-1,R.pink[4])}}
      for(let j=0;j<10;j++)row(x,y-10+j,8-j*.28,q);
      cut(x-10,y-14,21,5,q[0]);box(x-9,y-13,19,3,q[4]);box(x-9,y-13,19,1,q[5]);
      if(v%4===1)box(x-6,y-6,12,1,gilt);if(v%4===3)for(const a of [-4,0,4])diamond(x+a,y-5,1,2,q[5]);
    },
    planter(x,y,v,w=60){
      const l=x-(w>>1),q=v%2?T.stone:T.wood;cast(l,y,w,7);slab(l,y,w,8,6,q);box(l+2,y-13,w-4,4,R.walnut[1]);
      for(let i=l+4;i<l+w;i+=14)box(i,y-7,1,6,q[1]);
      for(let i=l+5;i<l+w-3;i+=7){
        const s=(i-l)%3;
        if(v===0){clump(i,y-15,5,2.8,R.green);shine(i,y-19-s,pick([R.crimson[4],R.amber[4],R.pink[4]]),1);dot(i,y-19-s,paper)}
        if(v===1){for(let k=0;k<3;k++)line(i+k*2-2,y-12,i+k*3-3,y-24-s*2,R.green[3]);for(let k=0;k<3;k++)box(i+k*3-3,y-26-s*2,2,5,R.violet[4])}
        if(v===2){clump(i,y-14,5,2.4,R.pine);if(s!==1)gourd(i,y-12,4,R.orange)}
        if(v===3){clump(i,y-16,6,3,pick([R.crimson,R.orange,R.amber]));}
        if(v===4){for(let k=-2;k<3;k++)line(i,y-12,i+k*2,y-22+abs(k)*2,R.olive[3+(k&1)]);box(i,y-26,1,6,R.cream[4])}
        if(v===5){mush(i,y-11,4+s,[R.ice,R.pink,R.violet][s]);}
        if(v===6){clump(i,y-15,5,3.4,R.teal);lit(180,()=>shine(i,y-20-s,R.ice[4],1))}
      }
    },
    bush(x,y,v){
      const p=[R.pine,R.green,R.orange,R.crimson,R.olive,T.leaf[1]][v%6];shade(x,y,17,6);
      living(x,y,.4,()=>crown(x,y-10,[[-10,2,9],[10,2,9],[0,-3,11]],p,5));
      if(v===1)for(let i=0;i<8;i++)shine(x-14+rnd(29),y-19+rnd(15),pick([R.pink[4],paper]),1);
      if(v===0)for(let i=0;i<10;i++)box(x-14+rnd(29),y-18+rnd(14),2,2,R.crimson[3+(i&1)]);
      if(v===4)for(let i=0;i<7;i++){const a=x-13+rnd(27),b=y-18+rnd(12);oval(a,b,2,2,R.blue[2]);dot(a-1,b-1,R.blue[5])}
    },
    bloom(x,y,v){
      const n=9;for(let i=0;i<n;i++){
        const a=x+cos(i*2.4)*sqrt(i)*7,b=y+sin(i*2.4)*sqrt(i)*3.4;
        line(a,b,a,b-5,R.green[2]);box(a-2,b-2,4,1,R.green[3]);
        if(v===0){shine(a,b-6,R.pink[4],1);dot(a,b-6,R.amber[4])}
        if(v===1){box(a-1,b-8,3,4,R.amber[3]);box(a-1,b-8,1,3,R.amber[5])}
        if(v===2){for(let k=0;k<4;k++)box(a-(k&1),b-6-k*2,2,2,R.violet[3+(k&1)])}
        if(v===3){oval(a,b-6,2,2,R.cream[4]);dot(a,b-6,R.orange[3])}
        if(v===4){oval(a,b-6,3,2,R.crimson[2]);oval(a,b-7,2,1,R.crimson[4]);dot(a,b-6,night)}
        if(v===5)lit(200,()=>{oval(a,b-6,2,2,R.ice[3]);dot(a,b-7,paper)});
      }
      if(v===5)lamp(x,y-5,40,.35,[.3,.8,.85]);
    },
    toadstool(x,y,v){
      const p=[R.crimson,R.oak,R.amber,R.ice,R.pink][v];shade(x,y,11,4);
      lit(v>2?190:0,()=>{mush(x-7,y,4,p);mush(x+7,y+1,5,p);mush(x,y-1,8,p)});if(v>2)lamp(x,y-9,44,.5,v===3?[.3,.8,.9]:[1,.4,.7]);
    },
    pumpkin(x,y,v){
      shade(x,y,v===2?20:12,5);
      if(v===0)gourd(x,y,10,R.orange);
      if(v===1){gourd(x,y,11,R.orange);lit(255,()=>{for(const s of [-5,3])art(x+s,y-12,['..5','.55','555'],R.lava,s>0);art(x-5,y-7,['5.....5.5','555.55555','.5555555.'],R.lava)});lamp(x,y-8,58,.75,amberGlow)}
      if(v===2){gourd(x-11,y-1,8,R.crimson);gourd(x+9,y,10,R.orange);gourd(x-1,y+2,6,R.amber)}
      if(v===3){gourd(x,y,8,R.cream);gourd(x+11,y+1,5,R.olive)}
      if(v===4){gourd(x,y,15,R.orange);clump(x-9,y-21,5,3,R.green);line(x-9,y-21,x-17,y-10,R.green[3])}
    },
    rock(x,y,v){
      shade(x,y,14,4);const p=T.stone;
      if(v===0){ball(x,y-6,13,8,p);clump(x-5,y-12,5,2.6,R.green)}
      if(v===1){ball(x-6,y-5,9,7,p);ball(x+8,y-3,7,5,p)}
      if(v===2){for(const [j,b] of [[2,12],[8,9],[13,6],[17,4]])ball(x+(j&3)-1,y-j-1,b,3,p)}
      if(v===3){slab(x-9,y,18,26,4,p);lit(170,()=>art(x-5,y-23,emblems.star.map(s=>s.slice(0,11)),R.ice));lamp(x,y-16,34,.35,[.4,.8,.9])}
    },
    logs(x,y,v){
      shade(x,y,19,5);
      if(v===0)for(const [a,b] of [[-12,0],[0,0],[12,0],[-6,-9],[6,-9],[0,-18]]){oval(x+a,y+b-5,6,5,R.bark[0]);oval(x+a,y+b-5,5,4,R.oak[3]);hoop(x+a,y+b-5,3,2,R.oak[2]);dot(x+a,y+b-5,R.oak[1])}
      if(v===1){tube(x,y,12,10,R.bark);oval(x,y-10,12,5,R.bark[0]);oval(x,y-11,11,4,R.oak[4]);hoop(x,y-11,7,2,R.oak[2]);hoop(x,y-11,3,1,R.oak[2]);line(x+4,y-11,x+12,y-27,R.oak[2],3);box(x-1,y-15,8,6,R.iron[3]);box(x-1,y-15,2,6,R.iron[5])}
      if(v===2){for(let j=0;j<9;j++)row(x,y-j-1,19,R.bark);oval(x+18,y-5,3,5,R.oak[3]);clump(x-9,y-11,5,3,R.green);mush(x+3,y-8,4,R.orange)}
    },
    tree(x,y,v,k=1){
      const p=T.leaf[v%5];
      if(T.id===1)return grotto(x,y,v,k);
      if(T.gothic)return gloom(x,y,v,k);
      shade(x+6,y+1,30*k,9*k);
      if(v===3&&T.id===0){ // pine
        trunk(x,y,7*k,18*k,R.bark);
        living(x,y,.8*k,()=>{if(tag)crowns[tag-1].needles=true;for(let i=0;i<4;i++){const b=(26-i*5)*k,h=22*k,t=y-(14+i*15)*k;for(let j=0;j<h;j++){const n=b*(1-j/h)+((j%5)<2?2:0);box(x-n-1,t-j,2*n+2,1,p[0]);box(x-n,t-j,2*n,1,p[1]);box(x-n+1,t-j,n*1.2,1,p[2]);if(j%4===0)for(let a=-n;a<n*.4;a+=5)box(x+a,t-j,3,2,p[3]);if(j%7===0)box(x-n*.7,t-j,3,1,p[4])}}});
        return;
      }
      if(v===5){ // birch
        for(const [a,h] of [[-7,56],[6,66]]){trunk(x+a,y,6,h*k,R.birch,a*.7);for(let j=6;j<h*k;j+=7)box(x+a-2,y-j,3+j%3,1,R.birch[1])}
        living(x,y,k,()=>crown(x,y-62*k,[[-15,6,14],[13,2,15],[-3,-10,16],[2,12,11]].map(l=>l.map(n=>n*k)),T.leaf[2],5));return;
      }
      if(v===6){ // spreading oak
        trunk(x,y,15*k,34*k,R.bark,2);line(x-3,y-28*k,x-24*k,y-46*k,R.bark[1],5);line(x+3,y-28*k,x+26*k,y-44*k,R.bark[2],5);
        living(x,y,.9*k,()=>crown(x,y-54*k,[[-32,6,17],[32,7,17],[-17,-9,20],[18,-8,21],[0,-18,20],[0,4,17]].map(l=>l.map(n=>n*k)),T.leaf[1],7));return;
      }
      if(v===7){ // willow
        // The dice roll as they did for the crown it had before, so the woods around it stay the same.
        const w=PW;PW=0;crown(x,y,[[-15,0,15],[14,1,16],[0,-9,17]].map(l=>l.map(n=>n*k)),p,6);PW=w;
        weeping(x,y,33*k,66*k,T.id?R.green:R.willow);return;
      }
      const lean=v%2?5:-5;trunk(x,y,10*k,40*k,R.bark,lean);
      line(x+lean*.6,y-24*k,x-17*k,y-42*k,R.bark[2],3);line(x+lean*.6,y-26*k,x+18*k,y-44*k,R.bark[1],3);
      living(x,y,k,()=>{crown(x+lean,y-52*k,[[-20,5,16],[20,4,17],[-9,-9,18],[11,-12,18],[0,8,15]].map(l=>l.map(n=>n*k)),p,6);
      if(T.id===2)for(let i=0;i<7;i++)lit(230,()=>box(x-22*k+rnd(44*k),y-70*k+rnd(36*k),2,2,paper))});
    },
    crystal(x,y,v,n=22){
      const p=[R.violet,R.ice,R.pink,R.teal,R.amber][v%5];shade(x,y,n*.7,5);
      lit(120,()=>{for(const j of [-1,1,-.4,.35]){
        const h=n*(abs(j)>.5?.72:j<0?1.35:1.05);
        for(let i=0;i<h;i++){const b=max(0,min((h-i)*.6,n*.2)),u=x+j*(n*.5+i*.32);box(u-b-1,y-i,2*b+3,1,p[0]);box(u-b,y-i,2*b+1,1,p[2]);box(u-b,y-i,b+1,1,p[3]);box(u-b,y-i,max(1,b*.5),1,p[5]);if(i>h*.7)box(u,y-i,b+1,1,p[4])}
      }});
      lamp(x,y-n*.5,n*2.6,.55,[ink(p[4]).r/255,ink(p[4]).g/255,ink(p[4]).b/255]);
    },
    // Light
    lantern(x,y,v){ // hangs from y
      if(v===0){box(x-1,y,2,6,night);cut(x-5,y+5,11,14,R.gold[0]);box(x-4,y+6,9,2,R.gold[3]);lit(255,()=>{box(x-3,y+9,7,7,'#ffb648');box(x-2,y+9,3,6,'#fff0b0')});box(x-1,y+8,1,9,R.gold[1]);box(x-4,y+17,9,1,R.gold[4])}
      if(v===1||v===2){const p=v===1?T.paper[1]:T.paper[2];box(x-1,y,2,4,night);lit(215,()=>{for(let j=0;j<14;j++){const b=round(5.4*sqrt(1-((j-6.5)/7.6)**2))+1;box(x-b,y+4+j,2*b+1,1,p[j%3?3:2]);box(x-b+1,y+4+j,b,1,p[4]);box(x-1,y+4+j,2,1,p[5])}});box(x-3,y+3,7,2,p[0]);box(x-2,y+18,5,1,p[0]);box(x,y+19,1,5,T.trim[4])}
      if(v===3){box(x-1,y,2,5,night);lit(230,()=>{ball(x,y+11,6,6,T.paper[0],1.2)});box(x-3,y+4,7,2,T.trim[3])}
      lamp(x,y+12,86,.62);
    },
    post(x,y,v){ // street light
      shade(x,y,8,3);const p=v===1?T.stone:R.iron;
      if(v===0){box(x-2,y-46,5,46,p[0]);box(x-1,y-46,3,45,p[2]);box(x-1,y-46,1,45,p[4]);box(x-5,y-4,11,5,p[0]);box(x-4,y-4,9,3,p[3]);
        cut(x-7,y-64,15,19,p[0]);lit(255,()=>{box(x-5,y-60,11,12,T.id===2?'#6fe3ea':'#ffae42');box(x-3,y-59,5,10,'#fff3bd')});box(x-1,y-61,1,14,p[1]);box(x-8,y-64,17,3,p[1]);box(x-6,y-65,13,1,p[4]);box(x-1,y-69,3,5,p[3]);lamp(x,y-54,112,.95)}
      if(v===1){slab(x-9,y,18,5,3,p);box(x-4,y-22,9,16,p[0]);box(x-3,y-22,7,15,p[3]);box(x-3,y-22,2,15,p[4]);cut(x-9,y-35,19,14,p[0]);box(x-7,y-33,15,10,p[2]);lit(255,()=>{box(x-5,y-32,11,8,'#ffb94d');box(x-3,y-31,5,6,'#fff3bd')});box(x,y-33,1,10,p[1]);for(let j=0;j<7;j++)box(x-12+j*1.6,y-36-j,25-j*3.2,1,p[j?j<3?3:4:0]);box(x-1,y-46,3,4,p[4]);lamp(x,y-27,92,.85)}
      if(v===2){line(x,y,x,y-52,R.walnut[1],5);line(x-1,y,x-1,y-52,R.walnut[4],2);line(x,y-51,x+13,y-51,R.walnut[2],3);P.lantern(x+12,y-50,1)}
    },
    candelabra(x,y,v){
      const p=v?R.iron:R.gold;shade(x,y,9,3);oval(x,y-1,7,2,p[0]);oval(x,y-2,6,2,p[3]);box(x-1,y-38,3,37,p[0]);box(x,y-38,1,36,p[4]);
      for(const j of [12,24])box(x-2,y-j,5,2,p[3]);
      for(const s of [-1,1]){line(x,y-26,x+s*10,y-31,p[1],3);line(x,y-26,x+s*10,y-32,p[4]);box(x+s*10-3,y-35,7,3,p[3]);wax(x+s*10,y-35,6)}
      box(x-3,y-41,7,3,p[3]);wax(x,y-41,8);if(v)box(x-6,y-20,13,1,p[4]);
    },
    candles(x,y,v){oval(x,y,8,2,v?T.trim[2]:R.oak[1]);wax(x-4,y,6);wax(x+4,y,8);if(!v)wax(x,y+1,4)},
    // Forge
    hearth(x,y,v){
      const p=T.stone;
      if(v!==2){box(x-31,y-104,62,56,p[0]);masonry(x-30,y-104,60,54,p,4)}
      if(v!==2)for(let j=0;j<50;j++){box(x-31,y-103+j,2,1,p[4]);box(x+27,y-103+j,3,1,p[1])}
      box(x-47,y-46,94,46,p[0]);masonry(x-46,y-46,92,46,p,9);
      box(x-50,y-55,100,10,T.frame[0]);box(x-49,y-54,98,6,T.frame[3]);box(x-49,y-54,98,2,T.frame[5]);box(x-46,y-48,92,3,'#150c2480');
      for(let j=0;j<37;j++){const b=j<27?23:23*sqrt(1-((j-26)/11.5)**2);box(x-b-3,y-j,2*b+7,1,p[j%8===7?1:4]);box(x-b,y-j,2*b+1,1,'#1c0d1a')}
      const f=T.id===2?R.ice:R.lava;
      lit(230,()=>{
        for(let j=0;j<26;j++)box(x-21+j*.45,y-2-j,43-j*.9,1,j<9?f[1]:'#4a1626');
      });
      for(const [a,b] of [[-15,0],[2,1]]){box(x+a,y-6+b,16,5,R.bark[0]);box(x+a+1,y-6+b,14,3,R.bark[2]);lit(200,()=>box(x+a+3,y-3+b,8,1,f[3]))}
      box(x-54,y,108,7,p[0]);box(x-53,y-1,106,4,p[4]);box(x-53,y+3,106,3,p[2]);for(let i=-44;i<52;i+=18)box(x+i,y-1,1,7,p[1]);
      glow(x,y-12,130,'flame',T.id===2?'#7ff0ff':'#ff9a3c');smoke(x,y-100,.6);lamp(x,y-14,170,1.25,T.id===2?[.4,.9,1]:[1,.5,.2]);lamp(x,y+18,90,.5,T.id===2?[.4,.8,1]:[1,.5,.2]);
      if(v===0){P.candles(x-34,y-56,0);P.candles(x+35,y-56,1);sprig(x-24,y-54,48,5);shield(x,y-79,T.cloth[0])}
      if(v===1){for(const s of [-1,1])line(x-s*20,y-94,x+s*20,y-64,R.iron[4],3);oval(x,y-79,9,9,R.gold[1]);oval(x,y-79,7,7,R.gold[4]);oval(x,y-79,4,4,T.cloth[0][3]);for(let i=0;i<4;i++)flask(x-36+i*6,y-55,i);P.candles(x+34,y-56,0)}
      if(v===2){tube(x,y-54,25,50,R.copper);for(const j of [64,80,96])box(x-26,y-j,53,3,R.copper[1]);for(let i=-20;i<21;i+=10)dot(x+i,y-63,R.copper[5]);box(x+31,y-72,12,14,R.iron[1]);oval(x+37,y-66,4,4,paper);line(x+37,y-66,x+39,y-69,R.crimson[3])}
    },
    anvil(x,y,v){
      const p=[R.iron,R.gold,R.slate][v%3];shade(x,y,14,5);tube(x,y,9,9,R.bark);box(x-9,y-6,19,2,R.iron[1]);
      box(x-6,y-14,13,6,p[0]);box(x-5,y-14,11,5,p[2]);cut(x-15,y-22,31,9,p[0]);box(x-13,y-21,27,6,p[3]);box(x-13,y-21,27,2,p[5]);box(x-17,y-20,5,3,p[3]);
      if(v===0)lit(240,()=>{box(x-4,y-23,13,2,R.lava[3]);box(x-2,y-23,7,1,R.lava[5])});if(v===1)gem(x+1,y-22,8,R.teal);if(v===2){line(x-7,y-24,x+6,y-29,R.oak[4],2);box(x+3,y-33,6,7,R.iron[4])}
    },
    ingots(x,y,v){
      const p=[R.gold,R.iron,R.copper,R.teal][v%4];shade(x,y,16,4);
      for(const [a,b] of [[-14,0],[0,0],[-7,-7]]){cut(x+a,y+b-8,15,9,p[0]);box(x+a+1,y+b-7,13,3,p[4]);box(x+a+2,y+b-7,11,1,p[5]);box(x+a+1,y+b-4,13,4,p[2])}
      if(v===3)lamp(x,y-8,36,.3,[.3,.9,.9]);
    },
    rack(x,y,v,w=62){
      const p=T.frame,l=x-(w>>1);cast(l,y,w,8);
      for(const a of [l,l+w-6]){box(a-1,y-50,8,51,p[0]);box(a,y-49,6,48,p[2]);box(a,y-49,2,48,p[4]);box(a-2,y-52,10,4,p[0]);box(a-1,y-52,8,2,T.trim[4])}
      for(const j of [42,16]){box(l,y-j-1,w,6,p[0]);box(l+1,y-j,w-2,3,p[3]);box(l+1,y-j,w-2,1,p[5])}
      const n=v===3?3:4;
      for(let i=0;i<n;i++){
        const a=l+11+i*(w-22)/(n-1),t=y-47+i%2*4;
        if(v===0){box(a-3,t+10,7,27,night);box(a-2,t+10,5,24,R.iron[3]);box(a-2,t+10,2,24,R.iron[5]);box(a-1,t+34,3,3,R.iron[4]);box(a-5,t+7,11,3,R.gold[1]);box(a-4,t+7,9,1,R.gold[4]);box(a-1,t,3,7,R.crimson[2]);box(a-1,t-2,3,3,R.gold[4])}
        if(v===1){box(a-1,t+2,3,40,R.oak[1]);box(a-1,t+2,1,40,R.oak[4]);if(i%2){diamond(a,t-1,4,7,R.iron[1]);diamond(a,t-1,3,6,R.iron[4]);box(a,t-6,1,10,R.iron[5])}else{cut(a-7,t-3,15,11,R.iron[0]);box(a-6,t-2,6,9,R.iron[4]);box(a+2,t-2,5,9,R.iron[3]);box(a-6,t-2,1,9,R.iron[5])}}
        if(v===2){const q=[R.crimson,R.teal,R.blue,R.amber][i];cut(a-6,t+4,13,17,q[0]);box(a-5,t+5,11,12,q[3]);box(a-5,t+5,5,12,q[4]);box(a-3,t+17,7,3,q[2]);box(a-6,t+8,13,1,gilt);box(a,t+5,1,15,gilt)}
        if(v===3){box(a-1,t+4,3,36,R.bark[1]);box(a-1,t+4,1,36,R.bark[4]);lit(210,()=>ball(a,t,5,5,[R.ice,R.pink,R.amber][i],1));box(a-3,t+5,7,2,gilt)}
      }
    },
    armor(x,y,v){
      const p=[R.iron,R.gold,R.teal][v%3];shade(x,y,11,4);box(x-1,y-12,3,12,R.walnut[2]);box(x-7,y-2,15,3,R.walnut[3]);
      cut(x-10,y-34,21,24,p[0]);box(x-8,y-33,17,14,p[3]);box(x-8,y-33,7,12,p[4]);box(x-6,y-19,13,7,p[2]);for(const s of [-11,6])ball(x+s+3,y-32,5,4,p,.3);box(x,y-32,1,19,p[1]);box(x-8,y-20,17,2,T.cloth[v%3][3]);
      cut(x-6,y-48,13,13,p[0]);box(x-5,y-47,11,10,p[3]);box(x-5,y-47,4,8,p[5]);box(x-3,y-43,8,2,night);for(let j=0;j<6;j++)box(x-1+j,y-53+abs(j-2),2,6,T.cloth[v%3][3+(j&1)]);
    },
    grind(x,y,v){
      shade(x,y,15,5);for(const a of [-10,7])line(x+a,y,x,y-17,R.walnut[1],4);oval(x,y-17,12,12,R.stone[0]);oval(x,y-17,11,11,R.stone[3]);oval(x-2,y-19,8,8,R.stone[4]);hoop(x,y-17,8,8,R.stone[2]);oval(x,y-17,2,2,R.iron[5]);
      if(v===0){box(x-15,y-5,31,5,R.walnut[0]);box(x-14,y-5,29,2,T.water[4])}else{line(x,y-17,x+17,y-22,R.iron[4],2);box(x+15,y-26,3,6,R.oak[4])}
    },
    bellows(x,y,v){
      shade(x,y,16,5);const p=v?R.teal:R.crimson;for(let j=0;j<15;j++){const b=14-abs(j-7)*.5;row(x,y-4-j,b,j%4===3?R.walnut:p)}oval(x,y-19,14,5,R.walnut[0]);oval(x,y-20,13,4,R.oak[3]);box(x-2,y-28,5,9,R.oak[4]);line(x+13,y-8,x+25,y-4,R.iron[3],4);
    },
    trough(x,y,v,w=44){
      cast(x-(w>>1),y,w,7);slab(x-(w>>1),y,w,10,9,v?R.copper:T.stone);box(x-(w>>1)+3,y-18,w-6,7,'#160f20');
      if(v===0){box(x-(w>>1)+4,y-17,w-8,5,T.water[2]);for(let i=0;i<4;i++)box(x-15+i*8,y-16+i%2*2,5,1,T.water[4])}
      if(v===1){for(let i=0;i<14;i++)ball(x-(w>>1)+6+rnd(w-11),y-16+rnd(5),2,2,R.iron);}
      if(v===2)lit(240,()=>{box(x-(w>>1)+4,y-17,w-8,5,R.lava[3]);for(let i=0;i<5;i++)box(x-16+i*7,y-16+i%3,4,1,R.lava[5]);lamp(x,y-14,80,.8,[1,.45,.15])});
    },
    cart(x,y,v){
      const p=v===1?R.iron:R.oak;shade(x,y,21,6);cut(x-20,y-24,41,18,p[0]);for(let j=0;j<16;j++)box(x-19+j*.2,y-22+j,39-j*.4,1,p[j%5===4?1:j<2?5:3]);
      for(const a of [-12,12]){oval(x+a,y-5,6,6,R.iron[0]);hoop(x+a,y-5,5,5,R.oak[3]);oval(x+a,y-5,2,2,R.gold[4])}
      if(v===0)for(let i=0;i<7;i++)gourd(x-14+i%5*7,y-21-(i>4?6:0),5,pick([R.orange,R.amber]));
      if(v===1)for(let i=0;i<9;i++)gem(x-15+i%5*7,y-21-(i>4?4:0),6,pick([R.teal,R.violet,R.iron]));
      if(v===2)for(let i=0;i<8;i++)clump(x-14+i%5*7,y-26-(i>4?6:0),5,3.2,R.amber);
      if(v===3)for(let i=0;i<6;i++){box(x-16+i*5,y-34+i%2*4,5,13,R.cream[2]);box(x-16+i*5,y-34+i%2*4,2,13,R.cream[4])}
    },
    dais(x,y,v){
      const [p,q]=[[R.walnut,R.gold],[R.basalt,R.ice],[R.hull,R.ice]][v],e=v?R.ice:R.teal;
      oval(x+3,y+9,66,30,'#150c2450');for(let j=8;j>0;j--)oval(x,y+j,64,28,j>7?p[0]:j>5?p[1]:p[2]);
      oval(x,y,64,28,p[0]);oval(x,y,63,27,q[3]);oval(x,y,61,26,p[3]);oval(x,y,52,22,p[1]);oval(x,y,51,21,p[2]);
      for(let i=0;i<24;i++){const a=i*PI/12;line(x+cos(a)*53,y+sin(a)*22.5,x+cos(a)*60,y+sin(a)*25.5,i%2?p[4]:q[4])}
      lit(230,()=>{hoop(x,y,47,19,e[3],2);hoop(x,y,30,12,e[4]);for(let i=0;i<8;i++){const a=i*PI/4;diamond(x+cos(a)*47,y+sin(a)*19,3,2,e[5])}});
      for(let i=0;i<8;i++){const a=i*PI/4+.4;line(x+cos(a)*12,y+sin(a)*5,x+cos(a)*28,y+sin(a)*11,q[2])}
      for(const s of [-1,1]){solid(y+8,6,()=>{tube(x+s*56,y+8,6,24,p);box(x+s*56-7,y-17,15,4,q[4]);lit(240,()=>{ball(x+s*56,y-22,5,5,e,1)})});lamp(x+s*56,y-20,58,.5,v?[.35,.85,.9]:[.5,.85,.7])}
      lamp(x,y,90,.35,[.4,.8,.8]);
    },
    // Study and lore
    globe(x,y,v){
      const p=[R.teal,R.violet,R.amber][v%3];shade(x,y,11,4);tube(x,y,3,14,R.walnut);oval(x,y-1,9,3,R.walnut[0]);oval(x,y-2,8,2,R.walnut[4]);ball(x,y-23,11,11,p,.3);
      for(let i=0;i<5;i++)clump(x-6+i*3,y-27+i%3*4,3,3.4,v===0?R.olive:v===1?R.ice:R.crimson);hoop(x,y-23,14,13,R.gold[3]);box(x-1,y-39,3,4,R.gold[4]);
    },
    tome(x,y,v){ // stacks of books
      shade(x,y,11,3);const n=3+v%3;for(let i=0;i<n;i++){const p=bookInks[(i*3+v*2)%8],a=(i*5+v)%4-2,b=11-i;box(x+a-b-1,y-6-i*6,b*2+3,7,p[0]);box(x+a-b,y-5-i*6,b*2,5,p[3]);box(x+a-b,y-5-i*6,b*2,1,p[5]);box(x+a+b-4,y-4-i*6,4,3,paper);box(x+a-b+2,y-4-i*6,1,3,gilt)}
      if(v===1)wax(x,y-n*6,6);if(v===2){ball(x,y-n*6-4,4,4,R.crimson)}if(v===3){cut(x-6,y-n*6-5,13,5,R.cream[1]);box(x-5,y-n*6-5,11,3,paper)}
    },
    lectern(x,y,v){
      const p=v?R.stone:T.frame;shade(x,y,10,4);tube(x,y,4,26,p);oval(x,y-1,9,3,p[0]);oval(x,y-2,8,2,p[4]);
      for(let j=0;j<12;j++)box(x-13+j*.3,y-38+j,27-j*.6,1,j<2?p[5]:p[3]);cut(x-11,y-40,11,11,R.cream[4]);cut(x+1,y-40,11,11,R.cream[5]);for(let i=0;i<4;i++){box(x-9,y-38+i*2,7,1,R.cream[2]);box(x+3,y-38+i*2,7,1,R.cream[2])}
      if(v===1){lit(200,()=>art(x-5,y-54,emblems.star,R.ice));lamp(x,y-46,50,.5,[.4,.8,.95])}else box(x-1,y-41,2,12,R.crimson[3]);
    },
    hourglass(x,y,v){
      const p=v?R.ice:R.amber;shade(x,y,8,3);box(x-8,y-3,17,4,R.gold[0]);box(x-7,y-3,15,2,R.gold[4]);box(x-8,y-29,17,4,R.gold[0]);box(x-7,y-29,15,2,R.gold[4]);
      for(let j=0;j<22;j++){const b=1+abs(j-11)*.5;box(x-b-1,y-25+j,2*b+3,1,R.ice[1]);box(x-b,y-25+j,2*b+1,1,j>14||j>5&&j<11?p[3]:'#bfe9e0');dot(x-b,y-25+j,paper)}for(const a of [-7,7])box(x+a,y-25,1,22,R.gold[3]);
    },
    telescope(x,y,v){
      const p=v?R.iron:R.gold,s=v===2?-1:1;shade(x,y,15,5);for(const a of [-11,0,11]){line(x,y-20,x+a,y,R.walnut[1],3);line(x-1,y-20,x+a-1,y,R.walnut[4])}
      for(let i=0;i<34;i++){const a=x+s*(i-13),b=y-18-i*.62,r=i<10?2.5:i<22?3.6:5;box(a,b-r-1,1,2*r+3,p[0]);box(a,b-r,1,2*r+1,p[2]);box(a,b-r,1,r,p[4]);box(a,b-r,1,1,p[5]);if(i%11===10)box(a,b-r-1,1,2*r+2,p[1])}
      oval(x+s*21,y-40,2,5,R.ice[4]);
    },
    orrery(x,y,v){
      shade(x,y,22,7);slab(x-19,y,38,8,7,T.stone);slab(x-13,y-13,26,8,5,T.stone);
      if(v===0){ball(x,y-39,15,15,R.teal,.4);for(let i=0;i<8;i++)clump(x-8+rnd(16),y-46+rnd(14),4,3,R.olive)}
      if(v===1){lit(180,()=>ball(x,y-39,15,15,R.amber,.8));for(let i=0;i<5;i++)oval(x-8+i*4,y-44+i%3*5,2,1,R.amber[2])}
      if(v===2){ball(x,y-39,13,13,R.violet,.4);hoop(x,y-39,22,5,R.gold[4],2);hoop(x,y-38,19,4,R.gold[2])}
      for(let i=-21;i<22;i++)box(x+i,y-39-i*.3,1,2,R.gold[i<0?4:3]);hoop(x,y-39,18,18,R.gold[2]);lamp(x,y-38,80,.5,[.6,.85,.9]);
    },
    board(x,y,v){
      const p=T.frame;for(const a of [-21,17]){box(x+a,y-14,5,15,p[0]);box(x+a+1,y-14,2,14,p[3])}cast(x-24,y,48,6);
      box(x-28,y-50,57,38,p[0]);box(x-27,y-49,55,36,p[3]);box(x-27,y-49,55,1,p[5]);box(x-24,y-46,49,30,p[1]);
      if(v===0)for(let i=0;i<8;i++){const a=x-22+i%4*12,b=y-45+floor(i/4)*14+i%2*2;box(a+1,b+1,10,12,'#150c2466');box(a,b,10,12,R.cream[i%3?4:5]);for(let k=0;k<3;k++)box(a+2,b+4+k*2,3+rnd(5),1,R.cream[1]);box(a+4,b,2,2,[R.crimson,R.teal,R.amber][i%3][3])}
      if(v===1){box(x-22,y-45,45,28,R.cream[3]);for(let i=0;i<9;i++)clump(x-18+rnd(38),y-41+rnd(20),5,3,i%3?R.olive:R.teal);line(x-15,y-24,x-2,y-34,R.crimson[2]);line(x-2,y-34,x+14,y-27,R.crimson[2]);box(x+13,y-31,4,4,R.crimson[3])}
      if(v===2){box(x-22,y-45,45,28,R.blue[1]);for(let i=0;i<15;i++)dot(x-20+rnd(41),y-43+rnd(24),i%3?paper:R.amber[4]);let a=x-17,b=y-26;for(const [c,d] of [[-8,-38],[2,-32],[9,-41],[18,-28]]){line(a,b,x+c,y+d,R.blue[4]);shine(a,b,paper,1);a=x+c;b=y+d}shine(a,b,gilt,1)}
      if(v===3)lit(170,()=>{box(x-22,y-45,45,28,R.blue[1]);for(let i=0;i<9;i++)box(x-18+i*4,y-22-(i*7%16),3,(i*7%16)+2,R.ice[3+(i&1)]);box(x-19,y-42,17,1,R.ice[4])});
      box(x-32,y-55,65,6,p[0]);box(x-31,y-54,63,3,p[4]);
    },
    mindboard(x,y,v){ // beside the command desk; the surface stays empty, curios.js draws the team on it
      apart([18,30,0][v],()=>{
        const p=T.frame;for(const a of [-33,27]){box(x+a,y-16,6,17,p[0]);box(x+a+1,y-16,3,16,p[3])}cast(x-38,y,76,6);
        box(x-41,y-64,82,52,p[0]);box(x-40,y-63,80,50,p[3]);box(x-40,y-63,80,1,p[5]);box(x-37,y-60,74,46,p[1]);box(x-36,y-59,72,44,[R.cream[4],R.blue[0],R.blue[1]][v]);
        box(x-45,y-70,90,7,p[0]);box(x-44,y-69,88,4,p[4]);box(x-44,y-69,88,1,p[5]);diamond(x,y-67,5,3,T.trim[4]);diamond(x,y-67,2,1,paper);
        box(x-26,y-13,52,4,p[0]);box(x-25,y-13,50,2,p[4]);[R.crimson,R.teal,R.amber].forEach((c,i)=>box(x-20+i*9,y-15,6,2,c[4]));box(x+12,y-16,9,3,R.cream[3]);
      });
    },
    chart(x,y,v){ // hung art, y is the lower edge
      const p=T.trim;
      if(v===4||v===5){box(x-26,y-52,52,3,R.walnut[4]);for(let j=0;j<44;j++)box(x-23,y-49+j,46,1,[R.crimson,R.blue][v-4][j%22<1?1:2]);box(x-21,y-47,42,1,gilt);box(x-21,y-8,42,1,gilt);for(let i=-22;i<23;i+=4)box(x+i,y-5,2,4,gilt);
        if(v===4){trunk(x,y-11,5,16,R.oak);crown(x,y-31,[[-9,2,8],[9,2,8],[0,-5,9]],R.amber,4)}else{art(x-5,y-40,emblems.moon,R.cream);for(const [a,b] of [[-15,-38],[14,-41],[-13,-18],[12,-17],[0,-15]])shine(x+a,y+b,gilt,1)}return}
      cut(x-19,y-31,39,31,p[0]);cut(x-18,y-30,37,29,p[3]);box(x-17,y-30,35,1,p[5]);box(x-15,y-27,31,23,night);
      const sky=[R.orange,R.teal,R.violet,R.blue][v];for(let j=0;j<21;j++)box(x-14,y-26+j,29,1,sky[2+floor(j/7)]);
      if(v===0){oval(x+5,y-17,5,5,paper);for(let i=0;i<29;i++)box(x-14+i,y-6-abs((i*3)%17-8)*.6,1,2+abs((i*3)%17-8)*.6,R.crimson[1])}
      if(v===1){for(let j=0;j<11;j++)box(x-3-j*.4,y-22+j,7+j*.8,1,R.cream[4]);box(x-7,y-10,16,3,R.walnut[2]);for(let i=0;i<5;i++)box(x-13+i*6,y-7+i%2,4,1,R.teal[5])}
      if(v===2){oval(x-1,y-14,6,7,R.crimson[2]);oval(x-1,y-16,4,4,R.oak[4]);box(x-6,y-22,11,3,R.amber[4]);for(const a of [-5,-1,3])box(x+a,y-25,2,4,R.amber[4])}
      if(v===3){for(let i=0;i<4;i++)gem(x-9+i*6,y-6,8+i%2*6,[R.pink,R.ice][i%2])}
    },
    banner(x,y,v,h=44){ // hangs from y
      const p=[R.crimson,R.orange,R.blue,R.violet,R.teal,R.green][v%6];
      box(x-15,y-2,31,4,T.frame[0]);box(x-14,y-1,29,2,T.trim[4]);
      for(let j=0;j<h;j++){const b=j<h-11?11:11,n=j<h-11?0:(j-h+11);for(let i=-b;i<=b;i++){if(n&&abs(i)<n)continue;const e=abs(i)===b||n&&abs(i)<n+2;dot(x+i,y+2+j,e?gilt:p[i<-5?3:i>6?1:2])}}
      art(x-5,y+9,emblems[marks[v%6]],[p[0],R.gold[1],R.gold[2],R.gold[4],R.gold[5],paper]);box(x-9,y+5,19,1,p[4]);
    },
    herbs(x,y,v){ // bundles under a rail
      box(x-22,y,45,2,R.oak[2]);for(let i=0;i<5;i++){const p=[R.olive,R.violet,R.crimson,R.green,R.amber][(i+v)%5],a=x-18+i*9;box(a,y+2,1,4,R.cream[3]);if(v===1&&i%2){for(let k=0;k<4;k++)ball(a,y+7+k*4,2,2,k%2?R.cream:R.crimson)}else{for(let j=0;j<13;j++){const n=1+j*.28;box(a-n,y+6+j,2*n+1,1,p[j%3?3:2])}clump(a,y+18,3,3.2,p)}}
    },
    // Round and woven carpets
    rug(x,y,v,w=90,h=62){
      const [p,q]=[[R.crimson,R.amber],[R.teal,R.amber],[R.violet,R.pink],[R.blue,R.cream],[R.orange,R.crimson],[R.green,R.amber],[T.cloth[1],T.trim]][v%7],l=x-(w>>1),t=y-(h>>1);
      cut(l-1,t+3,w+3,h,'#150c2455');for(let j=2;j<h-1;j+=3){box(l-4,t+j,4,1,R.cream[3]);box(l+w,t+j,4,1,R.cream[3])}
      for(const [i,c] of [[0,p[0]],[1,p[2]],[4,q[3]],[5,p[1]],[12,q[3]],[13,p[2]]])cut(l+i,t+i,w-i*2,h-i*2,c);
      for(let i=10;i<w-8;i+=10)for(const b of [t+8,t+h-9]){diamond(l+i,b,3,2,q[4]);dot(l+i,b,p[1]);dot(l+i+5,b,q[3])}
      for(let j=18;j<h-14;j+=10)for(const a of [l+8,l+w-9])diamond(a,t+j,2,3,q[4]);
      for(let j=t+18;j<t+h-15;j+=9)for(let i=l+18+(j-t)%2*5;i<l+w-16;i+=12)dot(i,j,p[3]);
      if(h>60){const s=min(26,h*.27,w*.2);diamond(x,y,round(s*1.6),round(s),q[3]);diamond(x,y,round(s*1.6)-2,round(s)-2,p[1]);if(s>18)diamond(x,y,round(s*1.6)-7,round(s)-6,p[3]);art(x-5,y-5,emblems[marks[v%6]],[p[0],p[1],q[2],q[4],q[5],paper]);if(w>120)for(const a of [-1,1])for(let i=0;i<3;i++)diamond(x+a*(w/2-22-i*6),y,2,4-i,q[3])}
    },
    mat(x,y,v,a=54,b=26){ // round
      const [p,q]=[[R.violet,R.pink],[R.blue,R.amber],[R.green,R.amber],[R.crimson,R.amber],[R.slate,R.ice],[R.orange,R.cream],[R.teal,R.cream]][v%7];
      oval(x+1,y+3,a+1,b+1,'#150c2455');
      if(v===2)for(let i=0;i<64;i++)box(x+cos(i*PI/32)*(a+2),y+sin(i*PI/32)*(b+1),2,2,q[2]);
      for(const [i,c] of [[0,p[0]],[1,p[2]],[4,q[3]],[5,p[1]],[11,q[2]],[12,p[2]]])oval(x,y,a-i,b-i*.6,c);
      if(v===0||v===4){for(let i=0;i<12;i++){const u=i*PI/6;art(x+cos(u)*(a-8)-1,y+sin(u)*(b-5)-1,[['3.3','.3.','3.3'],['.3.','333','.3.'],['33.','.3.','.33']][i%3],q)}for(let i=0;i<6;i++)line(x+cos(i*PI/3)*(a-14),y+sin(i*PI/3)*(b-9),x+cos(i*PI/3+2.1)*(a-14),y+sin(i*PI/3+2.1)*(b-9),q[2])}
      if(v===1){hoop(x,y,a*.55,b*.55,q[2]);for(let i=0;i<14;i++)dot(x+cos(i*2.4)*a*.7*sqrt(i/14),y+sin(i*2.4)*b*.7*sqrt(i/14),paper);for(let i=0;i<8;i++){const u=i*PI/4;shine(x+cos(u)*(a-8),y+sin(u)*(b-5),q[4],1)}line(x-a*.5,y-3,x-8,y+b*.3,p[4]);line(x-8,y+b*.3,x+a*.4,y-b*.3,p[4])}
      if(v===2){for(let j=-1;j<2;j++)for(let i=-2;i<3;i++){const u=x+i*15+(j&1)*7,w=y+j*8;if(((u-x)/a)**2+((w-y)/b)**2<.5)hoop(u,w,5,3,q[2])}}
      if(v===3||v===5||v===6){for(let i=0;i<16;i++){const u=i*PI/8;diamond(x+cos(u)*(a-8),y+sin(u)*(b-5),2,1,q[4])}oval(x,y,a*.35,b*.4,q[2]);oval(x,y,a*.3,b*.34,p[1]);art(x-5,y-5,emblems[v===3?'leaf':v===5?'drop':'gear'],[p[0],q[1],q[2],q[4],q[5],paper])}
    }
  });
  function shield(x,y,p){
    for(let j=0;j<19;j++){const b=j<10?9:9-(j-9)*.95;box(x-b-1,y-10+j,2*b+3,1,R.gold[0]);box(x-b,y-10+j,2*b+1,1,R.gold[3]);box(x-b+2,y-10+j,2*b-3,1,p[2]);box(x-b+2,y-10+j,b-2,1,p[3])}
    art(x-5,y-8,emblems.flame,R.lava);
  }
  function sprig(x,y,w,sag){ // leaf garland along a mantel
    for(let i=0;i<w;i+=4)clump(x+i,y+sin(i/w*PI)*sag,3,3+(i%3-1)*.4,T.leaf[(i>>2)%3]);
  }
  function masonry(x,y,w,h,p,s){
    box(x,y,w,h,p[1]);
    for(let j=0,k=0;j<h;k++){
      const n=min(h-j,8+(h2(k,s,3)*3|0));
      for(let i=-(h2(k,s,4)*12|0),m=0;i<w;m++){
        const a=12+(h2(m,k,s)*12|0),l=max(0,i),r=min(w,i+a),q=h2(m,k,s+9),t=q<.2?2:q>.82?4:3;
        if(r-l>2){cut(x+l,y+j,r-l-1,n-1,p[t]);box(x+l+1,y+j,r-l-3,1,p[min(5,t+1)]);box(x+l+1,y+j+n-2,r-l-3,1,p[t-1]);if(q>.6)box(x+l+3,y+j+3,3,1,p[t-1]);if(q<.12&&T.id<2)box(x+l+1,y+j,5,2,R.green[2])}
        i+=a;
      }
      j+=n;
    }
  }

  Object.assign(P,{
    // Garden and trail
    fence(x,y,v,w=60){
      const p=v?T.stone:R.bark,l=x-(w>>1);for(const j of [15,8]){box(l,y-j,w,4,p[0]);box(l,y-j,w,2,p[4])}
      for(let i=0;i<=w;i+=15){box(l+i-2,y-21,6,22,p[0]);box(l+i-1,y-20,4,20,p[3]);box(l+i-1,y-20,1,20,p[5]);if(v)ball(l+i,y-22,3,3,p)}
      if(!v)for(let i=5;i<w;i+=21)clump(l+i,y-9,4,3,pick(T.leaf.slice(0,3)));
    },
    railing(x,y,v,w=60){ // wrought iron with spikes, on a low kerb
      const p=R.ash,l=x-(w>>1);box(l-1,y-4,w+3,5,R.flint[0]);box(l,y-4,w+1,3,R.flint[3]);box(l,y-4,w+1,1,R.flint[4]);
      for(const j of [20,8]){box(l,y-j,w+1,2,p[0]);box(l,y-j,w+1,1,p[4])}
      for(let i=0;i<=w;i+=5){const post=i%30===0;box(l+i-(post?1:0),y-(post?27:23),post?3:1,post?24:20,p[post?1:2]);if(post){box(l+i-1,y-27,1,23,p[4]);diamond(l+i,y-29,2,3,p[3])}else{dot(l+i,y-24,p[4]);box(l+i-1,y-22,3,1,p[3])}}
    },
    grave(x,y,v){
      const p=R.flint,moss=(a,b,n)=>clump(x+a,y+b,n,2.4,R.yew);shade(x,y,13,4);
      if(v===0){for(let j=0;j<23;j++){const b=j<16?8:8*sqrt(1-((j-15)/8.4)**2);box(x-b-1,y-j-1,2*b+4,1,p[0]);box(x-b,y-j-1,2*b+1,1,p[3]);box(x-b,y-j-1,2,1,p[5]);box(x+b,y-j-1,2,1,p[1])}box(x-4,y-15,9,1,p[1]);box(x-3,y-12,7,1,p[1]);box(x-4,y-9,8,1,p[1]);art(x-2,y-21,['.0.','000','.0.','.0.'],p);moss(-8,-2,3)}
      if(v===1){slab(x-8,y,17,8,3,p);for(let j=0;j<30;j++){const b=4.6-j*.08;box(x-b-1,y-9-j,2*b+3,1,p[0]);box(x-b,y-9-j,2*b+1,1,p[3]);box(x-b,y-9-j,2,1,p[5])}for(let j=0;j<5;j++)box(x-2+j*.5,y-39-j,5-j,1,p[4]);moss(7,-3,3)}
      if(v===2){for(let j=0;j<14;j++){const b=8-max(0,j-7)*.4;box(x-10+j*.4,y-j-1,b*2+2,1,p[0]);box(x-9+j*.4,y-j-1,b*2,1,p[3]);box(x-9+j*.4,y-j-1,2,1,p[5])}box(x-3,y-9,8,1,p[1]);box(x+8,y-4,7,4,p[0]);box(x+9,y-4,5,3,p[2]);wax(x+4,y+2,4);moss(-9,-1,2)}
      if(v===3){slab(x-19,y,38,12,8,p);box(x-20,y-22,41,4,p[0]);box(x-19,y-22,39,3,p[4]);box(x-19,y-22,39,1,p[5]);for(let i=0;i<26;i++)box(x-13+i,y-24-round(2*sin(i/25*PI)),1,2,p[3]);ball(x-13,y-25,4,3,p);for(const i of [-14,-4,6])box(x+i,y-9,7,1,p[1]);moss(15,-2,3)}
    },
    mourner(x,y,v){ // a hooded figure of stone, with folded hands or a dim lamp
      const p=R.flint;shade(x,y,15,5);slab(x-12,y,25,9,5,p);
      for(let j=0;j<34;j++){const b=j<20?10-j*.17:j<27?7-(j-20)*.45:4.6*sqrt(max(0,1-((j-28)/6.4)**2))+.6;box(x-b-1,y-13-j,2*b+3,1,p[0]);box(x-b,y-13-j,2*b+1,1,p[2]);box(x-b,y-13-j,max(1,b*.8),1,p[3]);if(j%2)box(x-b,y-13-j,1,1,p[5])}
      for(const i of [-5,-1,3,6])line(x+i*.6,y-30,x+i,y-14,p[1]);
      oval(x+1,y-40,2,3,'#07070a');
      if(v%2){lit(240,()=>{box(x-1,y-28,4,5,'#cf8238');box(x,y-27,2,3,'#ffdc98')});box(x-2,y-29,6,1,R.iron[3]);box(x-2,y-23,6,1,R.iron[2]);lamp(x,y-25,54,.5)}
      else{for(const s of [-1,1])line(x+s*6,y-27,x,y-31,p[4],3);box(x-1,y-35,3,5,p[5])}
      for(let i=0;i<4;i++)clump(x-10+i*7,y-1-(i&1),2,2.2,R.yew);
    },
    hay(x,y,v){
      const p=R.amber;shade(x,y,18,6);
      if(v===0){oval(x,y-12,17,13,p[0]);oval(x,y-12,16,12,p[2]);oval(x-2,y-14,13,9,p[3]);for(const a of [12,8,4])hoop(x,y-12,a,a*.75,p[4]);dot(x,y-12,p[1])}
      else{slab(x-17,y,34,13,8,p);for(let i=0;i<30;i++)box(x-16+rnd(31),y-20+rnd(18),3,1,p[2+rnd(3)]);for(const a of [-8,7])box(x+a,y-21,2,21,R.crimson[2]);if(v===2)gourd(x+2,y-17,7,R.orange)}
    },
    scarecrow(x,y,v){
      shade(x,y,8,3);box(x-1,y-44,4,44,R.walnut[2]);box(x-19,y-34,40,3,R.walnut[3]);const p=v?R.violet:R.crimson;
      cut(x-9,y-36,20,20,p[0]);box(x-8,y-35,18,17,p[2]);box(x-8,y-35,7,17,p[3]);for(let i=0;i<4;i++)box(x-8+i*5,y-35,1,17,p[4]);for(const s of [-15,12])cut(x+s,y-37,7,8,p[3]);for(const s of [-18,18])for(let i=0;i<4;i++)box(x+s+i%3,y-36+i*2,3,1,R.amber[4]);
      ball(x+1,y-43,7,6,R.cream);dot(x-2,y-43,night);dot(x+4,y-43,night);box(x-1,y-40,4,1,R.crimson[2]);box(x-9,y-49,21,3,R.oak[1]);box(x-9,y-49,21,1,R.oak[4]);for(let j=0;j<8;j++)box(x-4+j*.4,y-50-j,11-j*1.2,1,R.oak[j>5?4:3]);
    },
    hive(x,y,v){shade(x,y,11,4);for(const a of [-8,6])box(x+a,y-6,3,7,R.walnut[2]);for(let j=0;j<22;j++){const b=11*sqrt(1-((j-5)/18)**2);row(x,y-7-j,b,j%5===4?R.oak:v?R.cream:R.amber)}oval(x,y-12,3,2,night);for(const [a,b] of [[-13,-20],[12,-26],[15,-14]]){box(x+a,y+b,2,1,R.amber[4]);dot(x+a+1,y+b-1,paper)}},
    fire(x,y,v){
      shade(x,y,18,7,'#150c2470');for(let i=0;i<11;i++){const a=i*2*PI/11;if(sin(a)<.2)ball(x+cos(a)*16,y-3+sin(a)*6,4,3,T.stone)}
      const p=v?R.ice:R.lava;for(const [a,b] of [[-9,8],[9,-8]])line(x+a,y-1,x+b,y-7,R.bark[2],4);
      if(y>=H||x<0||x>=W)lit(255,()=>{for(const [a,h,b] of [[-6,12,4],[0,24,6],[6,15,4]])for(let j=0;j<h;j++){const n=b*sin(min(1,(1-j/h)*1.4)*PI/2);box(x+a-n,y-4-j,2*n+1,1,p[2]);if(j<h*.7)box(x+a-n*.6,y-4-j,n*1.2+1,1,p[3]);if(j<h*.4)box(x+a-1,y-4-j,3,1,p[5])}});
      for(let i=0;i<11;i++){const a=i*2*PI/11;if(sin(a)>=.2)ball(x+cos(a)*16,y-3+sin(a)*6,4,3,T.stone)}lamp(x,y-8,150,1.1,v?[.3,.8,1]:amberGlow);
    },
    tent(x,y,v){
      const p=T.gothic?R.pall:[R.crimson,R.teal][v%2],q=T.gothic?R.ash:R.cream;shade(x,y,34,9);for(let j=0;j<52;j++){const b=6+j*.56;box(x-b-1,y-52+j,2*b+3,1,p[0]);for(let i=-3;i<3;i++)box(x+i*b/3,y-52+j,b/3+1,1,(i&1?q:p)[i<-1?4:i<1?3:2])}
      for(let j=0;j<32;j++)box(x-j*.35,y-32+j,j*.7+1,1,'#24142c');lit(160,()=>box(x-3,y-10,7,9,'#e59a48'));lamp(x,y-8,60,.5,amberGlow);box(x,y-62,2,12,R.gold[3]);for(let j=0;j<6;j++)box(x+2,y-62+j,10-abs(j-3)*3,1,p[4]);
    },
    sign(x,y,v){shade(x,y,7,2);box(x-2,y-38,5,38,R.bark[0]);box(x-1,y-37,3,36,R.bark[3]);for(const [b,s,c] of v?[[-35,1,1]]:[[-36,1,0],[-23,-1,2]]){cut(x-15,y+b,31,11,R.oak[0]);cut(x-14,y+b+1,29,9,R.oak[3]);box(x-13,y+b+1,27,1,R.oak[5]);art(x-5,y+b-1,emblems[marks[c+v*2]],[R.oak[0],R.oak[1],R.oak[1],R.oak[1],R.oak[1],R.oak[1]]);box(x+s*14,y+b+3,3,5,R.oak[2])}},
    statue(x,y,v){
      const p=v===1?R.copper:T.stone;shade(x,y,15,5);slab(x-13,y,27,9,5,T.stone);
      if(v===0){ball(x,y-25,9,11,p);ball(x,y-40,7,6,p);for(const s of [-7,4])for(let j=0;j<6;j++)box(x+s+j*.3,y-50+j,4-j*.3,1,p[4]);for(let i=0;i<12;i++)box(x+8+i*.5,y-16-i,5,2,p[3]);dot(x-3,y-41,p[0]);dot(x+3,y-41,p[0]);dot(x,y-39,p[0])}
      if(v===1){ball(x,y-24,9,10,p);oval(x,y-36,8,7,p[0]);ball(x,y-36,8,6,p);for(const s of [-4,3]){oval(x+s,y-37,2,2,R.amber[4]);dot(x+s,y-37,night)}dot(x,y-34,R.amber[3]);for(const s of [-8,6])box(x+s,y-44,3,5,p[3])}
      if(v===2){tube(x,y-13,7,24,p);oval(x,y-37,9,4,p[4]);lit(230,()=>gem(x,y-38,15,R.ice));lamp(x,y-46,80,.6,[.35,.8,.95])}
    },
    lily(x,y,v){for(const [a,b,r] of [[-9,0,6],[4,3,5],[9,-4,4]]){oval(x+a,y+b+1,r,r*.5,T.water[0]);oval(x+a,y+b,r,r*.5,T.leaf[3][2]);box(x+a-r+1,y+b-1,r,1,T.leaf[3][4]);line(x+a,y+b,x+a+r-1,y+b-1,T.water[1])}if(v)lit(90,()=>{oval(x-9,y-3,3,2,R.pink[3]);oval(x-9,y-4,2,1,R.pink[5]);dot(x-9,y-4,R.amber[4])})},
    reeds(x,y,v){for(let i=0;i<9;i++){const a=x-13+i*3,h=14+(i*7)%13;line(a,y,a+(i%3-1)*3,y-h,T.leaf[v?3:4][2+(i&1)]);if(i%3===0){box(a+(i%3-1)*3-1,y-h-6,3,8,R.walnut[2]);box(a+(i%3-1)*3-1,y-h-6,1,8,R.walnut[4])}}},
    greenhouse(x,y,v){
      shade(x,y,48,9);box(x-43,y-54,87,55,T.frame[0]);lit(70,()=>{box(x-41,y-52,83,50,T.water[1]);for(let i=0;i<7;i++)clump(x-34+i*11,y-15-rnd(14),7,3,pick([R.green,R.teal,R.pine]));for(let i=0;i<9;i++)shine(x-36+rnd(72),y-12-rnd(24),pick([R.pink[4],R.amber[4],R.crimson[4]]),1)});
      for(let j=0;j<18;j++){const b=26+j;box(x-b-1,y-72+j,2*b+3,1,T.frame[0]);box(x-b,y-72+j,2*b+1,1,T.water[j%6?3:4])}for(let i=-42;i<43;i+=14){box(x+i-1,y-54,3,54,T.frame[3]);line(x+i,y-54,x+i*.62,y-72,T.frame[4])}for(const j of [54,30,2])box(x-43,y-j,87,3,T.frame[4]);for(let i=0;i<5;i++)line(x-36+i*14,y-34,x-28+i*14,y-50,'#ffffff50',2);lamp(x,y-24,110,.7,amberGlow);
    },
    // Library feature window and observatory pieces
    stained(x,y,v){
      const w=52,h=78;for(let j=0;j<h;j++){const b=j<h-28?w:w*sqrt(max(0,1-((j-(h-28))/29)**2));box(x-b-5,y-j,2*b+11,1,T.frame[0]);box(x-b-3,y-j,2*b+7,1,T.frame[j%9?3:4])}
      const q=[[R.orange,R.crimson,R.amber,R.teal],[R.violet,R.ice,R.pink,R.blue],[R.teal,R.ice,R.green,R.blue]][v];
      lit(225,()=>{for(let j=2;j<h-3;j++){const b=j<h-28?w-1:w*sqrt(max(0,1-((j-(h-28))/27)**2))-1;for(let i=-b;i<=b;i++){const u=i/9,m=j/9,A=floor(u+(floor(m)&1)*.5),B=floor(m),d=hypot(i,(j-42)*1.1),t=h2(A,B,v+4),p=d<12?q[2]:d<30&&noise(i+90,j,9,2)>.34?q[floor(t*2)]:q[3];const e=abs((u+(B&1)*.5)%1)<.09||m%1<.1;dot(x+i,y-j,e?night:p[d<12?4:2+floor(t*2.6)])}}
        if(v===0){for(let j=4;j<40;j++)box(x-3+sin(j*.2),y-j,5+max(0,(9-j)*.8),1,j%3?R.walnut[1]:R.walnut[2]);for(const [a,b] of [[-26,52],[24,54],[-15,64],[16,62]])line(x,y-32,x+a,y-b,R.walnut[1],2)}});
      box(x-w-8,y-1,2*w+17,6,T.frame[0]);box(x-w-7,y,2*w+15,3,T.frame[5]);lamp(x,y-34,150,.9,[[1,.62,.35],[.75,.5,1],[.35,.9,.85]][v]);lamp(x,y+50,110,.35,[[1,.6,.35],[.75,.5,1],[.35,.9,.85]][v]);
    },
    moonphase(x,y,v){box(x-34,y-3,69,4,T.frame[0]);box(x-33,y-3,67,2,T.trim[4]);lit(200,()=>{for(let i=-2;i<3;i++){const u=x+i*14;line(u,y,u,y+6,R.gold[3]);oval(u,y+11,5,5,R.cream[4]);if(i)oval(u+i*2.4,y+11,5,5,R.blue[1])}});lamp(x,y+10,60,.35,[.8,.8,1])},
    // Forge station floors
    pad(x,y,v){
      if(v===0){box(x-50,y-20,101,43,R.iron[0]);for(let j=0;j<3;j++)for(let i=0;i<5;i++){box(x-49+i*20,y-19+j*14,19,13,R.iron[2]);box(x-49+i*20,y-19+j*14,19,1,R.iron[4]);dot(x-47+i*20,y-17+j*14,R.iron[5])}}
      if(v===1){for(let k=0;k<4;k++)for(let i=0;i<20-k*4;i++){const a=i*2*PI/(20-k*4)+k*.1,b=50-k*13;ball(x+cos(a)*b,y+sin(a)*b*.44,7,4,k&1?R.copper:T.stone,-.5)}oval(x,y,9,4,T.stone[1])}
      if(v===2){oval(x,y+2,53,24,'#150c2455');oval(x,y,52,23,T.stone[0]);oval(x,y,51,22,T.stone[2]);lit(200,()=>{hoop(x,y,46,19,T.flame[3],2);for(let i=0;i<8;i++){const a=i*PI/4;art(x+cos(a)*37-1,y+sin(a)*15-1,['3.3','.4.','3.3'],T.flame)}hoop(x,y,27,11,T.flame[2])});lamp(x,y,70,.4)}
      if(v===3){for(let j=0;j<5;j++){box(x-48,y-20+j*9,97,8,R.oak[0]);box(x-47,y-20+j*9,95,6,R.oak[2]);box(x-47,y-20+j*9,95,1,R.oak[4]);for(const a of [-42,40])dot(x+a,y-17+j*9,R.iron[4])}}
      if(v===4){cut(x-51,y-21,103,45,R.hull[0]);cut(x-49,y-19,99,41,R.hull[2]);for(let i=0;i<9;i++){for(const b of [-19,18])for(let j=0;j<4;j++)box(x-47+i*11+j,y+b+j,6,1,R.amber[4])}lit(220,()=>hoop(x,y,30,12,R.ice[4],2));lamp(x,y,70,.35,[.4,.9,1])}
    },
    // Cave life
    drip(x,y,v){const p=v===1?R.violet:v===2?R.teal:T.stone;shade(x,y,14,5);for(const [a,h,b] of [[-9,17,5],[8,24,6],[0,38,8]])for(let j=0;j<h;j++){const n=b*(1-j/h)**.7+(j%7===0?1:0);box(x+a-n-1,y-j,2*n+3,1,p[0]);box(x+a-n,y-j,2*n+1,1,p[2]);box(x+a-n,y-j,n,1,p[3]);box(x+a-n+1,y-j,max(1,n*.4),1,p[4])}},
    altar(x,y,v){cast(x-21,y,42,9);slab(x-21,y,42,8,7,T.stone);slab(x-15,y-12,30,14,7,T.stone);lit(220,()=>{art(x-5,y-25,emblems[v?'moon':'flame'],v?R.ice:R.lava);if(v)gem(x,y-32,18,R.pink);else{oval(x,y-33,9,3,R.lava[2]);oval(x,y-34,6,2,R.lava[4])}});lamp(x,y-32,90,.7,v?[1,.5,.8]:amberGlow)},
    hoard(x,y,v){shade(x,y,24,7);for(let i=0;i<60;i++){const a=rnd(41)-20,b=rnd(max(1,15-abs(a)*.6));oval(x+a,y-b,2,1,R.gold[2]);box(x+a-1,y-b-1,3,1,R.gold[4])}for(let i=0;i<5;i++)gem(x-14+i*7,y-4-i%3*3,6,pick([R.teal,R.pink,R.crimson]));if(v){box(x+5,y-29,3,20,R.iron[4]);box(x+2,y-14,9,2,R.gold[4]);cut(x-13,y-19,10,8,R.gold[2]);for(const a of [-12,-9,-6])box(x+a,y-22,2,4,R.gold[4])}},
    skull(x,y,v){const p=R.birch;shade(x,y,22,6);ball(x,y-13,18,13,p);box(x-15,y-8,31,8,p[3]);for(let i=0;i<7;i++){box(x-13+i*4,y-4,3,5,p[5]);dot(x-13+i*4,y+1,p[2])}for(const s of [-8,7]){oval(x+s,y-13,4,4,night);lit(255,()=>dot(x+s,y-13,v?R.ice[4]:R.lava[4]))}for(const s of [-1,1])for(let j=0;j<16;j++)box(x+s*(14+j*.8)-2,y-20-j,5-j*.25,1,p[j%4?3:2]);clump(x-9,y-23,5,3,R.teal)},
    rails(x,y,v,w=80){const l=x-(w>>1);for(let i=0;i<w;i+=9){box(l+i,y-5,5,11,R.bark[1]);box(l+i,y-5,5,1,R.bark[3])}for(const j of [-3,3]){box(l,y+j,w,2,R.iron[3]);box(l,y+j,w,1,R.iron[5])}},
    web(x,y,v){for(let i=0;i<6;i++)line(x,y,x+(v?-1:1)*(6+i*7),y+38-i*7,'#d9d2f060');for(let k=1;k<5;k++)for(let i=0;i<5;i++){const s=v?-1:1;line(x+s*(6+i*7)*k/5,y+(38-i*7)*k/5,x+s*(13+i*7)*k/5,y+(31-i*7)*k/5,'#d9d2f050')}},
    // Lab machinery
    console(x,y,v){
      const p=R.hull;cast(x-25,y,50,8);slab(x-25,y,50,14,8,p);cut(x-22,y-49,45,30,p[0]);box(x-20,y-47,41,26,R.blue[1]);
      lit(220,()=>{const e=R.ice;if(v===0)for(let i=0;i<9;i++)box(x-17+i*4,y-25-(i*5%13),3,(i*5%13)+2,i%4?e[3]:R.amber[4]);if(v===1)for(let i=0;i<38;i++)box(x-18+i,y-34+sin(i*.45)*7*sin(i*.1),1,2,e[4]);if(v===2){oval(x,y-34,10,10,e[2]);oval(x,y-34,9,9,R.blue[2]);hoop(x,y-34,14,5,R.amber[4]);clump(x-3,y-36,4,3,R.green);clump(x+4,y-32,3,3,R.green)}if(v===3)for(let i=0;i<7;i++)box(x-17+i%2*3,y-44+i*3,12+(i*7)%19,1,[e[4],R.pink[4],R.amber[4]][i%3]);
        for(let i=0;i<8;i++)box(x-20+i*5,y-18,3,2,[e[4],R.amber[4],R.pink[4]][i%3]);});lamp(x,y-30,76,.5,[.35,.85,1]);
    },
    rackmount(x,y,v){const p=v?R.slate:R.hull;cast(x-13,y,27,8);box(x-14,y-63,29,64,p[0]);box(x-13,y-62,27,62,p[3]);box(x-13,y-62,2,62,p[5]);box(x-10,y-58,21,53,night);for(let j=0;j<8;j++){box(x-9,y-57+j*6.5,19,5,p[1]);lit(255,()=>{for(let i=0;i<5;i++)if((i*3+j*v+j)%4)box(x-7+i*3,y-55+j*6.5,2,1,[R.ice[4],R.green[4],R.amber[4]][(i+j+v)%3])})}lamp(x,y-32,46,.3,[.3,.85,.9])},
    arm(x,y,v){shade(x,y,15,5);tube(x,y,11,9,R.hull);box(x-6,y-5,13,2,v?R.amber[4]:R.orange[4])},
    tank(x,y,v){
      const p=[R.teal,R.pink,R.green,R.amber][v%4];shade(x,y,18,6);tube(x,y,17,9,R.hull);lit(150,()=>{box(x-15,y-54,31,46,p[0]);row(x,y-53,14,p,44);for(let i=0;i<8;i++){const a=x-10+rnd(21),b=y-14-rnd(34);oval(a,b,1,1,p[5])}
        if(v===0)for(const [a,b] of [[-4,-40],[6,-26]]){oval(x+a,y+b,5,4,R.pink[4]);oval(x+a,y+b-1,4,2,R.pink[5]);for(let k=-1;k<2;k++)line(x+a+k*3,y+b+3,x+a+k*4,y+b+12,R.pink[4])}
        if(v===1)for(const [a,b,c] of [[-5,-38,R.amber],[4,-24,R.ice],[-3,-16,R.cream]]){oval(x+a,y+b,4,2,c[4]);box(x+a+4,y+b-2,2,5,c[3]);dot(x+a-2,y+b,night)}
        if(v===2)for(let i=-2;i<3;i++)for(let j=0;j<34-abs(i)*6;j+=2)box(x+i*5+sin(j*.3+i)*2,y-10-j,2,2,R.green[j%4?4:2]);if(v===3){ball(x,y-30,7,8,R.orange,.6);hoop(x,y-30,11,4,paper)}});box(x-12,y-52,2,40,'#ffffff80');tube(x,y-51,16,7,R.hull);lamp(x,y-32,82,.6,[[.3,.9,.85],[1,.5,.7],[.5,.95,.5],[1,.75,.35]][v%4]);
    },
    rover(x,y,v){
      // A recessed service rail remains on the floor under the mobile chassis.
      shade(x,y,36,8);slab(x-35,y,70,3,7,R.iron);
      for(let i=-31;i<33;i+=7)box(x+i,y-3,4,2,v?R.amber[3]:R.ice[3]);
      lamp(x+24,y-20,60,.4);
    },
    drone(x,y,v){if(!count&&x>=0&&x<W&&y>=0&&y<H)return;shade(x,y+18,14,4);line(x-14,y-4,x+14,y-4,R.iron[2],2);ball(x,y,7,5,v?R.orange:R.hull);for(const s of [-14,14]){oval(x+s,y-6,8,2,'#d9f5f080');box(x+s,y-6,1,3,R.iron[4])}lit(255,()=>box(x-2,y,4,2,v?R.ice[4]:R.amber[4]))},
    battery(x,y,v){shade(x,y,20,5);for(let i=-1;i<2;i++){tube(x+i*13,y,6,34,R.hull);box(x+i*13-3,y-37,7,4,R.iron[4]);lit(230,()=>{const n=v?22:10+i*6;box(x+i*13-3,y-6-n,6,n,(v?R.green:R.ice)[4]);box(x+i*13-3,y-6-n,2,n,paper)})}lamp(x,y-18,50,.4,v?[.5,1,.5]:[.4,.9,1])},
    tower(x,y,v){shade(x,y,16,5);tube(x,y,14,8,R.hull);tube(x,y-8,4,62,R.panel);for(let k=0;k<4;k++){const b=y-16-k*14;oval(x,b,14,5,R.hull[0]);oval(x,b-1,13,4,R.hull[4]);for(let i=-1;i<2;i++){clump(x+i*8,b-4,5,3.2,[R.green,R.teal,R.olive][(k+v)%3]);if(v)oval(x+i*8,b-3,1,1,R.crimson[4])}}lit(255,()=>box(x-2,y-72,5,3,R.pink[4]));lamp(x,y-40,70,.4,[1,.6,.9])},
    holo(x,y,v){slab(x-20,y,40,9,9,R.hull);lit(210,()=>{oval(x,y-14,15,4,R.ice[3]);for(let j=0;j<30;j++)box(x-12-j*.2,y-16-j,24+j*.4,1,'#7ff0ff22');if(v===0)for(let i=0;i<9;i++){const h=4+(i*7)%15;box(x-14+i*3,y-17-h,2,h,R.ice[4])}if(v===1){hoop(x,y-31,11,11,R.ice[4]);hoop(x,y-31,11,4,R.ice[4]);hoop(x,y-31,4,11,R.ice[4])}if(v===2)for(let i=0;i<20;i++){box(x+sin(i*.5)*8,y-18-i*1.3,2,2,R.ice[4]);box(x-sin(i*.5)*8,y-18-i*1.3,2,2,R.pink[4])}});lamp(x,y-26,80,.55,[.35,.9,1])}
  });
  // Nothing is green in Vesper. Bare black limbs, some with their last red leaves or a caged lamp,
  // pale birches without a crown, yews like closed umbrellas and one grey willow.
  function gloom(x,y,v,k){
    const q=n=>h2(round(x)*3+n,round(y),57);
    if(v===7){shade(x+6,y+1,30*k,9*k);weeping(x,y,33*k,66*k,R.yew);return}
    if(v===1||v===3){
      const h=(v===1?84:68)*k,b=(v===1?12:14)*k;shade(x+4,y+1,17*k,6*k);trunk(x,y,6*k,12*k,R.limb);
      living(x,y,.7*k,()=>{
        if(tag)crowns[tag-1].needles=true;
        for(let j=0;j<h;j++){
          const u=j/h,n=max(.6,b*(u<.16?.5+u*3.1:(1-((u-.16)/.84)**1.7))*(.86+.24*noise(x,y+j,5,19)));
          for(let i=-round(n);i<=round(n);i++){
            const e=i/(n+.4),t=2.1-e*1.1-u*.2+(h2(round(x)+i>>1,round(y-j)>>1,9)-.5)*1.9+((j+abs(i))%7===0?-1:0);
            dot(x+i,y-7*k-j,R.yew[abs(e)>.93?0:clamp(round(t),0,4)]);
          }
        }
      });return;
    }
    const pale=v===5,p=pale?R.bone:R.limb,big=v===6,bits=[],tips=[];
    const grow=(a,b,turn,len,w,left)=>{
      const n=max(2,round(len)),bend=(h2(round(a*7),round(b*5),11)-.5)*.05;
      for(let i=0;i<n;i++){turn+=bend+(h2(round(a*3),round(b*3),13)-.5)*.16;a+=cos(turn);b+=sin(turn);bits.push([a,b,max(1,w*(1-i/n*.35)),left])}
      if(left<=0||len<4){tips.push([a,b]);return}
      const forks=h2(round(a),round(b),17)>.72?3:2;
      for(let i=0;i<forks;i++){
        const s=forks===2?i*2-1:i-1,wide=.34+h2(round(a)+i,round(b),23)*.5;let to=turn+s*wide;
        to+=(-PI/2-to)*.1;grow(a,b,to,len*(.6+h2(round(a),round(b)+i,29)*.22),w*.62,left-1);
      }
    };
    shade(x+5,y+1,(big?26:19)*k,(big?8:6)*k);
    const w=(big?11:pale?5:7.5)*k,lean=(q(1)-.5)*.3;
    if(pale)for(const s of [-1,1])grow(x+s*5*k,y,-PI/2+s*.13,(27+q(s+3)*9)*k,w,3);
    else grow(x,y,-PI/2+lean,(big?24:28)*k,w,4);
    // Roots hold the ground.
    for(const [a,b] of [[-1,-4],[1,5],[-1,2]])line(x+a*w*.4,y-3*k,x+a*w*1.2,y+b*.4*k,p[1],max(1,round(2*k)));
    const draw=list=>{
      for(const [a,b,n] of list)box(a-n/2-1,b-1,n+2,3,p[0]);
      for(const [a,b,n] of list){box(a-n/2,b,n,1,p[pale?3:2]);if(n>1.6){box(a-n/2,b,max(1,n*.3),1,p[pale?5:4]);box(a+n/2-1,b,1,1,p[1])}else if(h2(round(a),round(b),31)>.5)dot(a,b,p[pale?4:3])}
    };
    const top=pale?3:4;draw(bits.filter(l=>l[3]===top));
    living(x,y,.5*k,()=>{
      draw(bits.filter(l=>l[3]<top));
      if(v===0||v===4)tips.forEach(([a,b],i)=>{if(h2(i,round(x),37)<(v?.62:.4))clump(a,b,2+(i&1),2.7,v?R.wither:R.ember)});
      else if(v===2)tips.forEach(([a,b],i)=>{if(i%3)return;const n=4+h2(i,round(x),41)*9;for(let j=0;j<n;j++)box(a+round(sin(j*.6+i)*.6),b+j,1,1,R.yew[j<n*.6?3:2])});
    });
    if(big&&q(9)>.45){ // a caged lamp on a chain
      const [a,b]=tips.reduce((m,t)=>abs(t[0]-x-15*k)+abs(t[1]-y+34*k)<abs(m[0]-x-15*k)+abs(m[1]-y+34*k)?t:m),e=round(b)+7;
      for(let j=round(b);j<e;j+=2)box(a,j,1,1,R.iron[3]);
      box(a-3,e,7,1,R.iron[2]);box(a-4,e+1,9,10,R.iron[0]);lit(240,()=>{box(a-2,e+3,5,6,'#d98a3c');box(a-1,e+4,3,4,'#ffdc98')});for(const i of [-3,0,3])box(a+i,e+1,1,10,R.iron[1]);box(a-3,e+11,7,1,R.iron[3]);
      lamp(a,e+6,56,.5);
    }
  }
  function grotto(x,y,v,k){
    const p=[R.pink,R.ice,R.violet,R.teal,R.amber][v%5];shade(x+4,y+1,26*k,8*k);
    if(v===5){P.crystal(x,y,1,34*k);return}
    if(v===6){P.drip(x,y,1);return}
    if(v===7){living(x,y,1.1*k,()=>{for(let i=-3;i<4;i++){const h=(34+(i*13)%17)*k;for(let j=0;j<h;j++)box(x+i*3+i*j*.09*sin(j*.08+1),y-j,2,1,R.teal[j>h-6?4:2]);lit(255,()=>ball(x+i*3+i*h*.09*sin(h*.08+1),y-h-2,3,3,R.ice,1))}});lamp(x,y-34*k,90,.6,[.3,.85,.9]);return}
    const h=(40+v*5)*k,c=(25-v*1.5)*k,lean=v&1?5:-5;
    trunk(x,y,9*k,h,R.birch,lean);
    const a=x+lean,b=y-h;living(x,y,.5*k,()=>{lit(150,()=>{oval(a,b,c,5*k,p[1]);oval(a,b+1,c-3,3*k,p[4]);for(let i=-c+4;i<c-3;i+=4)line(a+i*.3,b+3,a+i,b,p[2])});
    lit(90,()=>{const m=round((v===2?26:16)*k);for(let j=0;j<m;j++){const n=c*(v===2?(1-j/m)**.75:sqrt(1-(j/(m+.5))**2));for(let i=-round(n);i<=n;i++){const l=-i/c*.55+j/m*.75;dot(a+i,b-j,p[abs(i)>n-1?0:clamp(round(2+l*2.4+h2(a+i>>1,b-j>>1,3)*.5),1,5)])}}});
    lit(230,()=>{for(let i=0;i<6;i++){const q=(i-2.5)/3.2;oval(a+q*c*.8,b-4*k-(1-q*q)*8*k,2+i%2,1+i%2,p[5])}});});
    lamp(a,b+6,86*k,.55,[ink(p[4]).r/255,ink(p[4]).g/255,ink(p[4]).b/255]);
  }

  // ── Land and architecture ──────────────────────────────────────────────
  // ── Signature pieces ───────────────────────────────────────────────────
  // One large feature for each place and theme, then furniture that belongs to
  // a single theme instead of a recoloured copy.
  function chain(x,y,n){for(let j=0;j<n;j+=3){box(x-1,y+j,3,2,R.iron[1]);dot(x,y+j,R.iron[4])}}
  function shard(x,y,q,n,b,p){ // crystal growing outward along an angle
    for(let k=0;k<n;k++){const w=max(1,round(b*min(1,(n-k)/(n*.45)))),u=x+cos(q)*k,v=y+sin(q)*k;box(u-w/2-1,v-w/2,w+2,w+1,p[0])}
    for(let k=0;k<n;k++){const w=max(1,round(b*min(1,(n-k)/(n*.45)))),u=x+cos(q)*k,v=y+sin(q)*k;box(u-w/2,v-w/2,w,w,p[k>n*.7?4:2]);box(u-w/2,v-w/2,max(1,w>>1),1,p[k%4?3:5])}
  }
  Object.assign(P,{
    // The heart of the forge wing. Its fire always burns around x, y-12.
    forge(x,y,v){
      const s=T.stone;
      if(v===0){ // copper bell hood over an open smithy
        box(x-59,y-46,119,46,s[0]);masonry(x-58,y-46,117,46,s,12);
        for(let j=0;j<44;j++){const b=j<30?31:31*sqrt(max(0,1-((j-30)/14)**2));box(x-b-4,y-j,2*b+9,1,s[j%8===7?1:4]);box(x-b,y-j,2*b+1,1,'#1c0d1a')}
        lit(225,()=>{for(let j=0;j<20;j++)box(x-29+j*.5,y-3-j,59-j,1,j<8?R.lava[1]:'#4a1626')});
        for(const [a,b] of [[-22,0],[-4,1],[9,0]]){box(x+a,y-7+b,17,5,R.bark[0]);box(x+a+1,y-6+b,15,3,R.bark[2]);lit(210,()=>box(x+a+4,y-4+b,8,1,R.lava[3]))}
        for(let j=0;j<44;j++){const b=57-j*.78-5*sin(j/44*PI);row(x,y-47-j,b,R.copper);if(j%11===5)box(x-b,y-47-j,2*b+1,1,R.copper[1])}
        for(const [j,b] of [[45,60],[88,24]]){box(x-b-1,y-j-4,2*b+3,7,R.gold[0]);box(x-b,y-j-3,2*b+1,5,R.gold[3]);box(x-b,y-j-3,2*b+1,1,R.gold[5]);for(let i=-b+4;i<b;i+=11)dot(x+i,y-j-1,R.gold[1])}
        tube(x,y-91,17,14,R.copper);for(const j of [96,102])box(x-18,y-j,37,2,R.copper[1]);
        oval(x,y-66,12,12,R.gold[1]);oval(x,y-67,10,10,R.crimson[2]);art(x-5,y-72,emblems.flame,R.gold);
        for(const q of [-1,1]){chain(x+q*46,y-44,20);line(x+q*46,y-24,x+q*46+3,y-20,R.iron[4],2);
          slab(x+q*48-10,y,20,12,7,s);lit(235,()=>{for(let i=0;i<9;i++)box(x+q*48-8+i*2,y-17+h2(i,q,3)*4,2,2,R.lava[2+i%3])});lamp(x+q*48,y-14,46,.5,amberGlow)}
      }
      if(v===1){ // a stone dragon pours lava into the forge pool
        const p=R.basalt;
        for(const [a,b,c,d] of [[-44,-30,20,30],[44,-30,20,30],[-26,-64,24,30],[26,-64,24,30],[0,-60,30,42]])ball(x+a,y+b,c,d,p,-.2);
        for(const q of [-1,1]){for(let k=0;k<30;k++){const b=6*(1-k/32);ball(x+q*(22+k*.9),y-88-k*.45+(k*k)*.012,b,b,R.cream,.2)}
          lit(255,()=>{oval(x+q*15,y-70,6,3,R.lava[2]);oval(x+q*15,y-70,4,2,R.lava[4]);box(x+q*15,y-72,1,4,night)});line(x+q*8,y-75,x+q*24,y-80,p[4],3)}
        for(let j=0;j<16;j++)box(x-17+j*.3,y-58+j,34-j*.6,1,'#160a14');for(let i=-14;i<15;i+=6)for(let j=0;j<6;j++)box(x+i-(5-j)*.4,y-58+j,(5-j)*.8+1,1,R.cream[4]);
        oval(x,y-4,48,12,p[0]);oval(x,y-6,46,11,p[3]);
        lit(245,()=>{for(let i=-9;i<10;i++){const t=h2(i,2,3);box(x+i,y-50,1,42,R.lava[abs(i)>7?2:t>.6?4:3]);for(let k=0;k<4;k++)box(x+i,y-50+h2(i,k,4)*34,1,6,R.lava[k%2?5:2])}
          oval(x,y-6,40,8,R.lava[2]);oval(x,y-7,32,6,R.lava[3]);oval(x,y-8,18,4,R.lava[5]);for(let i=0;i<9;i++)box(x-34+h2(i,1,1)*66,y-9+h2(i,2,1)*6,7,1,R.lava[4])});
        for(let i=0;i<13;i++){const q=i*PI/12;ball(x+cos(q)*46,y-3+sin(q)*8,5+i%3,4,p)}
      }
      if(v===2){ // ring reactor with a floating core
        const p=R.hull,f=R.ice;slab(x-58,y,116,12,9,p);for(let i=-50;i<52;i+=20)lit(255,()=>box(x+i,y-7,10,2,f[4]));
        for(const q of [-1,1]){tube(x+q*47,y-18,9,58,p);for(const j of [30,46,62])box(x+q*47-10,y-j,21,3,R.copper[3]);lit(255,()=>box(x+q*47-2,y-60,4,26,f[3]));tube(x+q*47,y-76,5,22,p);line(x+q*38,y-44,x+q*30,y-44,R.copper[2],5)}
        for(let j=-34;j<=34;j++)for(let i=-34;i<=34;i++){const d=hypot(i,j);if(d<23||d>34.4)continue;const l=(-i*.5-j*.75)/d*(d>29?1:-1),a=(Math.atan2(j,i)+PI)*180/PI%45;dot(x+i,y-46+j,d>33.4||d<24?p[0]:a<5?R.copper[3]:p[clamp(round(3.2+l*1.7),1,5)])}
        lit(240,()=>{oval(x,y-46,22,22,'#0d2f4d');for(const [r,c] of [[17,f[1]],[13,f[2]],[9,f[4]],[5,f[5]]])oval(x,y-46,r,r,c);hoop(x,y-46,20,7,f[4]);for(let j=0;j<20;j++)box(x-3+sin(j)*2,y-32+j,6-j*.15,1,f[j%3?4:5])});
        for(let i=0;i<8;i++){const q=i*PI/4+.4;lit(255,()=>box(x+cos(q)*29-1,y-46+sin(q)*29-1,3,3,f[5]))}
      }
      const c=v===2?[.4,.9,1]:[1,.5,.2];lamp(x,y-16,185,1.3,c);lamp(x,y+20,110,.55,c);glow(x,y-14,170,'flame',v===2?'#7ff0ff':'#ff9a3c');
      if(v!==2)smoke(x,v?y-60:y-106,1);
    },
    // Frames the great library window: living arch, crystal arch, glass vine.
    // Ceiling of the observatory. x is the middle, y the beam.
    dome(x,y,v){
      const bays=[486,582,678,858,954,1050];
      if(v===0){
        for(let k=0;k<5;k++){const a=bays[k]+6,b=bays[k+1]-6,w=b-a,p=k%2?R.violet:R.blue,n=w>120?3:2;
          for(let u=0;u<w;u++){const q=u/w*n%1,d=7+11*4*q*(1-q)*.8,f=u%7;box(a+u,y+10,1,d,p[f<2?1:f<5?2:3]);box(a+u,y+10+d,1,2,R.gold[f%3?3:4])}
          for(let i=0;i<w/11;i++)lit(200,()=>dot(a+4+h2(i,k,3)*(w-8),y+12+h2(i,k,4)*7,paper));for(let i=0;i<=n;i++){const u=a+min(w-2,i*w/n);box(u-1,y+16,3,8,R.gold[2]);box(u,y+16,1,9,R.gold[4])}}
        for(const s of [-1,1])for(let j=0;j<62;j++){const tie=j>40&&j<45,w=tie?7:j<41?15-j*.16:9+(j-44)*.3,u=x+s*276-(s<0?0:w);for(let i=0;i<w;i++)box(u+i,y+14+j,1,1,tie?R.gold[4]:R.violet[(i+(j>>3))%5<2?1:i%5<4?2:3]);if(j===20||j===33)lit(190,()=>shine(u+w/2,y+14+j,paper,1))}
      }
      if(v===1){ // glow-worms on silk threads
        for(let i=0;i<74;i++){const u=x-276+h2(i,1,6)*552,n=8+h2(i,2,6)**2*48;for(let j=0;j<n;j++)if(j%2)dot(u,y+14+j,'#8fd8e850');lit(255,()=>{for(let j=5;j<n;j+=5)dot(u,y+14+j,R.ice[4]);box(u-1,y+13+n,2,3,R.ice[5])})}
        for(const a of [-220,-120,0,120,220])lamp(x+a,y+34,90,.4,[.35,.85,.95]);
      }
      if(v===2)lit(225,()=>{ // projected sky chart
        for(const [a,b] of [[250,46],[206,37],[160,28],[112,19]]){for(let i=0;i<=220;i++){const q=PI*i/220;if(i%6<4)dot(x+cos(q)*a,y+18+sin(q)*b,R.ice[3])}}
        for(const [a,b,q,p] of [[250,46,.7,R.amber],[206,37,2.2,R.pink],[160,28,1.2,R.teal],[112,19,1.9,R.violet]])ball(x+cos(q)*a,y+18+sin(q)*b,5,5,p,.8);
        for(let i=-8;i<9;i++)box(x+i*30,y+14,1,i%4?3:7,R.ice[4]);
      });
    },
    // A cliff with falling water in each forest clearing. y is the front of the pool.
    cliff(x,y,v){
      const p=[R.stone,R.basalt,R.hull][v],w=T.leaf,half=v===2?58:80;
      const top=i=>v===2?56+(abs(i)<44?14:0):max(4,round(78*sqrt(max(0,1-(i/82)**2))*(.72+.34*noise(i+x,3,19,5))+7*noise(i+x,9,6,6)));
      shade(x+8,y-4,half+6,11);
      for(let i=-half;i<=half;i++){
        const h=top(i),foot=round(8*(i/half)**2);
        for(let j=0;j<h;j++){
          // Worn ledges: every shelf catches light on its lip and drops shade below.
          const Y=y-foot-j+4,u=v===2?0:j+7*noise(x+i,2,15,8),k=floor(u/15),q=u%15,m=noise(x+i+k*31,k*9,9,9)*.7+noise(x+i,Y,4,9)*.3;
          let t=v===2?((j%14===0||(i+(j/14|0)*11+88)%24===0)?1:j>h-3?5:3+(h2((i+(j/14|0)*11+88)/24|0,j/14|0,4)>.7)):q<2?1:q>12?4:m>.6?3:2;
          if(v!==2){if(i<-half*.45&&t<4)t+=m>.45;if(i>half*.5&&t>1)t--;if(j>h-3)t=4}
          dot(x+i,Y,p[abs(i)===half?0:clamp(t,1,5)]);
        }
      }
      if(v===2)for(const a of [-34,0,34]){box(x+a-9,y-74,18,7,p[0]);box(x+a-8,y-73,16,4,p[5]);lit(255,()=>box(x+a-6,y-76,12,2,R.ice[4]));cascade(x+a,y-68,a?4:7,56);for(const s of [-1,1])clump(x+a+s*13,y-67,5,2.8,pick([R.teal,R.green]))}
      else{
        for(let i=-74;i<75;i+=5){const h=top(i);if(abs(i+2)>13)for(let k=0;k<2;k++)clump(x+i+rnd(4),y+5-round(8*(i/half)**2)-h*(k?.42+.3*h2(i,x,2):1),4+rnd(4),2.1+rnd(4)*.4,v?pick([w[1],w[3],w[4]]):pick([R.pine,R.green,R.olive,R.olive,R.orange]))}
        cascade(x-2,y-top(-2)+9,10,top(-2)-13);cascade(x+21,y-44,3,34);cascade(x-24,y-34,2,25);
        for(let j=0;j<3;j++)for(const s of [-1,1])ball(x-2+s*(15+j*2),y-18-j*17,6,4,p,.1);
        if(v)for(const [a,n] of [[-52,26],[50,32],[-36,16],[64,18]])lit(130,()=>shard(x+a,y+2,-PI/2+a*.005,n,8,a>0?R.ice:R.pink));
      }
      basin(x,y,50,11);
      for(let i=0;i<13;i++){const q=i*.5+.1;if(sin(q)>-.25)ball(x+cos(q)*55,y+2+sin(q)*11,4+i%3,3+i%2,p)}
      for(let i=0;i<14;i++)oval(x-32+rnd(64),y-9-rnd(12),5+rnd(6),2,'#f4fbff1c');
      lamp(x,y-30,120,.45,T.id===0?[.75,.85,.9]:[.35,.8,.95]);
    },
    // Wild flowers and grass for a clearing. Everything stays ankle high.
    lawn(x,y,v,a=56,b=20){
      const p=[R.green,R.violet,R.teal][v];
      for(let i=0;i<150;i++){const q=rnd(628)/100,d=sqrt(rnd(1000)/1000),u=x+cos(q)*a*d,w=y+sin(q)*b*d;box(u,w-1,1,2+rnd(2),p[2+rnd(2)]);if(i%3===0)dot(u+1,w-2,p[4])}
      for(let i=0;i<26;i++){const q=rnd(628)/100,d=sqrt(.25+rnd(750)/1000),u=round(x+cos(q)*a*d),w=round(y+sin(q)*b*d),c=[[paper,R.amber[4],R.pink[4]],[R.ice[4],R.pink[4],R.violet[5]],[R.ice[5],R.amber[4],R.pink[4]]][v][i%3];lit(v?170:0,()=>{box(u-1,w-3,3,1,c);box(u,w-4,1,3,c);dot(u,w-3,v?paper:R.orange[3])})}
    },
    // Tall curtain, gathered by a cord. s is the side it falls towards.
    curtain(x,y,v,h=72,s=1){
      const p=[R.crimson,R.violet,R.blue][v],q=[R.gold,R.ice,R.ice][v],tie=round(h*.6);
      for(let j=0;j<h;j++){const w=j<tie?19-11*(j/tie)**2:8+(j-tie)*.24,o=j<tie?3*sin(j/tie*PI):0;for(let i=0;i<w;i++){const f=(i*1.6+j*.06)%5;box(x+s*(i+o)-(s<0?1:0),y+j,1,1,p[i<1||i>=w-1?1:f<1.4?1:f<3?2:f<4.2?3:4])}if(j>h-4)box(s>0?x+o:x-w-o,y+j,w,1,q[j===h-2?5:3])}
      box(s>0?x+1:x-10,y+tie-2,9,4,q[1]);box(s>0?x+1:x-10,y+tie-2,9,2,q[4]);box(x+s*5,y+tie+2,2,9,q[3]);
      box(x-(s<0?22:2),y-4,24,4,T.frame[0]);box(x-(s<0?21:1),y-3,22,1,q[4]);
    },
    valance(x,y,v,w=52){ // draped cloth along a beam
      const p=[R.crimson,R.teal,R.violet,R.ice,R.blue,R.orange][v%6],q=v===3||v===4?R.ice:R.gold,l=x-(w>>1),n=max(1,round(w/30));
      for(let u=0;u<w;u++){const k=u/w*n%1,d=5+13*4*k*(1-k)*.8,f=(u+floor(d*.4))%6;box(l+u,y,1,d,p[f<1?1:f<3?2:f<5?3:4]);box(l+u,y+d,1,2,q[f%3?3:5])}
      for(let i=0;i<=n;i++){const u=l+min(w-2,i*w/n);for(let j=0;j<16;j++)box(u-2+j*.1,y+j,5-j*.2,1,p[j%4?2:3]);box(u-1,y+15,3,3,q[4])}
    },
    // Riverside terrace with a low table. y is the front edge above the water.
    // The great growth on the southern bank.
    grove(x,y,v){
      if(v===0)apart(534,()=>{ // weeping willow
        weeping(x,y,45,94,R.willow);
      });
      if(v===1){ // shelf fungi with pools of light
        shade(x,y,44,9);for(let j=0;j<92;j++){const b=13-j*.05+(j<9?(9-j)*.9:0);box(x-b-1,y-j,2*b+3,1,R.cream[0]);box(x-b,y-j,2*b+1,1,R.cream[1]);box(x-b,y-j,b,1,R.cream[2]);if(j%5===0)box(x-b+3,y-j,4,1,R.cream[3])}
        [[-24,30,28,R.ice],[26,50,26,R.pink],[-18,70,24,R.violet],[4,92,40,R.pink]].forEach(([a,b,n,p])=>lit(170,()=>{for(let j=0;j<n*.55;j++){const w=n*sqrt(1-(j/(n*.57))**2);box(x+a-w-1,y-b-j,2*w+3,1,p[0]);box(x+a-w,y-b-j,2*w+1,1,p[j<2?1:j<n*.3?2:3]);box(x+a-w*.7,y-b-j,w*.7,1,p[4])}for(let i=0;i<5;i++)oval(x+a-n*.6+i*n*.3,y-b-n*(.16+.12*(i%2)),3,2,p[5]);for(let i=-n+4;i<n-3;i+=5)box(x+a+i,y-b+1,1,3+abs(i)%4,p[5])}));
        for(const a of [-24,26,4])lamp(x+a,y-46,100,.6,[.8,.5,1]);
      }
      if(v===2){ // stacked water garden
        shade(x,y,48,9);[[50,0,14],[35,24,12],[20,46,11]].forEach(([w,b,h],k)=>{slab(x-w,y-b,2*w,h,8,R.panel);lit(120,()=>{box(x-w+3,y-b-h-7,2*w-6,5,T.water[2]);box(x-w+6,y-b-h-6,2*w-12,1,T.water[5])});for(let i=-w+6;i<w-3;i+=9)if(abs(i)>9)clump(x+i,y-b-h-6,4,3,[R.green,R.teal,R.pink][(i+k*2+99)%3]);if(k<2)cascade(x,y-b-h-15,8-k*2,18)});
        lit(230,()=>{for(let j=0;j<22;j++)box(x-1+sin(j*.5),y-72-j,3,1,T.water[5])});lamp(x,y-50,120,.6,[.4,.9,.95]);
      }
    },
    // Furniture that grows in the caves
    capseat(x,y,v){
      const p=[R.pink,R.ice,R.amber][v%3];shade(x,y,13,5);
      for(let j=0;j<30;j++)box(x-5-(j<5?(5-j)*.7:0),y-j,11+(j<5?(5-j)*1.4:0),1,R.cream[j%5?2:1]);box(x-4,y-28,3,27,R.cream[4]);
      lit(60,()=>{for(let j=0;j<20;j++){const b=15*sqrt(1-(j/21)**2);box(x-b-1,y-20-j,2*b+3,1,p[0]);box(x-b,y-20-j,2*b+1,1,p[j<2?1:j<11?2:3]);box(x-b*.7,y-20-j,b*.7,1,p[4])}for(const [a,b] of [[-8,28],[1,34],[8,27],[-1,25]])oval(x+a,y-b,2,2,p[5]);
        oval(x,y-11,15,6,p[0]);oval(x,y-13,14,5,p[3]);oval(x-2,y-14,10,3,p[5])});
    },
    mossbed(x,y,v,w=88){
      const l=x-(w>>1),p=v?R.pink:R.green;cast(l,y,w,9);
      for(const [b,h] of [[14,16],[0,14]])for(let j=0;j<h;j++){const t=1+round(3*sin(j/h*PI));box(l,y-b-j,w,1,R.bark[0]);box(l+1,y-b-j,w-2,1,R.bark[j===0?1:t>3?4:t])}
      for(const s of [0,1])for(const [b,h] of [[21,8],[7,7]]){oval(l+(s?w-1:0),y-b,4,h,R.bark[0]);oval(l+(s?w-1:0),y-b,3,h-1,R.oak[3]);hoop(l+(s?w-1:0),y-b,1,h-4,R.oak[1])}
      for(let i=6;i<w-4;i+=6){clump(l+i,y-29+rnd(2),5,2.8+rnd(3)*.4,p);clump(l+i,y-14,5,3.2+rnd(3)*.4,p)}
      if(v===0){lit(190,()=>{for(let i=0;i<5;i++)mush(l+10+i*(w-20)/4,y-31,3,i%2?R.ice:R.pink)});cut(l+w*.3,y-24,12,11,R.violet[1]);cut(l+w*.3+1,y-23,10,9,R.violet[4])}
      else{cut(l+12,y-24,13,11,R.ice[1]);cut(l+13,y-23,11,9,R.ice[3]);for(let i=0;i<6;i++)shine(l+18+i*(w-30)/5,y-31-i%2*3,paper,1)}
    },
    // Furniture assembled in the lab
    pod(x,y,v){
      const q=[R.orange,R.teal,R.violet][v%3];shade(x,y,13,5);lit(255,()=>oval(x,y-3,10,3,R.ice[4]));box(x-3,y-8,7,6,R.hull[2]);
      ball(x,y-22,14,17,R.panel,.5);for(let j=-13;j<=9;j++){const b=10*sqrt(max(0,1-((j+1)/14)**2));box(x-b+1,y-21+j,2*b,1,q[j<-8?1:2])}
      ball(x+1,y-13,8,4,q,.6);ball(x+1,y-26,7,5,q,.2);line(x-11,y-30,x-6,y-37,'#ffffffa0',2);lamp(x,y-3,30,.3,[.4,.85,.95]);
    },
    settee(x,y,v,w=88){
      const q=v?R.teal:R.orange,l=x-(w>>1),n=w>74?3:2,d=floor((w-10)/n);cast(l,y,w,8);lit(255,()=>box(l+8,y-3,w-16,2,R.ice[4]));
      cut(l,y-32,w,28,R.panel[0]);cut(l+1,y-31,w-2,24,R.panel[4]);box(l+3,y-31,w-6,1,R.panel[5]);box(l+2,y-10,w-4,3,R.panel[2]);
      for(let i=0;i<n;i++){const a=l+5+i*d;cut(a,y-27,d-1,12,q[1]);cut(a+1,y-26,d-3,10,q[3]);box(a+3,y-26,d-8,1,q[5]);cut(a,y-16,d-1,8,q[2]);cut(a+1,y-16,d-3,6,q[4])}
      if(v)lit(220,()=>{box(l+w-9,y-28,5,8,R.ice[3]);box(l+w-8,y-27,3,2,paper)});else{cut(l+9,y-25,11,10,R.ice[1]);cut(l+10,y-24,9,8,R.ice[4])}lamp(x,y-2,46,.25,[.4,.85,.95]);
    },
    lowtable(x,y,v){
      shade(x,y,16,5);
      if(v===0){lit(120,()=>{for(const a of [-8,0,8])shard(x+a,y,-PI/2+a*.03,12,6,R.violet)});oval(x,y-12,19,7,R.basalt[0]);oval(x,y-14,18,6,R.violet[2]);oval(x-2,y-15,14,4,R.violet[4]);line(x-9,y-16,x+4,y-13,paper);for(const a of [-4,9]){box(x+a-2,y-20,5,5,R.copper[2]);box(x+a-2,y-20,5,1,R.copper[5])}}
      if(v===1){tube(x,y,13,11,R.bark);oval(x,y-11,15,6,R.bark[0]);oval(x,y-12,14,5,R.oak[3]);hoop(x,y-12,9,3,R.oak[1]);hoop(x,y-12,4,1,R.oak[1]);lit(200,()=>{mush(x+7,y-13,5,R.ice);mush(x+1,y-14,3,R.pink)});for(let i=0;i<4;i++)clump(x-11+i*7,y-1,4,2.6,R.teal);lamp(x+5,y-18,40,.4,[.4,.85,.95])}
      if(v===2){lit(255,()=>oval(x,y-3,12,3,R.ice[3]));oval(x,y-12,19,7,R.panel[0]);oval(x,y-14,18,6,R.panel[4]);oval(x,y-15,15,4,R.blue[1]);lit(230,()=>{for(let i=0;i<9;i++)box(x-10+i%3*7,y-23+floor(i/3)*3-(i%2)*2,4,4,[R.ice[4],R.pink[4],R.amber[4]][i%3]);hoop(x,y-15,13,3,R.ice[4])});lamp(x,y-18,50,.4,[.4,.85,.95])}
      if(v===3){box(x-3,y-12,7,11,R.hull[1]);box(x-3,y-12,2,11,R.hull[4]);oval(x,y-2,9,3,R.hull[2]);oval(x,y-13,18,7,R.panel[0]);oval(x,y-14,17,6,R.panel[4]);oval(x-2,y-15,13,4,R.panel[5]);for(const [a,q] of [[-8,R.orange],[6,R.teal]]){box(x+a-2,y-21,5,6,q[3]);box(x+a-2,y-21,2,6,q[5])}box(x-1,y-17,6,3,R.blue[3])}
    },
    // Textiles
    braid(x,y,v,a=48,b=15){
      const q=[[R.crimson,R.cream,R.teal],[R.teal,R.amber,R.crimson],[R.violet,R.ice,R.pink],[R.blue,R.panel,R.orange]][v%4];oval(x+2,y+2,a+1,b+1,'#150c2450');
      for(let k=0;k<6;k++){const p=q[k%3],f=1-k/6.3;oval(x,y,a*f,b*f,p[1]);oval(x,y-1,a*f-1,b*f-1,p[3]);const n=round(a*f*1.5);for(let i=0;i<n;i++){const w=i*2*PI/n;dot(x+cos(w)*(a*f-3),y-1+sin(w)*(b*f-2),p[i%2?2:4])}}
    },
    cushion(x,y,v){
      const p=[T.cloth[0],T.cloth[1],T.cloth[2],R.cream][v%4],q=[T.cloth[2],T.cloth[0],T.cloth[1],R.crimson][v%4];shade(x,y,11,4);
      const one=(a,b,r,c)=>{oval(x+a,y-b,r+1,5,c[0]);oval(x+a,y-b-1,r,4,c[2]);oval(x+a-1,y-b-2,r-2,3,c[4]);dot(x+a,y-b-2,c[1]);
        for(const sign of [-1,1]){
          const edge=x+a+sign*r;
          box(edge-1,y-b-4,3,3,c[1]);dot(edge,y-b-4,c[4]);
          line(x+a+sign*3,y-b+1,edge-sign*2,y-b,c[3]);
          dot(x+a+sign*3,y-b-4,c[5]);dot(edge,y-b+2,c[0]);
        }
        box(x+a-1,y-b-1,3,1,c[2]);dot(x+a,y-b-2,R.gold[4]);
      };
      one(0,4,11,p);if(v!==1)one(1,10,9,q);if(v===1){one(13,3,8,q);dot(x-3,y-7,p[5])}
      if(v===2){box(x-6,y-16,13,4,R.teal[1]);box(x-5,y-16,11,1,paper)}if(v===3)for(let i=0;i<4;i++)for(let j=0;j<4;j++)box(x-12+i*4,y-6+j*3+i%2,4,3,[R.crimson,R.cream,R.teal][(i+j)%3][3]);
    },
    // Small stories for single rooms
    crucible(x,y,v){
      const p=[R.iron,R.basalt,R.hull][v],f=[R.amber,R.pink,R.ice][v];shade(x,y,15,5);for(const a of [-11,0,11])line(x+a*.6,y-14,x+a,y,p[a?1:0],3);
      lit(235,()=>{for(let i=0;i<6;i++)box(x-8+i*3,y-3-i%3,3,3,(v===2?R.ice:R.lava)[2+i%3])});ball(x,y-17,14,11,p,.2);oval(x,y-26,14,4,p[0]);oval(x,y-27,13,3,p[4]);lit(245,()=>{oval(x,y-27,11,2,f[3]);box(x-6,y-28,8,1,f[5])});
      if(v===0){line(x+8,y-28,x+20,y-40,R.oak[3],2)}if(v===1)lit(200,()=>{for(let i=0;i<5;i++)oval(x-8+i*4,y-32-i%3*5,2,2,f[4])});if(v===2)for(const j of [12,17,22])box(x-16,y-j,33,2,R.copper[4]);lamp(x,y-26,74,.75,v===2?[.4,.9,1]:v?[1,.45,.8]:[1,.68,.25]);
    },
    hoist(x,y,v){
      const p=v?R.hull:R.oak;shade(x,y,20,5);for(const s of [-1,1]){line(x+s*18,y,x+s*3,y-58,p[0],6);line(x+s*18,y,x+s*3,y-58,p[3],3)}box(x-9,y-61,19,6,p[0]);box(x-8,y-60,17,3,p[4]);line(x-12,y-20,x+12,y-20,p[2],3);chain(x,y-54,24);
      if(v===0){cut(x-8,y-31,17,10,R.gold[0]);box(x-7,y-30,15,3,R.gold[5]);box(x-7,y-27,15,5,R.gold[3])}else{lit(230,()=>ball(x,y-26,7,7,R.ice,.8));lamp(x,y-26,50,.5,[.4,.9,1])}
    },
    scrolls(x,y,v){
      const p=[R.copper,R.basalt,R.hull][v];shade(x,y,10,4);
      for(const [a,h,c] of [[-6,31,0],[-1,37,1],[4,33,2],[8,28,0]]){const q=v===2?[R.ice,R.orange,R.teal][c]:R.cream;if(v===1){lit(180,()=>{cut(x+a-3,y-h,6,17,R.slate[1]);box(x+a-2,y-h+1,4,15,R.slate[3]);box(x+a-1,y-h+4,2,5,R.ice[4])})}else{box(x+a-3,y-h,6,20,q[0]);box(x+a-2,y-h,4,20,q[3]);box(x+a-2,y-h,1,20,q[5]);box(x+a-2,y-h+7,4,2,v?paper:T.cloth[c][3])}}
      for(let j=0;j<18;j++)row(x,y-j-1,9+sin(j/18*PI)*2,p);box(x-10,y-19,21,2,p[5]);box(x-9,y-11,19,2,v===1?R.ice[3]:gilt);
    },
    easel(x,y,v){
      shade(x,y,15,4);for(const a of [-12,12])line(x+a,y,x+a*.3,y-52,R.oak[1],3);line(x+3,y-2,x,y-50,R.oak[2],3);
      cut(x-17,y-46,35,30,R.oak[0]);box(x-16,y-45,33,28,R.cream[4]);
      if(v===0){box(x-14,y-43,29,12,'#f3a472');box(x-14,y-31,29,12,R.olive[2]);oval(x+6,y-36,4,4,R.amber[5]);crown(x-5,y-32,[[-4,0,5],[4,-1,5]],R.crimson,3);box(x-6,y-28,2,7,R.bark[1])}
      if(v===1){box(x-14,y-43,29,24,R.basalt[1]);lit(200,()=>{for(let i=0;i<4;i++)mush(x-10+i*7,y-21-i%2*4,5,[R.ice,R.pink,R.violet][i%3])})}
      if(v===2)lit(210,()=>{box(x-14,y-43,29,24,R.blue[0]);for(let i=0;i<9;i++)box(x-12+i*3,y-22-round(9+7*sin(i*.9)),2,round(9+7*sin(i*.9)),R.ice[i%2?3:4])});
      box(x-19,y-16,39,3,R.oak[0]);box(x-18,y-16,37,1,R.oak[5]);for(const [a,c] of [[-12,R.crimson],[-6,R.amber],[0,R.teal]])box(x+a,y-19,4,3,c[3]);
    },
    birdhouse(x,y,v){
      const p=[R.oak,R.bark,R.panel][v],q=[R.crimson,R.pink,R.blue][v];shade(x,y,7,3);box(x-2,y-40,5,40,p[0]);box(x-1,y-40,2,39,p[3]);
      cut(x-9,y-58,19,19,p[0]);box(x-8,y-57,17,17,p[3]);box(x-8,y-57,5,17,p[4]);for(let j=0;j<11;j++)box(x-13+j*1.1,y-58-j,27-j*2.2,1,q[j?j<4?2:4:0]);
      if(v===2)lit(255,()=>oval(x,y-49,4,4,R.ice[4]));else if(v===1){lit(230,()=>oval(x,y-49,4,4,R.amber[4]));lamp(x,y-49,50,.5,amberGlow)}else oval(x,y-49,4,4,night);box(x-2,y-43,8,2,p[5]);
      if(v===0)for(const [a,b] of [[-8,-60],[6,-62]])clump(x+a,y+b,3,3,R.orange);anchors.perch.push([round(x+2),round(y-69),['bird','moth','bird'][v]]);
    },
    barrow(x,y,v){
      const p=[R.oak,R.iron,R.panel][v];shade(x,y,19,5);for(const j of [0,3])line(x+9,y-9-j,x+27,y-16-j,p[j?4:1],2);box(x+8,y-9,3,9,p[1]);for(let j=0;j<12;j++)box(x-16+j*.7,y-19+j,28-j*1.2,1,p[j<1?5:j%4===3?2:3]);box(x-17,y-20,30,1,p[0]);oval(x-13,y-5,5,5,night);hoop(x-13,y-5,4,4,p[4]);
      for(let i=0;i<9;i++){const a=x-12+i%5*5,b=y-22-(i>4?5:0);if(v===0)clump(a,b,5,3,pick([R.crimson,R.orange,R.amber]));if(v===1)gem(a,b+3,8,pick([R.ice,R.violet,R.pink]));if(v===2){clump(a,b,4,3,R.green);if(i%2)dot(a,b-3,paper)}}
    },
    float(x,y,v){ // lights set adrift on the river
      if(y>=H||x<0||x>=W)lit(180,()=>{for(const [a,b,n] of [[0,4,11],[-1,8,7],[1,12,4]])box(x+a-n/2,y+b,n,1,[R.orange,R.pink,R.ice][v][b>8?2:3])});
      if(v===0){box(x-7,y,15,3,R.oak[0]);box(x-6,y,13,2,R.oak[3]);lit(250,()=>{cut(x-5,y-10,11,10,R.orange[2]);box(x-4,y-9,9,8,R.amber[4]);box(x-2,y-8,4,6,paper)})}
      if(v===1)lit(215,()=>{for(const [a,b] of [[-6,0],[6,0],[-3,-3],[3,-3],[0,1]]){oval(x+a,y+b,4,3,R.pink[2]);oval(x+a,y+b-1,3,2,R.pink[4])}oval(x,y-3,2,2,R.amber[5])});
      if(v===2){oval(x,y,7,3,R.hull[1]);oval(x,y-1,6,2,R.hull[4]);lit(255,()=>{box(x-1,y-9,3,8,R.ice[4]);box(x-1,y-9,1,8,paper)})}
      lamp(x,y-4,58,.75,[[1,.62,.27],[1,.5,.75],[.4,.9,1]][v]);glow(x,y-4,40,'lantern',['#ffb35c','#ff9ac0','#8ff4ff'][v]);
    }
  });

  // ── Kitchen and archive ────────────────────────────────────────────────
  // Both rooms have the same plan in each theme, so cooks, readers and flying
  // books always find their places. The furniture itself is different.
  Object.assign(P,{
    // Tiled cooking wall. x is the middle, y the foot of the wall.
    range(x,y,v){
      const p=[R.oak,R.basalt,R.hull][v],q=[R.teal,R.basalt,R.panel][v],l=x-144,h=50;
      cast(l,y,252,8);box(l-1,y-h-1,254,h+2,p[0]);
      for(let j=0;j<h-14;j+=7)for(let i=0;i<252;i+=9){const o=(j/7&1)*4,t=h2(i,j,v+3),a=l+i-o,c=t>.955?[R.cream,R.violet,R.ice][v][3]:q[v===2?(t>.45?4:3):t>.45?3:2];box(max(l,a),y-h+j,min(8,l+252-a),6,c);box(max(l,a),y-h+j,min(8,l+252-a),1,q[v===2?5:4]);}
      box(l,y-h+35,252,2,q[1]);box(l-3,y-h-4,258,5,p[0]);box(l-2,y-h-3,256,2,T.trim[4]);
      box(l,y-14,252,14,p[2]);for(let i=0;i<252;i+=21){cut(l+i+1,y-12,19,11,p[1]);cut(l+i+2,y-11,17,9,p[3]);box(l+i+2,y-11,17,1,p[5]);box(l+i+9,y-7,4,2,T.trim[4])}
      box(l-2,y-18,256,5,p[0]);box(l-1,y-17,254,3,[R.stone,R.lava,R.panel][v][v===1?0:4]);box(l-1,y-17,254,1,[R.stone,R.slate,R.panel][v][5]);
      // Cooking hearth in the middle, below the hood.
      cut(x-25,y-37,51,37,p[0]);cut(x-23,y-35,47,35,[R.iron,R.basalt,R.hull][v][2]);box(x-22,y-35,45,1,[R.iron,R.basalt,R.hull][v][4]);for(let i=-20;i<21;i+=8)box(x+i,y-33,1,7,[R.iron,R.basalt,R.hull][v][1]);box(x-17,y-26,35,2,v===2?R.ice[3]:R.gold[3]);
      cut(x-15,y-24,31,22,night);
      if(v===2)lit(240,()=>{for(const j of [20,14,8])box(x-12,y-j,25,2,R.ice[4]);box(x-9,y-17,18,4,R.orange[3])});
      else{lit(230,()=>box(x-13,y-9,27,7,R.lava[1]))}
      for(let j=0;j<24;j++){const b=21+j*.62;row(x,y-h-24+j,b,v===0?R.copper:p);}
      box(x-37,y-h-1,75,5,v===0?R.gold[1]:p[0]);box(x-36,y-h,73,3,v===0?R.gold[4]:v===1?R.pink[3]:R.ice[3]);tube(x,y-h-24,13,18,v===0?R.copper:p);box(x-15,y-h-30,31,3,v===0?R.gold[3]:p[4]);
      if(v===2)lit(255,()=>box(x-22,y-h+5,45,1,paper));
      // Pans and tools on their rail.
      for(const s of [-1,1]){const a=x+s*62;box(a-20,y-46,41,2,T.trim[2]);for(let i=0;i<4;i++){const u=a-16+i*11,m=v===2?R.hull:v===1?R.iron:R.copper,r=3+(i*7+s)%3;box(u,y-44,1,6,m[2]);oval(u,y-35,r+1,r+1,m[0]);oval(u,y-35,r,r,m[3]);oval(u-1,y-36,r-2,r-2,m[5])}}
      const top=y-17;
      if(v===0){ // guild: bread oven, spices, preserves, garlic
        cut(x-122,top-24,38,24,R.crimson[1]);for(let j=0;j<24;j+=5)box(x-121,top-23+j,36,1,R.crimson[3]);oval(x-103,top-8,12,9,night);lit(225,()=>{oval(x-103,top-6,10,5,R.lava[2]);oval(x-103,top-5,6,2,R.lava[4])});box(x-124,top-27,42,4,R.stone[4]);lamp(x-103,top-6,44,.5,amberGlow);
        for(let i=0;i<3;i++){oval(x-73+i*9,top-3,5,3,R.orange[1]);oval(x-73+i*9,top-4,4,2,R.orange[4]);box(x-75+i*9,top-5,3,1,R.cream[5])}
        for(let i=0;i<6;i++){const c=pick([R.crimson,R.amber,R.green,R.orange]);cut(x+46+i*8,top-9,7,9,c[0]);box(x+47+i*8,top-7,5,6,c[3]);box(x+47+i*8,top-9,5,2,R.cream[4])}
        for(let i=0;i<3;i++){box(x+90+i*6,y-h+1,1,5,R.cream[3]);for(let k=0;k<4;k++)ball(x+90+i*6,y-h+8+k*4,2,2,i===1?R.crimson:R.cream)}for(let i=0;i<2;i++){ball(x-134+i*2,top-6-i*5,7-i,5,R.cream,.3);box(x-137+i*2,top-9-i*5,5,1,R.cream[5])}
      }
      if(v===1){ // caves: hot stones, mushrooms, crystal salt
        for(let i=0;i<5;i++)ball(x-118+i*9,top-3,5,4,R.basalt);lit(235,()=>{for(let i=0;i<4;i++)box(x-114+i*9,top-5,4,2,R.lava[4])});lamp(x-102,top-4,46,.6,amberGlow);
        for(let i=0;i<4;i++)mush(x-70+i*8,top,5+i%2*2,[R.pink,R.ice,R.amber][i%3]);for(let i=0;i<4;i++)lit(170,()=>gem(x+50+i*11,top,9+i%2*4,[R.ice,R.violet,R.pink][i%3]));
        for(let i=0;i<4;i++){const u=x+88+i*6;box(u,y-h+1,1,6,R.cream[2]);lit(140,()=>{oval(u,y-h+10,3,3,[R.pink,R.ice][i&1][3]);dot(u-1,y-h+9,paper)})}
      }
      if(v===2){ // lab: glowing herb bar, steamer, printer
        lit(150,()=>box(x-122,top-22,42,22,'#0f2a40'));for(let i=0;i<5;i++)clump(x-117+i*8,top-6,4,3,[R.green,R.teal,R.olive][i%3]);lit(255,()=>box(x-120,top-21,38,2,R.pink[4]));lamp(x-101,top-14,46,.5,[1,.5,.8]);
        for(let i=0;i<3;i++)lit(200,()=>{box(x-70+i*9,top-13,6,13,[R.ice,R.orange,R.green][i][3]);box(x-70+i*9,top-13,2,13,paper)});
        cut(x+48,top-20,30,20,R.hull[0]);box(x+49,top-19,28,6,R.hull[5]);lit(240,()=>{box(x+53,top-11,20,8,R.blue[1]);box(x+59,top-7,8,3,R.orange[4])});for(let i=0;i<4;i++){oval(x+86+i*7,top-2,3,2,R.hull[1]);box(x+84+i*7,top-6,5,4,paper)}
      }
      lamp(x,y-12,86,.8,v===2?[.6,.85,1]:amberGlow);lamp(x,y+30,120,.5,v===2?[.6,.85,1]:amberGlow);smoke(x-22,y-h-2,.7);
    },
    // Long worktop in front of the cook. y is its foot, the top lies 27 to 41 higher.
    worktop(x,y,v){
      const p=[R.oak,R.basalt,R.hull][v],t=[R.cream,R.slate,R.panel][v],l=x-121,w=242;
      cast(l,y,w,9);box(l-2,y-42,w+4,43,p[0]);box(l,y-27,w,27,p[2]);
      for(let j=0;j<14;j++)box(l,y-41+j,w,1,t[j<2?5:j<12?4:3]);for(let i=0;i<26;i++)box(l+6+h2(i,1,v)*(w-20),y-39+h2(i,2,v)*10,3+h2(i,3,v)*8,1,t[3]);box(l-1,y-28,w+2,3,p[0]);box(l-1,y-28,w+2,1,t[2]);
      for(let i=0;i<7;i++){const a=l+4+i*34;cut(a,y-23,30,21,p[1]);cut(a+1,y-22,28,19,p[3]);box(a+1,y-22,28,1,p[4]);
        if(v===0){if(i%3===1){box(a+3,y-19,24,14,'#24142c');for(let k=0;k<3;k++)clump(a+7+k*8,y-8,4,3.2,[R.green,R.orange,R.crimson][k])}else{box(a+4,y-19,22,1,p[5]);oval(a+15,y-12,3,3,R.copper[4])}}
        if(v===1){lit(130,()=>gem(a+15,y-5,12,[R.violet,R.pink,R.ice][i%3]))}
        if(v===2){lit(230,()=>box(a+4,y-19,22,2,i%2?R.ice[4]:R.orange[4]));box(a+4,y-13,22,8,p[2]);box(a+12,y-10,6,1,p[5])}}
      // Heat place for the pan, trivet for the pot, crumbs of flour at the board.
      oval(x+1,y-34,15,5,p[0]);oval(x+1,y-34,13,4,p[2]);lit(235,()=>{hoop(x+1,y-34,10,3,v===2?R.ice[4]:R.lava[3]);hoop(x+1,y-34,6,1,v===2?R.ice[5]:R.lava[4])});
      oval(x+87,y-34,13,4,p[1]);hoop(x+87,y-34,11,3,T.trim[4]);for(let i=0;i<18;i++)dot(x-110+h2(i,4,1)*46,y-39+h2(i,5,1)*10,paper);
      const z=y-36;
      if(v===0){for(const [a,c] of [[-54,R.crimson],[-48,R.orange],[-51,R.crimson]])ball(x+a,z-1-(a===-51?4:0),3,3,c);box(x-34,z-5,8,6,R.cream[2]);box(x-34,z-5,8,1,R.cream[5]);for(let i=0;i<3;i++)line(x-32+i*2,z-5,x-34+i*3,z-13,R.oak[4]);flask(x+40,z+2,1);flask(x+48,z+2,3);clump(x+56,z,4,3.4,R.green)}
      if(v===1){mush(x-54,z+2,6,R.pink);mush(x-46,z+2,5,R.ice);ball(x-32,z-1,6,4,R.basalt,.4);lit(200,()=>box(x-35,z-4,6,1,R.pink[4]));lit(180,()=>{gem(x+42,z+2,9,R.ice);gem(x+50,z+2,7,R.violet)});flask(x+58,z+2,1)}
      if(v===2){lit(210,()=>{for(let i=0;i<3;i++)box(x-55+i*4,z-10+i*2,3,8-i*2,R.ice[4-i%2])});cut(x-38,z-8,13,9,R.hull[1]);lit(255,()=>box(x-36,z-6,9,3,R.green[4]));for(let i=0;i<3;i++)lit(170,()=>{oval(x+41+i*8,z-3,3,4,[R.orange,R.pink,R.green][i][3]);dot(x+40+i*8,z-5,paper)})}
      for(const s of [-1,1]){box(x+s*116-3,z-4,7,5,p[0]);wax(x+s*116,z-3,v===2?4:6)}
    },
    // Wall-high star bookcase below a round window. Middle of the archive.
    // Free-floating case with crystal pendants. y is the shadow on the floor.
    // Flat star chart in the archive floor.
    starfloor(x,y,v){
      const p=[R.blue,R.violet,R.teal][v],q=[R.gold,R.pink,R.ice][v],a=118,b=46;
      oval(x,y,a+3,b+2,p[0]);hoop(x,y,a+1,b+1,q[2]);oval(x,y,a,b,'#171540');for(let i=0;i<70;i++){const u=h2(i,3,2)*6.28,r=sqrt(h2(i,4,2));dot(x+cos(u)*a*r,y+sin(u)*b*r,i%4?p[4]:paper)}
      oval(x,y,a*.8,b*.8,p[1]);oval(x,y,a*.78,b*.78,'#201c50');
      for(const r of [.98,.79,.58,.36])hoop(x,y,a*r,b*r,q[r>.9?4:3]);for(let i=0;i<24;i++){const u=i*PI/12;line(x+cos(u)*a*.81,y+sin(u)*b*.81,x+cos(u)*a*(i%2?.87:.95),y+sin(u)*b*(i%2?.87:.95),q[i%2?2:4])}
      for(let i=0;i<8;i++){const u=i*PI/4,w=u+PI/8;line(x+cos(u)*a*.34,y+sin(u)*b*.34,x+cos(w)*a*.1,y+sin(w)*b*.1,q[4]);line(x+cos(w)*a*.1,y+sin(w)*b*.1,x+cos(u+PI/4)*a*.34,y+sin(u+PI/4)*b*.34,q[2])}
      lit(150,()=>{for(const [r,u,c] of [[.58,.5,R.amber],[.58,3.6,R.pink],[.79,2.4,R.teal],[.79,5.2,R.orange],[.36,1.7,R.ice]])ball(x+cos(u)*a*r,y+sin(u)*b*r,4,3,c,.6);oval(x,y,8,3,q[4]);oval(x,y,4,1,paper)});
      lamp(x,y,120,.34,[T.gothic?[.7,.72,.78]:[.7,.62,1],[.85,.5,1],[.4,.85,1]][v]);
    },
    lampion(x,y,v){ // tall reading light
      const p=[R.oak,R.bark,R.hull][v],q=[R.amber,R.pink,R.ice][v];shade(x,y,9,3);oval(x,y-1,7,2,p[1]);oval(x,y-2,6,2,p[4]);box(x-1,y-40,3,39,p[0]);box(x-1,y-40,1,39,p[4]);
      lit(225,()=>{if(v===1){for(let j=0;j<13;j++){const b=14*sqrt(1-(j/14)**2);box(x-b,y-40-j,2*b+1,1,q[j<2?1:j<7?3:4])}for(const [a,b] of [[-7,44],[2,49],[8,43]])oval(x+a,y-b,2,1,q[5])}
        else for(let j=0;j<22;j++){const b=(v?6:8)+(v?0:3.4*sin((j+1)/23*PI));box(x-b,y-60+j,2*b+1,1,q[j%5===4?2:j%5?4:3]);box(x-b*.5,y-60+j,b,1,j%5===4?q[3]:paper)}});
      if(v!==1){box(x-7,y-62,15,3,p[1]);box(x-7,y-39,15,2,p[1])}lamp(x,y-48,165,.56,v===2?[.5,.85,1]:v?[1,.6,.8]:amberGlow);lamp(x,y-20,70,.35);glow(x,y-49,34,'lantern',q[4]);
    },
    barstool(x,y,v){
      const p=[R.oak,R.bark,R.hull][v];shade(x,y,8,3);if(v===2){box(x-1,y-15,3,15,p[4]);oval(x,y-1,7,2,p[2])}else for(const a of [-5,0,4])line(x+a*.6,y-14,x+a,y,p[a?1:3],2);oval(x,y-15,9,4,T.cloth[v][0]);oval(x,y-17,9,4,T.cloth[v][2]);oval(x-1,y-18,7,2,T.cloth[v][4]);
    },
    larder(x,y,v){ // food store beside the kitchen
      const p=[R.oak,R.basalt,R.hull][v];shade(x,y,17,5);box(x-17,y-56,35,57,p[0]);box(x-16,y-55,33,55,p[2]);box(x-16,y-55,33,2,p[5]);
      if(v===2){lit(150,()=>box(x-13,y-51,27,46,'#113a55'));for(let k=0;k<3;k++){box(x-13,y-38+k*15,27,2,R.hull[4]);for(let i=0;i<3;i++)lit(140,()=>ball(x-8+i*8,y-42+k*15,3,3,[R.orange,R.crimson,R.green][(i+k)%3]))}lit(255,()=>box(x-13,y-51,27,1,paper))}
      else for(let k=0;k<3;k++){const b=y-6-k*17;box(x-13,b-13,27,14,'#1d1226');for(let i=0;i<3;i++)v?mush(x-8+i*8,b,4+i%2,[R.pink,R.ice,R.amber][(i+k)%3]):k===1?(cut(x-12+i*9,b-8,8,8,R.orange[1]),box(x-11+i*9,b-7,6,5,[R.crimson,R.amber,R.green][i][3])):k?(oval(x-8+i*8,b-4,4,3,R.amber[1]),oval(x-8+i*8,b-5,3,2,R.amber[4])):ball(x-8+i*8,b-4,4,4,[R.crimson,R.green,R.orange][i]);box(x-15,b+1,31,2,p[4])}
      box(x-18,y-59,37,4,p[0]);box(x-17,y-58,35,2,p[4]);if(!v)for(let i=0;i<4;i++)ball(x-12+i*8,y-62,4,3,i%2?R.orange:R.amber);
    },
    menu(x,y,v){ // the kitchen board: pictures only, so no language is needed
      shade(x,y,10,3);const p=[R.oak,R.bark,R.hull][v];for(const s of [-1,1])line(x+s*4,y-36,x+s*10,y,p[1],2);cut(x-11,y-38,23,29,p[0]);cut(x-10,y-37,21,27,p[4]);lit(v===2?210:0,()=>{box(x-8,y-35,17,23,v===2?R.blue[0]:'#26303c');oval(x,y-27,5,2,paper);box(x-3,y-30,6,2,R.orange[4]);box(x-5,y-21,11,1,R.cream[4]);box(x-5,y-18,8,1,R.cream[4]);for(let i=0;i<3;i++)dot(x-4+i*3,y-15,R.amber[4])});
    }
  });
  // Contents of one archive shelf: books, glyph tablets or light volumes.
  function vault(x,y,w,h,v,k){
    if(v===0){for(let i=0;i<w-2;){const n=2+floor(h2(i,k,1)*3),t=h-1-floor(h2(i,k,2)*4),p=[R.violet,R.blue,R.crimson,R.teal,R.amber][floor(h2(i,k,3)*5)];box(x+i,y-t,n,t,p[2]);box(x+i,y-t,1,t,p[4]);if(n>2){box(x+i,y-t+2,n,1,gilt);box(x+i,y-3,n,1,gilt)}i+=n+(h2(i,k,4)>.86?2:0)}return}
    for(let i=0;i<w-4;i+=v===1?6:5){const p=(v===1?[R.ice,R.violet,R.pink]:[R.ice,R.teal,R.orange])[floor(h2(i,k,3)*3)],t=h-2-floor(h2(i,k,2)*3);
      if(v===1){box(x+i,y-t,5,t,R.slate[1]);box(x+i,y-t,1,t,R.slate[4]);lit(210,()=>{box(x+i+2,y-t+2,1,t-4,p[4]);dot(x+i+1+(i&1)*2,y-t+4,p[5])})}
      else lit(190,()=>{box(x+i,y-t,4,t,p[2]);box(x+i,y-t,1,t,p[5]);box(x+i+1,y-t+2,2,2,p[4])})}
  }


  // ── Materials ──────────────────────────────────────────────────────────
  // Grain, chisel marks and brushed metal, laid in short runs so that every
  // surface keeps clean pixel clusters. lift makes a face lighter or darker.
  const timbers=new Set([R.wood,R.walnut,R.oak,R.bark,R.birch]),metals=new Set([R.iron,R.gold,R.copper,R.hull,R.panel]);
  function skin(x,y,w,h,p,s=0,up=false,lift=0){
    x=round(x);y=round(y);w=round(w);h=round(h);const n=up?h:w,m=up?w:h,wood=timbers.has(p),metal=metals.has(p);
    const run=(a,b,l,t)=>{const c=p[clamp(t+lift,1,5)];up?box(x+b,y+a,1,l,c):box(x+a,y+b,l,1,c)};
    for(let b=0;b<m;b++){
      const edge=b===0?4:b===m-1&&m>2?2:3;
      if(metal){run(0,b,n,b===0?5:b===1&&m>4?4:b===m-1&&m>2?1:b>m*.62?2:3);continue}
      for(let a=0,k=0;a<n;k++){
        const l=min(n-a,wood?4+floor(h2(k,b,s+3)*15):2+floor(h2(k,b,s+3)*7)),q=h2(k,b,s+x);
        run(a,b,l,edge+(q>.86?1:q<(wood?.2:.16)?-1:0));a+=l;
      }
    }
    if(metal&&m>4)for(let k=9+floor(h2(s,x,5)*9);k<n-6;k+=26)for(let b=1;b<m-1;b++)run(k-(b>>1)+3,b,3,b<m*.6?4:3);
    if(m>2){run(0,0,1,4);for(let b=0;b<m;b++)run(n-1,b,1,b?1:2)}
    if(wood&&n>28&&m>3&&h2(s,x,1)>.35){const a=7+floor(h2(s,x,2)*(n-16)),b=1+floor(h2(s,x,4)*(m-3));run(a,b,5,2);run(a+1,b+1,3,1);if(m>5)run(a,b+2,5,2)}
  }
  function slab(x,y,w,h,d,p){ // box with a lit top of depth d and a front of height h
    x=round(x);y=round(y);w=round(w);h=round(h);cut(x-1,y-h-d-1,w+2,h+d+2,p[0]);
    const n=max(1,round(d/5));for(let k=0;k<n;k++){const a=round(k*d/n),b=round((k+1)*d/n);skin(x,y-h-d+a,w,b-a,p,k*7+w,false,1)}
    box(x,y-h-d,w,1,p[5]);if(h>0){skin(x,y-h,w,h,p,w+h,false,h>6?-1:0);box(x,y-h,w,1,p[3]);if(h>2)box(x,y-h+1,w,1,p[1]);box(x+w-1,y-h,1,h,p[1]);box(x,y-1,w,1,p[1])}
  }
  // Upright cylinder with a highlight, a core shadow and reflected light.
  function pipe(x,y,w,h,p){w=round(w);for(let i=0;i<w;i++)box(x+i,y,1,h,p[+'0354332110'[floor(i*10/w)]])}
  function turned(x,y,h,p,b=3){ // lathe work: foot, belly, neck, cap. y is the foot
    pipe(x-b,y-h,2*b+1,h,p);for(const [j,k] of [[1,2],[h*.28,1],[h*.62,1],[h-1,2]]){box(x-b-k,y-j-1,2*(b+k)+1,2,p[0]);box(x-b-k+1,y-j-1,2*(b+k)-1,1,p[4])}
  }
  function rivet(x,y,p){dot(x+1,y+1,p[0]);dot(x,y,p[5])}
  // One dressed stone: lit arris, dark bed joint, a few tool marks and moss.
  function ashlar(x,y,w,h,p,s=0){
    x=round(x);y=round(y);cut(x,y,w,h,p[0]);const o=h2(x,y,s)>.72?1:h2(x,y,s)<.2?-1:0;cut(x,y,w-1,h-1,p[clamp(3+o,2,4)]);
    box(x+1,y,w-3,1,p[clamp(5+o,4,5)]);box(x,y+1,1,h-3,p[4]);box(x+1,y+h-2,w-3,1,p[clamp(2+o,1,2)]);box(x+w-2,y+1,1,h-3,p[2]);
    for(let i=0;i<w*h/34;i++)box(x+2+h2(i,x,y)*(w-6),y+2+h2(i,y,x)*(h-5),1+(i&1),1,p[i%3?2+o:4]);
  }
  // Round masonry: courses of stones that narrow towards both edges.
  function turret(x,y,b,h,p,s=0){
    const c=6;for(let i=-b;i<=b;i++){const u=i/(b+.5),q=Math.asin(u)/PI*max(5,b*.62),l=-u*1.5+sqrt(1-u*u)*.9;
      for(let j=0;j<h;j++){const k=floor(j/c),f=q+(k&1)*.5+40,e=f-floor(f),r=j%c;let t=round(2.6+l+(h2(floor(f),k,s)-.5)*1.1);if(r===0||e<.12)t=0;else if(r===c-1)t++;else if(r===1)t--;dot(x+i,y-1-j,p[abs(i)===b?0:clamp(t+(t===0?1:0),1,5)])}}
  }
  // ── Water ──────────────────────────────────────────────────────────────
  function pond(x,y,a,b,e=110){ // shaded under the far rim, light bed near you, caustic lines
    x=round(x);y=round(y);const w=T.water;lit(e,()=>{for(let j=-round(b);j<=b;j++){const n=floor(sqrt(max(0,1-(j/(b+.4))**2))*a);
      for(let i=-n;i<=n;i++){const u=i/(a+.4),v=j/(b+.4),d=u*u+v*v,k=noise(x+i,(y+j)*2.3,10,23)*.62+noise(x+i+40,(y+j)*2.3,5,29)*.38,c=abs(k-.5);
        let t=d>.84?v<-.1?1:4:d>.5?3:2;if(c<.028)t+=2;else if(c<.066)t++;else if(d<.5&&k<.34)t=1;dot(x+i,y+j,w[clamp(t,1,5)])}}});
  }
  function kerb(x,y,a,b,p,n,r=5){ // loose stones around water, far side first
    const all=[...Array(n)].map((_,i)=>{const q=i*2*PI/n+h2(i,round(x),3)*.2;return [x+cos(q)*a,y+sin(q)*b,r*(.72+h2(i,round(x),4)*.62),i]}).sort((u,v)=>u[1]-v[1]);
    for(const [u,v,k,i] of all){oval(u+1,v+k*.62,k+1,k*.4+1,'#0d0a2260');ball(u,v,k,k*.76,p,h2(i,7,6)*.7-.2);box(u-k*.5,v-k*.45,2,1,p[5]);if(h2(i,round(x),7)>.6)clump(u-1,v-k*.4,max(2,round(k*.5)),2.7,T.leaf[T.id?1:4])}
  }
  function sheet(x,y,n,h){ // falling water in separate strands, white at the lip and the foot
    const w=T.water;x=round(x);y=round(y);n=round(n);h=round(h);lit(150,()=>{
      for(let i=-n;i<=n;i++){const e=abs(i)/n,s=h2(i>>1,y,3);
        for(let j=e>.8?2:0,k=0;j<h;k++){const l=min(h-j,3+floor(h2(i,k,y+5)*10)),q=h2(i,k,y+9);let t=s>.68?4:s>.3?3:2;if(q>.72)t++;if(q<.2)t--;if(j<5)t=max(4,t);if(e>.86)t=min(3,t);box(x+i,y+j,1,l,w[clamp(t,1,5)]);j+=l}}
      for(let i=-n-1;i<=n+1;i+=2)oval(x+i,y+(i&2?1:0),1,1,w[5]);
      for(let i=0;i<n*2+9;i++){const u=(h2(i,y,12)-.5)*(2*n+13),v=h2(i,y,13)*5;oval(x+u,y+h-1+v,1+floor(h2(i,y,14)*3),1,w[h2(i,y,15)>.4?5:4])}});
  }
  function cascade(x,y,n,h){sheet(x,y,n,h);anchors.falls.push([round(x-n),round(y),2*n+1,round(h)])}
  function basin(x,y,a,b){
    const p=T.stone;oval(x+3,y+6,a+10,b+5,'#0d0a2250');oval(x,y+4,a+7,b+4,p[0]);oval(x,y+2,a+6,b+4,p[2]);oval(x,y,a+3,b+2,p[0]);pond(x,y,a,b);
    kerb(x,y+1,a+4,b+3,p,round(a*.44),5);anchors.water.push([round(x-a),round(y-b),round(2*a),round(2*b)]);
  }
  // Solid things in or above the river are remembered, so that swimmers can pass below.
  const bandTop=940,bandLow=1110;
  function over(fn){const old=raft;raft=wade;fn();raft=old}
  function rafts(){
    const out=[];let open=[];
    for(let j=0;j<=bandLow-bandTop;j++){
      const next=[];if(j<bandLow-bandTop)for(let i=j*W,e=i+W;i<e;i++)if(wade[i]){const a=i;while(i<e&&wade[i])i++;next.push([a-j*W,i-a])}
      const keep=[];for(const [a,n] of next){const o=open.find(r=>r[0]===a&&r[2]===n);if(o)o[3]++,keep.push(o);else{const r=[a,bandTop+j,n,1];out.push(r);keep.push(r)}}
      open=keep;
    }
    return out;
  }
  // Rope with a twist, sagging between two points.
  function rope(x,y,X,Y,sag=4,p=R.oak){const n=max(2,round(hypot(X-x,Y-y)));for(let i=0;i<=n;i++){const q=i/n,u=x+(X-x)*q,v=y+(Y-y)*q+sag*4*q*(1-q);box(u,v,1,2,p[i%3?3:4]);dot(u,v+2,p[0])}}
  function pile(x,y,h,p,b=3){ // post standing in water, y is the waterline
    const w=T.water;oval(x+1,y+1,b+4,2,w[1]);over(()=>{pipe(x-b,y-h,2*b+1,h+1,p);box(x-b,y-3,2*b+1,3,p[1]);oval(x,y-h,b,1,p[5]);dot(x+1,y-h,p[2]);for(const j of [h*.45,h*.45+3])box(x-b,y-j,2*b+1,1,R.oak[4])});
    for(const [a,n] of [[-b-3,3],[b+1,4],[-1,3]])box(x+a,y+1+(a===-1?1:0),n,1,w[5]);
  }
  // ── Books ──────────────────────────────────────────────────────────────
  const shelfInks=[[R.crimson,R.teal,R.orange,R.violet,R.blue,R.green,R.amber,R.walnut],[R.violet,R.blue,R.pink,R.teal,R.slate,R.ice],[R.blue,R.teal,R.orange,R.slate,R.crimson,R.ice]];
  function spine(x,b,n,t,p,k){ // one upright volume; b is the shelf it stands on
    const y=b-t;box(x,y,n,t,p[3]);box(x+n-1,y,1,t,p[1]);if(n>3){box(x,y,1,t,p[2]);box(x+1,y,1,t,p[4])}else box(x,y,1,t,p[n>2?4:3]);
    box(x,y,n,1,p[4]);box(x,b-1,n,1,p[1]);const m=n>3?n-1:n;
    if(k===0){box(x,y+2,m,1,gilt);box(x,b-3,m,1,gilt)}
    if(k===1&&n>2){box(x,y+2,m,3,R.cream[4]);box(x,y+4,m,1,R.cream[2]);box(x,b-3,m,1,p[5])}
    if(k===2)for(let j=3;j<t-1;j+=3){box(x,y+j,m,1,p[5]);if(n>2)box(x,y+j+1,n,1,p[1])}
    if(k===3){box(x,b-4,m,2,p[5]);if(n>2)dot(x+(n>>1),y+3,gilt)}
  }
  function keepsake(x,b,k,v,h){ // small things between the books, about seven pixels wide
    if(k===0){box(x-2,b-2,5,2,R.gold[2]);box(x-2,b-2,5,1,R.gold[4]);lit(230,()=>{box(x-1,b-6,2,4,paper);box(x-1,b-9,2,3,'#ffb347');dot(x-1,b-8,'#fff3bd')})}
    if(k===1){const p=[R.teal,R.ice,R.violet][v];ball(x,b-5,3,3,p,.4);box(x-2,b-2,5,2,R.gold[2]);box(x-1,b-2,3,1,R.gold[4])}
    if(k===2){box(x-2,b-4,5,4,R.copper[2]);box(x-2,b-4,5,1,R.copper[4]);clump(x,b-6,3,3,T.leaf[T.id?1:3]);box(x+2,b-5,1,5,T.leaf[T.id?1:3][3])}
    if(k===3)for(const [a,c] of [[-3,0],[1,0],[-1,3]]){box(x+a,b-4-c,4,4,R.cream[1]);box(x+a,b-4-c,3,3,R.cream[4]);dot(x+a+1,b-3-c,R.crimson[2])}
    if(k===4){box(x-3,b-1,7,1,R.gold[3]);box(x-3,b-8,7,1,R.gold[4]);for(let j=0;j<6;j++){const w=abs(j-3)>1?2:1;box(x-w,b-7+j,2*w+1,1,j>3?R.amber[4]:R.ice[4])}}
    if(k===5){const p=[R.amber,R.pink,R.ice][v];lit(v?170:0,()=>gem(x,b,min(8,h-1),p))}
  }
  function tomes(x,b,w,h,v,s){ // a full shelf: sets, leaning volumes, piles, keepsakes
    const set=shelfInks[v],end=x+w;for(let i=x,k=0;i<end-1;k++){
      const q=h2(k,s,11),left=end-i,p=set[floor(h2(k,s,15)*set.length)];
      if(q<.08&&left>13&&h>8){const n=9+floor(h2(k,s,12)*3);for(let j=0;j<min(3,(h-2)/3|0);j++){const c=set[floor(h2(k,j,s+13)*set.length)],a=i+(j&1),z=b-3*j;box(a,z-3,n,3,c[3]);box(a,z-3,n,1,c[4]);box(a,z-1,n,1,c[1]);box(a+n-2,z-3,2,2,paper);box(a+2,z-3,1,3,gilt)}i+=n+2}
      else if(q<.15&&left>9){keepsake(i+4,b,floor(h2(k,s,14)*6),v,h);i+=9}
      else if(q<.23&&left>10){const t=h-1-floor(h2(k,s,18)*2);for(let j=0;j<t;j++){const a=i+floor(j*.42);box(a,b-1-j,1,1,p[4]);box(a+1,b-1-j,1,1,j%5===3?gilt:p[3]);box(a+2,b-1-j,1,1,p[1])}i+=4+floor(t*.42)}
      else{const m=1+floor(h2(k,s,16)*4),n=2+floor(h2(k,s,17)*3.4),t=h-floor(h2(k,s,18)*min(4,h*.36)),c=floor(h2(k,s,19)*4);let j=0;for(;j<m&&i+n<=end;j++){spine(i,b,n,t-(c===3?j&1:0),p,c);i+=n}if(!j)break;if(h2(k,s,20)>.82)i+=1}
    }
    box(x,b-h-2,w,2,'#0a061290');box(x,b-h,w,1,'#0a061250');
  }
  // Joinery: fluted posts, moulded cornice and plinth around a dark back. y is the foot.
  function casing(l,y,w,h,p,q,s=0){
    box(l-2,y-h,w+4,h+1,p[0]);box(l+4,y-h+5,w-8,h-8,'#160d1d');
    for(const u of [l,l+w-5]){skin(u,y-h+4,5,h-4,p,s+u,true);box(u+2,y-h+10,1,h-19,p[1]);box(u-1,y-h+7,7,2,q[2]);box(u-1,y-h+7,7,1,q[4]);box(u-1,y-7,7,2,q[2]);box(u-1,y-7,7,1,q[4])}
    skin(l-1,y-5,w+2,5,p,s+3,false,-1);box(l-1,y-5,w+2,1,p[4]);box(l-1,y-1,w+2,1,p[0]);
    box(l-5,y-h-4,w+10,9,p[0]);skin(l-4,y-h-3,w+8,4,p,s+5,false,1);box(l-4,y-h-3,w+8,1,p[5]);box(l-2,y-h+1,w+4,1,p[2]);for(let i=l;i<l+w-1;i+=4)box(i,y-h+2,2,2,p[4]);box(l-1,y-h+4,w+2,1,q[3]);
  }
  function plank(x,y,w,p,s=0,e=0){skin(x,y,w,2,p,s,false,1);box(x,y+2,w,1,p[0]);if(e)lit(230,()=>box(x+1,y+2,w-2,1,R.ice[4]))} // one shelf, lit from below in the lab
  function ladder(x,y,h,p,lean=0){ // y is the foot
    for(let j=0;j<h;j++){const a=round(lean*j/h);box(x+a-1,y-j,1,1,p[0]);box(x+a,y-j,2,1,p[j%9<2?5:4]);box(x+a+9,y-j,2,1,p[2]);box(x+a+11,y-j,1,1,p[0])}
    for(let j=5;j<h-2;j+=6){const a=round(lean*j/h);box(x+a+2,y-j-1,7,2,p[4]);box(x+a+2,y-j-1,7,1,p[5]);box(x+a+2,y-j+1,7,1,p[0])}
  }
  function sconce(x,y,v,r=46){ // wall light on a bracket
    const p=[R.gold,R.copper,R.hull][v],c=[R.amber,R.pink,R.ice][v];box(x-1,y,3,6,p[1]);box(x-1,y,1,6,p[4]);box(x-3,y-1,7,2,p[3]);box(x-3,y-1,7,1,p[5]);lit(245,()=>{ball(x,y-4,3,3,c,1.4);dot(x-1,y-5,paper)});lamp(x,y-3,r,.5,v===2?[.5,.85,1]:v?[1,.6,.8]:amberGlow);
  }
  function openbook(x,y,k=0){ // lies flat, 25 wide
    box(x-13,y-1,27,3,R.crimson[1]);box(x-12,y-11,24,12,R.cream[1]);for(const s of [0,1]){const l=x-11+s*12;for(let j=0;j<11;j++)box(l,y-11+j-(j===0?0:0),11,1,R.cream[s?5:4]);box(s?l:l+9,y-11,2,11,R.cream[3]);for(let i=0;i<4;i++)box(l+2,y-9+i*2,i===3?4:6+(i+s&1),1,R.cream[2])}
    if(k){box(x+2,y-9,7,4,[R.crimson,R.teal,R.violet][k-1][3]);dot(x+5,y-8,gilt)}box(x-1,y-11,1,12,R.cream[1]);box(x+7,y-11,2,15,R.crimson[3]);
  }
  function banker(x,y,v){ // reading lamp
    const p=[R.gold,R.copper,R.hull][v],c=[R.green,R.pink,R.ice][v];box(x-4,y-2,9,3,p[0]);box(x-3,y-2,7,1,p[4]);box(x-3,y-1,7,1,p[2]);box(x,y-11,1,9,p[4]);box(x+1,y-11,1,9,p[1]);
    lit(210,()=>{for(let j=0;j<6;j++){const b=[4,6,7,8,8,8][j];box(x-b,y-17+j,2*b+1,1,c[j?j<3?4:3:5])}box(x-5,y-16,4,1,paper)});box(x-8,y-11,17,1,c[0]);lit(255,()=>box(x-6,y-10,13,1,'#fff0b0'));lamp(x,y-7,62,.62,v===2?[.6,.9,1]:v?[1,.62,.8]:amberGlow);
  }
  Object.assign(P,{
    // Two storeys of books with a gallery, a stair and the star window. y is the foot of the wall.
    stacks(x,y,v){
      const p=[R.walnut,R.basalt,R.hull][v],q=[R.gold,R.violet,R.ice][v],l=x-172,w=344,F=y-49,cx=x-28;
      box(l-9,y-107,w+18,18,p[0]);
      // Roof edge behind the cornice.
      if(v===0)for(let k=0;k<2;k++)for(let i=-8+(k&1)*4;i<w+6;i+=9){const t=h2(i,k,x)>.8?4:h2(i,k,x)<.2?2:3,c=T.top;cut(l+i,y-106+k*7,8,9,c[1]);cut(l+i,y-106+k*7,8,8,c[t]);box(l+i+1,y-106+k*7,5,1,c[t+1]);box(l+i+2,y-102+k*7,1,3,c[t-1])}
      if(v===1){masonry(l-8,y-106,w+16,15,R.basalt,5);for(let i=0;i<w;i+=23){const n=7+floor(h2(i,2,3)*11);lit(130,()=>shard(l+i+8,y-102,-PI/2+(h2(i,3,3)-.5)*.7,n,6,[R.violet,R.ice,R.pink][i%3]))}}
      if(v===2)for(let i=-8;i<w+4;i+=20){skin(l+i,y-106,19,14,R.panel,i);box(l+i+2,y-104,15,9,R.blue[1]);for(let a=0;a<3;a++)box(l+i+3+a*5,y-103,4,7,R.blue[2+(a&1)]);line(l+i+4,y-98,l+i+9,y-103,R.blue[4])}
      // Both storeys share one bay: posts, dark back, three shelves.
      const bay=(a,n,t,b,rows,kind,s)=>{
        box(a,t,n,b-t,'#140b1b');const step=(b-t)/rows;
        if(kind===1){for(let k=0;k<rows*2;k++)for(let i=0;i<n-3;i+=8){const u=a+1+i,z=round(t+k*step/2);box(u,z,7,step/2-1,p[1]);if(v===2)lit(170,()=>box(u+1,z+1,5,3,R.ice[2+(h2(i,k,s)*3|0)]));else{oval(u+3,z+2,2,2,R.cream[1]);oval(u+3,z+2,2,1,R.cream[4]);dot(u+3,z+2,R.cream[1])}}}
        else if(kind===2)for(let k=0;k<rows*2;k++)for(let i=0;i<n-5;i+=10){const u=a+1+i,z=round(t+k*step/2);box(u,z,9,step/2-1,p[4]);box(u+1,z+1,8,step/2-2,p[3]);box(u+1,z+step/2-2,8,1,p[1]);box(u+3,z+2,4,2,R.cream[4]);dot(u+4,z+4,q[5])}
        else if(kind===3){ // niche with a floating treasure
          for(let j=0;j<b-t;j++){const e=j<9?9-sqrt(max(0,81-(9-j)**2)):0;box(a,t+j,e,1,p[2]);box(a+n-e,t+j,e,1,p[2])}
          const c=[R.amber,R.pink,R.ice][v];lit(120,()=>oval(a+n/2,t+(b-t)*.48,n*.34,(b-t)*.34,c[1]));lit(235,()=>{ball(a+n/2,t+(b-t)*.44,6,6,c,.9);hoop(a+n/2,t+(b-t)*.44,11,3,q[4]);dot(a+n/2-2,t+(b-t)*.44-3,paper)});slab(a+n/2-8,b,16,4,3,p);lamp(a+n/2,t+(b-t)*.44,52,.6,[amberGlow,[1,.5,.8],[.5,.9,1]][v]);
        }else for(let k=0;k<rows;k++){const z=round(b-2-k*step);tomes(a,z,n,round(step)-3,v,s*9+k);plank(a,z,n,p,s+k,v===2)}
      };
      const bays=[-172,-125,-78,31,78,125].map(a=>x+a),low=[0,2,0,0,1,0],high=[0,1,3,3,0,0];
      bays.forEach((a,i)=>{bay(a+7,38,y-85,F,3,high[i],i+20);bay(a+7,38,y-44,y-4,3,low[i],i+2)});
      box(l,y-85,w,37,'#120a2430');
      // Posts run through both storeys.
      for(const a of [...bays,x-31,x+172-7]){skin(a,y-86,7,83,p,a,true);box(a+3,y-80,1,28,p[1]);box(a+3,y-40,1,32,p[1]);box(a-1,y-86,9,3,q[1]);box(a-1,y-86,9,1,q[4]);box(a-1,y-8,9,8,p[0]);skin(a,y-7,7,6,p,a,false,1)}
      skin(l,y-4,w,4,p,9,false,-1);box(l,y-4,w,1,p[4]);
      // Cornice with teeth and a bright bead.
      box(l-6,y-93,w+12,9,p[0]);skin(l-5,y-92,w+10,4,p,4,false,1);box(l-5,y-92,w+10,1,p[5]);for(let i=0;i<w;i+=5)box(l+i,y-87,3,2,p[4]);box(l-4,y-88,w+8,1,q[3]);
      // Gallery floor, its shadow on the books below, corbels and balustrade.
      for(let j=0;j<8;j++)box(l,y-44+j,w,1,'#0a0612'+['b0','98','80','68','50','38','24','12'][j]);
      box(l-3,F-1,w+6,7,p[0]);skin(l-2,F,w+4,3,p,2,false,1);box(l-2,F+3,w+4,2,p[2]);box(l-2,F+3,w+4,1,q[3]);
      for(const a of [...bays,x+165])for(let j=0;j<6;j++)box(a-1+j*.5,F+6+j,9-j,1,p[j<2?4:j<4?3:2]);
      if(v===2){box(l,F-11,w,11,'#a9f3ff30');for(let i=0;i<w;i+=24){line(l+i+4,F-3,l+i+10,F-10,'#f4ffff70')}}
      else for(let i=2;i<w;i+=5){box(l+i,F-10,3,10,p[0]);box(l+i,F-10,2,10,p[3]);box(l+i,F-10,1,10,p[5]);box(l+i,F-5,2,1,q[3])}
      box(l-2,F-13,w+4,4,p[0]);skin(l-2,F-12,w+4,2,v===2?R.hull:p,8,false,1);box(l-2,F-12,w+4,1,q[4]);
      // Star tower and stair in the middle.
      for(const s of [-1,1]){pipe(x+s*36-5,y-116,11,68,p);for(const j of [113,86,60]){box(x+s*36-7,y-j,15,3,q[1]);box(x+s*36-7,y-j,15,1,q[4])}box(x+s*36-7,y-119,15,4,p[4]);box(x+s*36-7,y-119,15,1,p[5]);lit(v?170:0,()=>{ball(x+s*36,y-123,4,4,q,.6)})}
      oval(x,y-94,37,37,p[0]);oval(x,y-94,35,35,p[2]);for(let i=0;i<32;i++){const a=i*PI/16;line(x+cos(a)*31,y-94+sin(a)*31,x+cos(a)*35,y-94+sin(a)*35,p[i%2?4:3])}hoop(x,y-94,35,35,p[4]);oval(x,y-94,31,31,q[1]);hoop(x,y-94,31,31,q[4]);
      lit(225,()=>{
        for(let j=-28;j<=28;j++){const n=floor(sqrt(max(0,28.4**2-j*j)));for(let i=-n;i<=n;i++){const k=noise(i+60,j+60,13,17)*.7+noise(i+60,j+60,5,18)*.3,c=[T.gothic?['#07080c','#0d1016','#161b24','#29313d']:['#120f35','#1d1852','#2d2470','#463496'],['#1a0d40','#2f1560','#4c2280','#7a3aa5'],['#062038','#0b3557','#115378','#1f7d9c']][v];dot(x+i,y-94+j,c[k>.68?3:k>.55?2:k>.4?1:0])}}
        for(let i=0;i<46;i++){const a=h2(i,1,9)*6.28,r=sqrt(h2(i,2,9))*27;dot(x+cos(a)*r,y-94+sin(a)*r,i%4?R.ice[4]:paper)}
        for(const [r,k] of [[24,.36],[16,.42]])hoop(x,y-94,r,r*k,q[4]);ball(x,y-94,7,7,v===2?R.orange:v?R.pink:R.amber,1.1);ball(x+19,y-89,3,3,R.teal,1);ball(x-14,y-99,3,3,R.pink,1);shine(x-9,y-111,paper,2);shine(x+13,y-112,paper,1);shine(x+4,y-75,paper,1)});
      for(const [a,b,X,Y] of [[0,-28,0,28],[-28,0,28,0]])for(let i=0;i<=14;i++){const e=i/14;if(e<.32||e>.68)box(x+a+(X-a)*e,y-94+b+(Y-b)*e,a?4:1,a?1:4,p[3])}
      for(let i=0;i<12;i++){const a=i*PI/6;rivet(x+cos(a)*33,y-94+sin(a)*33,q)}
      slab(x-10,y-128,20,5,4,p);lit(230,()=>{gem(x,y-136,15,T.gothic?R.blood:v===2?R.ice:R.violet);box(x-1,y-147,1,6,paper)});lamp(x,y-144,44,.5,[T.gothic?[.9,.4,.36]:[.8,.55,1],[.8,.5,1],[.5,.9,1]][v]);
      // Stair with a runner, from the floor to the gallery.
      box(cx-1,F,58,49,p[0]);for(let k=0;k<9;k++){const z=F+3+k*5,n=40+k,c=[R.crimson,R.violet,R.blue][v];box(x-n/2-1,z,n+2,5,p[0]);skin(x-n/2,z,n,3,p,k,false,1);box(x-n/2,z+3,n,2,p[1]);box(x-9,z,19,3,c[k&1?3:4]);box(x-9,z+3,19,2,c[1]);box(x-9,z,1,5,gilt);box(x+9,z,1,5,gilt);if(v===2)lit(230,()=>box(x-n/2,z+3,n,1,R.ice[3]))}
      for(const s of [-1,1]){for(let j=0;j<44;j++){const a=x+s*(23+j*.1);box(a-2,F-9+j,5,1,p[0]);box(a-1,F-9+j,3,1,p[4]);box(a-1,F-9+j,1,1,p[5]);if(j%5===1)box(a-1,F-9+j,2,8,p[3])}turned(x+s*28,y+3,19,p,3);sconce(x+s*28,y-17,v,56);turned(x+s*23,F,15,p,2)}
      // Ladders, sconces and living things.
      ladder(bays[0]+16,y-1,46,v===2?R.panel:R.oak,9);ladder(bays[5]+15,y-1,46,v===2?R.panel:R.oak,-7);
      for(const a of [bays[1],bays[2],bays[4],bays[5]])sconce(a+3,y-32,v,44);for(const a of [bays[0],bays[1],bays[5],x+165])sconce(a+3,y-74,v,40);
      if(v===0)for(const [a,n] of [[-168,30],[-60,26],[58,34],[150,22]])ivy(x+a,F+3,n,T.leaf[a<0?1:0]);
      if(v===1)for(const [a,n] of [[-122,15],[-58,20],[60,18],[128,15],[166,20]])lit(130,()=>{shard(x+a,F+4,PI/2+.2,n*.6,6,R.ice);shard(x+a-5,F+4,PI/2-.3,n*.4,5,R.pink)});
      if(v===2)for(const a of [-148,-54,58,150]){skin(x+a-9,F+3,18,4,R.panel,a);for(let i=0;i<4;i++){clump(x+a-7+i*5,F+3,4,3,i&1?R.teal:R.green);for(let j=0;j<8+h2(i,a,2)*12;j+=2)box(x+a-7+i*5+(j&2?1:0),F+6+j,2,2,(i&1?R.teal:R.green)[3])}}
      if(v===0){ball(x-100,F-19,6,6,R.teal,.3);hoop(x-100,F-19,8,7,R.gold[3]);box(x-103,F-13,7,2,R.gold[2])}
      lamp(x,y-94,130,.85,[T.gothic?[.62,.66,.74]:[.75,.6,1],[.8,.45,1],[.4,.8,1]][v]);lamp(x,y+46,140,.4,[[.9,.68,.8],[.75,.45,1],[.45,.8,1]][v]);
      for(const a of [-104,-56,54,101,148])anchors.archive.shelves.push([x+a,y-24]);for(const a of [-104,-60,58,101])anchors.archive.stops.push([x+a,y+16,x+a,y-24]);for(const a of [-148,101,148])anchors.archive.shelves.push([x+a,y-68]);
    },
    // Freestanding case, twice as high as its reader. side 1 shows its left flank, -1 its right.
    tallcase(x,y,v,side=1,w=46,h=98){
      const p=[R.walnut,R.basalt,R.hull][v],q=[R.gold,R.violet,R.ice][v],l=x-(w>>1);cast(l-4,y,w+10,12);
      const f=side>0?l-9:l+w+1;box(f-1,y-h+3,10,h-3,p[0]);skin(f,y-h+4,8,h-8,p,3,true,side>0?0:-1);for(const j of [12,44]){cut(f+1,y-h+j,6,28,p[1]);box(f+2,y-h+j+1,4,26,p[2])}
      casing(l,y,w,h,p,q,x);const rows=6,step=(h-13)/rows;for(let k=0;k<rows;k++){const b=round(y-7-k*step);if(k===3){for(let i=0;i<w-12;i+=9){box(l+6+i,b-11,8,11,p[1]);for(const j of [0,5]){box(l+7+i,b-10+j,6,4,p[3]);box(l+7+i,b-10+j,6,1,p[4]);dot(l+9+i,b-8+j,q[5])}}}else tomes(l+5,b,w-10,round(step)-3,v,x+k*5+y);plank(l+5,b,w-10,p,k,v===2)}
      // Name plate, books on top, and a light on the flank.
      box(x-9,y-h-1,19,6,q[1]);box(x-8,y-h,17,4,q[4]);for(let i=0;i<4;i++)box(x-5+i*3,y-h+1,2,2,q[1]);tomes(l+4,y-h-4,16,7,v,x+77);if(v===0)clump(l+w-8,y-h-6,5,3,R.olive);else lit(150,()=>gem(l+w-8,y-h-4,11,v===1?R.pink:R.ice));
      ladder(side>0?l+w-20:l+6,y+1,h-14,v===2?R.panel:R.oak,side>0?-6:6);sconce(f+4,y-h+42,v,50);anchors.archive.shelves.push([x,y-h+22],[x,y-34]);if(y<740)anchors.archive.stops.push([x-side*4,y+12,x,y-34]);
    },
    // Long reading table with lamps, open books and two chairs. y is the front edge on the floor.
    readdesk(x,y,v,w=92){
      const p=[R.wood,R.basalt,R.hull][v],q=[R.gold,R.copper,R.ice][v],l=x-(w>>1),c=[R.green,R.violet,R.blue][v];cast(l,y,w,10);
      for(const a of [l+6,l+w-7])turned(a,y+1,20,p,3);box(l+8,y-7,w-16,3,p[0]);box(l+8,y-7,w-16,2,p[3]);
      slab(l,y-13,w,6,21,p);box(l+4,y-38,w-8,1,q[3]);box(l+4,y-22,w-8,1,q[2]);box(l+4,y-38,1,17,q[3]);box(l+w-5,y-38,1,17,q[2]);
      for(let j=0;j<15;j++)box(l+5,y-37+j,w-10,1,c[j<2?1:2]);for(let i=0;i<14;i++)box(l+8+h2(i,x,3)*(w-20),y-35+h2(i,x,4)*11,3,1,c[3]);
      for(let i=l+5;i<l+w-14;i+=26){cut(i,y-18,20,5,p[1]);box(i+1,y-17,18,3,p[3]);dot(i+10,y-16,q[5])}
      openbook(x-1,y-22,v+1);banker(x-28,y-27,v);banker(x+28,y-27,v);
      for(let i=0;i<3;i++){const b=shelfInks[v][(i*3+w)%6];box(l+7+(i&1),y-26-i*4,14,4,b[1]);box(l+7+(i&1),y-26-i*4,13,3,b[3]);box(l+7+(i&1),y-26-i*4,13,1,b[4]);box(l+18+(i&1),y-25-i*4,2,2,paper)}
      cut(l+w-24,y-25,14,8,R.cream[1]);box(l+w-23,y-25,12,6,R.cream[4]);for(let i=0;i<3;i++)box(l+w-21,y-24+i*2,7,1,R.cream[2]);line(l+w-10,y-22,l+w-5,y-34,R.cream[5]);dot(l+w-5,y-34,R.ice[4]);box(l+w-12,y-22,4,4,night);
      for(const s of [-1,1]){const a=x+s*21,b=T.cloth[1];shade(a,y+7,10,3);for(const u of [-7,5]){pipe(a+u,y-9,3,17,p)}cut(a-9,y-19,19,14,p[0]);skin(a-8,y-18,17,3,p,a,false,1);cut(a-6,y-15,13,8,b[1]);box(a-5,y-14,11,6,b[3]);box(a-5,y-14,11,1,b[5]);for(const u of [-3,0,3])dot(a+u,y-11,b[1]);box(a-7,y-1,15,2,p[2])}
    },
    skyshelf(x,y,v,up=26){ // floats; y is its shadow on the floor
      const p=[R.walnut,R.basalt,R.hull][v],q=[R.gold,R.violet,R.ice][v],b=y-up;oval(x,y,22,6,'#150c2460');oval(x,y,14,4,'#150c2450');
      casing(x-23,b,47,44,p,q,x);for(let k=0;k<2;k++){const u=b-7-k*16;tomes(x-18,u,37,12,v,k+x);plank(x-18,u,37,p,k,v===2)}
      for(let j=0;j<9;j++){box(x-22+j*2.5,b+j,45-j*5,1,p[j%3===2?1:3]);if(j%3===0)box(x-22+j*2.5,b+j,45-j*5,1,q[3])}
      for(const [a,n] of [[-17,9],[0,15],[17,9]]){for(let j=0;j<n;j+=2)dot(x+a,b+3+j,q[4]);lit(235,()=>gem(x+a,b+n+8,8,v===2?R.ice:T.gothic?R.amber:R.violet))}
      lamp(x,y-6,54,.5,[T.gothic?[1,.8,.5]:[.75,.6,1],[.85,.45,1],[.4,.85,1]][v]);anchors.archive.shelves.push([x,b-22]);glow(x,b+18,30,'crystal',v===2?'#7feaff':T.gothic?'#ffd08a':'#c79bff');
    },
    // Half-height rows make the maze of the reading room: a reader's head shows above them.
    // k picks what stands on top. y is the foot of the front.
    bookrow(x,y,v,w=60,k=0){
      const p=[R.walnut,R.basalt,R.hull][v],q=[R.gold,R.violet,R.ice][v],l=x-(w>>1),t=y-46;cast(l-1,y,w+4,9);
      box(l-2,t-9,w+4,56,p[0]);skin(l-1,t-8,w+2,8,p,x,false,1);box(l-1,t-8,w+2,1,p[5]);box(l-1,t-1,w+2,2,p[2]);box(l-1,t,w+2,1,q[3]);
      box(l+4,t+4,w-8,37,'#160d1d');for(const u of [l,l+w-5]){skin(u,t+2,5,43,p,u,true);box(u+2,t+8,1,28,p[1]);box(u,t+3,5,2,q[3])}
      for(let j=0;j<2;j++){const b=y-6-j*19;tomes(l+5,b,w-10,15,v,x*3+j*7+y);plank(l+5,b,w-10,p,j,v===2)}
      if(w>54){const m=x-2;skin(m,t+2,4,41,p,9,true)}
      skin(l-1,y-4,w+2,4,p,3,false,-1);box(l-1,y-4,w+2,1,p[4]);box(x-8,t+1,17,5,q[1]);box(x-7,t+1,15,3,q[4]);for(let i=0;i<4;i++)box(x-5+i*3,t+2,2,1,q[1]);
      const z=t-3;
      if(k===0){for(let i=0;i<4;i++)spine(l+5+i*4,z,3,11-(i*7)%4,shelfInks[v][i+1],i%4);banker(x+w*.22,z,v)}
      if(k===1){clump(l+11,z-6,7,5,T.leaf[T.id?1:3]);clump(l+17,z-3,5,3.4,T.leaf[T.id?3:4]);cut(l+7,z-3,12,5,q[2]);for(let j=0;j<3;j++){const b=shelfInks[v][j+2];box(x+4+(j&1)*2,z-3-j*4,17,4,b[1]);box(x+4+(j&1)*2,z-3-j*4,16,3,b[3]);box(x+4+(j&1)*2,z-3-j*4,16,1,b[4]);box(x+17+(j&1)*2,z-2-j*4,2,2,paper)}}
      if(k===2){box(x-4,z-1,9,2,q[2]);box(x,z-4,1,4,q[4]);ball(x,z-11,8,8,v===2?R.blue:R.teal,.5);hoop(x,z-11,10,4,q[4]);for(const [a,b] of [[-4,-13],[1,-9],[3,-14]])box(x+a,z+b,3,2,T.id===1?R.violet[4]:R.green[4]);keepsake(l+9,z+1,3,v,9);keepsake(l+w-10,z+1,0,v,9)}
      if(k===3){for(let i=0;i<5;i++){const a=l+8+i*5;box(a,z-6-(i*5)%7,3,8+(i*5)%7,R.cream[i&1?4:3]);box(a,z-6-(i*5)%7,1,8+(i*5)%7,R.cream[5]);dot(a+1,z-6-(i*5)%7,R.cream[1])}box(l+6,z-1,25,3,p[1]);box(l+6,z-1,25,1,q[3]);sconce(l+w-10,z-5,v,50)}
      if(k===4){oval(x+2,z,20,4,T.cloth[1][0]);oval(x+2,z-2,19,4,T.cloth[1][2]);oval(x+1,z-3,16,3,T.cloth[1][4]);anchors.archive.cat=[x+1,z-2]}
      anchors.archive.shelves.push([x,y-24]);anchors.archive.stops.push([x-8,y+13,x-8,y-20]);
    },
    // The same shelf seen from its end: a wall of the maze that runs away from the viewer.
    bookend(x,y,v,n=58,k=0){
      const p=[R.walnut,R.basalt,R.hull][v],q=[R.gold,R.violet,R.ice][v],l=x-9,t=y-44;cast(l,y,20,8);
      box(l-1,t-n,21,n+45,p[0]);skin(l,t-n+1,19,n,p,y,true,1);box(l,t-n+1,19,1,p[5]);box(l,t-n+1,1,n,p[5]);box(l+18,t-n+1,1,n,p[1]);
      for(let j=0;j<n-8;j+=9){const c=shelfInks[v][floor(h2(j,x,41)*shelfInks[v].length)];for(const s of [0,1]){box(l+2+s*12,t-n+5+j,4,7,c[1]);box(l+2+s*12,t-n+5+j,4,6,c[3+s]);box(l+3+s*12,t-n+5+j,1,6,paper)}}
      box(l+6,t-n+2,7,n-3,p[1]);box(l+7,t-n+2,5,n-3,p[2]);
      box(l-1,t,21,45,p[0]);skin(l,t+1,19,43,p,x+3,true);cut(l+3,t+8,13,31,p[1]);cut(l+4,t+9,11,29,p[3]);box(l+4,t+9,11,1,p[5]);box(l+1,t+1,17,2,q[3]);box(l+1,t+1,17,1,q[5]);
      cut(l+4,t+13,11,8,q[1]);box(l+5,t+14,9,6,q[3]);for(let i=0;i<3;i++)box(l+6,t+15+i*2,i===1?4:7,1,R.cream[5]);skin(l-1,y-4,21,4,p,4,false,-1);box(l-1,y-4,21,1,p[4]);
      if(k)sconce(x,t+30,v,54);else gem(x,t+36,9,[R.amber,R.pink,R.ice][v]);
      if(v===2)lit(230,()=>box(l+1,t+42,17,1,R.ice[4]));anchors.archive.shelves.push([x,y-24]);
    },
    // Loose volumes on the floor in two or three uneven piles.
    piles(x,y,v,n=2){
      for(let k=0;k<n;k++){const a=x+k*15-(n-1)*8,m=3+floor(h2(k,x,51)*4),z=y-(k&1)*4;shade(a,z,8,3);for(let j=0;j<m;j++){const c=shelfInks[v][floor(h2(k,j,x+52)*shelfInks[v].length)],e=round((h2(j,k,53)-.5)*4),b=13+floor(h2(j,k,54)*3);box(a-7+e,z-4-j*4,b+1,5,c[0]);box(a-6+e,z-4-j*4,b-1,3,c[3]);box(a-6+e,z-4-j*4,b-1,1,c[4]);box(a+b-9+e,z-3-j*4,2,2,paper)}
        if(k===0&&v!==1)openbook(a,z-m*4,1+v)}
    },
    bookcart(x,y,v){
      const p=[R.oak,R.basalt,R.hull][v],q=[R.gold,R.violet,R.ice][v];shade(x,y,17,5);
      for(const a of [-13,12]){oval(x+a,y-2,4,4,night);oval(x+a,y-2,3,3,p[2]);hoop(x+a,y-2,3,3,q[3]);dot(x+a,y-2,q[5])}
      cut(x-18,y-36,37,32,p[0]);for(const j of [20,5]){box(x-14,y-j-13,29,13,'#160d1d');tomes(x-14,y-j,29,11,v,x+j);plank(x-15,y-j,31,p,j,v===2)}
      for(const a of [-17,14])skin(x+a,y-35,4,30,p,a,true);skin(x-18,y-38,37,4,p,2,false,1);box(x-18,y-38,37,1,p[5]);box(x-18,y-34,37,1,p[0]);line(x+18,y-34,x+25,y-39,q[2],3);line(x+18,y-35,x+25,y-40,q[4]);
      openbook(x-2,y-38,v+1);
    }
  });
  // ── River structures ───────────────────────────────────────────────────
  Object.assign(P,{
    dock(x,y,v){ // a stem from the bank and a wider head over the water; y is the landward edge
      const p=[R.bark,R.basalt,R.hull][T.id],w=T.water,top=y,len=46;
      for(let j=0;j<len;j++)if(y+j>972)box(x-15,y+j+4,j>24?64:42,1,'#0a0d2a4c');
      for(const [a,b] of [[-31,34],[-31,49],[31,34],[31,49],[-18,14],[18,14]])pile(x+a,y+b,14,p,3);
      over(()=>{
        for(let j=0;j<27;j+=5){const e=floor(h2(j,x,3)*3);box(x-18-e,top+j,37+e*2,5,p[0]);skin(x-17-e,top+j,35+e*2,4,p,j+x,false,h2(j,x,5)>.6?1:0);for(const a of [-12,11])rivet(x+a,top+j+2,p)}
        box(x-34,top+26,69,24,p[0]);for(let i=0;i<67;i+=6){const e=floor(h2(i,x,4)*3);skin(x-33+i,top+27-(e>>1),5,20+e,p,i+x,true,h2(i,x,6)>.62?1:0);rivet(x-31+i,top+29,p);rivet(x-31+i,top+44,p)}
        skin(x-34,top+47,69,3,p,7,false,-1);box(x-34,top+50,69,1,p[0]);
        for(const s of [-1,1]){pipe(x+s*31-3,top+12,7,20,p);box(x+s*31-4,top+11,9,3,p[4]);box(x+s*31-4,top+11,9,1,p[5]);for(const j of [20,23])box(x+s*31-3,top+j,7,1,R.oak[4])}
        // Coiled rope, cleat, crate and a fish basket.
        for(const k of [6,4,2])hoop(x-19,top+37,k,k*.5,R.oak[k===4?4:3]);oval(x-19,top+37,1,1,p[0]);box(x-2,top+44,9,2,R.iron[1]);box(x-1,top+43,7,1,R.iron[4]);
        if(v===0){slab(x+9,top+41,13,8,5,R.oak);box(x+11,top+36,9,1,R.oak[1]);line(x+26,top+33,x+44,top+2,R.oak[3],2);line(x+44,top+2,x+52,top+22,'#e9f3e4a0')}
        else{for(let j=0;j<8;j++)row(x+15,top+41-j,6+j*.25,R.oak);box(x+8,top+32,15,2,R.oak[5]);for(const [a,b,c] of [[12,31,R.teal],[17,30,R.orange]]){oval(x+a,top+b,4,1,c[3]);box(x+a-2,top+b-1,4,1,c[5]);dot(x+a-3,top+b,night)}}
      });
      hang('lantern',x-31,top-7,11,T.id===2?0:1);line(x-31,top+12,x-31,top-8,p[2],2);
    },
    deck(x,y,v){ // the riverside tea place
      const p=[R.oak,R.bark,R.hull][v],c=[R.crimson,R.pink,R.orange][v];
      for(let j=0;j<12;j++)box(x-48,y+3+j,106,1,'#0a0d2a'+['60','5a','54','4c','44','3c','32','28','20','18','10','08'][j]);
      for(const a of [-46,-16,15,46])pile(x+a,y+15,16,p,3);
      over(()=>{
        box(x-53,y-37,107,41,p[0]);for(let j=0;j<36;j+=6){let a=0;for(let k=0;a<105;k++){const n=min(105-a,26+floor(h2(j,k,x)*34));skin(x-52+a,y-36+j,n-1,5,p,j*3+k,false,h2(j,k,9)>.6?1:0);rivet(x-50+a,y-34+j,p);a+=n}}
        skin(x-53,y,107,4,p,3,false,-1);box(x-53,y,107,1,p[4]);
        // Low rail with rope at the back, open to the water.
        for(const a of [-51,-26,25,51]){pipe(x+a-2,y-49,5,15,p);box(x+a-3,y-50,7,2,p[5])}rope(x-49,y-46,x-28,y-46,3);rope(x+28,y-46,x+49,y-46,3);
        // Woven mat, cushions and the table with a tea set.
        cut(x-37,y-27,75,24,c[1]);cut(x-36,y-26,73,22,c[2]);cut(x-33,y-24,67,18,R.cream[3]);cut(x-32,y-23,65,16,c[2]);for(let i=-28;i<30;i+=8)for(const b of [-21,-9]){diamond(x+i,y+b,2,1,R.cream[4])}for(let j=-25;j<-4;j+=2){box(x-39,y+j,2,1,R.cream[3]);box(x+38,y+j,2,1,R.cream[3])}
        for(const a of [-23,24]){oval(x+a+1,y-10,11,5,'#150c2460');oval(x+a,y-12,11,5,c[0]);oval(x+a,y-14,10,5,c[3]);oval(x+a-1,y-15,8,3,c[4]);dot(x+a,y-15,c[1]);for(let i=0;i<6;i++)line(x+a,y-15,x+a+cos(i*1.05)*8,y-15+sin(i*1.05)*3,c[3]);box(x+a-6,y-17,5,1,c[5])}
        oval(x+1,y-9,14,5,'#150c2460');for(const a of [-8,7])pipe(x+a,y-15,3,7,R.walnut);oval(x,y-16,14,6,R.walnut[0]);oval(x,y-18,14,6,R.walnut[2]);oval(x,y-19,13,5,R.walnut[4]);oval(x-2,y-20,9,3,R.walnut[5]);oval(x+1,y-19,9,3,R.walnut[4]);
        ball(x-4,y-24,5,4,R.teal,.6);box(x-6,y-29,4,2,R.gold[4]);line(x+1,y-25,x+4,y-28,R.teal[4],2);hoop(x-10,y-24,2,2,R.teal[3]);for(const [a,b] of [[6,-20],[2,-16],[-9,-18]]){box(x+a-2,y+b-3,5,3,R.cream[2]);box(x+a-2,y+b-3,5,1,paper);dot(x+a,y+b-3,R.orange[2])}
        // The deck is a floor, but the parasol, the tree and the lamp roof stand on it: whoever passes behind them is hidden.
        solid(y-8,4,()=>{
        if(v===0){pipe(x+33,y-66,3,58,R.oak);for(let j=0;j<16;j++){const b=4+j*2.3;for(let i=-round(b);i<=b;i++){const k=floor((i/b+1)*3.5);dot(x+34+i,y-79+j,(k&1?R.cream:R.crimson)[j===15?1:i<-b*.3?5:i>b*.45?2:j<3?4:3])}}for(let i=-3;i<=3;i++)box(x+34+i*10-1,y-63,3,3,i&1?R.cream[4]:R.crimson[3]);ball(x+34,y-81,2,2,R.gold)}
        if(v===1){for(let j=0;j<46;j++){const b=4-j*.035;row(x+34+sin(j*.07)*2,y-9-j,b,R.birch)}lit(160,()=>{for(let j=0;j<17;j++){const b=35*sqrt(1-(j/18)**2);for(let i=-round(b);i<=b;i++)dot(x+34+i,y-54-j,R.pink[clamp(round(3-i/b*1.1+j*.05-(j<2?1.6:0)+h2(i>>1,j>>1,3)*.7-.35),1,5)])}for(const [a,b,n] of [[-20,58,4],[0,64,5],[17,59,4],[-7,56,2],[9,67,2]]){oval(x+34+a,y-b,n,n>>1,R.pink[5]);oval(x+34+a+1,y-b+1,n-1,(n>>1)-1,R.cream[4])}});lamp(x+34,y-44,80,.6,[1,.45,.75])}
        if(v===2){pipe(x+33,y-56,4,48,R.panel);lit(180,()=>{for(let j=0;j<8;j++){const b=34-j*1.4;box(x+35-b,y-55-j,2*b+1,1,j===0?R.ice[5]:j%3?'#6fdce6':'#b7fff2')}});for(let i=-30;i<31;i+=12)line(x+35+i,y-56,x+35+i*.7,y-62,R.panel[2]);lamp(x+35,y-46,80,.55,[.4,.9,.95])}
        pipe(x-47,y-62,4,56,p);skin(x-47,y-63,14,3,p,1);});
      });
      hang('lantern',x-36,y-60,14,v===1?1:2);
    },
    boat(x,y,v,part,wind=0,turn=1){ // clinker hull: strakes, ribs, thwarts, oars. part is the hull, the rig or the lantern alone
      const p=[R.oak,R.crimson,R.teal][v%3],w=T.water,m=33;
      if(!part){oval(x+2,y+2,m,3,'#0a0d2a66');for(const [a,n] of [[-37,9],[-20,14],[6,19],[29,8]])box(x+a,y+2+(a&1),n,1,w[a<0?5:4])}
      if(!part||part==='hull')over(()=>{
        for(let j=0;j<16;j++){const b=m-j*j*.07-j*.3,s=j%4;for(let i=-round(b);i<=b;i++){const u=i/b;let t=s===0?4:s===3?1:3;if(u<-.75)t++;if(u>.62)t--;if(h2(i>>2,j,x)>.86)t--;dot(x+i,y-14+j,p[abs(i)>b-1||j===15?0:clamp(t,1,5)])}}
        // Bow and stern posts, open inside with ribs.
        for(const s of [-1,1]){box(x+s*m-2,y-20,4,9,p[0]);box(x+s*m-1,y-20,2,8,p[4]);box(x+s*m-1,y-20,2,1,p[5])}
        oval(x,y-14,m-1,5,p[0]);oval(x,y-14,m-3,4,R.walnut[1]);for(let i=-26;i<27;i+=7){const h=round(4*sqrt(1-(i/31)**2));box(x+i,y-14-h,2,2*h,R.walnut[2]);dot(x+i,y-14-h,R.walnut[4])}oval(x,y-12,22,2,R.walnut[3]);
        for(let i=-m+2;i<m-1;i++){const h=5*sqrt(max(0,1-(i/m)**2));box(x+i,y-14-h,1,1,p[5]);box(x+i,y-14+h,1,2,p[4]);dot(x+i,y-14+h+2,p[1])}
        for(const a of [-14,10]){box(x+a-1,y-19,7,10,R.walnut[0]);skin(x+a,y-18,5,8,R.oak,a,true,1)}
        if(v===0){line(x-24,y-19,x+20,y-9,R.oak[1],2);line(x-24,y-20,x+20,y-10,R.oak[5]);box(x+19,y-12,8,4,R.oak[4]);box(x+19,y-12,8,1,R.oak[5]);cut(x-4,y-17,10,7,R.teal[1]);cut(x-3,y-16,8,5,R.teal[3]);box(x-2,y-16,6,1,R.teal[5])}
        if(v===1)for(let i=0;i<6;i++)gourd(x-18+i*7,y-12-(i&1)*2,5,[R.orange,R.amber][i&1]);
      });
      if(v===2&&part!=='hull')over(()=>rigging(x,y,wind,turn));
      if(v===0&&part!=='hull')over(()=>{box(x+26,y-40,2,26,R.walnut[2]);P.lantern(x+27,y-40,1)});
    }
  });
  // Mast, mainsail, jib and whoever holds the tiller. wind is the phase of a breath that runs from the
  // mast to the edge of the cloth; turn is the side of the boom, near zero while the boat comes about.
  function rigging(x,y,wind,turn){
    const s=turn<0?-1:1,k=min(1,abs(turn)),top=y-73,foot=y-25,cloth=T.gothic?R.crimson:R.cream,band=T.gothic?R.gold:[R.crimson,R.violet,R.teal][T.id],tall=44;
    const sew=(X,Y,t,strip)=>dot(X,Y,(strip?band:cloth)[clamp(round(t-(strip?.5:0)),1,5)]);
    line(x-s*32,y-20,x,top+5,R.walnut[1]);line(x+s*32,y-20,x+s,top+5,R.walnut[1]);
    // The jib hangs from the forestay and is cut free of the mast.
    for(let j=0;j<43;j++){
      const u=j/42,edge=x-s*(2+u*28),n=(u<.9?u*17:15.3-(u-.9)*70)*(.45+.55*k)+(1.6+sin(wind-u*4+1))*sin(PI*u);
      for(let i=0;i<n;i++)sew(round(edge+s*i),top+9+j,3.7+.8*sin(i*.34-wind+u*2)-(i<1||i>n-2?1.5:0)-(j%12===11?.8:0)+s*.35,false);
    }
    pipe(x-1,top+2,3,58,R.oak);
    for(let j=0;j<=tall;j++){
      const u=j/tall,n=round((3+25*u**.92)*k+(2.2+1.3*sin(wind-u*4.4))*sin(PI*min(1,u*1.06))*(.3+.7*k));
      for(let i=0;i<=n;i++){
        const f=i/max(4,n),low=j===tall?round(1.8*sin(PI*f)):0;
        for(let q=0;q<=low;q++)sew(x+s*(3+i),foot-tall+j+q,3.75+.85*sin(f*4.2-wind+u*1.4)-(i>=n?2:i<1?1.3:0)-(j%11===10?.75:0)+(f-.45)*-s*.9,j>26&&j<33);
      }
    }
    if(k>.8){const e=emblems.star;art(x+(s>0?6:-16),foot-tall+15+0,e,band)}
    skin(s>0?x+1:x-1-round(28*k),foot+3,max(3,round(28*k)),2,R.oak,4);for(let i=4;i<27*k;i+=6)dot(x+s*(2+i),foot+2,R.walnut[2]);
    line(x+s*round(26*k),foot+4,x+s*21,y-16,R.cream[2]);
    // The pennant streams away from the bow.
    for(let i=0;i<12;i++){const d=round(1.3*sin(i*.62-wind*2)*(i/9)),h=i<7?4:i<10?3:1;box(x+s*(2+i),top-1+d+(i>8?1:0),1,h,band[i%5===4?2:3]);dot(x+s*(2+i),top-1+d+(i>8?1:0),band[5])}
    box(x-1,top-2,3,5,R.gold[1]);box(x-1,top-2,2,3,R.gold[4]);
    // The skipper sits at the stern and leans on the tiller.
    const h=x+round(s*(k>.8?22:k>.4?12:6)),c=T.gothic?R.crimson:[R.green,R.pink,R.blue][T.id];
    line(h-s*2,y-17,x+s*31,y-19,R.oak[1],2);line(h-s*2,y-18,x+s*31,y-20,R.oak[4]);
    cut(h-6,y-25,12,14,c[0]);cut(h-5,y-24,10,12,c[2]);box(h-5,y-24,4,10,c[4]);box(h-5,y-24,8,1,c[5]);box(h-5,y-17,10,2,R.walnut[1]);dot(h,y-17,R.gold[4]);
    cut(h-5,y-34,10,10,'#2b1a2c');box(h-4,y-32,8,7,'#e0a27c');box(h-4,y-32,4,6,'#f2c39a');for(const a of [-1,2])box(h-s*2+(s>0?-a:a),y-30,1,2,'#20152a');dot(h-s*3,y-27,'#b06a55');
    if(T.id===2){cut(h-5,y-36,10,8,R.hull[1]);box(h-4,y-35,8,3,R.hull[4]);box(h-4,y-32,8,3,R.ice[4]);box(h-4,y-32,3,1,R.ice[5])}
    else if(T.id===1){for(let j=0;j<9;j++)box(h-5+(j>>1)+(j>5?s:0),y-32-j,10-j,1,c[j%4===3?1:j<2?4:3]);box(h-5,y-32,10,1,R.gold[3])}
    else{cut(h-8,y-33,16,3,R.amber[1]);box(h-7,y-33,14,1,R.amber[4]);cut(h-4,y-38,8,6,R.amber[1]);box(h-3,y-37,6,3,R.amber[3]);box(h-3,y-37,3,1,R.amber[5]);box(h-4,y-34,8,1,band[2])}
    box(h-s*1-1,y-20,5,3,c[1]);box(h+s*3-1,y-19,3,3,'#e0a27c');
    // A lantern on the stern post.
    box(x+s*33-1,y-31,2,12,R.walnut[1]);cut(x+s*33-3,y-29,6,7,R.gold[0]);lit(250,()=>{box(x+s*33-2,y-28,4,5,'#ffb648');box(x+s*33-2,y-28,2,3,'#fff0b0')});box(x+s*33-2,y-30,4,1,R.gold[4]);
  }
  // Road bridges run north to south, so the walkway is seen from above.
  function bridge(x){
    const w=84,a=950,h=146,l=x-w/2,v=T.id,p=[R.wood,R.basalt,R.panel][v],f=T.frame,q=T.trim;E=WET;
    for(let j=18;j<h-4;j++)box(l-4,a+j,w+18-(j&1),1,'#090c2470');
    E=0;for(const j of [34,74,114])for(const s of [-1,1])pile(x+s*50,a+j+8,10,v===0?R.bark:f,4);E=WET;
    over(()=>{
      box(l-1,a,w+2,h,p[0]);
      if(v===1){ // worn cave stone with a rune vein down the middle
        for(let j=0,k=0;j<h;j+=9,k++)for(let i=-(k&1)*9;i<w;i+=21){const u=max(0,i),n=min(w,i+21)-u;if(n>3)ashlar(l+u,a+j,n,min(9,h-j),p,k)}
        lit(190,()=>{for(let j=6;j<h-8;j+=16){diamond(x,a+j+4,3,5,R.violet[3]);diamond(x,a+j+4,1,3,R.ice[4]);box(x-1,a+j+10,2,5,R.violet[2])}});
      }else if(v===2){ // pressed metal panels, grating and guide lights
        for(let j=0;j<h;j+=18){skin(l,a+j,w,17,p,j,false,-1);box(l,a+j,w,1,p[5]);for(const s of [8,56]){box(l+s,a+j+4,20,10,p[1]);for(let i=1;i<19;i+=3){box(l+s+i,a+j+5,2,8,p[0]);dot(l+s+i,a+j+5,p[3])}}for(const u of [3,w-5])for(const b of [3,13])rivet(l+u,a+j+b,p)}
        lit(225,()=>{for(let j=5;j<h;j+=18)for(let i=0;i<4;i++){box(x-7+i,a+j+4-i,2,2,R.ice[4]);box(x+5-i,a+j+4-i,2,2,R.ice[4])}});
      }else for(let j=0,k=0;j<h;j+=6,k++){const e=floor(h2(k,x,2)*3);skin(l-e,a+j,w+e*2,5,p,k*3+x,false,h2(k,x,3)>.68?1:h2(k,x,3)<.18?-1:0);for(const u of [6,w-8])rivet(l+u,a+j+2,R.iron);if(h2(k,x,6)>.8)box(l+14+h2(k,x,7)*50,a+j+5,5,1,T.water[2])}
      if(v===0){ // woven runner
        const c=R.crimson,n=15;box(x-n-1,a,2*n+3,h,c[0]);for(let j=0;j<h;j++){box(x-n,a+j,2*n+1,1,c[j%4===3?1:2]);for(const s of [-1,1]){box(x+s*n-(s>0?1:0),a+j,2,1,R.gold[j%3?3:4]);box(x+s*(n-4),a+j,1,1,j%6<3?gilt:c[3])}}
        for(let j=9;j<h-6;j+=17){diamond(x,a+j,7,6,R.gold[2]);diamond(x,a+j,6,5,c[3]);diamond(x,a+j,3,3,R.gold[4]);dot(x,a+j,c[1]);for(const s of [-1,1])diamond(x+s*8,a+j+8,2,2,R.teal[3])}for(let j=0;j<h;j++)if(h2(j,x,8)>.7)box(x-8+h2(j,x,9)*12,a+j,5,1,c[3]);
      }
      // Shade cast by the west rail and worn light along the east one.
      for(let i=0;i<8;i++)box(l+4+i,a,1,h,'#120a24'+['88','78','66','52','40','2c','1a','0c'][i]);
      for(const s of [0,1]){
        const u=l+(s?w-3:-6);box(u-1,a-4,11,h+7,f[0]);skin(u,a-5,4,h+6,f,x+s,true,1);skin(u+4,a-5,5,h+6,f,x+s+4,true,-1);box(u,a-5,1,h+6,f[5]);
        if(v===0)for(let j=14;j<h-8;j+=9){if(h2(j,s,x)>.38){clump(u+3+(j&3),a+j,4,2.7+(j&1)*.5,T.leaf[(j+s)%5]);if(j%4===1)dot(u+4,a+j-1,paper)}}
        if(v===1)for(const j of [26,60,96])lit(140,()=>{shard(u+4,a+j,-PI/2+(s?.4:-.4),12,5,[R.ice,R.pink,R.violet][(j>>1)%3])});
        if(v===2)lit(235,()=>box(u+3,a+2,2,h-10,R.ice[4]));
        for(const j of [0,46,92,h-4]){ // squared newel with a turned cap
          box(u-3,a+j-16,15,26,f[0]);skin(u-2,a+j-9,13,17,f,j,true);box(u-2,a+j-9,13,1,f[4]);cut(u+1,a+j-5,7,10,f[1]);cut(u+2,a+j-4,5,8,f[3]);box(u+2,a+j-4,5,1,f[5]);
          box(u-3,a+j-13,15,4,q[1]);box(u-3,a+j-13,15,2,q[3]);box(u-3,a+j-13,15,1,q[5]);ball(u+4,a+j-16,4,3,[R.copper,R.violet,R.hull][v],-.1);for(let i=0;i<4;i++)box(u+12+i,a+j-6+i,1,14-i,'#0a0d2a55');
        }
        for(const j of [0,h-6])P.lantern(u+(s?17:-8),a+j-13,v===2?3:0);
      }
    });E=0;
  }
  // ── Fountains, wells and antennas ──────────────────────────────────────
  Object.assign(P,{
    pavilion(x,y,v){ // paved ring with a warm spring or a rune shrine
      const s=T.stone,A=62,B=26;oval(x+3,y+9,A+5,B+4,'#120a2458');
      for(let j=9;j>0;j--)oval(x,y+j,A,B,s[j>7?0:1]);for(let i=0;i<21;i++){const q=PI*(i+.5)/21,u=x+cos(q)*A,z=y+sin(q)*B;box(u-1,z+1,1,7,s[0]);if(i%2)box(u+1,z+2,5,1,s[3]);if(i%5===2)clump(u,z+8,4,2.6,T.leaf[T.id?1:4])}
      for(let j=-B;j<=B;j++)for(let i=-A;i<=A;i++){
        const u=i/(A+.4),w=j/(B+.4),r=hypot(u,w);if(r>1||r<.66)continue;
        const o=r>.845,n=o?26:20,g=(Math.atan2(w,u)+PI)/(2*PI)*n+(o?.5:0),c=floor(g),e=(g-c)*2*PI*r*A/n*sqrt(.3+.7*w*w/r/r);
        let t=3+(h2(c,o?1:2,x)>.68?1:0)-(h2(c,o?1:2,x)<.22?1:0);if(e<1.1||abs(r-.845)<.014)t=0;else if(e<2.4)t++;if(r>.962)t=5;if(h2(i,j,x)>.93)t--;if(u+w*.6>.75)t--;dot(x+i,y+j,s[clamp(t,0,5)]);
      }
      oval(x,y+1,42,17,s[0]);for(let i=0;i<26;i++){const q=PI+PI*i/25;box(x+cos(q)*40-2,y+sin(q)*15,4,6,s[i&1?1:2])}pond(x,y+3,39,14,140);hoop(x,y+1,42,17,s[4]);
      if(v===0){
        kerb(x,y+2,39,14,s,13,5);for(let i=0;i<11;i++)oval(x-22+h2(i,3,x)*44,y-8-h2(i,4,x)*28,4+h2(i,5,x)*6,2,'#fff3dc20');
        for(const [a,b] of [[-51,5],[49,9]]){for(let j=0;j<9;j++)row(x+a,y+b-j,6+j*.2,R.oak);for(const j of [2,7])row(x+a,y+b-j,6.5,R.iron);oval(x+a,y+b-9,6,2,R.oak[1]);oval(x+a,y+b-9,5,1,T.water[4]);if(a>0){line(x+a-2,y+b-10,x+a+8,y+b-17,R.oak[4],2)}}
        for(const [a,c] of [[36,T.cloth[1]],[-38,T.cloth[0]]]){box(x+a,y+17,13,5,c[1]);box(x+a,y+16,13,4,c[3]);box(x+a,y+16,13,1,c[5]);box(x+a+3,y+16,1,4,c[4])}
      }else{
        for(let i=0;i<7;i++){const q=PI+i*PI/6,u=x+cos(q)*54,z=y+sin(q)*21+2,k=27+(i===3?9:0);turret(u,z,6,k,s,i);box(u-8,z-k-3,17,4,s[0]);box(u-7,z-k-4,15,3,s[4]);box(u-7,z-k-4,15,1,s[5]);lit(230,()=>art(u-2,z-18,['..3..','.343.','34.43','.343.','..3..'].map((r,j)=>i%3===j%3?r:r.replace('4','3')),[0,0,0,R.ice[3],R.ice[5]]))}
        lit(200,()=>{shard(x,y+3,-PI/2,34,13,R.ice);shard(x-9,y+5,-PI/2-.3,20,8,R.violet);shard(x+9,y+5,-PI/2+.3,22,8,R.ice);shine(x-2,y-25,paper,2)});lamp(x,y-14,130,.8,[.35,.8,.95]);
      }
      lamp(x,y,120,.6,T.id?[.4,.75,.95]:[1,.7,.45]);
    },
    well(x,y,v){
      const s=T.stone,o=R.oak;shade(x,y,25,8);turret(x,y+1,19,17,s,x);oval(x,y-16,22,8,s[0]);oval(x,y-18,21,8,s[3]);for(let i=0;i<14;i++){const q=i*PI/7;line(x+cos(q)*16,y-18+sin(q)*5,x+cos(q)*21,y-18+sin(q)*8,s[1])}hoop(x,y-18,20,7,s[5]);oval(x,y-17,15,5,night);pond(x,y-15,13,3,120);
      for(const a of [-18,14]){box(x+a-1,y-52,7,36,R.walnut[0]);skin(x+a,y-52,5,35,R.walnut,a,true)}bar(x-15,y-42,31,4,o);for(const a of [-5,-3,-1,1,3])box(x+a,y-43,1,6,R.cream[3]);line(x+18,y-41,x+25,y-41,R.iron[3],2);line(x+25,y-41,x+25,y-34,R.iron[4],2);
      box(x,y-37,1,12,R.cream[3]);for(let j=0;j<8;j++)row(x,y-19-j,4+j*.2,o);row(x,y-21,5,R.iron);hoop(x,y-28,4,3,R.iron[3]);
      for(let j=0;j<20;j++){const b=9+j*1.15;for(let i=-round(b);i<=b;i++){const k=j%5,m=(i+(floor(j/5)&1)*3+90)%6;dot(x+i,y-70+j,T.top[k===4||m===0?1:k===0?4:i<-b*.2?4:i>b*.5?2:3])}}for(let i=-31;i<32;i++)box(x+i,y-51,1,3,T.top[(i+90)%6?2:0]);box(x-9,y-71,19,2,T.top[5]);ball(x,y-73,2,2,T.trim,.5);
      if(v)for(let i=0;i<8;i++)clump(x-22+i*6,y-53+(i%3)*2,4,3,T.leaf[i&1]);clump(x-19,y,4,2.6,T.leaf[T.id?1:4]);
    },
    birdbath(x,y,v){
      const p=[R.stone,R.basalt,R.hull][v];shade(x,y,14,4);oval(x,y-1,10,4,p[0]);oval(x,y-3,9,3,p[4]);turned(x,y-3,15,p,3);for(let j=0;j<7;j++)row(x,y-18+j,15-j*j*.24,p);oval(x,y-19,16,6,p[0]);oval(x,y-20,15,5,p[4]);hoop(x,y-20,15,5,p[5]);oval(x,y-19,12,4,p[1]);pond(x,y-19,11,3);
      if(v===0){clump(x-6,y-1,4,2.6,R.green);clump(x+13,y-18,3,2.6,R.olive);box(x+3,y-20,4,1,R.orange[4])}if(v===1)lit(200,()=>{shard(x+4,y-18,-PI/2+.15,12,5,R.ice);shard(x-3,y-18,-PI/2-.25,8,4,R.pink)});if(v===2){lit(230,()=>{for(let j=0;j<11;j++)box(x-1,y-21-j,2,1,T.water[j%3?4:5]);for(const s of [-1,1])for(let j=0;j<7;j++)dot(x+s*(j+1),y-32+j*j*.24,T.water[5])});skin(x-2,y-22,5,3,R.panel)}
      anchors.perch.push([round(x-11),round(y-24),v===1?'moth':'bird']);
    },
    pool(x,y,v,a=30,b=11){
      const p=v===1?R.lava:v===2?R.pink:T.water;oval(x+1,y+3,a+5,b+4,'#0d0a2258');oval(x,y+1,a+3,b+3,T.stone[0]);oval(x,y,a+2,b+2,T.stone[2]);const old=T.water;T.water=p;pond(x,y+1,a,b,v===1?235:v===2?190:120);T.water=old;
      if(v===1)lit(255,()=>{for(let i=0;i<5;i++){const q=i*1.3;oval(x+cos(q)*a*.5,y+1+sin(q)*b*.5,3,1,p[5])}});kerb(x,y+1,a+3,b+2,T.stone,round(a*.5)+4,4);
      lamp(x,y,a*2.4,.5,v===1?[1,.45,.2]:v===2?[1,.45,.7]:[.4,.8,.95]);if(!v)anchors.water.push([round(x-a),round(y-b),round(2*a),round(2*b)]);
    },
    dish(x,y,v){ // parabolic antenna on a lattice mount
      const p=R.panel,h=R.hull;shade(x,y,21,6);slab(x-15,y+1,30,5,8,h);for(const a of [-9,8]){line(x+a,y-8,x,y-30,h[0],4);line(x+a-1,y-8,x-1,y-30,h[4],2)}for(const j of [13,20])box(x-6+(j>13?2:0),y-j,j>13?9:13,2,h[2]);pipe(x-3,y-33,7,11,h);oval(x,y-23,6,2,h[1]);
      // Bowl: rim, ribbed inside, shaded towards the lower right.
      const cx=x-3,cy=y-42,q=-.5,co=cos(q),si=sin(q);for(let j=-24;j<=24;j++)for(let i=-26;i<=26;i++){const a=i*co-j*si,b=i*si+j*co,d=hypot(a/23,b/16);if(d>1)continue;let t=d>.93?5:round(3.4+(a/23)*1.2+(b/16)*1.5-d*.3);const g=(Math.atan2(b/16,a/23)+PI)/(PI/5);if(d<.93&&(abs(g-round(g))*d<.07||abs(d-.5)<.035))t=max(1,t-1);if(d>.985)t=0;dot(cx+i,cy+j,p[clamp(t,0,5)])}
      for(const [a,b] of [[-13,8],[11,-13],[14,9]])line(cx+a,cy+b,cx+17,cy-18,R.iron[a>12?2:4]);ball(cx+17,cy-19,4,4,R.orange,.4);lit(255,()=>{oval(cx+18,cy-20,1,1,v?R.ice[5]:R.pink[5])});lamp(cx+17,cy-19,34,.5,v?[.5,.9,1]:[1,.4,.6]);
      cut(x+8,y-15,9,10,h[0]);box(x+9,y-14,7,8,h[3]);lit(240,()=>{box(x+10,y-13,5,3,R.ice[4]);dot(x+11,y-8,R.green[4])});rope(x+4,y-26,x+12,y-15,3,R.slate);
    },
    mast(x,y,v){ // radio mast with drums and a beacon
      const p=R.panel,h=R.hull;shade(x,y,17,5);slab(x-12,y+1,24,5,7,h);const H=104,at=j=>8-j*.055;for(let j=4;j<H;j++){const b=at(j);for(const s of [-1,1]){box(x+s*b-1,y-j,1,1,h[0]);box(x+s*b,y-j,1,1,p[s<0?5:2])}}
      for(let j=6;j<H-6;j+=13){const a=at(j),b=at(j+13);line(x-a,y-j,x+b,y-j-13,p[3]);line(x+a,y-j,x-b,y-j-13,p[2]);box(x-a-1,y-j,2*a+3,2,h[0]);box(x-a-1,y-j-1,2*a+3,1,p[4])}
      for(const [a,b,r] of [[-8,58,6],[8,70,5],[-7,86,4]]){oval(x+a,y-b,r,r,h[0]);oval(x+a,y-b,r-1,r-1,p[3]);oval(x+a-1,y-b-1,r-2,r-2,p[5]);dot(x+a,y-b,R.orange[3])}for(let i=0;i<3;i++)box(x+3+i*3,y-98+i,1,14-i*2,p[4]);
      for(const s of [-1,1])line(x+s*3,y-90,x+s*26,y,'#cfe6ee50');box(x,y-H-9,1,10,p[4]);lit(255,()=>{ball(x,y-H-10,2,2,v?R.crimson:R.orange,2)});lamp(x,y-H-10,46,.7,[1,.35,.3]);lit(230,()=>box(x-8,y-9,6,2,R.ice[4]));
    },
    turbine(x,y,v){
      const p=R.panel;shade(x,y,12,4);oval(x,y-1,9,4,R.hull[0]);oval(x,y-2,8,3,R.hull[3]);for(let j=0;j<72;j++){const b=1.6+(72-j)*.036;box(x-b-1,y-2-j,2*b+3,1,p[0]);box(x-b,y-2-j,2*b+1,1,p[3]);box(x-b,y-2-j,max(1,b*.8),1,p[5]);box(x+b*.4,y-2-j,max(1,b*.6),1,p[2]);if(j%23===22)box(x-b,y-2-j,2*b+1,1,p[2])}box(x-1,y-13,3,7,p[1]);
      for(let i=0;i<3;i++){const a=i*2.094+v;for(let k=3;k<33;k++){const w=k<7?2:4.4-k*.1,u=x+cos(a)*k,z=y-74+sin(a)*k,n=cos(a+PI/2),m=sin(a+PI/2);line(u-n*w*.3,z-m*w*.3,u+n*w*.8,z+m*w*.8,p[k>29?0:4]);dot(u-n*w*.3,z-m*w*.3,p[5]);if(k>27&&k<30)dot(u,z,R.orange[3])}}ball(x,y-74,5,5,R.hull,.6);ball(x-1,y-75,2,2,R.orange,.8);
    },
    solar(x,y,v){
      const h=R.hull;shade(x,y,26,6);pipe(x-2,y-17,5,17,h);oval(x,y-1,7,2,h[1]);line(x,y-13,x+12,y-20,h[3],2);
      for(let j=0;j<27;j++){const a=x-27+j*.4;box(a-1,y-39+j,53,1,h[0]);box(a,y-39+j,51,1,h[j===0?5:j===26?2:3]);if(j>1&&j<25)for(let k=0;k<5;k++){const c=(j-2)%8;if(c<7)for(let i=0;i<8;i++){const g=i+j*.8;dot(a+2+k*10+i,y-39+j,R.blue[c===0||i===0?4:g%13<2?4:(i*j+k)%7===0?1:2])}}}
      lit(230,()=>box(x-3,y-11,2,3,v?R.green[4]:R.amber[4]));
    }
  });
  function bar(x,y,w,h,p){for(let j=0;j<h;j++)box(x,y+j,w,1,p[+'453321'[floor(j*6/h)]]);box(x,y,1,h,p[1]);box(x+w-1,y,1,h,p[1])}
  // ── Furniture ──────────────────────────────────────────────────────────
  function cloth(x,y,w,h,p,s=0){ // padded panel: piping, soft light, weave, buttons
    cut(x,y,w,h,p[0]);for(let j=1;j<h-1;j++)for(let i=1;i<w-1;i++){const u=i/w,e=j/h;let t=3.7-u*.9-e*1.3+((i+j)%4===0?.35:0)-((i*3+j)%7===0?.3:0);if(j===1)t=5;if(i===1)t=max(t,4);if(i===w-2||j===h-2)t=1.6;dot(x+i,y+j,p[clamp(round(t),1,5)])}
  }
  function button(x,y,p){dot(x,y,p[0]);dot(x-1,y-1,p[5]);dot(x+1,y+1,p[1]);dot(x-1,y+1,p[2]);dot(x+1,y-1,p[2])}
  Object.assign(P,{
    shelf(x,y,v,w=60,h=66){
      const p=T.id===0&&(v===5||v===7)?T.frame:T.wood,q=T.id===0?R.gold:T.id===1?R.violet:R.ice,l=x-(w>>1),L=T.id===2;cast(l,y,w,10);casing(l,y,w,h,p,q,x+v);
      const rows=max(1,floor((h-12)/14)),step=(h-13)/rows,a=l+5,n=w-10;
      for(let k=0;k<rows;k++){
        const b=round(y-7-k*step),t=round(step)-3,s=x*3+k*11+v;
        if(v===0||v===7||v===6&&k%2===0)tomes(a,b,n,min(t,13),T.id,s);
        else if(v===1)for(let i=a+4,m=0;i<a+n-2;i+=8,m++){flask(i,b,floor(h2(m,s,1)*7));box(i-2,b-4,3,2,paper)}
        else if(v===2)for(let i=a;i<a+n-5;i+=8)for(const r of [0,6]){box(i,b-6-r,8,6,p[1]);oval(i+4,b-3-r,2,2,R.cream[1]);oval(i+4,b-4-r,2,1,R.cream[4]);dot(i+4,b-3-r,R.cream[1]);if(h2(i,r,s)>.7)box(i+2,b-2-r,5,1,R.crimson[3])}
        else if(v===3)for(let i=a+6,m=0;i<a+n-4;i+=13,m++){const c=[R.copper,R.teal,R.cream,R.blue][floor(h2(m,s,2)*4)];ball(i,b-4,5,4,c,.2);box(i-3,b-10,7,3,c[2]);box(i-3,b-10,7,1,c[5]);box(i-2,b-8,5,1,c[1]);box(i-4,b-5,8,1,c[m&1?5:1]);for(let u=-3;u<4;u+=2)dot(i+u,b-3,c[5]);box(i-3,b-1,6,1,c[1])}
        else if(v===4)for(let i=a+6,m=0;i<a+n-4;i+=12,m++){const c=[R.green,R.pine,R.olive][m%3];for(let j=0;j<5;j++)row(i,b-5+j,4-j*.3,R.copper);box(i-5,b-6,10,2,R.copper[4]);clump(i,b-8,4,3,c);if(m&1)for(let j=0;j<7;j++)dot(i+4+(j>>2),b-5+j,c[j&1?4:3]);else dot(i-1,b-11,R.pink[4])}
        else if(v===5)for(let i=a+6,m=0;i<a+n-4;i+=12,m++){const c=[R.gold,R.iron,R.copper][floor(h2(m,s,3)*3)],o=floor(h2(m,s,4)*4);
          if(o===0){box(i-3,b-1,7,1,c[2]);hoop(i,b-6,4,4,c[4]);hoop(i,b-6,4,2,c[3]);ball(i,b-6,1,1,R.teal,1)}
          if(o===1){cut(i-4,b-9,9,9,c[1]);cut(i-3,b-8,7,7,c[4]);oval(i,b-5,2,2,paper);line(i,b-5,i+1,b-7,night)}
          if(o===2){pipe(i-1,b-9,3,9,c);line(i-4,b-8,i+4,b-10,c[4],2);for(const u of [-4,4]){box(i+u-1,b-7+(u>0?-2:0),3,1,c[5]);box(i+u,b-9+(u>0?-1:0),1,2,c[3])}box(i-3,b-1,7,1,c[2])}
          if(o===3){ball(i,b-4,4,3,c,.3);box(i-1,b-9,2,2,c[4]);line(i+3,b-5,i+5,b-7,c[4])}}
        else if(v===6)for(let i=a+5,m=0;i<a+n-3;i+=11,m++){const c=[R.amber,R.crimson,R.oak][m%3];for(let j=0;j<8;j++)box(i-3,b-8+j,7,1,j<2?R.ice[4]:c[3+(j&1)]);box(i-3,b-8,1,8,paper);box(i+3,b-8,1,8,c[1]);box(i-3,b-10,7,2,R.crimson[2]);box(i-3,b-10,7,1,R.crimson[4])}
        if(v&&v<6&&v!==4)box(a,b-t-1,n,2,'#0a061270');plank(a,b,n,p,k,L);
      }
      if(v===7)ladder(l+w-17,y+1,h-3,R.oak,3);
      if(h>58&&v===0){tomes(l+5,y-h-4,20,7,T.id,x+5);ball(l+w-11,y-h-9,5,5,R.teal,.3);box(l+w-14,y-h-5,7,1,R.gold[4])}
    },
    crate(x,y,v){
      const p=T.id===2?R.hull:v%2?R.oak:T.wood,q=T.id===2?R.ice:R.iron;cast(x-14,y,28,9);cut(x-15,y-24,31,25,p[0]);
      box(x-13,y-22,27,9,'#1a0f1c');skin(x-14,y-23,29,3,p,1,false,1);skin(x-14,y-22,3,10,p,2,true);skin(x+12,y-22,3,10,p,3,true);
      if(v===0){for(let k=0;k<4;k++)skin(x-14+k*7,y-23,7,10,p,k,true,1);box(x-14,y-23,29,1,p[5]);for(const a of [-9,9])box(x+a,y-23,2,10,q[2])}
      if(v===1)for(let i=0;i<9;i++){const a=x-9+i%5*5-(i>4?-2:0),b=y-18+(i>4?4:0);ball(a,b,3,3,i%4===1?R.green:R.crimson,.2);dot(a,b-3,R.walnut[1]);dot(a+1,b-3,R.green[4])}
      if(v===2)for(const a of [-6,6])gourd(x+a,y-13,6,R.orange);
      if(v===3)for(let i=0;i<4;i++){flask(x-8+i*6,y-12,i+v);box(x-10+i*6,y-13,5,1,R.amber[3])}
      if(v===4)for(let i=0;i<7;i++)gem(x-10+i%4*7,y-13+(i>3?2:0),7-(i>3?2:0),[R.teal,R.violet,R.pink][i%3]);
      if(v===5)for(let i=0;i<5;i++){clump(x-9+i*5,y-19-(i&1)*2,4,3.2,i&1?R.green:R.pine);if(i&1){box(x-9+i*5,y-23,2,6,R.orange[3]);dot(x-9+i*5,y-23,R.orange[5])}}
      for(let k=0;k<2;k++)skin(x-14,y-13+k*6,29,6,p,k+v*3,false,-k);
      for(const a of [-14,10]){skin(x+a,y-13,5,13,p,a,true,1);box(x+a+5,y-13,1,13,p[1]);for(const j of [11,3])rivet(x+a+2,y-j,q)}
      if(v===0){cut(x-6,y-11,13,8,T.cloth[0][1]);box(x-5,y-10,11,6,T.cloth[0][3]);diamond(x,y-7,3,2,gilt)}else{box(x-4,y-9,9,3,'#1a0f1c');box(x-4,y-6,9,1,p[5])}
      box(x-14,y-1,29,1,p[1]);
    },
    chest(x,y,v){
      const p=[T.wood,R.walnut,R.violet][v%3],q=[R.iron,R.gold,R.copper][v%3],open=v===1;cast(x-16,y,33,9);
      cut(x-17,y-15,35,16,p[0]);for(let k=0;k<2;k++)skin(x-15,y-13+k*6,31,6,p,k+v,false,-k);
      if(open){for(let j=0;j<17;j++){const b=16-(j>12?(j-12)*1.2:0);box(x-b-1,y-15-j,2*b+3,1,p[0]);box(x-b,y-15-j,2*b+1,1,p[j<11?1:j<14?3:4])}box(x-13,y-28,27,1,q[3]);
        for(let i=0;i<30;i++){const a=x-12+h2(i,1,x)*25,b=y-14-h2(i,2,x)*6;oval(a,b,2,1,R.gold[2]);box(a-1,b-1,3,1,R.gold[h2(i,3,x)>.5?5:4])}gem(x-5,y-14,9,R.teal);gem(x+8,y-14,7,R.crimson);line(x+1,y-16,x+13,y-12,R.gold[5]);lamp(x,y-15,36,.4,[1,.75,.3])}
      else{for(let j=0;j<11;j++){const b=16-(j>7?(j-7)*1.6:0),t=j<2?2:j<5?3:j<8?4:5;box(x-b-1,y-14-j,2*b+3,1,p[0]);box(x-b,y-14-j,2*b+1,1,p[t]);if(j%3===2)box(x-b,y-14-j,2*b+1,1,p[max(1,t-1)])}box(x-13,y-25,27,1,p[0])}
      box(x-16,y-14,33,2,p[0]);box(x-15,y-13,31,1,q[4]);
      for(const a of [-13,9]){const t=open?13:23;box(x+a-1,y-t,6,t,q[0]);box(x+a,y-t,4,t-1,q[2]);box(x+a,y-t,1,t-1,q[4]);box(x+a+3,y-t,1,t-1,q[1]);for(let j=3;j<t;j+=5)rivet(x+a+1,y-j,q)}
      cut(x-4,y-17,9,9,q[0]);cut(x-3,y-16,7,7,q[3]);box(x-2,y-16,5,1,q[5]);box(x,y-14,1,2,q[0]);dot(x,y-12,q[0]);for(const s of [-1,1]){box(x+s*16-1,y-8,3,3,q[3]);hoop(x+s*17,y-5,1,2,q[4])}
    },
    barrel(x,y,v){
      const p=T.id===2?R.hull:[T.wood,R.oak,R.walnut][v%3],q=v%2?R.copper:R.iron;shade(x,y,14,5);
      for(let j=0;j<22;j++){const b=round(9.6+2.8*sin((j+1)/23*PI));for(let i=-b;i<=b;i++){const u=i/(b+.5),k=floor((Math.asin(u)/PI+.5)*9),e=(Math.asin(u)/PI+.5)*9-k;let t=2.9-u*1.25+sqrt(1-u*u)*.7+(h2(k,x,3)-.5)*.7;if(e<.13)t=1;if(h2(j>>2,k,x)>.88)t--;dot(x+i,y-1-j,p[abs(i)===b?0:clamp(round(t),1,5)])}}
      for(const j of [4,17]){const b=round(9.6+2.8*sin((j+1)/23*PI))+1;for(let i=-b;i<=b;i++){const u=i/b,t=clamp(round(3.2-u*1.4+(abs(u+.4)<.16?1.6:0)),1,5);box(x+i,y-j-2,1,3,q[abs(i)===b?0:t]);dot(x+i,y-j,q[max(0,t-2)])}rivet(x+3,y-j-1,q)}
      box(x-8,y,17,1,p[0]);oval(x,y-22,11,4,p[0]);oval(x,y-23,10,3,p[4]);hoop(x,y-23,10,3,p[5]);oval(x,y-22,8,2,p[1]);
      if(v===0){for(let i=-7;i<8;i+=3)box(x+i,y-24,3,4,p[3+(i&1)]);oval(x,y-24,8,1,p[4]);box(x-1,y-11,4,3,R.gold[1]);box(x,y-11,2,2,R.gold[4]);box(x+1,y-8,1,2,R.gold[3])}
      if(v===1)for(const [a,b] of [[-6,0],[0,1],[6,0],[-3,-3],[3,-3],[0,-6]]){ball(x+a,y-24+b,3,3,R.crimson,.2);dot(x+a+1,y-27+b,R.green[4])}
      if(v===2){lit(60,()=>{oval(x,y-22,8,2,T.water[2]);box(x-5,y-23,6,1,T.water[5]);box(x+1,y-21,5,1,T.water[4])})}
      if(v===3)for(const a of [-5,0,5]){pipe(x+a-2,y-36+abs(a),5,14,R.cream);oval(x+a,y-36+abs(a),2,1,R.cream[5]);dot(x+a,y-36+abs(a),R.cream[1]);box(x+a-2,y-29+abs(a),5,1,R.crimson[3])}
      if(v===4)for(let i=0;i<5;i++)clump(x-7+i*4,y-25-(i%3)*2,4,3,T.leaf[i%3]);
      if(v===5)for(const a of [-4,1,5]){line(x+a,y-22,x+a*1.7,y-41,R.wood[1],3);line(x+a,y-22,x+a*1.7,y-41,R.wood[4]);cut(x+a*1.7-3,y-45,7,6,R.iron[0]);box(x+a*1.7-2,y-44,5,4,R.iron[3]);box(x+a*1.7-2,y-44,5,1,R.iron[5])}
    },
    sofa(x,y,v,w=88){
      const p=[T.seat,T.cloth[0],R.oak,T.cloth[2]][v%4],f=T.id===1?R.basalt:T.id===2?R.hull:R.walnut,l=x-(w>>1);cast(l,y,w,10);
      for(const a of [l+3,l+w-7])turned(a+2,y+1,6,f,2);cut(l+2,y-37,w-4,33,f[0]);skin(l+3,y-37,w-6,4,f,x,false,1);box(l+4,y-37,w-8,1,f[5]);for(let i=l+8;i<l+w-8;i+=9)dot(i,y-35,R.gold[4]);
      const n=w>60?3:w>44?2:1,d=(w-16)/n;for(let i=0;i<n;i++){const a=round(l+8+i*d),e=round(l+8+(i+1)*d)-a;cloth(a,y-33,e,18,p);for(const u of [.28,.72])for(const j of [27,21])button(a+e*u,y-j,p)}
      for(let i=0;i<n;i++){const a=round(l+7+i*(w-14)/n),e=round(l+7+(i+1)*(w-14)/n)-a;box(a,y-17,e,2,'#150c2470');cloth(a,y-16,e,11,p);box(a+2,y-15,e-4,2,p[5]);box(a+1,y-7,e-2,1,p[1])}
      skin(l+4,y-5,w-8,4,f,3,false,-1);for(let i=l+7;i<l+w-8;i+=5)dot(i,y-4,R.gold[3]);
      for(const a of [l,l+w-11]){cloth(a,y-25,11,22,p);oval(a+5,y-25,5,3,p[0]);oval(a+5,y-26,5,3,p[4]);hoop(a+5,y-26,3,1,p[2]);dot(a+4,y-27,p[5])}
      if(v===0){cloth(l+14,y-29,14,14,R.gold);diamond(l+21,y-22,4,4,R.crimson[3]);diamond(l+21,y-22,2,2,paper);cloth(l+w-29,y-27,13,12,R.crimson);for(let i=0;i<3;i++)box(l+w-26,y-24+i*3,7,1,R.gold[4])}
      if(v===1){for(let j=0;j<5;j++)for(let i=0;i<5;i++){const c=[R.teal,R.cream,R.amber,R.crimson][(i+j*3)%4];box(l+w-35+i*5,y-34+j*5,5,5,c[3]);box(l+w-35+i*5,y-34+j*5,5,1,c[4]);dot(l+w-33+i*5,y-32+j*5,c[5])}for(let i=0;i<25;i+=2)box(l+w-35+i,y-9,1,2,R.cream[4])}
      if(v===2){tomes(l+14,y-14,16,9,T.id,3);cloth(l+w-28,y-28,14,13,R.teal)}if(v===3){cloth(l+16,y-28,14,13,R.violet);art(l+20,y-24,['.4.4.','44444','.444.','..4..'],R.cream)}
    },
    chair(x,y,v){ // wing chair
      const p=[T.cloth[0],T.cloth[1],R.oak,R.violet][v%4],f=T.id===1?R.basalt:T.id===2?R.hull:R.walnut;shade(x,y,16,5);for(const a of [-10,9])turned(x+a,y+1,6,f,1);
      for(let j=0;j<36;j++){const b=j>30?13-(j-30)*1.1:14;box(x-b-1,y-4-j,2*b+3,1,f[0])}box(x-8,y-39,17,2,f[4]);box(x-8,y-39,17,1,f[5]);diamond(x,y-40,3,2,R.gold[4]);
      cloth(x-11,y-36,23,23,p);for(const [a,b] of [[-5,29],[5,29],[0,24],[-5,20],[5,20]])button(x+a,y-b,p);cloth(x-10,y-17,21,12,p);box(x-8,y-16,17,2,p[5]);skin(x-11,y-5,23,3,f,x,false,-1);
      for(const a of [-15,8]){cloth(x+a,y-24,8,20,p);oval(x+a+4,y-24,4,2,p[0]);oval(x+a+4,y-25,3,2,p[4]);dot(x+a+3,y-26,p[5])}
      if(v===0){cloth(x-7,y-27,14,11,R.cream);diamond(x,y-22,3,3,R.teal[3])}if(v===1)art(x-4,y-32,emblems.leaf.map(s=>s.slice(1,10)),R.gold);if(v===3)for(const [a,b] of [[-6,33],[6,25],[-2,20]])shine(x+a,y-b,paper,1);
    },
    stool(x,y,v){
      const p=[T.cloth[0],T.cloth[1],T.cloth[2]][v%3],f=T.id===1?R.basalt:T.id===2?R.hull:R.walnut;shade(x,y,10,3);for(const a of [-6,5])turned(x+a,y+1,9,f,1);oval(x,y-9,10,4,f[0]);oval(x,y-10,10,4,p[0]);
      for(let j=-4;j<=4;j++){const n=floor(sqrt(max(0,1-(j/4.4)**2))*9);for(let i=-n;i<=n;i++)dot(x+i,y-12+j,p[clamp(round(3.6-i/9*.8-j*.32+((i+j)%4===0?.4:0)),2,5)])}button(x,y-12,p);for(let i=-8;i<9;i+=3)dot(x+i,y-7+round(2*sqrt(1-(i/9.5)**2)),v===1?gilt:p[5]);
    },
    round(x,y,v){
      const p=[R.oak,T.wood,T.frame][v%3];shade(x,y,18,6);turned(x,y,13,p,3);for(const a of [-9,8])line(x,y-4,x+a,y,p[2],3);
      oval(x,y-12,20,8,p[0]);oval(x,y-14,20,8,p[1]);oval(x,y-15,20,8,p[2]);for(let j=-7;j<=7;j++){const n=floor(sqrt(1-(j/7.5)**2)*19);skin(x-n,y-16+j,2*n+1,1,p,j+20,false,j%4===3?-1:1)}hoop(x,y-16,18,7,p[5]);
      if(v===0){for(const [a,b] of [[-10,0],[8,2]]){oval(x+a,y-15+b,5,2,R.cream[2]);oval(x+a,y-16+b,4,1,paper);box(x+a-2,y-20+b,5,4,R.cream[3]);box(x+a-2,y-20+b,5,1,R.walnut[2]);box(x+a-2,y-19+b,1,3,paper);dot(x+a+3,y-18+b,R.cream[2])}wax(x,y-18,7)}
      if(v===1){for(let i=0;i<5;i++){cut(x-14+i*5,y-20+i%2*4,5,7,R.cream[1]);box(x-14+i*5,y-20+i%2*4,4,6,i%2?R.cream[4]:R.cream[5]);dot(x-12+i*5,y-17+i%2*4,[R.crimson,R.blue][i&1][3])}for(const a of [10,13])oval(x+a,y-15,2,1,R.gold[4])}
      if(v===2){cut(x-10,y-22,20,11,R.walnut[0]);for(let j=0;j<4;j++)for(let i=0;i<4;i++)box(x-8+i*4,y-21+j*2,4,2,(i+j)%2?R.cream[4]:R.walnut[2]);for(const [a,b,c] of [[-6,-24,R.cream],[2,-22,R.walnut],[5,-25,R.cream]]){box(x+a,y+b,2,4,c[3]);dot(x+a,y+b-1,c[5])}}
    },
    clock(x,y,v){
      const p=v?R.iron:T.frame,g=R.gold;cast(x-12,y,25,9);box(x-11,y-70,23,71,p[0]);skin(x-10,y-69,21,69,p,3,true);cut(x-13,y-9,27,10,p[0]);slab(x-12,y,25,6,2,p);
      box(x-14,y-74,29,8,p[0]);skin(x-13,y-73,27,5,p,4,false,1);for(let j=0;j<7;j++){box(x-10+j*1.5,y-75-j,21-j*3,1,p[j%3?3:5])}ball(x,y-83,2,2,g,.5);for(const s of [-1,1])ball(x+s*11,y-76,2,2,g,.5);
      oval(x,y-56,9,9,g[0]);oval(x,y-56,8,8,g[3]);hoop(x,y-56,8,8,g[5]);oval(x,y-56,6,6,R.cream[5]);for(let i=0;i<12;i++)dot(x+cos(i*PI/6)*5,y-56+sin(i*PI/6)*5,i%3?R.cream[2]:R.walnut[1]);
      cut(x-7,y-44,15,33,g[1]);box(x-6,y-43,13,31,'#1c1024');for(const a of [-3,3]){box(x+a,y-43,1,14-a,g[3]);pipe(x+a-1,y-30-a,3,7,g)}box(x-5,y-42,1,27,'#ffffff40');box(x+4,y-42,1,12,'#ffffff28');
    },
    counter(x,y,v,w=74){
      const l=x-(w>>1),p=T.wood;cast(l,y,w,11);slab(l,y,w,23,11,p);box(l-3,y-36,w+6,4,p[0]);skin(l-2,y-35,w+4,2,p,3,false,1);box(l-2,y-35,w+4,1,p[5]);
      for(let i=l+4;i<l+w-10;i+=15){cut(i,y-20,13,16,p[0]);cut(i+1,y-19,11,14,p[3]);cut(i+3,y-17,7,10,p[1]);box(i+4,y-16,5,8,p[2]);box(i+4,y-16,5,1,p[4]);dot(i+6,y-12,R.gold[4])}box(l,y-3,w,3,p[1]);const z=y-27;
      if(v===0){for(let j=0;j<17;j++)row(l+13,z-j,8-abs(j-7)*.32,R.copper);box(l+7,z-18,13,2,R.copper[5]);ball(l+13,z-21,3,2,R.copper,.6);line(l+21,z-8,l+27,z-14,R.copper[3],2);line(l+27,z-14,l+27,z-10,R.copper[4]);box(l+8,z-6,10,1,R.copper[1]);
        for(let i=0;i<3;i++){const c=[R.cream,R.teal,R.crimson][i];box(l+32+i*9,z-6,7,6,c[2]);box(l+32+i*9,z-6,2,6,c[4]);box(l+32+i*9,z-6,7,1,c[5]);dot(l+39+i*9,z-4,c[3])}oval(l+64,z-1,8,2,R.cream[2]);oval(l+64,z-2,7,1,R.cream[5]);for(let j=0;j<7;j++)row(l+64,z-3-j,6-j*.6,R.orange);box(l+61,z-9,5,1,R.orange[5])}
      if(v===1)for(let i=0;i<5;i++)mush(l+10+i*13,z,6,[R.pink,R.ice,R.amber][i%3]);
      if(v===2){cut(l+5,z-22,25,23,R.hull[0]);slab(l+6,z,23,16,5,R.hull);lit(255,()=>{box(l+10,z-12,14,7,R.amber[4]);box(l+10,z-12,14,1,paper)});box(l+14,z-4,6,4,paper);for(let i=0;i<4;i++){box(l+36+i*8,z-8,6,8,R.ice[2]);box(l+36+i*8,z-8,2,8,R.ice[5]);box(l+36+i*8,z-5,6,1,R.ice[4])}}
    },
    bench(x,y,v,w=56){
      const p=v?T.stone:R.oak,l=x-(w>>1);cast(l,y,w,8);
      if(v){for(const a of [l+3,l+w-11])ashlar(a,y-9,9,10,p,a);for(let i=0;i<w;i+=19)ashlar(l+i,y-15,min(19,w-i),8,p,i);litter(x,y-13,w*.4,2,7,T.leaf.slice(0,3));clump(l+4,y-3,4,2.5,T.leaf[T.id?1:4]);return}
      for(const a of [l+3,l+w-8]){box(a-1,y-27,7,28,R.iron[0]);pipe(a,y-26,5,26,R.iron);oval(a+2,y-27,3,2,R.iron[4])}
      for(const j of [27,21])skin(l,y-j,w,5,p,j);for(let k=0;k<3;k++)skin(l,y-14+k*3,w,3,p,k+5,false,1-k);box(l,y-5,w,1,p[0]);cloth(l+8,y-25,14,12,T.cloth[0]);for(const u of [4,9])box(l+8+u,y-23,1,8,gilt);
    }
  });

  // ── Anchors ────────────────────────────────────────────────────────────
  // World pixels for everything that moves above this map. create() renews them,
  // relight() never changes them, and inventory() leaves them alone.
  //   lamps     [x, y, radius, colour, kind]  flame, lantern, candle, crystal, screen;
  //             strongest first
  //   falls     [x, y, w, h]        water [x, y, w, h]     mist, fireflies [x, y, w, h]
  //   riverAt   (x) => [top, bottom]
  //   smoke     [x, y, strength]    windows [x, y, w, h]   panes that show the sky
  //   sway      [kind, x, y, length, phase]   lantern, pennant, reed. These are
  //             NOT painted here. x, y is the fixed end; a reed grows upwards from it.
  //   perch     [x, y, kind]        bird, owl, moth; x, y is where the feet are
  //   meadows   [x, y, rx, ry]      open lawns for the animals: west, east, garden, bank by the pier
  //   gate      [x, y, inner radius]
  //   indoor    [x, y, w, h]        cover(x, y) => sky, ground, water, roof or floor
  //   command   board, tray, bell, perch: [x, y], nine dark seals on the stage edge, stage, desk
  //             and wall (surface of the team board): [x, y, w, h]
  //   ground, lagoon, depth         where feet and birds may go and what hides a figure, see paths.js
  //   kitchen   counter [x, y, w, h], clip (hide the cook below this line), stations,
  //             seats, hood, door: walk round the tiled wall through this point
  //   archive   orbit [x, y, rx, ry], lane [x0, x1, y], reader, shelves, cat, the keeper's desk,
  //             stops [x, y, u, v]: stand at x, y to reach the shelf at u, v
  //   sites     {kind: [x, y, variant]}  every painted object, for those who look after it
  //   decks     [x, y, w, h]        solid pixels of bridges, piers, decks and boats; no overlap
  //   openWater (g, from, to) adds the water between them to the path, for an 'evenodd' clip;
  //             deckAt(x, y) tells whether a pixel is solid
  //   waterfall, tea                the two original anchors
  const anchors={};
  function fresh(){
    Object.assign(anchors,{waterfall:[757,358,23,28],tea:[1018,603],lamps:[],falls:[[765,337,7,15],[757,358,23,28]],water:[[721,381,94,24],[127,150,80,30],[1329,150,80,30]],
      smoke:[],sway:[],windows:[486,582,678,858,954].map((x,i)=>[x+9,46,(i===2?180:96)-18,30]),gate:[768,372,54],
      perch:[[531,11,'owl'],[1004,11,'bird'],[668,391,'bird'],[866,391,'moth']],
      mist:[[0,88,440,34],[1096,88,440,34],[30,980,420,38],[560,986,420,36],[1090,980,420,38]],
      fireflies:[[40,820,330,130],[450,820,280,140],[806,820,280,140],[1150,820,330,130],[250,170,190,110],[1100,170,190,110]],
      meadows:[[340,200,58,22],[1196,200,58,22],[688,905,42,18]],
      indoor:[[13,292,388,476],[1135,292,388,476],[426,297,684,477],[395,518,37,100],[1104,518,37,100],[480,12,576,262]],
      command:{board:[768,470],tray:[716,520],bell:[842,503],perch:[768,424],seals:[...Array(9)].map((_,i)=>[656+i*28,543]),
        stage:[630,416,276,144],desk:[678,514,176,14],wall:[626,411,72,44]},
      kitchen:{counter:[88,651,242,14],clip:651,stations:[[121,661],[210,661],[296,661]],seats:[[121,716],[296,716]],hood:[210,574],door:[346,640]},
      archive:{orbit:[1325,320,66,30],lane:[1234,1400,501],reader:[1280,579],shelves:[],stops:[],cat:[1401,410],desk:[1306,640]},decks:[],openWater,deckAt,riverAt,cover,sites:{}});
  }
  // Floor plan for feet. Walls, water and the wood are simply not on it.
  const floors=[[442,424,652,334],[383,540,60,62],[1092,540,60,62],[38,396,346,360],[1152,396,346,360],[722,748,92,60],[142,748,64,60],[1330,748,64,60],
    [490,112,556,144],[611,250,34,190],[891,250,34,190],[4,798,1528,150],[144,940,60,170],[738,940,60,170],[1332,940,60,170],[300,940,62,72],[1148,940,62,70],[606,944,86,38]];
  const size=8;
  // Out of doors nobody stops where a crown or a roof in front hides the feet: it looks like standing on it.
  const veiled=(x,y)=>{for(let v=y-6;v<=y+8;v+=2)for(let u=max(0,x-9);u<=x+9;u+=3)if(deep[v*W+u]>y+22)return deep[v*W+u];return 0};
  // The widest open lawn near a place, as [x, y, rx, ry]. Nothing is painted there under the feet of an
  // animal, nor right below them, so none of them ever stands on a parasol, a roof or a bench.
  function lawn(x,y,rx,ry,reach=150,rise=46){
    const c=4,l=max(16,x-reach),t=max(80,y-rise),w=floor((min(W-16,x+reach)-l)/c),h=floor((min(bandTop,y+rise)-t)/c),run=new Uint8Array(w*h);
    for(let j=0;j<h;j++)for(let i=w-1;i>=0;i--){
      const a=l+i*c,b=t+j*c;let ok=cover(a+2,b+2)==='ground'&&![540,996].some(k=>hypot((a-k)/72,(b-918)/34)<1); // the two workplaces of the garden
      for(let v=b-5;ok&&v<b+13;v++)for(let u=a;u<a+c;u++)if(deep[v*W+u]){ok=false;break}
      run[j*w+i]=ok?1+(i<w-1?run[j*w+i+1]:0):0;
    }
    const side=14;let best=null,most=0;
    for(let i=0;i<w;i++)for(let j=0;j<h;j++){
      let n=1e3;for(let k=j;k<h;k++){
        n=min(n,run[k*w+i]);if(n*c<2*side+8)break;
        const a=(n*c-2*side)/2,b=(k-j+1)*c/2,X=l+i*c+side+a,Y=t+j*c+b,rate=min(a,rx)*min(b,ry)*max(.1,1-hypot((X-x)/(2*reach),(Y-y)/(3*rise)));
        if(rate>most){most=rate;best=[round(X),round(Y),floor(min(a,rx)),floor(min(b,ry))]}
      }
    }
    return best||[x,y,0,0];
  }
  function plan(){
    const w=W/size,h=H/size,cost=new Uint8Array(w*h),half={w:W/2,h:H/2,foot:new Uint16Array(W*H/4)};
    for(let j=0;j<half.h;j++)for(let i=0;i<half.w;i++)half.foot[j*half.w+i]=deep[j*2*W+i*2];
    const {stage:[sx,sy,sw,sh],desk:[dx,dy,dw,dh]}=anchors.command;
    for(let j=dy;j<dy+dh;j++)base.fill(1,j*W+dx,j*W+dx+dw);
    for(let j=420;j<=432;j++)base.fill(1,j*W+944,j*W+1057); // drink station, see service.js
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      const x=(i+.5)*size,y=(j+.5)*size;
      if(!floors.some(([a,b,c,d])=>x>=a&&x<a+c&&y>=b&&y<b+d))continue;
      let hit=false;for(let v=y-5;v<=y+5&&!hit;v++)for(let u=x-11;u<=x+11;u++)if(base[v*W+u]){hit=true;break}
      if(!hit)cost[j*w+i]=x>=sx&&x<sx+sw&&y>=sy&&y<sy+sh?60:1;
      // Passing behind a crown is fine, behind the roof on the deck only when nothing else is left.
      const front=!hit&&y>=798&&y<940&&veiled(x,y);if(front)cost[j*w+i]=front===anchors.sites.deck?.[0][1]-8?60:4;
    }
    // Gaps behind furniture that no way leads to are not floor.
    const reach=new Uint8Array(w*h),todo=[floor(600/size)*w+floor(center[0]/size)];reach[todo[0]]=1;
    for(const c of todo)for(const n of [c+1,c-1,c+w,c-w])if(cost[n]&&!reach[n]){reach[n]=1;todo.push(n)}
    for(let c=0;c<cost.length;c++)if(!reach[c])cost[c]=0;
    anchors.ground={size,w,h,cost};anchors.depth=half;
    anchors.meadows=[lawn(340,200,100,20),lawn(1196,200,76,24),lawn(660,890,56,20,190),lawn(372,944,26,3,70,16)];
    // Water where a bird on the surface touches no bank, pier, boat, lantern or lily.
    const k=6,n=W/k,open=new Uint8Array(n*(H/k));
    for(let j=floor(bandTop/k);j<bandLow/k;j++)for(let i=0;i<n;i++){
      const x=i*k+3,y=j*k+3;
      if(y-9<bankTop(x)||y+5>bankLow(x)||[174,768,1362].some(a=>abs(a-x)<62)||pads.some(([a,b])=>abs(a-x)<30&&abs(b-y)<11))continue;
      let hit=false;for(let v=y-13;v<=y+6&&!hit;v++)for(let u=max(0,x-19);u<=min(W-1,x+19);u+=2)if(base[v*W+u]||v>=bandTop&&v<bandLow&&wade[(v-bandTop)*W+u]){hit=true;break}
      open[j*n+i]=hit?0:1;
    }
    anchors.lagoon={size:k,w:n,h:H/k,cost:open};
  }
  const riverAt=x=>[bankTop(x),bankLow(x)];
  // Adds the river band minus every deck to the current path. Clip with 'evenodd'.
  function openWater(g,from=0,to=W){
    g.rect(0,bandTop,W,bandLow-bandTop);
    for(const [x,y,w,h] of anchors.decks)if(x<to&&x+w>from)g.rect(x,y,w,h);
  }
  function deckAt(x,y){return anchors.decks.some(([a,b,w,h])=>x>=a&&x<a+w&&y>=b&&y<b+h)}
  function cover(x,y){
    for(const [a,b,w,h] of anchors.indoor)if(x>=a&&x<a+w&&y>=b&&y<b+h)return y<b+18&&b>200&&b<400?'roof':'floor';
    if(y<78)return 'sky';
    return y>=bankTop(x)&&y<bankLow(x)&&![174,768,1362].some(a=>abs(a-x)<44)?'water':'ground';
  }
  // How much lamp light falls on a place, 0 to 1. Whoever moves over the map is lit by it too.
  let lamps0=null,shine0=null;
  function lightAt(x,y){
    const c=16,w=W/c,h=H/c;
    if(lamps0!==kept?.lamps){
      lamps0=kept?.lamps;shine0=new Float32Array(w*h);
      for(const [a,b,r,k,,day] of lamps0||[])if(!day)for(let j=max(0,floor((b-r)/c));j<min(h,(b+r)/c);j++)for(let i=max(0,floor((a-r)/c));i<min(w,(a+r)/c);i++){
        const d=(((i+.5)*c-a)**2+(((j+.5)*c-b)*1.18)**2)/(r*r);if(d<1)shine0[j*w+i]+=(1-d)**2*k;
      }
    }
    return shine0&&x>=0&&y>=0&&x<W&&y<H?min(1,shine0[floor(y/c)*w+floor(x/c)]):0;
  }
  function glow(x,y,r,kind,c='#ffb35c'){lights.push([round(x),round(y),r,c,kind])}
  function smoke(x,y,k=1){anchors.smoke.push([round(x),round(y),k])}
  function hang(kind,x,y,n,k=1){ // left out of the map: the wind moves these
    x=round(x);y=round(y);anchors.sway.push([kind,x,y,n,round(h2(x,y,8)*628)/100,k]);
    if(kind==='lantern')lamp(x,y+n,64,.55);
  }

  const bankTop=x=>971+round(5*sin(x*.03)+4*cos(x*.015)),bankLow=x=>1073+round(4*sin(x*.024+2)+4*cos(x*.017));
  function soil(){
    const p=T.soil,tones=p.map(c=>ink(c).v);
    for(let y=0;y<H;y+=2)for(let x=0;x<W;x+=2){
      const n=noise(x,y,120,1)*1.7+noise(x,y,34,2)*1.2+noise(x,y,7,3)*.7,q=clamp(floor(n*1.12),0,3);
      px[y*W+x]=px[y*W+x+1]=px[y*W+W+x]=px[y*W+W+x+1]=tones[q];
    }
    for(let i=0;i<9000;i++){
      const x=rnd(W),y=70+rnd(H-70),n=noise(x,y,120,1)*1.7+noise(x,y,34,2)*1.2,c=p[clamp(floor(n*1.12)+1,1,4)];
      if(i%3)box(x,y-2,1,3,c);else{box(x-1,y-2,1,2,c);box(x+1,y-3,1,3,c);dot(x,y,c)}
    }
  }
  // The sky is painted apart from the land, once for every mood.
  const DOME=80;
  // With high the same sky goes on above the map, and leaves the sun and the moon to the hour.
  function heaven(mood,theme=T,high=0,tile=0){
    const id=theme.id,old=[px,em,E,seed,PW,PH,OX,OY,T];loop=!!high;PW=W;PH=tile||DOME+high;OX=0;OY=-high-tile;px=new Uint32Array(W*PH);em=new Uint8Array(W*PH);E=SKY;seed=tile?613:311;T=theme;
    const at=['dusk','rain','night','dawn','day'].indexOf(mood);
    const sky=theme.gothic?[
      ['#101217','#181b21','#23272e','#32363e','#474a51','#605f62','#7a736f'],['#0e1116','#161a20','#20252c','#2c3239','#3a4149','#4a525a','#5b646b'],
      ['#050609','#090a0e','#0f1015','#17171c','#221b20','#331f22','#472525'],['#14171d','#1f232a','#2e333b','#42474f','#5b5f66','#787878','#98928c'],
      ['#23272e','#31363e','#444a52','#5a6068','#72787e','#8c9194','#a8a9a7']][max(0,at)]:[
      [['#2b2350','#4a2d66','#7d3d74','#b9527a','#e8776f','#ffa269','#ffcf7d'],['#2c3148','#3a4259','#4b556b','#5f6a7c','#75808c','#8d959a','#a5a6a2'],['#080a22','#0d1232','#141c46','#1e2b5c','#2d3f73','#435987','#667898'],['#27305e','#3d4477','#6a5c90','#a5749c','#dc929b','#f8b99a','#ffe3b0'],['#2a5fa8','#3b77ba','#5391c9','#70a9d6','#93c1e0','#b7d6e6','#dbe9e4']],
      [['#0c0a20','#131030','#1d1843','#292256','#3a2f6d','#4c3f86','#655a9c'],['#0d1122','#141a31','#1d2742','#283654','#374a68','#4a607b','#61788d'],['#05040f','#090818','#0f0d25','#171436','#221d4a','#2f2a5f','#423c77'],['#0f0d28','#19163c','#262050','#382d66','#4f3e7d','#6b5293','#8d6da8'],['#101433','#18204a','#233061','#314579','#435f92','#5a7daa','#7ba0c0']],
      [['#0c1638','#13244f','#1d3a6d','#2b598a','#4583a4','#76b3b6','#c3dfc4'],['#1e2a40','#2a3a52','#3a4e66','#4e657b','#668090','#8199a3','#a0b2b3'],['#050a20','#081330','#0d2044','#14325b','#1f4a72','#336a88','#588f9c'],['#1a2350','#2b3a6e','#4a5690','#7a78ab','#ae9dbd','#dcc3c4','#f6e6c8'],['#1f6fae','#2f86bf','#469dcd','#64b3d8','#88c8e1','#afdbe6','#d6ece4']]
    ][id][max(0,at)];
    // The tall sky spreads the same seven tones from the peaks to the zenith and one darker above.
    // Over it a tile of that last tone goes on for as long as the window is high.
    const a=ink(sky[0]),top='#'+[a.r,a.g,a.b].map(v=>round(v*(at===4?.82:.62)).toString(16).padStart(2,'0')).join(''),from=tile?-high-tile:-high,up=tile||high;
    if(tile)px.fill(ink(top).v);
    else if(high){
      const tones=[top,...sky],n=high+DOME;
      for(let y=0;y<n;y+=2){const f=(y/n)**1.15*7.6,k=min(7,floor(f));for(let x=0;x<W;x+=2)box(x,y-high,2,2,tones[min(7,k+((f-k)>[.2,.7,.95,.45][(x>>1&1)+(y>>1&1)*2]?1:0))])}
    }else
    for(let y=0;y<DOME;y++){const f=y/DOME*6,k=floor(f);for(let x=0;x<W;x+=2)box(x,y,2,1,sky[min(6,k+((f-k)>[.2,.7,.95,.45][(x>>1&1)+(y&1)*2]?1:0))])}
    if(!tile){
    if(at!==1&&at<3)for(let i=0;i<(theme.gothic?at?120:30:at?330:150);i++){const x=rnd(W),y=rnd(id===0&&!at?26:at?58:44);dot(x,y,i%4?'#ffe9c890':paper);if(i%23===0)shine(x,y,paper,1)}
    if(at===2&&id!==1&&!theme.gothic){ // a full moon over a faint river of stars
      for(let i=0;i<900;i++){const x=rnd(W),y=34+22*sin(x*.0042+1)+(rnd(20)+rnd(20)-20);if(y<62)dot(x,y,i%3?'#8fa6e24a':'#dfe6ff80')}
      if(!high)for(const [r,c] of [[34,'#9fb6ea18'],[27,'#b9cbf224'],[21,'#d5e0fa30']])oval(1180,34,r,r*.9,c);
      if(!high){oval(1180,34,15,15,'#f3ecd0');oval(1178,32,12,12,'#fffbe6')}if(!high)for(const [a,b,r] of [[-5,-3,3],[4,4,4],[6,-6,2],[-3,7,2]])oval(1180+a,34+b,r,r*.8,'#dcd4bc');
    }
    if(at===1)for(let k=0;k<3;k++)for(let i=0;i<15;i++){ // low rain clouds in three layers
      const x=i*112+k*41+rnd(40),y=8+k*17+rnd(8),c=[theme.gothic?['#23282f','#2f353d','#3c434b']:['#465069','#58637b','#6d788c'],['#1b2440','#26314f','#344361'],['#33465f','#455b72','#5b7387']][id][k];
      for(let j=0;j<6;j++)oval(x+j*15-34,y-(j%3)*4,15+rnd(9),6+rnd(4),c);box(x-46,y+4,96,2,sky[min(6,k+3)]+'60');
    }
    if(!high&&!theme.gothic){
      if(id===0&&!at){oval(1180,56,17,17,'#ffd98a');oval(1180,56,14,14,'#fff0b8')}
      if(id!==1&&at===3){oval(330,58,16,16,'#ffd7a8');oval(330,58,13,13,'#fff3d0')}
      if(id!==1&&at===4){oval(980,24,15,15,'#fff0b0');oval(980,24,12,12,'#fffbe6')}
    }
    if(id===0&&at!==1&&!theme.gothic)for(const [x,y,n] of [[210,30,60],[420,22,44],[900,18,70],[1120,38,52],[1390,26,58]])for(let i=0;i<5;i++)box(x+i*7-n/2+(i%2)*6,y+i*2,n-i*9,2,(at===4?['#f4fbff','#e6f2f7','#cfe3ee','#b5d2e6','#9dc2de']:at===3?['#ffd9c0','#f9b9a6','#dd97a4','#a97aa0','#7a6496']:at?['#3a4a7c','#31406f','#293762','#222f56','#1b274b']:['#ffb58a','#f58e7c','#d96a7c','#a94f7c','#7d3d74'])[i]);
    if(id===2&&!at){oval(1190,34,24,24,'#d98aa5');oval(1186,30,20,20,'#f3b6b0');oval(1181,26,10,8,'#ffe0c8');for(let i=-40;i<41;i++)box(1190+i,34+i*.25,1,2,'#ffe9c8')}
    if(id===2&&at!==1||id===0&&at===2&&!theme.gothic)for(let i=0;i<(at?620:360);i++){const y=(id?14:20)+7*sin(i*.05)+5*sin(i*.021);for(let j=0;j<(at?22:16);j++)if((i+j)%2)dot((at?40:140)+i*2,y+j,['#7ff0cf','#58d6c4','#46a8c0','#5b7fd0'][floor(j/6)]+(id?'70':'38'))}
    if(id===1)for(let i=0;i<9;i++){const x=80+i*171,y=60;oval(x,y,26+rnd(20),4,at===2?'#3bb4c8':'#2f8fae');box(x-9,y-2,20,1,'#9ef3e8')}
    }
    if(high){
      // Loose clouds and, after dark, a deep field of stars over the peaks.
      if(at===2||at===3||!at&&id!==1)for(let i=0;i<(at===2?900:at===3?120:260)*(theme.gothic?.3:1);i++){const x=rnd(W),y=from+rnd(up);dot(x,y,i%5?'#dfe6ff90':paper);if(i%41===0)shine(x,y,paper,1)}
      if(at===2&&!tile&&!theme.gothic)for(let i=0;i<1500;i++){const x=rnd(W),y=-high*.5-60*sin(x*2*PI/W)+(rnd(60)+rnd(60)-60);dot(x,y,i%3?'#8fa6e238':id===1?'#d9a6ff70':'#dfe6ff70')}
      if(id===1){for(let i=0;i<260;i++){const x=rnd(W),y=-rnd(high);box(x,y,2+rnd(3),1,at===1?'#2c3a5c':'#3a2f6d80')}}
      const c=theme.gothic?[['#565860','#42454c','#2e3138'],['#454b53','#343a42','#252a31'],['#22242b','#181a20','#101217'],['#7f7f81','#5f6067','#45474f'],['#9da0a3','#7d8186','#5f646b']][at]:[['#ffd0a0','#f08c7c','#b45f83'],['#8a94a6','#677187','#4a5469'],['#4a5a90','#34427a','#222e5c'],['#ffe2cc','#f0aeb0','#a884ac'],['#ffffff','#e4f0f6','#b4d0e4']][at];
      if(id!==1)for(let k=0;k<(at===1?26:theme.gothic?17:9);k++){
        const x=rnd(W),y=tile?from+30+rnd(up-60):-30-rnd(high-70),n=26+rnd(at===1?70:44);
        for(let j=0;j<7;j++){const q=(j-3)/3.2,b=(1-q*q)*(5+n*.12);oval(x+q*n,y-b*.3,n*.24,b,c[1])}
        for(let j=0;j<7;j++){const q=(j-3)/3.2,b=(1-q*q)*(5+n*.12);oval(x+q*n-2,y-b*.5-1,n*.2,b*.6,c[0])}
        box(x-n*.95,y+3,n*1.9,2,c[2]);box(x-n*.7,y+5,n*1.3,1,c[2]+'80');
      }
    }
    if(theme.gothic&&!tile){
      // One enormous moon. It is pale behind the haze and turns to blood at night.
      const x=high?912:768,y=high?-196:45,r=high?84:21,[halo,rim,face,mark]=[['#cfcab8','#8e8b82','#b5b1a3','#97948a'],['#9aa3ab','#434a52','#4e565e','#454c54'],
        ['#b0302c','#571a1c','#86282a','#651d20'],['#d8d6cc','#a5a49e','#c3c1b7','#aeaca4'],['#e6e8e8','#9da1a4','#b0b4b5','#a5a9ab']][max(0,at)];
      for(const [k,c] of [[1.62,'0e'],[1.4,'14'],[1.2,'1e'],[1.08,'2c']])oval(x,y,r*k,r*k,halo+c);
      oval(x,y,r,r,rim);oval(x-r*.02,y-r*.03,r*.96,r*.96,face);
      for(let i=0;i<46;i++){
        const a=i*2.4,d=sqrt(i/46)*r*.84,n=r*(.04+.1*h2(i,1,71));
        oval(x+cos(a)*d,y+sin(a)*d,n*1.3,n*.8,i%4?mark:halo+'50');
      }
      for(const [u,v,n] of [[-.34,-.28,.24],[.3,.22,.3],[.08,-.5,.16],[-.2,.44,.2]]){oval(x+u*r,y+v*r,n*r,n*r*.74,mark);oval(x+u*r+n*r*.2,y+v*r+n*r*.16,n*r*.7,n*r*.46,rim+'90')}
      // Low on the horizon the roofs of the old town, row behind row.
      for(let j=0;j<2;j++)for(let u=j*9;u<W;u+=17){
        const a=round(34+20*j+h2(u,j,10)*20),c=(j?['#0e1014','#0c0f13','#050608','#14171c','#1f2329']:['#1d2026','#191d22','#0b0c10','#2a2e35','#3a3f46'])[max(0,at)],q=h2(u,j,4);
        box(u,a,17,80-a,c);box(u+4,a-7,3,8,c);
        if(q>.55)for(let k=0;k<26;k++)box(u+8-floor(k/4),a-25+k,1+floor(k/4)*2,1,c);
        else for(let k=0;k<9;k++)box(u-1+k,a-k,19-k*2,1,c);
        for(let k=3;k<16;k+=5)if(h2(k,u,7)>.72)box(u+k,a+4,1,3,j?'#c08a4c':'#7d6247');
      }
    }
    const out=px;[px,em,E,seed,PW,PH,OX,OY,T]=old;loop=false;return out;
  }
  // The northern edge is a real horizon: ranges and a misty far wood.
  function horizon(){
    const id=T.id,h=78;
    lit(SKY,()=>box(0,0,W,DOME,'#000000'));
    E=FAR;
    const range=(base,amp,k,s,c,top)=>{for(let x=0;x<W;x++){const a=round(amp*(noise(x,0,k,s)*.75+noise(x,0,k/4,s+1)*.25+.12)),y=base-a;box(x,y,1,h+12-y,c);if(top)box(x,y,1,2+h2(x,1,s)*3,top)}};
    if(id===1){
      range(82,34,150,3,'#1a1540','#4c3f86');range(86,20,70,8,'#120e2c');
      for(let x=0;x<W;x+=9+rnd(12)){const n=10+rnd(40),b=3+rnd(6);for(let j=0;j<n;j++){const u=b*(1-j/n);box(x-u,j,2*u+1,1,'#1f1838');box(x-u,j,max(1,u*.6),1,'#352a58')}}
    }else if(T.gothic){range(86,30,130,9,'#1c2026','#2b3037');range(90,18,70,15,'#101318')}else{range(84,54,210,3,id?'#355f86':'#8a4a80',id?'#8fd0d0':'#ffc29a');range(86,36,120,9,id?'#24466d':'#5d3a6e',id?'#5fa8b8':'#d9748a');range(90,20,60,15,id?'#1a3557':'#432d59')}
    if(id===2)for(const x of [60,330,1100,1440]){oval(x,78,26,16,'#1b3c60');lit(160,()=>{oval(x,77,23,13,'#3e8fae');for(let i=-18;i<19;i+=9)box(x+i,66,1,12,'#bff5ea');box(x-22,72,45,1,'#bff5ea')})}
    // Small distant trees melt into mist.
    E=FAR;
    for(let y=78;y<102;y+=6)for(let x=(y%4)*3;x<W;x+=9+rnd(5)){
      if(id===1){mush(x,y+3,3+rnd(3),pick([R.ice,R.violet,R.pink]));continue}
      if(T.gothic){const n=9+rnd(12),b=2+rnd(2);for(let j=0;j<n;j++)box(x-b*(1-j/n),y-j,b*2*(1-j/n)+1,1,j%4?'#0c0e11':'#171a1e');box(x-2,y-n-1,1,5,'#101216');continue}
      const p=pick(id?[R.teal,R.blue,R.pink]:[R.orange,R.crimson,R.amber,R.pine]);oval(x,y-3,5,5,p[1]);oval(x-1,y-5,4,3,p[2]);box(x-3,y-7,3,1,p[3]);
    }
    for(let j=0;j<44;j++)box(0,66+j,W,1,(T.gothic?'#5d626b':id===1?'#4b4a92':id?'#6fb8c4':'#f0967a')+floor(70*(1-abs(j-14)/32)).toString(16).padStart(2,'0'));
    E=0;
  }
  function road(x,y,h,w=60){
    E=WET;
    const p=T.path;
    for(let j=0,k=0;j<h;j+=9,k++){
      const e=(h2(k,x,5)*6|0),n=w-e;box(x-n/2-2,y+j,n+4,9,p[0]);
      for(let i=-n/2+(k&1?-4:0),m=0;i<n/2-3;m++){
        const a=9+(h2(k,m,x)*6|0),l=max(-n/2,i),r=min(n/2,i+a),q=h2(m,k,x+2),t=q<.25?2:q>.8?4:3;
        if(r-l>3){cut(x+l,y+j,r-l-1,8,p[t]);box(x+l+1,y+j,r-l-3,1,p[min(5,t+1)]);box(x+l+1,y+j+7,r-l-3,1,p[t-1])}i+=a;
      }
      for(const s of [-1,1])if(h2(k,s,x)>.35){const u=x+s*(n/2+1);box(u-1,y+j+1,3,4,T.soil[2]);box(u,y+j-1,1,3,T.soil[4]);box(u+s*2,y+j,1,3,T.soil[3])}
    }
    E=0;
  }
  function trail(points,w,p=T.id===0?R.bark:T.path){
    E=WET;const pass=(b,c,s)=>{for(let k=1;k<points.length;k++){const [x,y]=points[k-1],[X,Y]=points[k],n=hypot(X-x,Y-y)/3;for(let i=0;i<=n;i++)oval(x+(X-x)*i/n+(h2(i,k,s)-.5)*4,y+(Y-y)*i/n+(h2(i,k,s+1)-.5)*3,b,b*.6,c)}};
    pass(w/2+2,p[1],1);pass(w/2,p[2],2);pass(w/2-4,p[3],3);
    for(let k=1;k<points.length;k++){const [x,y]=points[k-1],[X,Y]=points[k];for(let i=0;i<hypot(X-x,Y-y)/9;i++){const q=h2(i,k,8);box(x+(X-x)*q+(h2(i,k,9)-.5)*w*.7,y+(Y-y)*q+(h2(i,k,10)-.5)*w*.4,3,2,p[4])}}
    E=0;
  }
  function river(){
    const p=T.water;
    for(let x=0;x<W;x++){
      const a=bankTop(x),b=bankLow(x);
      box(x,a-10,1,11,T.path[0]);box(x,b,1,9,T.path[0]);
      for(let y=a;y<b;y++){
        const d=min(y-a,b-y),n=noise(x,y*5,30,4)*.6+noise(x,y*3,11,6)*.4;
        let t=d<2?4:d<5?3:d<12?2:1;if(n>.66)t++;if(n<.3&&d>16)t=0;if(n>.78)t++;
        px[y*W+x]=ink(p[clamp(t,0,5)]).v;em[y*W+x]=T.id===0?30:90;
      }
    }
    // Dressed kerb stones follow both banks, with moss, wet feet and a shadow on the water.
    for(const s of [0,1])for(let x=-3,k=0;x<W;k++){const n=9+floor(h2(k,s,5)*10),y=s?bankLow(clamp(x+n/2,0,W)):bankTop(clamp(x+n/2,0,W))-10,h=8+floor(h2(k,s,6)*2);ashlar(x,y,n,h,T.stone,k);if(!s)box(x+1,y+h-1,n-1,2,T.stone[1]);if(h2(k,s,7)>.7)clump(x+n*h2(k,s,8),y+(s?h-1:1),3+(k&1),2.6,T.leaf[T.id?(k&1?1:3):4]);if(!s)for(let i=0;i<n;i++)for(let j=0;j<4;j++)box(x+i,bankTop(clamp(x+i,0,W-1))+j,1,1,'#0a0d2a'+['60','48','30','18'][j]);x+=n}
    for(let i=0;i<120;i++){const x=rnd(W),y=984+rnd(76);box(x,y,5+rnd(13),1,p[4]+'b0')}
    if(T.id)for(let i=0;i<8;i++)lamp(95+i*192,1022,150,.5,T.id===1?[.25,.6,.85]:[.2,.6,.8]);
  }
  function floorAt(x,y,w,h,style){
    const p=T.floor;
    if(style==='plank'){
      box(x,y,w,h,p[0]);
      for(let j=0,k=0;j<h;j+=9,k++)for(let i=-(h2(k,x,2)*50|0),m=0;i<w;m++){
        const n=42+(h2(k,m,x+5)*46|0),l=max(0,i),r=min(w,i+n),b=min(8,h-j),q=h2(m,k,x+9)*.55+noise(x+l,y+j,150,6)*.7,t=q<.36?2:q>.86?4:3;
        if(r>l){box(x+l,y+j,r-l-1,b,p[t]);box(x+l,y+j,r-l-1,1,p[t+1]+'80');
          for(let u=0;u<(r-l)/13;u++){const v=h2(u,m*31+k,x);box(x+l+3+v*(r-l-12),y+j+2+(h2(u,k,m)*5|0),4+v*9,1,p[t-1]+'70')}
          if(h2(m,k,77)>.9&&r-l>20){oval(x+l+12,y+j+4,2,1,p[1])}
          if(r-l>8){dot(x+l+2,y+j+4,p[1]);dot(x+r-4,y+j+4,p[1])}}
        i+=n;
      }
      return;
    }
    const s=style==='marble'?(T.id===0?R.blue:T.id===1?R.violet:R.panel):style==='flag'?T.stone:style==='mosaic'?(T.gothic?T.floor:R.teal):p;
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      let c;const X=x+i,Y=y+j;
      if(style==='herring'){
        const o=floor(i/18),d=o&1?i%18:18-i%18,v=j+d,k=floor(v/8);c=i%18===0||v%8===0?s[1]:s[clamp(2+floor(h2(o,k,x)*2.2),2,4)];if(v%8===1&&h2(o,k,x+1)>.5)c=s[4];
      }else if(style==='marble'){
        const u=(i+j)/20,v=(i-j+900)/20,a=floor(u),b=floor(v),e=u-a<.07||v-b<.07;c=e?s[0]:s[(a+b)&1?1:2];if(!e&&abs(noise(X,Y,13,a*7+b)-.5)<.018)c=s[3];
      }else if(style==='hex'){
        const a=13,q=i/a*.667,r=j/a*.577-q*.5;let u=round(q),v=round(r),m=round(-q-r);const du=abs(u-q),dv=abs(v-r),dm=abs(m+q+r);if(du>dv&&du>dm)u=-v-m;else if(dv>dm)v=-u-m;
        const dx=i-u*1.5*a,dy=j-(v+u/2)*1.732*a,e=max(abs(dx)*.866+abs(dy)*.5,abs(dy)),t=h2(u,v,x);c=e>10.2?s[1]:e>9.2&&dy<0?s[4]:s[t<.18?2:t>.93?4:3];if(e<2.5&&t>.86)c=T.id===2?R.ice[4]:s[1];
      }else{ // irregular slabs
        const a=style==='mosaic'?9:23,u=floor(X/a),v=floor(Y/a*1.25);let d1=99,d2=99,id=0,by=0;
        for(let b=-1;b<2;b++)for(let n=-1;n<2;n++){const A=u+n,B=v+b,cx=(A+.15+h2(A,B,1)*.7)*a,cy=(B+.15+h2(A,B,2)*.7)*a/1.25,d=hypot(X-cx,(Y-cy)*1.2);if(d<d1){d2=d1;d1=d;id=h2(A,B,3);by=Y-cy}else if(d<d2)d2=d}
        const e=d2-d1;c=e<(a>9?1.7:1.1)?s[style==='flag'?0:1]:e<3.4&&by<0?s[4]:s[id<.25?2:id>.88&&a>9?4:style==='mosaic'?1+floor(id*3.4):3];if(style==='slab'&&e<1.3&&noise(X,Y,60,12)>.62)c=T.id===1?R.ice[2]:s[1];
      }
      px[Y*W+X]=ink(c).v;em[Y*W+X]=0;
    }
  }
  function hush(x,y,w,h,sides=true){ // contact shadow where floors meet walls
    for(let j=0;j<18;j++)box(x,y+j,w,1,'#170c26'+floor(120*(1-j/18)**1.5).toString(16).padStart(2,'0'));
    for(let i=0;i<(sides?12:0);i++)for(const u of [x+i,x+w-1-i])box(u,y,1,h,'#170c26'+floor(80*(1-i/12)**1.5).toString(16).padStart(2,'0'));
  }
  function beam(x,y,w,h=12,p=T.frame){
    box(x-1,y-1,w+2,h+2,p[0]);box(x,y,w,h,p[2]);box(x,y,w,h*.5,p[3]);box(x,y,w,1,p[5]);box(x,y+h-2,w,2,p[1]);
    for(let i=6;i<w-10;i+=19)box(x+i+(i*7)%9,y+3+(i%3),9,1,p[2]);
    for(let i=2;i<w;i+=54){box(x+i,y,6,h,T.trim[1]);box(x+i+1,y,4,h-1,T.trim[3]);box(x+i+1,y,1,h-1,T.trim[5])}
  }
  function column(x,y,h,b=7,p=T.frame){solid(y+h,10,()=>pillar(x,y,h,b,p))}
  function pillar(x,y,h,b,p){
    box(x-b-1,y,2*b+3,h+1,p[0]);row(x,y,b,p,h);
    for(const [j,n] of [[0,6],[6,3],[h-9,3],[h-6,6]]){const e=n>3?b+3:b+1;box(x-e-1,y+j-1,2*e+3,n+2,p[0]);box(x-e,y+j,2*e+1,n,n>3?p[3]:T.trim[3]);box(x-e,y+j,2*e+1,1,n>3?p[5]:T.trim[5])}
    if(T.id===2)lit(255,()=>box(x-1,y+14,2,h-30,R.ice[4]));
  }
  function eave(x,y,w){
    const p=T.top;box(x-7,y-1,w+14,22,p[0]);
    if(T.id===0)for(let k=0;k<3;k++)for(let i=-6+(k&1)*4;i<w+4;i+=9){const t=h2(i,k,x)>.8?4:h2(i,k,x)<.2?2:3;cut(x+i,y+k*6,8,8,p[1]);cut(x+i,y+k*6,8,7,p[t]);box(x+i+1,y+k*6,5,1,p[t+1]);box(x+i+1,y+k*6+5,6,1,p[t-1])}
    if(T.id===1){masonry(x-6,y,w+12,19,R.basalt,w);for(let i=0;i<w;i+=13+rnd(16)){const n=5+rnd(11);for(let j=0;j<n;j++){const b=(1-j/n)*4;box(x+i-b,y+19+j,2*b+1,1,R.basalt[j<3?2:3])}}}
    if(T.id===2)for(let i=-6;i<w+6;i+=26){box(x+i,y,25,18,R.blue[1]);for(let a=0;a<3;a++)for(let b=0;b<2;b++){box(x+i+1+a*8,y+1+b*9,7,8,R.blue[2]);box(x+i+1+a*8,y+1+b*9,7,1,R.blue[4]);line(x+i+2+a*8,y+7+b*9,x+i+6+a*8,y+3+b*9,R.blue[3])}}
    box(x-8,y+18,w+16,5,T.frame[0]);box(x-7,y+18,w+14,3,T.frame[4]);box(x-7,y+18,w+14,1,T.frame[5]);
    if(T.id===0)litter(x+w/2,y+5,w*.46,7,w/12,T.leaf.slice(0,3));
  }
  // The roof is lifted off for the viewer, its rim stays on the side walls: the same tiles, rock
  // or solar cells as over the back wall. x is the inner edge, side tells where the outside is.
  // Uses no dice, so nothing else on the map changes its place.
  function rim(x,y,h,w,side){
    const p=T.top,a=side<0?x-w:x,f=T.frame,out=side<0?a-1:a+w;
    for(let i=0;i<(side<0?5:9);i++)box(side<0?out-1-i:out+1+i,y+6,1,h-2,'#150c24'+['78','66','52','40','30','24','1a','10','08'][i]);
    box(a-1,y-1,w+2,h+2,p[0]);
    if(T.id===0)for(let k=0;k*6<w-2;k++)for(let j=-(k&1)*4;j<h;j+=9){
      const u=side<0?a+w-8-k*6:a+k*6,l=max(0,j),n=min(h,j+8)-l,r=h2(j,k,x),t=r>.8?4:r<.2?2:3;if(n<2)continue;
      const b=max(a,u),e=min(a+w,u+8)-b;box(b,y+l,e,n,p[t-(k?1:0)]);box(b,y+l,e,1,p[t+1-(k?1:0)]);box(b,y+l+n-1,e,1,p[1]);box(side<0?b:b+e-1,y+l,1,n,p[1]);
    }
    if(T.id===1){masonry(a,y,w,h,R.basalt,x);if(w>9)for(let j=16;j<h-10;j+=38+floor(h2(j,x,5)*30))lit(170,()=>gem(a+w/2+(h2(j,x,6)-.5)*4,y+j,7+floor(h2(j,x,7)*4),h2(j,x,8)<.5?R.violet:R.ice))}
    if(T.id===2)for(let j=0;j<h;j+=26){const n=min(25,h-j);box(a,y+j,w,n,R.blue[1]);for(let b=0;b*8+7<n;b++)for(let c=0;c*7+5<w;c++){const u=a+1+c*7,m=min(6,a+w-1-u);box(u,y+j+1+b*8,m,7,R.blue[2]);box(u,y+j+1+b*8,m,1,R.blue[4])}}
    // The beam that carries the rim, towards the room.
    const v=side<0?x-1:x;box(side<0?v-1:v,y,3,h,f[0]);box(v,y,2,h,f[4]);box(v,y,1,h,f[5]);
  }
  // Outer walls stand on the stone base without a gap: a corner post, the wall and small windows.
  function footing(a,b,y,low){
    masonry(a,y,b-a,low-y,T.stone,round(a)+3);for(let j=0;j<4;j++)box(a,y+j,b-a,1,'#150c24'+['90','68','40','20'][j]);
  }
  function vents(a,b,y){
    const n=max(1,floor((b-a)/64)),c=T.id===0?R.amber:T.id===1?R.violet:R.ice;
    for(let i=0;i<n;i++){
      const x=round(a+(i+.5)*(b-a)/n);
      box(x-6,y+4,13,11,T.stone[0]);cut(x-6,y+3,13,3,T.stone[4]);
      lit(200,()=>{cut(x-4,y+6,9,8,c[3]);box(x-3,y+6,7,3,c[5]);box(x-3,y+9,7,2,c[4])});
      box(x,y+6,1,8,T.frame[1]);box(x-4,y+10,9,1,T.frame[1]);box(x-6,y+14,13,2,T.stone[5]);
    }
  }
  function wall(x,y,w,h,style){
    const p=T.wall;box(x,y,w,h,p[0]);
    if(style==='stone'||style==='rock')masonry(x,y,w,h,T.stone,round(x));
    else if(style==='timber'){
      for(let j=0;j<h-34;j+=2)for(let i=0;i<w;i+=2){const n=noise(x+i,y+j,16,4)+j/h*.35;box(x+i,y+j,2,2,p[n>.95?2:n<.32?4:3])}
      for(let i=0;i<w-8;i+=min(46,w-9)){box(x+i,y,8,h-30,T.frame[0]);box(x+i+1,y,6,h-30,T.frame[2]);box(x+i+1,y,2,h-30,T.frame[4])}
    }else if(style==='panel'||style==='hull'){
      const q=style==='panel'?T.wood:p;for(let i=0;i<w;i+=28){const n=min(27,w-i);cut(x+i,y+2,n,h-36,q[1]);cut(x+i+1,y+3,n-2,h-38,q[3]);box(x+i+2,y+3,n-4,1,q[5]);cut(x+i+5,y+8,n-10,h-48,q[2]);box(x+i+5,y+h-41,n-10,1,q[4])}
    }
    if(style!=='stone'&&style!=='rock'){const q=T.wood;box(x,y+h-34,w,34,q[0]);for(let i=0;i<w;i+=17){const n=min(16,w-i);box(x+i,y+h-31,n,28,q[2]);box(x+i,y+h-31,1,28,q[4]);cut(x+i+4,y+h-27,n-8,20,q[1]);cut(x+i+5,y+h-26,n-10,18,q[3])}box(x,y+h-35,w,4,q[4]);box(x,y+h-35,w,1,q[5]);box(x,y+h-4,w,4,q[1])}
    for(let j=0;j<16;j++)box(x,y+j,w,1,'#150c24'+floor(110*(1-j/16)).toString(16).padStart(2,'0'));
  }
  // Raised floor with chamfered corners and a lit front edge.
  // The stage of the leaders keeps its outline in every world: a joiner's dais of oak with brass
  // corners, a platform of polished basalt with veins of light, a deck of glass plates over cables.
  function stage(x,y,w,h,ch,rise,p=T.frame){
    const at=j=>max(0,ch-min(j,h-1-j)),id=T.id;
    for(let j=0;j<h;j++){const a=at(j);box(x+a-3,y+j+rise+5,w-2*a+12,1,'#150c2430')}
    for(let k=rise;k>0;k--)for(let j=h-ch-1;j<h;j++){const a=at(j);box(x+a,y+j+k,w-2*a,1,k===rise?p[0]:k>rise-2?p[1]:p[2])}
    for(let j=0;j<h;j++){const a=at(j);box(x+a-1,y+j,w-2*a+2,1,p[0]);box(x+a,y+j,w-2*a,1,T.trim[2]);box(x+a+1,y+j,w-2*a-2,1,T.trim[4])}
    const inner=j=>max(3,at(j)+1);
    if(id===0){
      for(let j=3;j<h-3;j++){const a=inner(j);box(x+a,y+j,w-2*a,1,p[(j-3)%8===7?1:(j-3)%8?3:4]);if((j-3)%8===2)for(let i=0;i<5;i++)box(x+a+8+h2(i,j,3)*(w-2*a-30),y+j,16,1,p[2])}
      for(const [o,c] of [[8,1],[9,3],[10,4]])for(let j=o;j<h-o;j++){const a=inner(j)+o-3,e=j===o||j===h-o-1;if(e)box(x+a,y+j,w-2*a,1,R.gold[c]);else{box(x+a,y+j,1,1,R.gold[c]);box(x+w-a-1,y+j,1,1,R.gold[c])}}
      for(const s of [-1,1])for(const [b,k] of [[24,1],[h-30,-1]]){const u=x+w/2+s*(w/2-21);for(let i=0;i<6;i++){const q=i/5*1.5;diamond(u-s*sin(q)*11,y+b+k*(cos(q)*11-8),2,1,R.gold[i%2?3:4])}diamond(u,y+b,3,3,R.gold[2]);diamond(u,y+b,2,2,R.crimson[3]);dot(u,y+b,paper)}
    }else if(id===1){
      for(let j=3;j<h-3;j++){const a=inner(j);box(x+a,y+j,w-2*a,1,p[j%23===22?1:j%23?3:4])}
      for(let j=3;j<h-3;j+=23)for(let i=0;i<9;i++){const u=x+16+i*31+(j%2?13:0),e=min(22,h-3-j);if(u>x+inner(j)+3&&u<x+w-inner(j+e-1)-3){box(u,y+j,1,e,p[1]);box(u+1,y+j,1,e,p[4])}}
      for(let i=0;i<150;i++){const j=5+rnd(h-12),a=inner(j)+3;box(x+a+rnd(w-2*a-4),y+j,1+rnd(3),1,p[2+rnd(2)*2])}
      lit(190,()=>{for(const s of [-1,1])for(const [b,k] of [[20,1],[62,-1],[84,1]]){let u=x+w/2+s*(w/2-9),v=y+b;for(let i=0;i<5;i++){const c=u-s*(4+rnd(4)),d=v+k*(1+rnd(5));line(u,v,c,d,i<2?R.ice[4]:R.ice[3]);u=c;v=d}}});
    }else{
      for(let j=3;j<h-3;j++){const a=inner(j);box(x+a,y+j,w-2*a,1,(j-3)%28===27?p[0]:(j-3)%28===0?p[4]:R.slate[(j-3)%28<14?3:2])}
      for(let j=3;j<h-3;j+=28)for(let i=0;i<9;i++){const u=x+13+i*28.8,e=min(27,h-3-j);if(u>x+inner(j)+2&&u<x+w-inner(j+e-1)-2){box(u,y+j,1,e,p[0]);box(u+1,y+j,1,e,p[4]);rivet(u+4,y+j+3,p);rivet(u+4,y+j+e-5,p)}}
      lit(215,()=>{for(const s of [-1,1]){const u=x+w/2+s*(w/2-14);for(let k=0;k<3;k++){const c=[R.ice[4],R.amber[4],R.pink[4]][k];line(u-s*k*4,y+26,u-s*k*4,y+58+k*7,c);line(u-s*k*4,y+58+k*7,u-s*(k*4+10),y+68+k*7,c);oval(u-s*(k*4+10),y+68+k*7,2,1,paper);oval(u-s*k*4,y+25,1,1,paper)}}});
    }
    for(let j=3;j<h-3;j++){const a=inner(j);box(x+a,y+j,2,1,p[5]);box(x+w-a-2,y+j,2,1,p[1])}
    lit(255,()=>{for(let i=x+ch+8;i<x+w-ch-6;i+=22){box(i,y+h+rise-4,7,2,T.id===2?R.ice[4]:'#ffc65c');dot(i+2,y+h+rise-4,paper)}});
    for(let i=x+30;i<x+w;i+=64)lamp(i,y+h+rise+2,52,.4);
  }

  // ── Working places ─────────────────────────────────────────────────────
  // Every craft has a floor of its own and a low stand behind it. The world sets the material:
  // brass and wood, rough stone with light in it, plates with light strips. v = craft * 3 + world,
  // crafts: smith, mage, engineer, alchemist, stargazer, druid, scribe.
  const tones=[R.iron,R.violet,R.slate,R.teal,R.blue,R.green,R.crimson];
  function disc(x,y,a,b,fn){for(let j=-floor(b);j<=b;j++){const n=floor(a*sqrt(1-(j/b)**2));for(let i=-n;i<=n;i++){const c=fn(i,j,(i/a)**2+(j/b)**2);if(c)box(x+i,y+j,1,1,c)}}}
  const around=(x,y,a,b,n,fn,from=0)=>{for(let i=0;i<n;i++){const q=from+i*2*PI/n;fn(x+cos(q)*a,y+sin(q)*b,i,q)}};
  Object.assign(P,{
    site(x,y,v,a=54,b=25){
      const craft=floor(v/3),id=v%3,p=craft===6?[R.crimson,R.teal,R.blue][id]:tones[craft],e=[R.amber,craft===0?R.lava:R.ice,craft===0?R.amber:R.ice][id],k=a/54;
      oval(x+1,y+3,a+1,b+1,'#150c2455');
      // Rim
      if(id===0){oval(x,y,a,b,R.walnut[0]);oval(x,y,a-1,b-1,R.walnut[4]);oval(x,y+1,a-1,b-2,R.walnut[2]);oval(x,y,a-4,b-3,R.gold[1]);oval(x,y,a-5,b-3.4,R.gold[3]);around(x,y,a-2.5,b-1.8,12,(u,w)=>dot(u,w,R.gold[5]),.13)}
      if(id===1){const n=round(26*k);oval(x,y,a-1,b-1,R.basalt[0]);around(x,y,a-3,b-2,n,(u,w,i)=>ball(u,w,4.4+h2(i,craft,4)*1.6,2.8+h2(i,craft,5),R.basalt,.1));lit(170,()=>hoop(x,y,a-9,b-5.4,e[3]))}
      if(id===2){oval(x,y,a,b,R.hull[0]);oval(x,y,a-1,b-1,R.hull[4]);oval(x,y+1,a-1,b-2,R.hull[2]);oval(x,y,a-5,b-3.4,R.hull[0]);lit(220,()=>around(x,y,a-3,b-2,72,(u,w,i)=>{if(i%6<4)box(u-1,w,2,1,e[4])}))}
      const A=a-(id===1?10:6),B=b-(id===1?6:4);
      if(craft===0){ // scorched forge plates around a glowing ring of embers & brass rivets
        disc(x,y,A,B,(i,j,r)=>{const q=(Math.atan2(j/B,i/A)/PI+1)*6,s=q-floor(q);return r>.42&&(s<.035||s>.965)||r>.4&&r<.44?p[0]:r<.4?p[id===2?2:1]:s<.09?p[4]:h2(i,j,3)>.94?p[1]:r>.42&&r<.5?p[1]:p[2+(floor(q)&1)]});
        lit(215,()=>{hoop(x,y,A*.5,B*.5,e[2],2);around(x,y,A*.5,B*.5,18,(u,w,i)=>box(u-1,w,2+i%2,1,e[3+i%3%2]));for(let i=0;i<6;i++){const q=i*PI/3+.3;line(x+cos(q)*A*.16,y+sin(q)*B*.16,x+cos(q)*A*.44,y+sin(q)*B*.44,e[3])}});
        around(x,y,A*.84,B*.84,12,(u,w)=>{box(u-1,w,2,1,R.iron[0]);dot(u,w,id===2?R.ice[4]:R.copper[4])},.26);
        for(let i=0;i<9;i++){const u=h2(i,craft,7)*2-1,w=h2(i,craft,8)*2-1;oval(x+u*A*.62,y+w*B*.6,3,1,'#150c2440')}
        lamp(x,y,64*k,.34,id===2?[1,.75,.4]:amberGlow);
      }else if(craft===1){ // a drawn arcane circle: seven jewel points, double rings & runes
        disc(x,y,A,B,(i,j,r)=>r>.74?p[1]:r<.22?p[3]:h2(i,j,6)>.965?p[3]:(i*3+j*7&15)===0?p[1]:p[2]);
        const pts=[];around(x,y,A*.82,B*.82,7,(u,w)=>pts.push([u,w]),-PI/2);
        const fine=()=>{for(let i=0;i<7;i++){const [u,w]=pts[i],[c,d]=pts[(i+3)%7];line(u,w,c,d,id===0?R.pink[3]:e[3])}hoop(x,y,A*.86,B*.86,id===0?R.gold[3]:e[3]);hoop(x,y,A*.36,B*.36,id===0?R.gold[4]:e[4]);for(const [u,w] of pts){oval(u,w,3,2,p[0]);oval(u,w,2,1,id===0?R.gold[4]:e[5]);dot(u,w,paper)}art(x-5,y-5,emblems.star,id===0?R.gold:e)};
        if(id)lit(210,fine);else lit(120,fine);
        around(x,y,A*.95,B*.95,21,(u,w,i)=>art(u-1,w-1,[['3.3','.3.','3.3'],['.3.','333','.3.'],['33.','.3.','.33']][i%3],id===0?R.pink:e));
        lamp(x,y,60*k,.3,[.75,.5,1]);
      }else if(craft===2){ // precision blueprint grid, planetary brass/cyan gear & cardinal sensor pips
        disc(x,y,A,B,(i,j,r)=>(i+600)%9===0||(j+600)%5===0?p[2]:p[1]);
        const c=id===0?R.gold:e;around(x,y,A*.62,B*.62,14,(u,w)=>{box(u-3,w-1,7,4,p[0]);box(u-2,w-1,5,3,c[3])});oval(x,y,A*.6,B*.6,p[0]);oval(x,y,A*.58,B*.57,c[2]);oval(x,y,A*.57,B*.52,c[3]);oval(x,y,A*.42,B*.4,p[0]);oval(x,y,A*.4,B*.37,p[2]);
        around(x,y,A*.92,B*.92,48,(u,w,i)=>box(u,w-(i%6?0:1),i%6?1:2,i%6?1:3,c[i%6?3:5]));
        around(x,y,A*.4,B*.38,6,(u,w)=>line(x,y,u,w,c[2]),.3);oval(x,y,6,3,c[4]);oval(x,y,2,1,p[0]);
        const pips=()=>around(x,y,A*.82,B*.82,4,(u,w)=>{oval(u,w,3,2,p[0]);dot(u,w,id===2?R.ice[5]:R.amber[5])});
        if(id)lit(210,pips);else pips();
      }else if(craft===3){ // glazed apothecary tiles, warm brass drain grate, colourful spills & chalk arc
        const q=[R.cream,R.basalt,R.panel][id];
        disc(x,y,A,B,(i,j)=>{const u=i+j*2+800,w=i-j*2+800,s=u%16<1||w%16<1;return s?p[0]:(floor(u/16)+floor(w/16))&1?q[id===1?3:3+(u%16<3?1:0)]:p[u%16<3?3:2]});
        hoop(x,y,A*.74,B*.74,id===0?R.cream[4]+'88':e[3]+'90');
        for(const [i,c] of [[0,R.pink],[1,R.green],[2,R.violet],[3,R.amber]]){const u=x+[-.55,.15,.52,-.22][i]*A,w=y+[.42,-.55,.36,-.44][i]*B,draw=()=>{oval(u,w,6-i%3,2,c[2]+'d0');oval(u-1,w-1,3,1,c[4]+'d8');dot(u-1,w-1,c[5])};if(id)lit(175,draw);else draw()}
        const dr=id===0?R.copper:id===1?R.iron:R.hull;
        oval(x,y,10,5,dr[0]);oval(x,y,9,4,dr[3]);oval(x,y,7,3,dr[1]);for(let i=-6;i<7;i+=3)box(x+i,y-2,1,5,dr[4]);
        lit(170,()=>dot(x+2,y,R.green[4]));
      }else if(craft===4){ // deep midnight nebula sky, golden zodiac ticks & glowing constellation
        disc(x,y,A,B,(i,j,r)=>{const m=noise(i+700+j*.6,j*2+300,17,41);return m>.68&&r<.78?p[3]:m>.56&&r<.84?p[2]:p[id===1?0:1]});
        const c=id===0?R.gold:e;for(const [u,w] of [[.9,.9],[.62,.62],[.34,.34]])hoop(x,y,A*u,B*w,u===.62?p[3]:c[u>.8?3:2]);
        around(x,y,A*.9,B*.9,24,(u,w,i)=>{if(i%2)dot(u,w,c[5]);else line(u,w,x+(u-x)*.9,y+(w-y)*.9,c[3])});
        lit(215,()=>{for(let i=0;i<28;i++){const q=i*2.4,r=sqrt((i+.5)/28)*.84;dot(x+cos(q)*A*r,y+sin(q)*B*r,i%4?p[5]:paper)}const w=[[-.62,.1],[-.36,-.36],[-.08,-.2],[.2,-.5],[.5,-.16],[.42,.34]].map(([i,j])=>[x+i*A,y+j*B]);w.forEach(([i,j],n)=>{if(n)line(...w[n-1],i,j,p[4]);shine(i,j,n%2?paper:c[4],1)})});
        art(x-5,y+B*.42-5,emblems.moon,c);
      }else if(craft===5){ // lush mossy glade, carved stepping stones, flowers & mini-mushrooms
        const g=id===0?R.green:id===1?R.teal:R.green;disc(x,y,A,B,(i,j)=>{const m=noise(i+500,j*2+500,9,17)+h2(i,j,9)*.24;return g[m>.9?4:m>.58?3:m>.28?2:1]});
        for(const [i,j,r] of [[-.32,.12,8],[.02,-.08,9],[.36,.1,7]]){oval(x+i*A,y+j*B+1,r,3.5,'#150c2444');ball(x+i*A,y+j*B,r,3.4,T.path,-.2);hoop(x+i*A,y+j*B,r*.45,1.4,id===0?R.olive[4]:R.ice[4])}
        around(x,y,A*.86,B*.84,18,(u,w,i)=>{if(i%18===4||i%18===5)return;clump(u,w,3,id===1?2.7:3,g);const c=[[R.pink,R.amber,R.crimson],[R.ice,R.pink,R.violet],[R.amber,R.ice,R.pink]][id][i%3],f=()=>{box(u-1,w-3,3,1,c[4]);box(u,w-4,1,3,c[4]);dot(u,w-3,c[5])};if(id===1)lit(210,f);else f()},.1);
        if(id===0)for(const [u,w] of [[-.52,-.34],[.48,-.3]]){box(x+u*A,y+w*B-2,2,3,R.cream[4]);oval(x+u*A+1,y+w*B-3,3,1.5,R.crimson[3]);dot(x+u*A,y+w*B-3,paper)}
        if(id===1)lit(190,()=>{for(let i=0;i<16;i++)dot(x+(h2(i,3,2)*2-1)*A*.72,y+(h2(i,4,2)*2-1)*B*.62,R.ice[4])});
        if(id===2)lit(210,()=>hoop(x,y,A*.64,B*.64,R.ice[4]));
      }else{ // woven scholar's medallion with ornate border & open illuminated codex
        const q=id===0?R.gold:id===1?R.pink:R.ice;disc(x,y,A,B,(i,j,r)=>r>.7&&r<.76||r>.5&&r<.53?q[3]:r>.76?p[2]:(i+j*2&7)===0?p[3]:p[r<.5?1:2]);
        around(x,y,A*.93,B*.93,28,(u,w,i)=>i%2?dot(u,w,q[4]):diamond(u,w,2,1,q[4]));
        for(const s of [-1,1])for(let j=0;j<9;j++)for(let i=1;i<15;i++){const c=j===0||j===8||i===14?R.cream[2]:(j%3===2&&i>2&&i<12)?R.cream[2]:R.cream[s<0?4:5];box(x+s*i,y-5+j-round(2*sin(i/14*PI)*.8),1,1,c)}box(x,y-5,1,10,R.crimson[2]);box(x+1,y+4,2,3,R.crimson[4]);dot(x-7,y-2,R.gold[4]);
      }
    },
    // Sculpted craft workbenches and bespoke apparatus — one unique piece per craft and world.
    booth(x,y,v){
      const craft=floor(v/3),id=v%3,glowing=fn=>id?lit(210,fn):fn();
      const wood=T.gothic?R.walnut:id===0?R.oak:id===1?R.basalt:R.hull,dark=T.gothic?R.iron:id===0?R.walnut:id===1?R.basalt:R.slate,trim=T.gothic?R.copper:id===0?R.gold:R.ice;
      const accent=[R.amber,R.violet,R.amber,R.teal,R.blue,R.pink,R.ice][craft];
      // Distinct furniture bases per craft (drawer workbench, tapered altar, arched table, open slatted rack).
      const bench=(W,H,topP=wood,bodyP=dark,style='drawer',cloth=null)=>{
        const l=x-W,r=x+W,top=y-H;
        cast(l-1,y,W*2+2,7);
        if(id===0){
          if(style==='altar'){
            // Carved stepped altar pedestal instead of two table legs
            box(x-W*.72,y-4,round(W*1.44),5,R.walnut[0]);box(x-W*.68,y-3,round(W*1.36),3,R.walnut[3]);
            box(x-W*.56,top+5,round(W*1.12),H-8,R.walnut[0]);box(x-W*.52,top+6,round(W*1.04),H-10,R.walnut[2]);
            for(const s of [-1,1]){turned(x+s*(W-4),y,H-3,R.walnut,2);dot(x+s*(W-4),top+5,R.gold[4])}
            slab(l-2,top+6,W*2+4,4,6,topP);
          }else if(style==='arch'){
            // Graceful turned-leg astronomer's bureau with arched apron & rolled chart below
            for(const u of [l+3,r-4])turned(u,y,H-4,R.walnut,2);
            skin(l+3,top+5,W*2-6,6,bodyP,1);box(l+8,top+10,W*2-16,1,bodyP[0]);
            box(x-13,y-8,26,4,R.walnut[0]);box(x-12,y-7,24,2,R.cream[4]);box(x-1,y-7,2,2,R.crimson[3]);
            slab(l-2,top+6,W*2+4,4,6,topP);
          }else if(style==='slat'){
            // Rustic open-frame gardener's potting bench with lower timber shelf
            for(const u of [l+2,r-6]){box(u,top+5,5,H-4,R.wood[0]);box(u+1,top+5,3,H-5,R.wood[3]);box(u+1,top+5,1,H-5,R.wood[5])}
            skin(l+5,y-6,W*2-10,4,R.wood,2);box(l+5,y-3,W*2-10,1,R.wood[0]);
            slab(l-2,top+5,W*2+4,4,5,topP);
          }else{
            for(const u of [l+2,r-6]){box(u,top+6,5,H-5,R.walnut[0]);box(u+1,top+6,3,H-6,R.walnut[3]);box(u+1,top+6,1,H-6,R.walnut[5])}
            box(l+6,y-7,W*2-12,3,R.walnut[0]);box(l+6,y-6,W*2-12,2,R.walnut[3]);
            skin(l+3,top+5,W*2-6,8,bodyP,2);box(l+3,top+13,W*2-6,1,bodyP[0]);
            for(const u of [x-W*.45,x+W*.45]){box(u-6,top+7,12,5,bodyP[0]);box(u-5,top+8,10,3,bodyP[3]);dot(u,top+9,R.gold[4])}
            slab(l-2,top+6,W*2+4,4,6,topP);
          }
        }else if(id===1){
          if(style==='altar'){
            slab(l+2,y,W*2-4,4,4,R.basalt);box(l+7,top+6,W*2-14,H-9,R.basalt[0]);box(l+8,top+7,W*2-16,H-11,R.basalt[2]);
            lit(205,()=>{art(x-5,top+8,emblems.star,R.violet);box(l+11,y-5,W*2-22,1,R.ice[4])});
            slab(l-2,top+6,W*2+4,5,6,R.basalt);
          }else if(style==='arch'){
            for(const u of [l+3,r-8]){box(u,top+6,6,H-5,R.basalt[0]);box(u+1,top+6,4,H-6,R.basalt[3])}
            box(l+8,top+6,W*2-16,6,R.basalt[1]);lit(190,()=>box(l+10,top+9,W*2-20,1,R.blue[4]));
            slab(l-2,top+6,W*2+4,5,6,R.basalt);
          }else{
            for(const u of [l+2,r-8]){box(u,top+6,7,H-5,R.basalt[0]);box(u+1,top+6,5,H-6,R.basalt[2]);box(u+1,top+6,2,H-6,R.basalt[4])}
            box(l+8,top+6,W*2-16,H-9,R.basalt[0]);box(l+9,top+7,W*2-18,H-11,R.basalt[1]);
            lit(185,()=>box(l+12,top+10,W*2-24,1,accent[3]));
            slab(l-2,top+6,W*2+4,5,6,R.basalt);
            for(let i=l+2;i<r-2;i+=8)dot(i,top+1,R.basalt[5]);
          }
        }else{
          if(style==='altar'){
            cut(x-W*.65,top+6,round(W*1.3),H-6,R.hull[0]);box(x-W*.6,top+7,round(W*1.2),H-8,R.slate[1]);
            lit(230,()=>{box(x-W*.45,top+9,round(W*.9),2,accent[4]);box(x-W*.5,y-4,round(W),1,R.ice[4])});
            slab(l-2,top+6,W*2+4,4,6,R.panel);
          }else if(style==='slat'){
            // Open tubular hydroponic rack frame
            for(const u of [l+2,r-6])pipe(u,top+5,5,H-4,R.hull);
            box(l+6,y-6,W*2-12,3,R.hull[0]);box(l+6,y-5,W*2-12,2,R.hull[3]);
            lit(215,()=>box(l+8,y-5,W*2-16,1,R.pink[4]));
            slab(l-2,top+5,W*2+4,4,5,R.panel);
          }else if(style==='arch'){
            for(const u of [l+4,r-9])pipe(u,top+6,5,H-5,R.hull);
            cut(l+9,top+6,W*2-18,7,R.hull[0]);box(l+10,top+7,W*2-20,5,R.blue[1]);
            lit(225,()=>box(l+12,top+9,W*2-24,1,R.ice[4]));
            slab(l-2,top+6,W*2+4,4,6,R.panel);
          }else{
            for(const u of [l+2,r-6])pipe(u,top+6,5,H-5,R.hull);
            cut(l+6,top+6,W*2-12,H-9,R.hull[0]);box(l+7,top+7,W*2-14,H-11,R.slate[1]);
            lit(225,()=>{box(l+9,y-5,W*2-18,1,accent[4]);box(l+10,top+9,6,2,accent[3]);box(r-16,top+9,6,2,R.amber[4])});
            slab(l-2,top+6,W*2+4,4,6,R.panel);
          }
        }
        if(cloth){
          const cw=round(W*.44);
          box(x-cw-1,top+1,cw*2+2,H-3,cloth[0]);box(x-cw,top+2,cw*2,H-5,cloth[2]);box(x-cw+2,top+2,cw*2-4,H-6,cloth[3]);
          box(x-cw,top+H-5,cw*2,2,trim[4]);box(x-cw,top+2,cw*2,1,cloth[4]);
          for(let i=-cw+2;i<cw-1;i+=4)dot(x+i,top+H-3,trim[5]);
        }
        return top;
      };

      if(craft===0){ // Smith: heavy forge workbench with vise, glowing blade on tongs & hammer rack
        const top=bench(26,18,id===0?R.walnut:wood,id===0?R.iron:dark);
        // Quenching pail tucked underneath
        box(x-15,y-9,9,9,R.iron[0]);box(x-14,y-8,7,7,R.iron[2]);box(x-13,y-8,5,2,T.water[3]);
        // Left: bench vise & swage block
        box(x-24,top-8,11,9,R.iron[0]);box(x-23,top-7,9,7,R.iron[3]);box(x-23,top-7,9,2,R.iron[5]);
        box(x-26,top-4,4,2,R.gold[4]);dot(x-26,top-4,paper);
        // Centre: glowing forged blade resting across tongs
        line(x-10,top-1,x+11,top-6,R.iron[0],4);
        lit(235,()=>{line(x-9,top-1,x+10,top-6,R.lava[3],2);line(x-4,top-2,x+7,top-5,R.lava[5],1)});
        box(x-13,top-2,4,4,R.oak[3]);box(x-11,top-4,2,6,R.gold[4]);
        // Right: mini ember brazier + leaning forging hammers
        cut(x+12,top-9,13,10,R.iron[0]);box(x+13,top-8,11,8,R.iron[2]);
        lit(240,()=>{oval(x+18,top-9,5,2,R.lava[3]);oval(x+18,top-10,3,1,R.lava[5]);dot(x+17,top-12,R.amber[5]);dot(x+20,top-14,R.lava[4])});
        for(const [u,h] of [[x+4,16],[x+8,13]]){box(u,top-h,2,h,R.oak[3]);box(u-2,top-h-3,6,4,R.iron[0]);box(u-1,top-h-2,4,2,R.iron[4])}
        lamp(x+18,top-10,48,.36,amberGlow);
      }else if(craft===1){ // Mage: carved arcane lectern-altar / rune shrine / quantum containment console
        const cloth=id===0?R.violet:null;
        const top=bench(26,20,id===0?R.walnut:wood,id===0?R.walnut:dark,'altar',cloth);
        // Left flank (wide enough to frame an agent standing in front): floating crystal / prism / plasma core
        const cx=x-18,cy=top-15;
        if(id===0){
          tube(cx,top+1,2,7,R.gold);oval(cx,top+1,5,2,R.gold[3]);
          lit(230,()=>{hoop(cx,cy,7,7,R.gold[4]);hoop(cx,cy,9,3,R.gold[3]);diamond(cx,cy,4,6,R.violet[0]);diamond(cx,cy,3,5,R.violet[3]);diamond(cx-1,cy-1,1,3,R.pink[5]);shine(cx+5,cy-7,paper,1)});
          lamp(cx,cy,52,.42,[.78,.45,1]);
        }else if(id===1){
          box(cx-5,top-4,11,5,R.basalt[0]);box(cx-4,top-3,9,3,R.basalt[3]);
          lit(235,()=>{oval(cx,top-4,4,1,R.ice[4]);gem(cx,cy+7,14,R.violet);diamond(cx,cy-2,4,6,R.ice[4]);dot(cx,cy-3,paper);shine(cx-6,cy-4,R.pink[4],1)});
          lamp(cx,cy,56,.46,[.6,.55,1]);
        }else{
          cut(cx-7,top-4,15,5,R.hull[0]);box(cx-6,top-3,13,3,R.hull[3]);
          lit(240,()=>{hoop(cx,cy,8,8,R.ice[4]);hoop(cx,cy,9,3,R.violet[4]);ball(cx,cy,4,4,R.violet,.5);dot(cx-1,cy-1,paper);shine(cx+6,cy-6,R.ice[5],1)});
          lamp(cx,cy,58,.46,[.55,.78,1]);
        }
        // Centre: tilted open illuminated grimoire / rune tablet / backlit keyboard
        if(id<2){
          box(x-3,top-8,16,9,dark[0]);box(x-2,top-7,14,7,dark[3]);
          cut(x-2,top-10,7,9,R.cream[4]);cut(x+5,top-10,7,9,R.cream[5]);
          for(let i=0;i<3;i++){box(x,top-8+i*2,4,1,id?R.ice[3]:R.violet[2]);box(x+6,top-8+i*2,4,1,id?R.pink[3]:R.cream[2])}
          box(x+4,top-9,2,10,R.crimson[3]);
        }else{
          cut(x-4,top-6,15,7,R.hull[0]);box(x-3,top-5,13,5,R.slate[1]);
          lit(220,()=>{for(let i=0;i<5;i++)box(x-2+i*2.5,top-4,2,1,[R.ice[4],R.violet[4],R.amber[4]][i%3]);box(x-2,top-2,9,1,R.ice[3])});
        }
        // Right flank: melting candles / twin crystals / vertical energy capacitor
        if(id===0){wax(x+18,top+1,11);wax(x+23,top+2,7);ball(x+13,top-2,3,3,R.teal,.5)}
        else if(id===1){gem(x+18,top+1,15,R.ice);gem(x+23,top+2,10,R.pink);lamp(x+20,top-7,38,.34,[.45,.85,1])}
        else{
          cut(x+15,top-18,9,19,R.hull[0]);box(x+16,top-17,7,17,R.slate[1]);
          lit(235,()=>{for(let j=0;j<5;j++)box(x+17,top-4-j*3,5,2,j<2?R.green[4]:j<4?R.ice[4]:R.amber[4])});
          lamp(x+19,top-10,38,.34,[.4,.9,1]);
        }
      }else if(craft===2){ // Engineer: drafting table with blueprint, brass gear assembly & articulated arm/lamp
        const top=bench(26,19,id===0?R.oak:wood,dark);
        // Left: pinned blueprint / circuit board / glowing diagnostic slate
        cut(x-23,top-10,20,12,id===0?R.blue[0]:R.hull[0]);box(x-22,top-9,18,10,id===2?R.slate[1]:R.blue[2]);
        const bp=()=>{for(let i=0;i<3;i++)box(x-20,top-7+i*3,11-i*2,1,id===0?paper:R.ice[4]);hoop(x-10,top-4,3,3,id===0?R.gold[4]:R.amber[4]);line(x-21,top-2,x-14,top-8,id===0?R.gold[3]:R.ice[3])};
        glowing(bp);
        // Centre: clockwork brass gear mechanism / spinning crystal flywheel / articulated mini-arm
        if(id<2){
          const gCol=id===0?R.gold:R.ice,gCol2=id===0?R.copper:R.pink;
          box(x-2,top-4,15,5,dark[0]);box(x-1,top-3,13,3,dark[3]);
          const gears=()=>{art(x-1,top-16,emblems.gear,gCol);art(x+7,top-12,emblems.gear,gCol2)};
          glowing(gears);
          if(id===0){box(x-4,top-1,2,4,R.copper[3]);box(x+12,top-5,3,6,R.copper[4]);dot(x+13,top-6,R.gold[5])}
        }else{
          // Mini articulated yellow/steel robot calibration arm
          box(x-1,top-4,9,5,R.hull[0]);box(x,top-3,7,3,R.orange[3]);
          line(x+3,top-4,x-1,top-15,R.hull[0],4);line(x+3,top-4,x-1,top-15,R.amber[4],2);
          line(x-1,top-15,x+9,top-18,R.hull[0],4);line(x-1,top-15,x+9,top-18,R.amber[4],2);
          oval(x-1,top-15,2,2,R.hull[4]);lit(235,()=>{box(x+9,top-18,3,3,R.ice[5]);line(x+11,top-15,x+13,top-6,R.ice[4])});
          lamp(x+11,top-12,42,.36,[.45,.88,1]);
        }
        // Right: arched brass desk lamp / glowing lens / oscilloscope readout
        if(id===0){
          box(x+17,top-2,6,3,R.gold[2]);line(x+20,top-2,x+23,top-16,R.gold[3],2);line(x+23,top-16,x+16,top-18,R.gold[4],2);
          box(x+13,top-19,6,4,R.copper[2]);lit(245,()=>{box(x+14,top-16,4,2,R.amber[5]);dot(x+15,top-15,paper)});
          lamp(x+16,top-14,50,.42,amberGlow);
        }else if(id===1){
          gem(x+19,top+1,15,R.amber);gem(x+14,top+2,8,R.ice);lamp(x+18,top-8,46,.38,[1,.75,.4]);
        }else{
          cut(x+13,top-14,12,13,R.hull[0]);box(x+14,top-13,10,11,R.slate[1]);
          lit(235,()=>{for(let i=0;i<4;i++)box(x+15+i*2,top-5-(i*3%6),2,(i*3%6)+2,i%2?R.ice[4]:R.green[4]);box(x+15,top-11,8,1,R.amber[4])});
          lamp(x+19,top-9,40,.34,[.4,.9,1]);
        }
      }else if(craft===3){ // Alchemist: copper alembic still + glass condenser coil / bioreactor + microscope
        const top=bench(27,19,id===0?R.oak:wood,dark);
        if(id===0){
          // Left: copper alembic still over flickering burner flame
          box(x-22,top-4,11,5,R.iron[0]);box(x-21,top-3,9,3,R.iron[3]);
          lit(245,()=>{box(x-19,top-6,5,3,R.lava[3]);box(x-18,top-7,3,3,R.amber[5]);dot(x-17,top-8,paper)});
          ball(x-17,top-14,7,6,R.copper,.3);box(x-19,top-22,5,4,R.copper[4]);oval(x-17,top-22,4,2,R.copper[5]);
          // Curved glass/copper coil arching to emerald receiving flask
          line(x-15,top-23,x-7,top-25,R.copper[4],2);line(x-7,top-25,x-1,top-18,R.ice[4],2);line(x-1,top-18,x-4,top-11,R.ice[4],1);
          box(x-6,top-12,3,5,R.ice[4]);cut(x-8,top-8,9,9,R.iron[0]);
          lit(215,()=>{cut(x-7,top-7,7,7,R.green[3]);box(x-6,top-6,3,3,R.green[5]);dot(x-5,top-9,R.green[4])});
          // Centre-right: mortar & pestle + stepped rack of colourful potions
          oval(x+5,top-2,5,4,R.stone[0]);oval(x+5,top-3,4,3,R.stone[4]);line(x+5,top-4,x+9,top-10,R.stone[5],2);
          box(x+11,top-7,15,2,R.walnut[3]);box(x+12,top-14,13,2,R.walnut[4]);
          for(const [u,b,c] of [[x+14,top-7,R.crimson],[x+19,top-7,R.amber],[x+23,top-7,R.teal],[x+16,top-14,R.violet],[x+21,top-14,R.pink]]){
            box(u-1,b-7,3,7,c[0]);box(u,b-5,2,4,c[3]);dot(u,b-5,c[5]);dot(u,b-8,R.oak[4]);
          }
          lamp(x-17,top-7,46,.38,amberGlow);lamp(x-4,top-5,38,.3,[.4,1,.55]);
        }else if(id===1){
          // Cave: glowing crystal cauldron + luminous condensing coil + spore vials & mini-mushrooms
          cut(x-23,top-11,14,12,R.basalt[0]);box(x-22,top-10,12,10,R.iron[1]);
          lit(235,()=>{oval(x-16,top-11,5,2,R.pink[4]);oval(x-16,top-12,3,1,paper);box(x-20,top-1,8,2,R.lava[3])});
          lit(220,()=>{line(x-16,top-14,x-10,top-23,R.ice[4],2);line(x-10,top-23,x-3,top-12,R.ice[4],2);oval(x-3,top-4,5,5,R.ice[2]);oval(x-3,top-4,3,3,R.ice[4]);dot(x-4,top-5,paper)});
          // Obsidian mortar + glowing mini-shrooms & potion vials
          oval(x+6,top-2,4,3,R.basalt[4]);line(x+6,top-3,x+9,top-8,R.ice[4],1);
          lit(215,()=>{for(const [u,h,c] of [[x+13,8,R.pink],[x+18,13,R.ice],[x+23,9,R.violet]]){box(u,top-h,2,h,R.cream[4]);oval(u+1,top-h-1,3,2,c[3]);dot(u,top-h-2,c[5])}});
          lamp(x-16,top-11,52,.42,[1,.45,.75]);lamp(x-3,top-5,38,.32,[.4,.95,1]);
        }else{
          // Lab: turquoise bioreactor cylinder + precision microscope + neon test-tube rack
          cut(x-24,top-22,12,23,R.hull[0]);box(x-23,top-21,10,21,R.slate[1]);
          lit(225,()=>{box(x-22,top-18,8,16,R.teal[2]);box(x-21,top-17,6,14,R.teal[4]);box(x-21,top-17,2,14,R.ice[5]);for(const [bx,by] of [[-20,-6],[-17,-10],[-19,-14]])dot(x+bx,top+by,paper)});
          box(x-25,top-23,14,3,R.hull[4]);box(x-25,top-1,14,2,R.hull[4]);
          // Centre: precision microscope
          box(x-7,top-2,10,3,R.hull[0]);box(x-6,top-2,8,2,R.hull[4]);
          line(x-5,top-2,x-6,top-13,R.panel[4],2);line(x-6,top-13,x,top-18,R.hull[5],3);
          box(x-3,top-8,7,2,R.slate[0]);lit(235,()=>box(x-1,top-10,3,2,R.green[4]));
          // Right: neon chromatography test-tube rack + siphon tube
          line(x-12,top-20,x+11,top-20,R.ice[4],1);line(x+11,top-20,x+11,top-11,R.ice[4],1);
          box(x+8,top-11,17,12,R.hull[0]);box(x+9,top-10,15,10,R.slate[1]);
          lit(230,()=>{for(const [i,c] of [[0,R.pink],[1,R.green],[2,R.ice],[3,R.amber]]){box(x+10+i*4,top-14,2,12,c[3]);dot(x+10+i*4,top-13,c[5])}});
          lamp(x-18,top-12,50,.38,[.35,.95,.9]);lamp(x+16,top-10,36,.3,[.5,.9,1]);
        }
      }else if(craft===4){ // Stargazer: astronomer's desk with golden armillary sphere / lunar crystal / 3D holo-orrery
        const top=bench(26,19,id===0?R.walnut:wood,dark,'arch');
        // Unrolled star chart on the right-centre surface
        cut(x-4,top-5,22,7,id===0?R.blue[0]:R.slate[0]);box(x-3,top-4,20,5,R.blue[1]);
        glowing(()=>{line(x-1,top-2,x+5,top-3,R.gold[4]);line(x+5,top-3,x+12,top-1,R.ice[4]);dot(x-1,top-2,paper);dot(x+5,top-3,R.gold[5]);dot(x+12,top-1,paper)});
        // Left-centre tall centerpiece (y-45)
        const cx=x-11,cy=top-16;
        if(id===0){
          // Ornate golden brass armillary sphere on turned pedestal
          tube(cx,top+1,2,7,R.gold);oval(cx,top+1,6,2,R.gold[1]);oval(cx,top,5,1,R.gold[4]);
          hoop(cx,cy,9,9,R.gold[2],2);hoop(cx,cy,9,9,R.gold[4],1);hoop(cx,cy,10,4,R.gold[5],1);hoop(cx,cy,4,9,R.gold[3],1);
          line(cx-8,cy+6,cx+8,cy-6,R.gold[4],1);
          lit(240,()=>{oval(cx,cy,2,2,R.amber[4]);shine(cx,cy,paper,2)});
          // Right: brass spyglass on cradle + rolled scrolls + warm candle
          line(x+4,top-4,x+16,top-12,R.gold[0],4);line(x+4,top-4,x+16,top-12,R.gold[4],2);dot(x+16,top-12,R.ice[5]);
          box(x+9,top-6,2,6,R.walnut[3]);wax(x+21,top+1,8);
          lamp(cx,cy,52,.4,[1,.82,.45]);
        }else if(id===1){
          // Cave: levitating luminous crystal crescent inside orbital ring
          box(cx-5,top-3,11,4,R.basalt[0]);box(cx-4,top-2,9,2,R.basalt[4]);
          lit(235,()=>{hoop(cx,cy,10,4,R.ice[3]);hoop(cx,cy,8,8,R.blue[4]);art(cx-5,cy-5,emblems.moon,R.ice);shine(cx+5,cy-5,paper,1)});
          // Obsidian prism on tripod
          line(x+15,top-8,x+12,top+1,R.basalt[3],1);line(x+15,top-8,x+18,top+1,R.basalt[3],1);
          lit(220,()=>diamond(x+15,top-11,4,5,R.violet[4]));dot(x+15,top-12,paper);
          lamp(cx,cy,56,.44,[.45,.82,1]);
        }else{
          // Lab: glowing 3D holographic star system rising above lens emitter
          cut(x-16,top-4,24,5,R.hull[0]);box(x-15,top-3,22,3,R.hull[3]);
          lit(240,()=>{
            box(x-12,top-4,16,1,R.ice[5]);
            hoop(x-4,cy,15,5,R.ice[3]);hoop(x-4,cy,9,3,R.ice[4]);
            oval(x-4,cy,3,3,R.amber[4]);dot(x-5,cy-1,paper);
            oval(x+8,cy-2,2,2,R.pink[4]);oval(x-16,cy+1,2,2,R.ice[5]);oval(x+2,cy+3,2,1,R.green[4]);
          });
          // Right: optical telemetry scope
          cut(x+13,top-13,11,13,R.hull[0]);box(x+14,top-12,9,11,R.slate[1]);
          lit(225,()=>{hoop(x+18,top-7,3,3,R.ice[4]);dot(x+18,top-7,R.amber[5]);box(x+15,top-3,7,1,R.ice[3])});
          lamp(x-4,cy,62,.46,[.45,.85,1]);
        }
      }else if(craft===5){ // Druid: lush botanical potting bench with glass terrarium & bonsai / bioluminescent fungi / phyto-station
        const top=bench(26,18,id===0?R.oak:wood,id===0?R.wood:dark,'slat');
        if(id===0){
          // Climbing ivy up left leg + trailing vine right + clay pots on lower shelf
          for(let j=0;j<16;j+=3)clump(x-25+(j%2),y-3-j,2.5,2.4,R.green);
          for(let j=0;j<10;j+=3)clump(x+24-(j%2),top+4+j,2.2,2.6,R.olive);
          for(const [u,c] of [[-12,R.orange],[-3,R.copper],[6,R.orange]]){box(x+u,y-9,6,6,c[0]);box(x+u+1,y-8,4,4,c[2]);box(x+u,y-9,6,1,c[4])}
          // Left: glass bell-jar terrarium with fern & firefly glow
          oval(x-15,top+1,7,3,R.walnut[2]);
          for(let j=0;j<13;j++){const rw=round(6.5*sqrt(max(0,1-((j-2)/13)**2)));box(x-15-rw,top-3-j,rw*2+1,1,j>11?R.ice[5]:'#9ad8d844');box(x-15-rw,top-3-j,1,1,R.ice[4]);box(x-15+rw,top-3-j,1,1,R.ice[3])}
          clump(x-15,top-4,4,2.8,R.green);clump(x-14,top-8,3,3.2,R.olive);lit(235,()=>dot(x-16,top-10,R.amber[5]));
          // Centre-right: blooming potted mini-bonsai with cascading blossoms
          box(x+2,top-7,12,8,R.copper[0]);box(x+3,top-6,10,6,R.copper[2]);box(x+2,top-7,12,2,R.copper[4]);
          line(x+8,top-7,x+5,top-15,R.bark[2],3);line(x+5,top-15,x+11,top-20,R.bark[3],2);
          for(const [dx,dy,r,p] of [[3,-18,6,R.green],[11,-21,6,R.olive],[14,-15,5,R.green],[6,-23,5,R.willow]])clump(x+dx,top+dy,r,3.2,p);
          for(const [dx,dy,c] of [[2,-20,R.pink],[10,-23,R.amber],[15,-16,R.pink],[7,-17,R.cream]]){box(x+dx-1,top+dy,3,1,c[4]);dot(x+dx,top+dy-1,c[5])}
          // Far right: copper watering can
          box(x+18,top-6,6,6,R.copper[3]);box(x+19,top-6,2,5,R.copper[5]);line(x+18,top-4,x+14,top-8,R.copper[4],1);
          lamp(x-15,top-9,34,.28,amberGlow);
        }else if(id===1){
          // Cave: mossy stone mycology bench, crystal water basin & bioluminescent fungi cluster
          for(let i=-22;i<=20;i+=6)clump(x+i,top+3,3.2,2.6,R.teal);
          // Left: crystal spring basin
          oval(x-15,top-1,8,4,R.basalt[0]);oval(x-15,top-2,7,3,R.basalt[4]);
          lit(230,()=>{oval(x-15,top-2,5,2,R.ice[4]);dot(x-16,top-2,paper)});
          // Centre-right: vibrant bioluminescent mushroom cluster
          lit(225,()=>{
            for(const [dx,h,r,c] of [[0,14,6,R.pink],[8,19,7,R.ice],[15,12,5,R.violet],[-4,9,4,R.amber]]){
              box(x+dx-1,top-h,3,h,R.cream[3]);box(x+dx-1,top-h,1,h,R.cream[5]);
              oval(x+dx,top-h-1,r,r*.55,c[1]);oval(x+dx,top-h-2,r-1,r*.45,c[3]);oval(x+dx-1,top-h-3,r*.5,r*.25,c[5]);
            }
            for(const [dx,dy] of [[2,-23],[12,-25],[18,-18],[-2,-18]])dot(x+dx,top+dy,paper);
          });
          lamp(x+7,top-15,56,.44,[.45,.9,.95]);
        }else{
          // Lab: hydroponic phyto-station with magenta grow-light arch & clear sprout tray
          for(const s of [-19,19])pipe(x+s-1,top-23,3,24,R.hull);
          cut(x-20,top-25,41,4,R.hull[0]);box(x-19,top-24,39,2,R.panel[4]);
          lit(245,()=>box(x-18,top-21,37,2,R.pink[4]));
          // Clear hydroponic tray with bright water & lush green plants
          cut(x-16,top-7,33,8,R.hull[0]);box(x-15,top-6,31,6,R.ice[2]);box(x-15,top-6,31,2,R.ice[4]);
          for(let i=-12;i<=12;i+=6){clump(x+i,top-9-abs(i%4),4,3.3,i%12?R.green:R.teal);dot(x+i,top-12,i%2?R.pink[4]:R.amber[4])}
          // Right side CO2 micro-bottle
          cut(x+20,top-13,5,13,R.hull[0]);box(x+21,top-12,3,11,R.teal[3]);dot(x+22,top-14,R.amber[4]);
          lamp(x,top-16,58,.44,[1,.55,.88]);
        }
      }else{ // Scribe: tiered secretaire writing desk / runic archive lectern / data-archivist console
        const top=bench(26,18,id===0?R.walnut:wood,dark);
        if(id===0){
          // Back pigeonhole cubby filled with colourful mini-books & rolled scrolls
          box(x-23,top-14,46,15,R.walnut[0]);box(x-22,top-13,44,13,R.walnut[2]);box(x-23,top-15,46,2,R.walnut[4]);
          books(x-20,top-1,24,11);
          for(let i=0;i<3;i++){box(x+6+i*5,top-11+i%2,4,9,R.cream[3]);box(x+6+i*5,top-11+i%2,2,9,R.cream[5]);box(x+6+i*5,top-7,4,1,R.crimson[3])}
          // Foreground open illuminated manuscript + feather quill + warm desk candle
          cut(x-11,top-4,18,7,R.cream[1]);box(x-10,top-3,7,5,R.cream[4]);box(x-2,top-3,8,5,R.cream[5]);box(x-3,top-3,1,5,R.crimson[3]);
          line(x+5,top-2,x+9,top-9,paper,1);box(x+8,top-11,3,3,R.cream[5]);
          wax(x+17,top+1,7);
        }else if(id===1){
          // Cave: stone scroll-rack desk + glowing crystal-ink codex + hovering reading crystal
          box(x-23,top-13,46,14,R.basalt[0]);box(x-22,top-12,44,12,R.basalt[1]);
          books(x-20,top-1,28,10);
          lit(220,()=>{cut(x-8,top-5,16,7,R.cream[4]);box(x-6,top-3,5,1,R.ice[3]);box(x+1,top-3,5,1,R.pink[3]);gem(x+17,top-12,11,R.ice)});
          lamp(x+17,top-16,42,.36,[.45,.88,1]);
        }else{
          // Lab: dual glowing data-slates + optical crystal memory cartridges
          cut(x-23,top-14,15,14,R.hull[0]);box(x-22,top-13,13,12,R.slate[1]);
          lit(225,()=>{for(let i=0;i<4;i++)box(x-21+i*3,top-12,2,10,[R.ice,R.violet,R.teal,R.amber][i][4])});
          for(const u of [x-5,x+10]){cut(u,top-12,13,11,R.hull[0]);box(u+1,top-11,11,9,R.blue[1]);lit(230,()=>{for(let j=0;j<3;j++)box(u+2,top-9+j*3,8-j*2,1,R.ice[4])})}
          lamp(x+6,top-9,48,.36,[.45,.88,1]);
        }
      }
    },
    // Plants along the near rim of a stone circle in the garden. v = world * 2 + kind of bed.
    bed(x,y,v){
      const id=v>>1,g=id===1?R.teal:id===2?R.green:v?R.olive:R.green;
      for(let i=0;i<17;i++){
        const q=PI*(.3+i*.063),u=x+cos(q)*61,w=y+sin(q)*27,k=(i*5+v)%3;clump(u,w,4,1.6,R.pine);clump(u,w-2,3,3.1,g);
        const c=[[R.amber,R.orange,R.crimson],[R.violet,R.cream,R.pink],[R.ice,R.pink,R.violet],[R.amber,R.ice,R.ice],[R.pink,R.ice,R.cream],[R.crimson,R.amber,R.orange]][v][k];
        const bloom=()=>{if(id===1&&i%3===0){box(u-1,w-7,2,5,R.birch[4]);oval(u,w-8,4,2,c[1]);oval(u,w-9,3,1,c[4]);return}box(u-2,w-6,5,3,c[2]);box(u-1,w-7,3,4,c[4]);dot(u,w-6,c[5])};
        if(i%4!==3){if(id===1)lit(205,bloom);else bloom()}else for(const s of [-2,1])line(u,w-2,u+s,w-8,g[4]);
      }
      if(id===2)for(const [u,w] of [[-60,8],[-24,27],[24,27]]){box(x+u,y+w-15,2,14,R.hull[1]);box(x+u-5,y+w-17,12,3,R.hull[4]);lit(240,()=>box(x+u-4,y+w-14,10,1,R.pink[4]));lamp(x+u,y+w-8,30,.4,[1,.55,.85])}
      if(id===1)lamp(x,y+20,70,.3,[.4,.85,.95]);
    },
    // The floor behind the desk of the leaders, 184 by 100.
    carpet(x,y,v,w=184,h=100){
      if(v===0){ // woven laurels around a sun
        P.rug(x,y,1,w,h);for(let j=-29;j<30;j++)for(let i=-46;i<47;i++)box(x+i,y+j,1,1,R.teal[(i+60)%12===0&&(j+63)%9===0?3:2]);oval(x,y-14,31,19,R.gold[2]);oval(x,y-14,29,17,R.teal[1]);
        around(x,y-14,25,14,22,(u,b,i,q)=>{diamond(u,b,2,2,R.gold[i%2?3:4]);diamond(x+cos(q)*20,y-14+sin(q)*11,2,1,R.olive[4])},-1.2);
        around(x,y-14,12,8,16,(u,b,i)=>line(x,y-14,u,b,R.gold[i%2?3:4]));oval(x,y-14,6,5,R.gold[2]);oval(x,y-14,5,4,R.gold[4]);oval(x-1,y-15,2,2,R.gold[5]);
      }else if(v===1){ // mosaic with the phases of the moon
        oval(x,y+3,w/2+1,h/2,'#150c2455');oval(x,y,w/2,h/2-1,R.basalt[0]);disc(x,y,w/2-2,h/2-2,(i,j,r)=>{const s=(i+j*2+900)%11<1||(i-j*2+900)%11<1;return s?R.basalt[1]:r>.8?R.violet[2+(h2(i>>3,j>>2,3)>.6)]:r>.74?R.ice[2]:R.violet[h2(floor((i+j*2+900)/11),floor((i-j*2+900)/11),8)>.55?1:2]});
        lit(200,()=>{hoop(x,y,w/2-14,h/2-8,R.ice[3]);around(x,y,w/2-8,h/2-5,28,(u,b,i)=>{if(i%2)dot(u,b,R.ice[4]);else diamond(u,b,2,1,R.pink[4])});
          for(let i=0;i<7;i++){const u=x-54+i*18,b=y-19-round(9*cos((i-3)*.42)),d=i-3;oval(u,b,6,5,R.basalt[1]);disc(u,b,5.4,4.4,a=>d===0||(d<0?a>=-d*1.9-3.6:a<=3.6-d*1.9)?R.cream[4]:0)}});
        lamp(x,y-16,90,.3,[.6,.7,1]);
      }else{ // a table of light let into the deck
        cut(x-w/2-1,y-h/2+2,w+3,h,'#150c2455');for(const [i,c] of [[0,R.hull[0]],[1,R.hull[4]],[3,R.hull[2]],[5,R.hull[0]],[6,R.blue[1]]])cut(x-w/2+i,y-h/2+i,w-i*2,h-i*2,c);
        lit(170,()=>{for(let i=10;i<w-8;i+=12)box(x-w/2+i,y-h/2+7,1,h-14,R.blue[2]);for(let j=10;j<h-8;j+=9)box(x-w/2+7,y-h/2+j,w-14,1,R.blue[2])});
        lit(215,()=>{hoop(x,y-14,34,19,R.ice[4]);hoop(x,y-14,26,14,R.ice[3]);around(x,y-14,30,16.5,20,(u,b,i)=>box(u-1,b,i%5?1:3,1,paper));art(x-5,y-20,emblems.gear,R.ice);for(const s of [-1,1])for(let i=0;i<4;i++){const b=y-30+i*9;line(x+s*36,y-14+(i-1.5)*5,x+s*(48+i%2*7),b,R.ice[3]);line(x+s*(48+i%2*7),b,x+s*80,b,i%2?R.amber[4]:R.ice[4]);box(x+s*80-1,b-1,3,3,paper)}});
        lamp(x,y-14,96,.34,[.45,.85,1]);
      }
    }
  });
  function stairs(x,y,w,h,runner){
    const p=T.id===2?T.stone:T.id?T.stone:T.wood;box(x-1,y,w+2,h,p[0]);
    for(let j=0;j<h;j+=7){const f=.6+.4*j/h,t=f>.8?1:0;box(x,y+j,w,6,p[2]);box(x,y+j,w,4,p[3]);box(x,y+j,w,1,p[4+t]);if(runner){box(x+8,y+j,w-16,6,runner[2]);box(x+8,y+j,w-16,1,runner[4]);box(x+8,y+j,1,6,gilt);box(x+w-9,y+j,1,6,gilt)}}
    for(const u of [x-3,x+w-3]){box(u-1,y,8,h+4,T.frame[0]);box(u,y-3,6,h+4,T.frame[3]);box(u,y-3,2,h+4,T.frame[5])}
  }
  function garland(x,y,X,Y,sag,n,first=0){
    const at=q=>[x+(X-x)*q,y+(Y-y)*q+sag*4*q*(1-q)];
    const m=round(abs(X-x)/2);for(let i=0;i<=m;i++){const [a,b]=at(i/m);box(a,b,2,1,night);if(i%5===2&&T.id===0)art(a-1,b+1,['3.3','343','.2.'],T.leaf[i%3])}
    for(let i=1;i<=n;i++){const [a,b]=at(i/(n+1)),p=T.paper[(i+first)%3];
      box(a,b,1,3,night);lit(235,()=>{cut(a-4,b+3,9,9,p[1]);cut(a-3,b+3,7,9,p[3]);box(a-2,b+4,3,7,p[4]);box(a-1,b+5,2,4,paper);box(a-4,b+7,9,1,p[2])});box(a-2,b+2,5,2,p[0]);box(a-2,b+12,5,1,p[0]);dot(a,b+13,T.trim[4]);
      glow(a,b+8,15,'lantern');lamp(a,b+8,54,.42)}
  }
  let lights=[];
  function ivy(x,y,n,p=T.leaf[T.id?1:4]){
    let u=x;for(let k=0;k<n;k+=3){u+=rnd(3)-1;box(u,y+k,1,4,p[1]);clump(u+(k%2?-2:2),y+k,3,2.2+rnd(3)*.5,p)}
  }
  function gate(x,y,ro,ri){
    const p=T.frame,q=T.trim;
    for(let j=-ro;j<=ro;j++)for(let i=-ro;i<=ro;i++){
      const d=hypot(i,j);if(d<ri||d>ro+.4)continue;
      const t=(d-ri)/(ro-ri),a=Math.atan2(j,i),l=(-i*.5-j*.75)/d*(t>.5?1:-1),n=((a+PI)*180/PI+3)%30;
      let c=p[clamp(round(3+l*1.6),1,5)];if(t<.1||t>.93)c=p[0];else if(t>.42&&t<.62)c=q[l>0?4:2];else if(n<2)c=p[1];
      if(n>13&&n<17&&t>.3&&t<.75)c=q[t<.5?5:3];
      dot(x+i,y+j,c);
    }
  }
  function plinth(x,y,w,gap){
    for(const [a,b] of gap?[[x,gap[0]],[gap[1],x+w]]:[[x,x+w]]){
      cast(a,y+18,b-a,14);masonry(a,y,b-a,18,T.stone,round(a));box(a,y,b-a,1,T.stone[5]);box(a,y+17,b-a,2,T.stone[0]);
      for(let i=a+12;i<b-8;i+=17+rnd(26))clump(i,y+17,5,2.2+rnd(3)*.4,pick(T.id?[T.leaf[1],T.leaf[3]]:[R.pine,R.green,R.olive,R.orange]));
    }
  }
  function shell(x,y,w,h,style,o={}){ // floor, side frames and front sill
    floorAt(x,y,w,h,style);hush(x,y,w,h);room(x,y-(o.wall??70),w,h+(o.wall??70),o.light||T.inside);
  }

  // ── Rooms ──────────────────────────────────────────────────────────────
  // The spring of the garden comes out of the terrace wall, below the gallery: a carved mask in the guild,
  // a cleft between crystals in the cave, a round sluice in the lab. x is its middle, y the top.
  function spring(x,y){
    const id=T.id,s=T.stone;
    if(id===0){
      for(let j=0;j<25;j++){const b=j<11?round(sqrt(121-(11-j)**2)):11;box(x-b-3,y+j,2*b+7,1,s[0]);box(x-b-2,y+j,2*b+5,1,s[3]);box(x-b,y+j,2*b+1,1,s[0]);if(j>2)box(x-b+2,y+j,2*b-3,1,'#1d1430')}
      for(let i=0;i<=8;i++){const q=PI*(1+i/8),u=x+cos(q)*12,w=y+11+sin(q)*12;box(u,w,2,1,s[5]);dot(u+1,w+2,s[1])}
      for(const e of [-13,11])for(let j=13;j<25;j+=5){box(x+e,y+j,3,1,s[1]);box(x+e,y+j+1,3,1,s[5])}
      box(x-3,y-4,7,6,s[0]);box(x-2,y-4,5,5,s[4]);box(x-2,y-4,5,1,s[5]);
      for(let i=0;i<9;i++){const q=PI*(.98+i*.13);line(x+cos(q)*6,y+11+sin(q)*6,x+cos(q)*8,y+11+sin(q)*8,R.gold[i%2?3:4])}
      art(x-4,y+7,['..34443..','.3455443.','345555443','341554143','345544443','.3411143.','..31113..'],R.gold);
    }else if(id===1){
      for(let j=0;j<27;j++){const b=2+6.5*sin(PI*(j+3)/31)+h2(j>>1,4,6)*2.4,e=x+round(sin(j*.4)*1.4);box(e-b-2,y+j,2*b+5,1,s[0]);box(e-b-1,y+j,1,1,s[4]);box(e-b,y+j,2*b+1,1,'#0c0a20')}
      lit(190,()=>{for(let j=4;j<24;j++){const b=1+3*sin(PI*j/24);box(x-b+round(sin(j*.4)*1.4),y+j,2*b+1,1,R.ice[j%5?1:2])}});
      for(const [i,j,h,c] of [[-14,28,19,R.ice],[14,28,16,R.violet],[-20,29,11,R.pink],[20,29,13,R.ice],[-9,29,9,R.violet],[9,29,8,R.pink]])lit(200,()=>gem(x+i,y+j,h,c));
    }else{
      cut(x-15,y-2,31,28,s[0]);box(x-14,y-1,29,26,s[2]);box(x-14,y-1,29,1,s[5]);for(const i of [-12,11])for(const j of [1,21])box(x+i,y+j,2,2,R.hull[5]);
      disc(x,y+12,12,12,(i,j,r)=>r>.93?R.hull[0]:r>.6?R.hull[clamp(round(3.4-(i*.5+j*.75)/6),1,5)]:r>.5?R.hull[0]:R.blue[j>2?1:0]);
      around(x,y+12,10.4,10.4,8,(u,w)=>box(u,w,1,1,R.hull[0]),PI/8);
      lit(220,()=>{hoop(x,y+12,8,8,R.ice[4]);for(let i=-5;i<6;i+=2)box(x+i,y+7,1,5,R.ice[2])});
    }
    lamp(x,y+12,46,.5,id===0?[1,.8,.45]:id===1?[.5,.8,1]:[.45,.9,1]);
  }
  function court(){ // the garden seen through the open gallery is the real one
    const s=T.stone;
    masonry(480,272,576,34,s,33);box(480,272,576,2,s[5]);box(480,304,576,3,s[0]);
    masonry(655,306,226,50,s,8);for(let j=0;j<50;j++)box(655,306+j,226,1,'#150c24'+(j<16?'8c':j<26?'66':'4c'));box(655,355,226,2,s[0]);
    trail([[628,410],[690,414],[768,416],[846,414],[908,410]],15);
    for(let i=0;i<34;i++)clump(608+rnd(320),309+rnd(9),5,2+rnd(3)*.5,pick(T.id?[T.leaf[1],T.leaf[3],T.leaf[4]]:[R.pine,R.green,R.olive,R.orange]));
    // Boulders climb from the pond to the spring. Its water fills a bowl and runs over into the pond.
    const w=T.water,moss=T.id===0?[R.olive,R.green]:T.id===1?[R.teal,R.violet]:[R.teal,R.green];
    apart(110,()=>{
      for(let j=0;j<34;j++){const b=24+j*.8+h2(j>>1,2,2)*4;box(768-b,352+j,2*b+1,1,s[0])}
      spring(768,322);
      for(const [y,x,n,a,o] of [[351,33,2,8,-1.1],[362,24,3,9,-.8],[374,21,3,9,-.5]])for(let i=n-1;i>=0;i--)for(const e of [-1,1]){
        const q=h2(i+3,y,e+4),u=768+e*(x+i*(13+q*2)),r=a+q*3-1,v=y+i*1.4-q*2;ball(u,v,r,r*.68,s,o+q*.4);
        for(let k=0;k<3;k++)dot(u-r*.4+h2(k,i,y+e)*r,v+h2(k,i,y+e+9)*r*.4,s[1]);
        if(q>.3)for(let k=-1;k<2;k++)clump(u+k*r*.42,v-r*.5+abs(k),3,2.2+q-abs(k)*.4,moss[(i+(e>0))&1]);
        if(q<.55)for(const [m,l] of [[-3,-6],[0,-8],[3,-6]])line(u+e*r*.7,v+2,u+e*r*.7+m,v+l,moss[1][3]);
      }
      oval(768,356,23,6,s[0]);oval(768,355,22,5,s[2]);oval(768,354,21,4,s[4]);oval(768,354,18,3,w[0]);
      lit(150,()=>{oval(768,354,17,3,w[2]);oval(768,353,10,2,w[4])});
      sheet(768,T.id===0?336:338,3,T.id===0?15:13);sheet(768,357,11,29);
      for(const e of [-1,1]){ball(768+e*21,356,5,4,s);ball(768+e*15,360,4,3,s,-.3);clump(768+e*24,353,3,3.1,moss[0]);for(const [i,j] of [[-4,-6],[0,-8],[4,-5]])line(768+e*27,361,768+e*27+i,361+j,moss[1][4])}
      // A branch reaches in from each side. The wind moves the leaves at its tips.
      const bough=[[R.crimson,R.orange],[R.violet,R.pink],[R.ice,R.teal]][T.id],other=[[R.amber,R.gold],[R.teal,R.ice],[R.teal,R.olive]][T.id];
      for(const [e,q] of [[-1,bough],[1,other]]){
        line(768+e*54,346,768+e*42,340,R.bark[1],2);line(768+e*42,340,768+e*30,342,R.bark[2]);
        for(const [i,j,r] of [[52,343,5],[47,337,5],[41,342,4],[42,334,4],[36,338,3],[31,343,3]])clump(768+e*i,j,r,2.8+h2(i,j,2)*.8,q[(i+j)%3?0:1]);
      }
    });
    oval(768,393,54,17,s[0]);oval(768,392,52,15,s[3]);oval(768,393,48,13,w[0]);
    lit(120,()=>{oval(768,393,47,12,w[1]);oval(768,391,40,9,w[2]);oval(768,389,27,6,w[3]);oval(768,387,17,4,w[5]);hoop(768,390,24,6,w[4]);hoop(768,393,38,9,w[3])});
    for(let i=0;i<17;i++){const q=i*.37+.1;ball(768+cos(q)*52,393+sin(q)*15,4+i%3,3+i%2,s)}
    for(const [a,b] of [[-31,394],[29,397],[-8,401]]){oval(768+a,b,5,2,T.leaf[3][2]);box(768+a-3,b-1,5,1,T.leaf[3][4]);if(a>0)shine(768+a,b-3,R.pink[4],1)}
    for(const [a,b,p] of [[14,398,R.orange],[-20,399,R.cream]]){box(768+a,b,6,2,p[3]);box(768+a+1,b,3,1,p[5]);box(768+a-2,b,2,1,p[4])}
    lamp(768,352,150,.95,T.id===0?[1,.72,.42]:T.id===1?[.35,.75,.95]:[.45,.85,.95],T.id===0?1:0);
    if(T.id===0)lamp(768,384,104,.34,[.42,.72,.95]);
  }
  // Vesper. Slates, wrought iron and leaded glass share the same cold edge light.
  function spire(x,y,r,h){
    const p=T.frame;
    box(x,y-h-10,1,13,p[0]);diamond(x,y-h-5,2,4,T.trim[4]);
    for(let j=0;j<h;j++){
      const a=round(r*(j/h)**1.45);
      box(x-a,y-h+j,2*a+1,1,p[0]);
      if(a>1)box(x-a+1,y-h+j,a,1,j%6?p[2]:p[3]);
      if(a>3)dot(x-a+1,y-h+j,'#a4aab6');
    }
    for(let i=-1;i<2;i++)box(x-r-2,y+i,2*r+5,1,p[i===0?4:0]);
  }
  function lancet(x,y,r,h,red){
    const p=T.frame,q=red?['#2c0b10','#7d1620','#d23a33','#ffb977']:['#1b1614','#4d3322','#a86a34','#f1c27c'];
    for(let i=-r-2;i<=r+2;i++){
      const n=abs(i),a=y-h+round((n*.94+n*n*.044));
      box(x+i,a,1,y-a,p[0]);box(x+i,a,1,1,p[4]);
      if(n>=r||!i)continue;
      lit(175,()=>{
        for(let j=a+3;j<y-2;j++){
          if((j+i)%11===0||(j-i)%11===0)continue;
          dot(x+i,j,q[n===r-1?3:floor(h2(floor((j+i)/11),floor((j-i)/11),x)*3)]);
        }
      });
    }
    box(x-r-2,y,2*r+5,2,p[0]);box(x-r-2,y,2*r+5,1,p[4]);
  }
  function terrace(x,y,n){
    const p=T.frame;
    for(let i=0;i<n;i++){
      const u=x+23+i*46,b=y-22-floor(h2(i,x,14)*18),a=b-18-floor(h2(i,x,5)*17);
      box(u-23,b,46,y-b,p[1]);box(u-22,b,41,y-b,p[2]);
      for(let j=b+3;j<y;j+=4)box(u-22,j,43,1,p[1]+'90');
      box(u+9,a-3,6,b-a+4,p[0]);box(u+8,a-5,8,3,p[1]);
      if(i%3===1)spire(u,b,22,b-a+10);
      else for(let j=a;j<=b;j++){
        const r=14+floor(9*(j-a)/(b-a));
        box(u-r,j,r*2,1,j===a?p[4]:j%5?p[0]:p[1]);
        if(j>a)box(u-r+1,j,2,1,p[3]);
      }
      for(const l of [-14,0,14])lancet(u+l,y-4,4,y-b-5,(i+l)%3===0);
      if(i%3!==1){lancet(u,b-2,4,12,false);spire(u,b-12,6,9)}
      for(let j=-21;j<22;j+=5){box(u+j,y-7,1,7,p[0]);diamond(u+j,y-7,1,2,p[0])}
      box(u-23,y-5,46,1,p[0]);
    }
  }
  function cathedral(){
    const p=T.frame,x=768,y=342;
    box(651,295,234,119,p[1]);
    for(let j=0;j<17;j++)for(let i=0;i<14;i++){
      const u=651+i*17+j%2*8;if(u+16<=885)box(u,295+j*7,16,6,p[h2(i,j,73)>.7?3:2]);
    }
    for(const s of [-1,1]){
      const u=x+s*94;
      box(u-16,274,33,140,p[0]);box(u-14,274,28,139,p[2]);
      for(const k of [-13,12]){box(u+k,274,2,139,p[4]);spire(u+k,286,4,9)}
      spire(u,287,13,18);
      for(const j of [308,352,396]){lancet(u,j,7,30,true);box(u-14,j+3,29,3,p[0]);box(u-14,j+3,29,1,p[4])}
      for(const k of [55,72])lancet(x+s*k,403,7,87,false);
      for(const k of [44,82,115]){const a=x+s*k;column(a,303,111,4);spire(a,303,7,k===44?23:18)}
      for(let k=0;k<4;k++)line(x,269+k*3,x+s*49,305+k*3,p[k===1?4:0],3);
    }
    for(let j=0;j<38;j++)box(x-j*1.32,270+j,2*j*1.32+1,1,j%6?p[1]:p[2]);
    spire(x,285,8,15);
    for(const i of [-32,-16,0,16,32])lancet(x+i,409,7,48,true);
    // Twelve lobes of ruby glass in a double ring of lead.
    for(const [r,c] of [[43,p[0]],[41,p[4]],[40,p[1]],[38,'#8d9099'],[37,'#0b090c']])oval(x,y,r,r,c);
    lit(215,()=>{
      for(let i=0;i<12;i++){
        const a=PI*i/6;
        for(const [d,r,c] of [[28,7,'#fc9870'],[28,6,'#ab2041'],[29,3,'#ff6347'],[17,4,'#f4564c'],[17,2,'#ffdfa1']]){
          const u=x+cos(a)*d,v=y+sin(a)*d;oval(u,v,r,r,c);
        }
        const b=a+PI/12;diamond(x+cos(b)*35,y+sin(b)*35,1,2,'#ffc698');
      }
      hoop(x,y,11,11,'#ee8664',2);diamond(x,y,7,10,'#e32245');diamond(x,y,3,7,'#fff2b3');
    });
    lamp(x,y,104,.9,[1,.21,.18]);
  }
  function hall(){
    const id=T.id;
    floorAt(432,396,672,376,T.gothic?'slab':id===0?'plank':id===1?'slab':'hex');
    if(id===0){ // inlaid border and a parquet nave
      floorAt(724,556,88,216,'herring');for(const x of [721,812]){box(x,556,3,216,T.frame[1]);box(x+1,556,1,216,T.trim[3])}
    }
    for(const [x,y,w,h] of [[446,562,275,2],[815,562,275,2],[446,582,275,2],[815,582,275,2]]){box(x,y,w,h,T.frame[2]+'a0')}
    room(432,302,672,474,T.inside);
    box(605,300,326,114,T.soil[1]);
    for(let i=0;i<500;i++){const x=605+rnd(326),y=306+rnd(106);box(x,y,1+rnd(3),1+rnd(2),T.soil[2+rnd(3)])}
    room(605,302,326,108,T.dusk);
    if(!T.gothic){
    court();
    scene([['tree',684,398,0,.86],['tree',852,399,id?1:2,.86],['bush',706,407,id?5:4],['bush',832,408,id?5:2],['bloom',728,411,id?5:0],['bloom',812,411,id?5:3],
      ['post',709,404,1],['tree',633,322,1,.5],['tree',904,322,id?3:0,.5]]);
    if(id===0)litter(768,404,110,14,110,T.leaf.slice(0,3));
    }
    hush(432,406,173,20,false);hush(931,406,173,20,false);for(let i=0;i<14;i++)for(const u of [442+i,1093-i])box(u,406,1,366,'#170c26'+floor(90*(1-i/14)).toString(16).padStart(2,'0'));
    // Evening light falls through the three openings and slants over the floor.
    ray(662,414,40,150,.52,210);ray(716,414,104,168,.52,235);ray(834,414,40,150,.52,210);
    for(const x of [605,885])stairs(x,267,46,146,id===0?R.crimson:T.cloth[0]);
    wall(432,316,173,91,id===0?'stone':id===1?'rock':'hull');wall(931,316,173,91,id===0?'timber':id===1?'rock':'hull');
    for(const x of [432,931]){eave(x,297,173);beam(x,398,173,8)}
    if(T.gothic)cathedral();else{
    // Gallery frame, moon gate and low railing.
    for(const x of [661,833]){
      box(x-1,394,44,20,T.frame[0]);box(x,395,42,4,T.frame[4]);box(x,395,42,1,T.frame[5]);box(x,410,42,3,T.frame[3]);
      for(let i=3;i<40;i+=8){box(x+i,399,4,11,T.frame[2]);box(x+i,399,1,11,T.frame[4])}
    }
    gate(768,372,67,54);
    // Green of the terrace hangs over its edge.
    apart(0,()=>{
      const p=id===0?[R.green,R.olive,R.pine]:id===1?[R.teal,R.violet,R.teal]:[R.teal,R.green,R.teal],c=[[R.pink,R.amber,R.cream],[R.ice,R.pink,R.ice],[R.ice,R.amber,R.pink]][id];
      for(let i=0;i<27;i++){ // a few tufts with bare wall between them, long beside the columns and short above the seal
        const x=661+i*8.2,m=abs(i-13)/13,tuft=noise(i*3+id*50,7,8,21),n=round((tuft-.34)*26+m*m*9);if(n<2)continue;
        clump(x,274,4,2.4+h2(i,3,id)*.8,p[i%3]);ivy(x,275,min(22,n),p[i%3]);
        if(i%3===1){const y=277+round(h2(i,5,id)*min(20,n)),q=c[i%4%3],f=()=>{box(x-1,y,3,1,q[4]);box(x,y-1,1,3,q[4]);dot(x,y,q[5])};if(id)lit(200,f);else f()}
      }
    });
    beam(651,300,234,13);for(let i=657;i<880;i+=9)if(abs(i-768)>44){box(i,313,2,9,T.frame[2]);box(i,313,1,9,T.frame[4])}
    for(const [a,b] of [[655,721],[815,881]]){box(a,321,b-a,3,T.frame[1]);box(a,321,b-a,1,T.frame[4])}
    for(const x of [656,880])column(x,300,116);
    for(const x of [604,932])column(x,316,98,6);for(const x of [438,1098])column(x,316,92,6);
    // Maple and ivy climb the gate.
    if(id===0){for(let i=0;i<30;i++){const q=PI*1.02+i*.032,r=64+rnd(7);clump(768+cos(q)*r,372+sin(q)*r,4+rnd(2),2.4+rnd(4)*.4,i%4?R.crimson:R.orange)}for(let i=0;i<14;i++){const q=-.12+i*.05;clump(768+cos(q)*67,372+sin(q)*67,4,2.2+rnd(4)*.4,R.amber)}}
    else for(let i=0;i<16;i++){const q=PI*1.05+i*.05;if(id===1)gem(768+cos(q)*68,372+sin(q)*68,7+rnd(8),pick([R.ice,R.pink]));else lit(230,()=>box(768+cos(q)*66,372+sin(q)*66,3,3,R.ice[4]))}
    lit(210,()=>{oval(768,306,12,10,T.trim[1]);oval(768,306,10,8,T.cloth[0][2]);art(763,301,emblems[id===0?'leaf':id===1?'moon':'gear'],[T.cloth[0][0],T.trim[2],T.trim[3],T.trim[4],T.trim[5],paper])});
    }
    // Side frames, doors to both wings and the front sill.
    for(const x of [432,1094])for(const [y,h] of [[406,112],[612,160]]){box(x-1,y,12,h,T.frame[0]);box(x,y,10,h,T.frame[2]);box(x+1,y,3,h,T.frame[4]);for(let j=8;j<h;j+=30){box(x,y+j,10,3,T.trim[2]);box(x,y+j,10,1,T.trim[4])}}
    for(const [y,h] of [[297,221],[618,156]]){rim(432,y,h,6,-1);rim(1104,y,h,6,1)}
    passage(395,431,1);passage(1104,1140,0);
    stage(640,424,256,118,18,9);
    // Nine seals for finished reports. They stay dark until the light layer wakes them.
    for(const [x,y] of anchors.command.seals){oval(x,y,4,3,T.frame[0]);oval(x,y,3,2,T.trim[1]);box(x-1,y,3,1,T.trim[2])}
    put('carpet',768,484,id);
    front(426,684,772,[715,821]);
    for(const x of [433,1103])column(x,708,68,6);
    for(const s of [-1,1]){put('curtain',768-s*104,314,id,78,s);hang('pennant',768-s*164,334,40);hang('lantern',768-s*84,313,17)}
    for(const [x,v] of [[518,id?id+2:0],[1018,id?id+2:1]])put('valance',x,316,v,150);
    furnishHall();scene([['lampion',656,756,id],['lampion',908,740,id]]);
    garland(438,326,604,326,9,6);garland(932,326,1098,326,9,6,1);garland(604,326,656,326,5,1,2);garland(880,326,932,326,5,1);garland(658,327,712,334,7,2,1);garland(824,334,878,327,7,2);
  }
  function passage(x0,x1,left){
    const l=left?372:1094,w=70;floorAt(x0-12,531,x1-x0+24,80,T.id===0?'plank':T.id===1?'slab':'hex');room(x0-14,500,x1-x0+28,120,T.inside);
    for(let j=0;j<14;j++)box(x0-12,531+j,x1-x0+24,1,'#170c26'+floor(110*(1-j/14)).toString(16).padStart(2,'0'));
    const m=(x0+x1)/2;put('rug',m,574,T.id===0?0:T.id===1?2:3,x1-x0+6,42);
    beam(x0-22,518,x1-x0+44,11);beam(x0-22,608,x1-x0+44,10);
    for(const x of [x0-14,x1+14]){column(x,492,40,6);P.lantern(x+(x<m?12:-12),528-24,T.id===2?3:0)}
  }
  function front(x,w,y,gap,low=y+10){
    for(const [a,b] of [[x,gap[0]-8],[gap[1]+8,x+w]]){footing(a,b,y+2,low);beam(a,y-9,b-a,11)}
    for(const a of [gap[0]-14,gap[1]+14])column(a,y-52,60,7);
  }
  function furnishHall(){
    const id=T.id;if(id)furnishHallOther();
    if(id===0){
      litter(790,566,120,12,16,T.leaf.slice(0,3));
      // Forge bay
      floorAt(462,424,152,104,'flag');for(const [a,b,c,d] of [[460,422,156,3],[460,527,156,3],[460,422,3,108],[613,422,3,108]]){box(a,b,c,d,T.frame[1]);box(a,b,c,1,T.frame[3])}
      scene([
        ['site',558,498,0,54,25],['booth',550,448,0],['hearth',552,403,0],['herbs',476,338,0],['shelf',478,401,3,56,44],
        ['rack',478,452,0,58],['ingots',626,424,1],['trough',468,512,0,36],['barrel',455,478,5],['bellows',587,424,0],
        // Artificer bay
        ['clock',950,404,0],['shelf',1066,404,5,58,72],['chart',1008,372,1],
        ['dais',977,500,0],['globe',1072,446,0],['crate',1078,470,3],['tome',1080,506,1],
        // Command stage
        ['mindboard',662,470,0],['globe',854,466,1],['candelabra',660,526,0],['candelabra',883,470,0],['pot',712,440,1],['pot',824,440,11],
        // Alchemist
        ['site',535,666,9,56,27],['booth',540,627,9],['shelf',470,648,1,46,46],['table',474,694,1,54],['sack',452,722,1],
        // Mage and nave
        ['site',651,654,3,58,26],['booth',651,618,3],['candles',698,628,1],['tome',604,692,0],
        ['rug',768,652,0,66,120],
        // Stargazer
        ['site',856,667,12,52,25],['booth',858,628,12],['hourglass',816,642,0],
        // Druid
        ['site',984,662,15,56,26],['booth',976,622,15],['bush',1054,690,1],['pumpkin',1064,712,2],['counter',1044,640,0,66],['stool',1078,664,0],
        // Fireside corners along the sill
        ['braid',540,750,0,84,16],['sofa',498,752,0,92],['round',574,752,0],['chair',620,752,1],['pot',684,758,4],['pumpkin',444,762,3],
        ['chair',884,752,0],['round',932,754,2],['sofa',1006,752,1,92],['pot',850,758,7],['basket',1066,756,3],['pot',1084,752,0]
      ]);
      put('banner',450,322,0,44);put('banner',1040,322,1,36);
    }
  }
  function wing(x,side){
    const id=T.id,c=x+184,styles=[['flag','herring'],['slab','mosaic'],['hex','marble']][id][side],walls=[['stone','panel'],['rock','rock'],['hull','panel']][id][side];
    floorAt(x,380,368,384,styles);hush(x,389,368,375);room(x,311,368,455,T.inside);
    if(T.gothic)terrace(x,293,8);
    wall(x,311,368,78,walls);eave(x,292,368);
    for(const a of [x,x+358]){
      const door=(a===x)===!!side;
      for(const [y,h] of door?[[389,130],[612,152]]:[[389,375]]){box(a-1,y,12,h,T.frame[0]);box(a,y,10,h,T.frame[2]);box(a+1,y,3,h,T.frame[4]);for(let j=9;j<h;j+=34){box(a,y+j,10,3,T.trim[2]);box(a,y+j,10,1,T.trim[4])}}
      column(a+5,311,86,6);
    }
    // A thick wall on the open side, a thin one along the alley, where the passage opens it.
    const g=side?1362:174,[l,r]=side?[6,14]:[14,6];
    for(const [y,h] of side?[[284,234],[618,150]]:[[292,476]])rim(x,y,h,l,-1);
    for(const [y,h] of side?[[284,484]]:[[292,226],[618,150]])rim(x+368,y,h,r,1);
    front(x-l,368+l+r,766,[g-34,g+34]);
    column(side?x+1:x-4,702,68,side?6:8);column(side?x+372:x+367,702,68,side?8:6);
    furnishWing(side,x,c);
  }
  function furnishWing(side,x,c){
    const id=T.id;
    // Forge above, kitchen below. Archive above, reading room below.
    const forge=[[
      ['shelf',x+42,386,5,54,62],['shelf',x+336,386,3,46,58],['rack',x+98,406,1,46],['rack',x+276,406,2,46],['bellows',x+128,424,1],
      ['site',x+107,503,0,54,25],['site',x+268,503,6,54,25],['barrel',x+66,430,5],['hoist',x+30,500,0],['anvil',c+4,470,0],['crucible',x+296,436,0],['ingots',x+254,424,2],
      ['armor',x+338,446,0],['armor',x+338,496,1],['trough',x+34,538,1,36]
    ],[
      ['web',x+14,316,0],['crystal',x+44,392,4,30],['altar',x+328,398,0],['rack',x+98,406,3,46],['skull',x+286,404,0],
      ['site',x+107,503,1,54,25],['site',x+268,503,7,54,25],['pool',x+38,462,1,20,9],['anvil',c+4,470,2],['crucible',x+254,452,1],['ingots',x+250,424,3],
      ['armor',x+338,436,2],['hoard',x+334,470,1],['hoist',x+30,548,0],['scrolls',x+72,432,1]
    ],[
      ['rackmount',x+34,390,0],['rackmount',x+66,390,1],['console',x+334,394,1],['arm',x+108,410,0],['arm',x+286,412,1],
      ['site',x+107,503,2,54,25],['site',x+268,503,8,54,25],['battery',x+34,440,0],['hoist',x+30,506,1],['rover',c+3,470,0],['crucible',x+300,446,2],['battery',x+338,456,1],['crate',x+338,500,3],['drone',x+206,436,0],['scrolls',x+76,430,2]
    ]][id];
    const kitchen=[[
      ['larder',52,688,0],['sack',46,712,2],['menu',362,692,0],['basket',372,716,2],['table',88,752,4,54],['stool',46,756,1],
      ['table',282,752,3,60],['stool',238,756,0],['stool',328,756,2],['barrel',372,754,1]
    ],[
      ['larder',52,688,1],['toadstool',46,720,3],['menu',362,692,1],['crystal',374,718,2,18],['lowtable',94,752,0],['capseat',56,756,1],
      ['lowtable',282,752,1],['capseat',242,756,0],['capseat',324,756,2],['toadstool',372,756,4]
    ],[
      ['larder',52,688,2],['menu',362,692,2],['pot',374,722,8],['lowtable',94,752,3],['pod',54,756,0],
      ['lowtable',282,750,2],['pod',242,756,1],['pod',324,756,0],['crate',374,758,4]
    ]][id];
    // The star floor is the heart of a maze. Rows, ends and gaps have the same plan in every theme.
    const maze=[
      ['bookrow',x+101,458,id,62,2],['bookend',x+143,458,id,30,0],['bookend',x+217,458,id,30,0],['bookrow',x+259,458,id,62,4],
      ['bookend',x+79,628,id,44,1],['bookrow',x+116,628,id,48,1],['bookend',x+243,628,id,24,1],['bookrow',x+280,628,id,54,0],
      ['bookrow',x+104,716,id,72,3],['bookend',x+152,716,id,26,0],['bookend',x+241,716,id,26,0],['bookrow',x+279,716,id,56,2],
      ['piles',x+36,650,id,2]
    ];
    const archive=[[
      ['tallcase',x+41,506,0,1],['tallcase',x+327,474,0,-1],['tallcase',x+327,584,0,-1],['cushion',x+40,573,1]
    ],[
      ['tallcase',x+41,506,1,1],['tallcase',x+327,474,1,-1],['tallcase',x+327,584,1,-1],['cushion',x+40,573,3]
    ],[
      ['tallcase',x+41,506,2,1],['tallcase',x+327,474,2,-1],['tallcase',x+327,584,2,-1],['cushion',x+40,573,2]
    ]][id];
    const reading=[[
      ['site',x+93,664,18,50,23],['site',x+259,664,3,50,23],['readdesk',c+1,670,0,88],['tallcase',x+41,756,0,1,46,88],['pot',x+344,628,3],['easel',x+338,686,0],
      ['readdesk',x+114,754,0,84],['pot',x+290,757,5],['tallcase',x+327,756,0,-1,46,76]
    ],[
      ['site',x+93,664,19,50,23],['site',x+259,664,4,50,23],['readdesk',c+1,670,1,88],['tallcase',x+41,756,1,1,46,88],['pot',x+344,628,9],['easel',x+338,686,1],
      ['readdesk',x+114,754,1,84],['crystal',x+290,757,1,24],['tallcase',x+327,756,1,-1,46,76]
    ],[
      ['site',x+93,664,20,50,23],['site',x+259,664,5,50,23],['readdesk',c+1,670,2,88],['tallcase',x+41,756,2,1,46,88],['pot',x+344,628,10],['easel',x+338,686,2],
      ['readdesk',x+114,754,2,84],['pot',x+290,757,8],['tallcase',x+327,756,2,-1,46,76]
    ]][id];
    if(side)apart([168,0,116][id],()=>scene([['starfloor',1325,520,id],['stacks',c,390,id],...archive,...reading,...maze]));
    else scene([['forge',c,387,id],...forge,['range',210,624,id],['worktop',209,692,id],['barstool',121,716,id],['barstool',296,716,id],...kitchen]);
    const gar=id===0?6:5;if(!side){garland(x+10,340,x+112,340,8,gar-1);garland(x+256,340,x+358,340,8,gar-1,1)}
    for(const a of [x+16,x+352])lamp(a,560,130,.55);lamp(c,560,150,.45);lamp(c,740,150,.5);lamp(x+60,740,130,.45);lamp(x+300,740,130,.45);
  }
  function observatory(){
    const id=T.id;room(480,40,576,236,T.inside.map((v,i)=>T.gothic?v*.94:v*[.98,1.02,1.16][i]));
    floorAt(480,100,576,172,T.gothic?'mosaic':'marble');hush(480,100,576,30,false);
    // Open arcade: the sky behind it is the horizon of this same map.
    box(480,94,576,14,T.stone[0]);box(480,95,576,9,T.stone[3]);box(480,95,576,2,T.stone[5]);
    const xs=[486,582,678,858,954,1050];
    for(let i=0;i<5;i++){const a=xs[i],b=xs[i+1],w=b-a;for(let u=a+8;u<b-6;u+=9){box(u,80,4,16,T.stone[1]);box(u,80,2,16,T.stone[4])}box(a,76,w,5,T.stone[0]);box(a,76,w,3,T.stone[4]);
      for(let u=0;u<w;u++){const q=u/w*2-1,d=17*(1-sqrt(max(0,1-q*q)));box(a+u,20,1,6+d,T.frame[1]);box(a+u,25+d,1,2,T.trim[4])}}
    beam(476,12,584,12);for(const a of xs)column(a,14,96,7,id===0?T.frame:T.stone);
    for(const [a,b,c] of [[480,605,0],[651,885,1],[931,1056,0]]){box(a,262,b-a,12,T.stone[0]);box(a,263,b-a,4,T.stone[5]);box(a,267,b-a,6,T.stone[2]);for(let u=a+4;u<b-3;u+=10)box(u,267,3,6,T.stone[4])}
    for(const a of [480,1048]){box(a,104,9,168,T.frame[0]);box(a+1,104,7,167,T.frame[3]);box(a+1,104,2,167,T.frame[5])}
    put('dome',768,12,id);
    const extra=[[['telescope',724,132,0],['board',574,140,2],['globe',980,140,1],['shelf',513,132,2,42,48],['shelf',1020,132,0,48,48]],
      [['crystal',724,130,1,30],['altar',566,140,1],['statue',978,140,2],['crystal',514,136,2,34],['crystal',1022,136,3,34]],
      [['telescope',724,132,1],['console',566,140,2],['holo',980,140,1],['rackmount',512,134,0],['rackmount',1024,134,1]]][id];
    scene([['site',768,190,12+id,104,50],['site',635,190,18+id,50,23],['site',893,190,6+id,50,23],['booth',656,140,18+id],['booth',904,140,6+id],['orrery',768,189,id],['telescope',822,132,2],...extra,
      ['moonphase',630,34,0],['moonphase',906,34,1],['hourglass',516,176,0],['pot',516,214,id===1?9:11],['tome',1022,176,2],['pot',1022,214,id===1?8:3],['table',540,254,id===2?4:0,60],['table',996,254,6,60],['stool',578,252,2],['stool',956,252,1],
      ['candelabra',676,252,0],['candelabra',860,252,1],['pot',700,254,0],['pot',836,254,5]]);
    if(T.gothic){
      for(const a of xs){
        for(const d of [-12,12])lancet(a+d,77,5,50,true);
        for(const d of [-1,1])for(let i=0;i<34;i++){
          const y=25+round((33-i)**2*.035);
          box(a+d*(i+6),y,1,3,T.frame[0]);dot(a+d*(i+6),y+3,T.trim[4]);
        }
      }
    }else{garland(486,36,582,36,8,3);garland(954,36,1050,36,8,3,1);garland(678,34,858,34,14,6,2)}
    lamp(768,150,200,.5,T.gothic?[.8,.82,.88]:[.8,.8,1]);
  }
  function woods(){
    const id=T.id,keep=[];
    trail([[167,192],[182,232],[240,262],[330,276],[408,286],[413,400],[413,520]],24);trail([[1369,192],[1352,232],[1290,262],[1200,276],[1126,286],[1122,400],[1122,520]],24);
    const free=(x,y)=>!(x>452&&x<1084)&&hypot(x-167,(y-160)*1.4)>86&&hypot(x-1369,(y-160)*1.4)>86&&!(y>262&&y<300)&&!(abs(abs(x-768)-601)<84&&y>150&&y<262)&&!(abs(y-(x<768?238:238))<26&&(x>150&&x<330||x>1206&&x<1386))&&!(abs(abs(x-768)-428)<92&&y>168&&y<264)&&keep.every(([a,b])=>hypot(a-x,(b-y)*1.7)>43);
    for(let i=0;i<900;i++){const x=12+rnd(W-24),y=112+rnd(186);if(free(x,y))keep.push([x,y])}
    const rows=keep.map(([x,y])=>['tree',x,y,[0,1,2,3,0,1,5,3,6,2,4][rnd(11)],.62+(y-112)/186*.36]);
    if(id===0)for(const [x,y] of keep)litter(x+5,y+5,34,12,16,T.leaf.slice(0,3));
    const near=[[['bush',92,206,0],['rock',98,132,0],['post',228,204,1],['bench',168,238,1,50],['logs',368,254,2],['bloom',118,236,2],['sign',398,300,0],['statue',88,168,0],['fence',318,256,0,50]],
      [['bush',1296,206,2],['bush',1446,132,0],['rock',1446,208,2],['post',1304,132,1],['statue',1452,166,1],['logs',1206,262,1],['bloom',1410,238,3],['sign',1138,300,1],['rock',1290,170,1],['rock',1262,246,3]]];
    const swap=r=>id===1&&r[0]==='logs'?['drip',r[1],r[2],2]:id===2&&r[0]==='logs'?['solar',r[1],r[2],r[3]&1]:id===2&&r[0]==='statue'?['dish',r[1],r[2],r[3]]:id===1&&r[0]==='toadstool'?[r[0],r[1],r[2],3+(r[3]>>1)]:r;
    if(id===2)rows.push(['mast',1300,236,1],['turbine',58,180,0],['turbine',1486,190,1],['turbine',310,170,.6]);
    const extra=[['birdbath',420,236,id],['birdbath',1116,236,id],['birdhouse',264,220,id],['birdhouse',1430,232,id],...near.flat().map(swap)];
    const gone=givesWay(rows.filter(r=>r[0]==='tree'),[...rows.filter(r=>r[0]!=='tree'),...extra]);
    scene([...rows,['cliff',167,130,id],['cliff',1369,130,id],['lawn',340,200,id],['lawn',1196,200,id],['pavilion',167,166,0],['pavilion',1369,166,1],...extra],gone);
    // The side alleys keep their own path, lantern and hedge.
    for(const x of [403,1132])for(let y=330;y<500;y+=34)clump(x+(x<768?-2:2),y,6,2.6,T.leaf[id?1:3]);
    for(const [x,y] of [[413,470],[1122,470]])put('post',x,y,0);
    for(const x of [413,1122]){trail(id?[[x,632],[x,796]]:x<768?[[x,632],[x,800],[430,872],[486,910]]:[[x,632],[x,800],[1110,872],[1052,910]],20);scene([['bush',x-1,690,id?1:2],['post',x+2,650,1],['bloom',x,740,id?5:1]])}
  }
  function garden(){
    const id=T.id;
    plinth(27,776,368,[136,212]);plinth(1141,776,368,[1324,1400]);plinth(432,782,672,[718,818]);
    for(const [a,b,y] of [[13,27,776],[395,401,776],[1135,1141,776],[1509,1523,776],[426,432,782],[1104,1110,782]]){cast(a,y+18,b-a,10);masonry(a,y,b-a,18,T.stone,a);box(a,y,b-a,1,T.stone[5]);box(a,y+17,b-a,2,T.stone[0])}
    for(const [a,b,y] of [[13,136,776],[212,401,776],[1135,1324,776],[1400,1523,776],[426,718,782],[818,1110,782]])vents(a,b,y);
    for(const [x,s] of [[540,-1],[996,1]]){
      trail([[768+s*42,876],[768+(x-768)*.5,884],[x,916]],26);oval(x,920,62,26,T.path[0]);
      for(let k=0;k<4;k++)for(let i=0;i<26-k*6;i++){const a=i*2*PI/(26-k*6)+k*.2,b=56-k*15;ball(x+cos(a)*b,920+sin(a)*b*.42,7,4,T.path,-.4)}
      // Subtle flat mosaic inlay at the heart of each garden workplace.
      const mc=id===0?(s<0?R.gold:R.amber):id===1?(s<0?R.ice:R.pink):R.ice;
      const inlay=()=>{hoop(x,920,34,14,mc[3]);hoop(x,920,17,7,mc[4]);around(x,920,25,10.5,8,(u,w,i)=>diamond(u,w,2,1,mc[i%2?4:3]));art(x-5,915,emblems[s<0?'leaf':'moon'],mc)};
      if(id)lit(185,inlay);else inlay();
    }
    trail([[214,890],[250,900],[330,930],[332,966]],22);trail([[1322,890],[1290,900],[1240,930],[1180,966]],22);
    if(id===0)for(const [x,y] of [[60,900],[660,900],[880,900],[1480,900],[768,820],[540,960],[996,960]])litter(x,y,86,32,70,T.leaf.slice(0,3));
    const posts=[];for(const x of [174,768,1362])for(const s of [-46,46])for(const y of [842,928])posts.push(['post',x+s,y,(y===842)===(x===768)?0:1]);
    const sets=[[ // autumn harvest
      ['tree',56,884,6,.95],['hive',34,944,0],['hive',88,952,1],['bench',92,908,0,44],['basket',64,932,0],['bush',28,816,4],
      ['fence',318,824,0,150],['scarecrow',318,868,0],['pumpkin',262,850,0],['pumpkin',288,884,2],['pumpkin',348,862,4],['pumpkin',374,900,3],['pumpkin',250,892,1],['cart',388,866,0],['hay',396,926,1],['hay',440,946,0],['sack',256,930,0],['crate',282,944,2],
      ['fire',592,872,0],['logs',486,872,2],['tent',470,842,0],['logs',616,836,0],['barrow',470,948,0],
      ['bloom',650,814,1],['statue',712,858,0],['tree',872,886,1,1],['well',902,948,1],['bloom',846,944,0],['statue',824,858,1],
      ['tent',1066,840,1],['bush',930,842,5],['toadstool',938,952,2],['pumpkin',1056,944,1],['bloom',966,862,3],['chest',1052,886,1],
      ['greenhouse',1172,882,0],['planter',1120,926,0,60],['planter',1196,926,1,60],['planter',1270,850,2,60],['sack',1244,892,2],['basket',1266,946,4],['fence',1172,948,1,90],
      ['hay',1504,850,2],['rock',1506,952,0],['bush',1430,824,3]],
     [ // glowing underground banks
      ['tree',56,884,0,1],['tree',104,944,7,.9],['drip',34,948,0],['toadstool',92,900,3],['crystal',28,824,1,20],
      ['pool',318,868,0,46,15],['tree',262,850,1,.8],['tree',384,858,2,.9],['crystal',404,908,2,26],['toadstool',256,908,4],['skull',440,868,1],['cart',300,936,1],['rails',300,936,0,96],['drip',446,938,1],['bloom',366,908,5],['altar',250,948,0],
      ['fire',592,872,1],['crystal',484,880,0,24],['tent',462,842,0],['crystal',620,836,4,24],['barrow',470,948,1],
      ['statue',712,858,2],['tree',872,886,0,1],['well',902,948,0],['bloom',846,944,5],['statue',824,858,0],
      ['tent',1066,840,1],['drip',930,846,2],['toadstool',938,952,4],['hoard',1056,944,1],['crystal',966,862,3,18],['chest',1052,886,1],
      ['pool',1172,868,2,44,14],['planter',1120,926,5,60],['planter',1196,926,1,60],['tree',1262,856,4,.8],['tree',1096,858,7,.8],['crystal',1244,900,3,22],['skull',1270,948,0],['fence',1172,948,1,90],
      ['rock',1506,952,3],['crystal',1430,832,1,22]],
     [ // hydroponics
      ['tree',56,884,0,.95],['solar',44,944,1],['solar',100,952,0],['drone',96,890,0],['turbine',26,840,2],
      ['greenhouse',300,884,0],['tower',368,852,0],['tower',404,852,1],['tower',440,852,2],['planter',386,898,6,80],['planter',270,934,0,64],['tank',448,930,2],['barrel',246,890,2],['crate',368,944,5],['drone',420,924,1],
      ['fire',592,872,1],['bench',482,876,1,50],['tent',470,842,1],['battery',620,838,1],['barrow',470,948,2],
      ['statue',712,858,2],['tree',872,886,0,1],['well',902,948,0],['bloom',846,944,5],['mast',826,872,0],
      ['holo',1062,846,1],['bush',930,842,5],['bloom',938,952,2],['rover',1054,946,1],['bloom',966,862,3],['chest',1052,890,0],
      ['greenhouse',1172,882,0],['planter',1120,926,3,60],['planter',1196,926,4,60],['tower',1258,860,1],['tower',1288,848,0],['tank',1250,910,0],['basket',1272,946,4],['fence',1172,948,1,90],
      ['rock',1518,946,3],['dish',1500,828,1]]][id];
    scene([...posts,...sets,['lawn',688,905,id,40,16],['bed',540,918,id*2],['bed',996,918,id*2+1],['deck',648,988,id],['grove',1456,960,id],['easel',1000,868,id],['birdhouse',id===2?1230:1290,id===2?842:846,id],['dock',332,968,0],['dock',1180,966,1],['bush',500,806,0],['bush',592,806,1],['bush',936,806,id?1:3],['bush',1040,806,2]]);
    scene([['boat',414,1022,0],['boat',1170,1044,2,50],['boat',930,1008,id===0?1:0],['lily',262,1034,0],['lily',560,998,1],['lily',700,1052,0],['float',540,1034,id],['float',1010,1050,id],['float',300,1048,id],['float',1262,1026,id],['float',80,1018,id],['lily',866,1052,1],['lily',1236,1000,0],['lily',1290,1050,1],['lily',60,1040,1],['lily',1470,1010,0]]);
    for(const [x,n] of [[232,18],[244,24],[256,16],[486,22],[498,15],[584,20],[856,18],[868,25],[1056,22],[1070,16],[1108,20],[1424,17],[24,22],[38,16]])hang('reed',x,bankTop(x)-1,n,x%3);
    // A dense southern bank closes the composition.
    const south=[],pathGap=x=>[174,768,1362].some(a=>abs(a-x)<58);
    for(let x=10;x<W;x+=31){const y=1118+rnd(12);if(!pathGap(x))south.push(['tree',x,y+(x%2?30:18),[0,1,2,3,5,1,0,4,6,2][rnd(10)],.72])}
    for(let x=24;x<W;x+=66)if(!pathGap(x))south.push([['bush',x,1108,rnd(6)],['rock',x,1104,rnd(4)],['bloom',x,1106,id?5:rnd(5)],['toadstool',x,1106,id===1?3+rnd(2):rnd(3)]][rnd(4)]);
    const seats=[['sign',268,1108,1],['bench',884,1110,id?1:0,50],['post',92,1112,2],['post',846,1112,2],['post',1444,1112,2],...(id===1?[]:[['tree',1268,1110,7,.84]])];
    scene([...south,...seats],givesWay(south,seats));
    // Branches close to the viewer frame the two lower corners.
    for(const s of [0,1])for(let i=0;i<54;i++){const q=h2(i,s,3)*1.57,d=sqrt(h2(i,s,4))*74,u=cos(q)*d,w=sin(q)*d*.62;clump(s?W-u:u,H-w,6+rnd(4),1.1+rnd(3)*.3,id?T.leaf[i%2?4:2]:i%5?R.pine:R.crimson)}
  }
  // ── Beyond the map ─────────────────────────────────────────────────────
  // The land has no end. Mountains stand behind the northern wood and a lake with islands lies
  // past the southern road; woods, river and shore go on to both sides. Every strip is a scene
  // of its own with its own buffer, so the map, its floor plan and its objects stay as they are.
  // A strip with a stride repeats without a seam, so any window is full. Depth is told by parallax.
  const NORTH=400,SOUTH=400,SPARE=64,LAP=48,HALF=W/2,TILE=512,OPEN=640;
  const rise=(x,list)=>max(...list.map(([a,h,w])=>h*max(0,1-abs(x-a)/w)**1.18));
  const strips={ // x, y, width, height, how far it follows the view (above 0 distant, below 0 near), stride
    vault:[0,-NORTH-TILE,W,TILE,.26,W],far:[0,-NORTH,W,NORTH+100,.17,W],near:[-HALF,-280,2*W,380,.08,2*W],aloft:[180,-340,216,230,.08,2*W],roof:[0,-NORTH,W,232,.08,W],brow:[0,-96,2*W,100,0,2*W],
    low:[0,H-72,W,SOUTH+72,0,0],aside:[W-LAP,0,W+2*LAP,H+SOUTH,0,W],reef:[-HALF,H+92,2*W,SOUTH-52,-.1,2*W],deep:[0,H+SOUTH-60,W,OPEN,0,W]
  };
  const layers=['sky',...Object.keys(strips)];
  // The strips a window can ever show. One that is wider than the whole land needs the woods beside
  // the map, one that is higher needs more sky and more lake, and only the cave has a ceiling.
  function need(v){
    const wide=v.w/v.h>W/(H+NORTH+SOUTH)-.004,id=kept?.T.id;
    return ['sky','far','near',...(id===1?['roof','brow']:id===0&&!kept?.T.gothic?['aloft']:[]),'low','reef','deep',...(wide?['aside']:['vault'])];
  }
  // Air between the viewer and the mountains, by the hour.
  const distance=[
    {dusk:[1.04,.74,.84],rain:[.52,.6,.72],night:[.24,.31,.58],dawn:[.98,.82,.98],day:[.86,1.02,1.16]},
    {dusk:[.8,.74,1],rain:[.62,.68,.92],night:[.46,.44,.78],dawn:[.86,.76,1.02],day:[.88,.92,1.12]},
    {dusk:[.92,.8,.98],rain:[.5,.62,.76],night:[.24,.36,.62],dawn:[.94,.86,1.02],day:[.84,1.04,1.14]},
    {dusk:[.94,.94,.98],rain:[.62,.66,.72],night:[.36,.36,.42],dawn:[1.02,1.02,1.06],day:[1.3,1.32,1.34]}
  ];
  const shore=x=>H+104+round(9*sin(x*.011)+6*sin(x*.027+1)+5*noise(x,0,24,71));
  const soft=p=>p<=0?0:p>=1?1:p*p*(3-2*p);
  // The land beside the map lies between its right edge and its left one, and agrees with both.
  const between=(x,fn)=>{const f=soft((x-W*1.3)/(W*.4));return f<=0?fn(x):f>=1?fn(x-2*W):fn(x)*(1-f)+fn(x-2*W)*f};
  // Noise that closes into a ring over the width of a strip, and over its height as well.
  const ring=(x,y,k,s)=>{const f=soft(((x-OX)/PW-.86)/.14);return f?noise(x,y,k,s)*(1-f)+noise(x-PW,y,k,s)*f:noise(x,y,k,s)};
  // A strip is painted in short steps too. Between two steps the shared brush goes back to its owner.
  const kin=['smoke','perch','sway','falls','water','sites'];
  const hands=()=>[px,em,E,seed,PW,PH,OX,OY,T,lamps,ambient,lights,pads,thin,loop,...kin.map(k=>anchors[k])];
  function take(v){let more;[px,em,E,seed,PW,PH,OX,OY,T,lamps,ambient,lights,pads,thin,loop,...more]=v;kin.forEach((k,i)=>anchors[k]=more[i])}
  function* easel([x,y,w,h],wraps,job,owner){
    let mine=[new Uint32Array(w*h),new Uint8Array(w*h),0,977,w,h,x,y,owner.T,[],[],[],[],true,wraps,...kin.map(k=>k==='sites'?{}:[])];
    for(let done=false;!done;){
      const old=hands();take(mine);
      try{done=job.next().done;mine=hands()}finally{take(old)}
      if(!done)yield;
    }
    const [out,mark]=mine;for(let i=0;i<out.length;i++)if(out[i])out[i]=(out[i]&0xffffff|(mark[i]||1)<<24)>>>0;
    const own={lamps:mine[11]};kin.forEach((k,i)=>own[k]=mine[15+i]);
    return {px:out,x,y,w,h,lamps:mine[9],ambient:mine[10],T:owner.T,air:distance[owner.T.gothic?3:owner.T.id],own};
  }
  function* strip(name,owner){
    if(name==='aloft')return yield* aloft(owner);
    const [,,w,,,step]=strips[name],job=({vault:crust,far:massif,near:foothills,roof:icicles,brow:ledge,low:lakeside,aside:outland,reef:islands,deep:openLake})[name]();
    const S=yield* easel(strips[name],step===w,job,owner);
    // Light from the windows of the settlement reaches over the border.
    if(name==='aside')for(const [a,b,r,...more] of owner.lamps){if(a+r>W)S.lamps.push([a,b,r,...more]);if(a-r<0)S.lamps.push([a+2*W,b,r,...more])}
    (owner.strips??={})[name]=S;
  }
  function* place(rows,n=4){let i=0;for(const r of rows.slice().sort((a,b)=>depth(a)-depth(b))){put(...r);if(++i%n===0)yield}}
  // A mountain is a height for every column and a crest that wanders down from each summit:
  // the side towards the light, the shaded side, gullies between them and snow above.
  function* mountains(base,list,p,snow,s,rough=1){
    const peaks=list.flatMap(([a,h,w])=>[-PW,0,PW].map(o=>[a+o,h,w,a]).filter(([b])=>b+w>OX&&b-w<OX+PW));
    // The tallest stand furthest back, so that a lower one overlaps their feet.
    for(const [cx,tall,wide,id] of peaks.sort((a,b)=>b[1]-a[1])){
      for(let x=max(OX,2*round((cx-wide)/2)),n=0;x<min(OX+PW,cx+wide);x+=2){
        if(++n%48===0)yield;
        const q=1-abs(x-cx)/wide;if(q<=0)continue;
        let top=tall*q**1.18;top+=rough*(ring(x,0,30,s)*20+ring(x,0,9,s+1)*9-10)*min(1,top/60);
        const crest=round(base-top);
        for(let y=max(crest,OY);y<base+20;y+=2){
          const down=y-(base-tall),ridge=cx+(noise(y,id,34,s+2)-.5)*(16+down*.34)+down*.1;
          const lit=x<ridge,n=noise((x-cx)*(lit?1:-1)+down*.9,down*.42,19,s+3)*.7+ring(x,y,6,s+4)*.3;
          let t=lit?3:1;if(n>.63)t++;else if(n<.36)t--;
          let c=p[clamp(t,0,4)];
          if(snow){const line=tall*(.2+.32*ring(x,0,15,s+5)+(n-.5)*.34);if(y-crest+(tall-top)*.55<line)c=lit?(n>.42?snow[2]:snow[1]):(n>.6?snow[1]:snow[0])}
          if(y-crest<2)c=snow?snow[lit?2:1]:p[lit?5:2];
          box(x,y,2,2,c);
        }
      }
    }
  }
  function veil(y0,y1,c,k0,k1){ // mist that thickens downwards and only touches what is painted
    const v=ink(c);
    for(let y=max(0,y0-OY);y<min(PH,y1-OY);y++){
      const a=k0+(k1-k0)*(y+OY-y0)/(y1-y0);
      for(let i=y*PW,e=i+PW;i<e;i++){const q=px[i];if(!q||em[i]>214)continue;const n=1-a;px[i]=(255<<24|((q>>16&255)*n+v.b*a)<<16|((q>>8&255)*n+v.g*a)<<8|(q&255)*n+v.r*a)>>>0}
    }
  }
  // ── The old town of Vesper ───────────────────────────────────────────
  // It stands in the mist where other worlds have their mountains: roofs and spires row behind
  // row, columns of a forgotten hall, a viaduct, and the great minster on the axis of the map.
  // Shapes are nearly black, the moon draws one thin edge on them, and few windows are awake.
  const soot=['#050609','#0b0d11','#13161b','#1e2229','#3a414b','#59626e'];
  const glint=c=>c.map((v,i)=>i?v:soot[0]);
  function gable(x,y,b,h,p){for(let j=0;j<h;j++){const n=b*(1-j/h)**1.12;box(x-n,y-j,2*n+1,1,p[j%5===4?1:2]);if(n>1){box(x+n-1,y-j,1,1,p[4]);box(x-n,y-j,1,1,p[1])}}box(x,y-h-5,1,6,p[3])}
  function needle(x,y,b,h,p){for(let j=0;j<h;j++){const n=b*(1-j/h)**1.25;box(x-n,y-j,2*n+1,1,p[j%9===8?1:2]);if(n>1.4){box(x-n,y-j,1,1,p[1]);box(x+n,y-j,1,1,p[4]);if(j%6===3){box(x-n-1,y-j,1,2,p[2]);box(x+n+1,y-j,1,2,p[4])}}}box(x,y-h-7,1,8,p[4]);diamond(x,y-h-3,1,2,p[4])}
  function pointed(x,y,b,h,fn){for(let i=-b;i<=b;i++){const n=h-round((1-sqrt(max(0,1-(i/(b+.7))**2)))*b*1.7);if(n>0)fn(x+i,y-n,n,i)}}
  function pane(x,y,b,h,p,tone){pointed(x,y,b+1,h+2,(u,v,n)=>box(u,v,1,n,p[0]));if(tone)lit(235,()=>pointed(x,y,b,h,(u,v,n,i)=>{for(let j=0;j<n;j++)if(!(b>1&&i===0)&&(v+j)%7!==0)box(u,v+j,1,1,tone[(v+j)%7<3?1:0])}));else pointed(x,y,b,h,(u,v,n,i)=>box(u,v,1,n,i?p[1]:p[0]))}
  const candle=['#8a5526','#d99b52'],ruby=['#7a141c','#d8413a'];
  function shaft(x,y,b,h,p){
    for(let i=-b;i<=b;i++){const e=i/(b+.4),rib=b>5&&(i+b)%5===0;box(x+i,y-h,1,h,p[i===b?4:rib?3:e<-.55?1:e>.6?3:2]);if(rib)box(x+i-1,y-h,1,h,p[1])}
    for(let j=14;j<h;j+=19){box(x-b-1,y-j,2*b+3,1,p[3]);box(x-b-1,y-j+1,2*b+3,1,p[0])}
    box(x-b-2,y-h,2*b+5,2,p[3]);box(x-b-2,y-h+2,2*b+5,1,p[0]);
  }
  function towers(from,to,land,p,seed,tall,awake){
    for(let x=from,k=0;x<to;k++){
      const a=h2(k,seed,1),b=h2(k,seed,2),c=h2(k,seed,3),n=round(6+a*8),h=round(tall*(.35+b*.65)),y=land(x+n)+8,m=x+n;
      if(c<.2){shaft(m,y,max(3,n-4),h*1.25,p);needle(m,y-h*1.25,max(4,n-3),18+h*.7,p)}
      else{
        box(x,y-h,2*n+1,h,p[2]);box(x,y-h,2,h,p[1]);box(x+2*n,y-h,1,h,p[4]);for(let j=6;j<h;j+=8)box(x,y-j,2*n,1,p[1]);
        gable(m,y-h,n+2,n*(1.3+a),p);if(c>.55){box(x+3,y-h-n*1.1,4,n*1.2,p[1]);box(x+6,y-h-n*1.1,1,n*1.2,p[3]);box(x+2,y-h-n*1.1-1,6,2,p[3]);if(awake&&c>.86)smoke(x+5,y-h-n*1.1-4,.8)}
        if(c>.32&&c<.5)needle(m,y-h-n,3,16+a*20,p);
      }
      for(let j=7;j<h-3;j+=9)for(let i=4;i<2*n-2;i+=6){const q=h2(k*7+i,j,seed);if(q<awake)lit(235,()=>{box(x+i,y-j-4,2,4,candle[1]);box(x+i,y-j-1,2,1,candle[0])});else if(q<.42)box(x+i,y-j-4,2,4,p[0])}
      x+=2*n+1+round(h2(k,seed,4)*9)-2;
    }
  }
  // The minster: two towers over the west front, a rose of ruby glass, a crossing spire behind
  // them and flying buttresses that come down in three steps on either side.
  function minster(x,y){
    const p=soot,dark=glint(['','#0e1115','#161a1f','#1f242a','#333a43','#4c555f']);
    // The spire over the crossing, in the haze of the nave behind.
    shaft(x,y-150,13,46,dark);for(const i of [-8,0,8])pane(x+i,y-156,2,30,dark,null);for(const i of [-14,14])needle(x+i,y-196,3,24,dark);needle(x,y-196,11,112,dark);
    for(let j=0;j<44;j++){const b=62-j*.72;box(x-b,y-108-j,2*b+1,1,dark[j%6===5?1:2]);box(x+b,y-108-j,1,1,dark[4])}
    // Buttresses, each pier with its pinnacle, and the ribs that lean on the wall.
    for(const s of [-1,1]){
      for(let j=0;j<3;j++){const l=88+j*26,h=[84,62,42][j];box(s>0?x+88:x-l-26,y-h+16,l-62,h-16,dark[1]);for(let i=0;i<l-66;i+=12)pane(x+s*(92+i),y-10,3,h-44,dark,j===1&&i===12?candle:null)}
      [[104,104,30],[131,78,26],[158,54,22]].forEach(([d,h,n],j)=>{
        const a=x+s*d;shaft(a,y,5-j*.5|0,h,p);needle(a,y-h,5,n,p);box(a-1,y-h+12,3,9,p[0]);
        const to=x+s*(j?d-27:90),up=y-(j?[0,92,68][j]:122),X=a-s*4,Y=y-h+8;
        for(const [lift,c] of [[0,4],[13,3]])for(let i=0,m=abs(to-X);i<=m;i++){const u=i/m,v=Y+lift+(up-Y)*u+7*sin(u*PI)*(lift?1:.3);box(X+(to-X)*u,v,1,3,p[2]);box(X+(to-X)*u,v,1,1,p[c])}
      });
    }
    // The west front.
    box(x-46,y-118,93,118,p[2]);for(let j=8;j<118;j+=9)box(x-46,y-j,93,1,p[1]);
    for(let j=0;j<46;j++){const b=48*(1-j/46);box(x-b,y-118-j,2*b+1,1,p[2]);box(x+b-1,y-118-j,2,1,p[4]);box(x-b,y-118-j,2,1,p[1]);if(j%7===3){box(x+b+1,y-119-j,2,2,p[4]);box(x-b-2,y-119-j,2,2,p[2])}}needle(x,y-160,3,18,p);
    pane(x,y-124,3,20,p,candle);
    // Its rose, a sister of the one in the hall.
    const X=x,Y=y-82;oval(X,Y,25,25,p[0]);oval(X,Y,24,24,p[4]);oval(X,Y,22,22,p[0]);
    lit(240,()=>{for(let i=0;i<12;i++){const a=i*PI/6;oval(X+cos(a)*16,Y+sin(a)*16,4,4,ruby[0]);oval(X+cos(a)*16,Y+sin(a)*16,2,2,ruby[1]);oval(X+cos(a)*8,Y+sin(a)*8,1,1,'#f0a066')}oval(X,Y,4,4,ruby[0]);oval(X,Y,2,2,'#ffd59a')});
    glow(X,Y,46,'flame','#c8322e');
    for(let i=-40;i<41;i+=8){pane(x+i,y-40,2,13,p,null);box(x+i-4,y-40,8,1,p[3])}box(x-46,y-56,93,2,p[3]);box(x-46,y-38,93,2,p[3]);
    for(const [i,b,h] of [[-31,8,26],[0,12,33],[31,8,26]]){for(const k of [4,2,0])pointed(x+i,y,b+k,h+k,(u,v,n)=>box(u,v,1,n,p[k===2?1:k?4:0]));lit(235,()=>pointed(x+i,y,b-4,h-9,(u,v,n,j)=>box(u,v,1,n,j?candle[0]:'#3b2214')))}
    // Towers with tall louvres, a crown of pinnacles and spires of unequal height.
    for(const [s,h,n] of [[-1,196,74],[1,184,96]]){
      const a=x+s*68;shaft(a,y,21,h,p);
      for(const [b,l] of [[y-14,30],[y-58,42],[y-116,58]])for(const i of [-10,0,10])pane(a+i,b,3,l,p,h2(i+20,round(b-y)+200,3)<.16?candle:null);
      for(const i of [-21,-10,10,21])needle(a+i,y-h,abs(i)>12?4:2,abs(i)>12?27:15,p);
      box(a-15,y-h-10,31,10,p[2]);for(let i=-14;i<15;i+=4)box(a+i,y-h-12,2,4,p[3]);needle(a,y-h-9,13,n,p);
      lit(235,()=>box(a,y-h-9-n-9,1,3,'#ffcf8a'));
    }
    lamp(x,y-14,120,.6,amberGlow);
  }
  // A clock tower, or a ruined front with an empty window.
  function belfry(x,y,h){
    const p=soot;shaft(x,y,14,h,p);for(const j of [20,64])for(const i of [-6,6])pane(x+i,y-j,2,24,p,j>40&&i>0?candle:null);
    for(const i of [-14,14])needle(x+i,y-h,4,22,p);oval(x,y-h+18,11,11,p[0]);oval(x,y-h+18,10,10,p[4]);lit(240,()=>{oval(x,y-h+18,8,8,'#b98d55');oval(x-1,y-h+17,6,6,'#dcb87c')});
    for(let i=0;i<12;i++)box(x+round(sin(i*PI/6)*7),y-h+18+round(cos(i*PI/6)*7),1,1,p[0]);line(x,y-h+18,x,y-h+12,p[0]);line(x,y-h+18,x+4,y-h+20,p[0]);glow(x,y-h+18,26,'lantern','#d9a25c');needle(x,y-h,13,62,p);lamp(x,y-h+18,60,.4,amberGlow);
  }
  function ruin(x,y){
    const p=soot;for(const [a,h] of [[-46,92],[-24,58],[24,74],[46,36]]){shaft(x+a,y,5,h,p);box(x+a-6,y-h-2,4,4,p[2]);box(x+a+2,y-h-5,4,6,p[3])}
    for(let i=-22;i<=22;i++){const v=y-34-round(36*sqrt(max(0,1-(i/23)**2)));box(x+i,v,1,5,p[2]);box(x+i,v,1,1,p[4])}for(const i of [-8,8]){box(x+i,y-60,2,30,p[2]);box(x+i+1,y-60,1,30,p[4])}
    for(const [a,b] of [[-44,-26],[28,44]])for(let i=a;i<=b;i++){const h=12+round(noise(x+i,3,6,9)*30);box(x+i,y-h,1,h,p[1]);box(x+i,y-h,1,2,p[3])}
  }
  function viaduct(from,to,y,land){
    const p=soot,step=34;
    for(let x=from,k=0;x<to;x+=step,k++){
      const low=max(land(x),land(x+step))+30,gone=k%9===6;
      box(x-4,y,9,low-y,p[2]);box(x-4,y,2,low-y,p[1]);box(x+4,y,1,low-y,p[4]);for(let j=9;j<low-y;j+=9)box(x-4,y+j,8,1,p[1]);
      if(gone)continue;
      for(let i=0;i<step-8;i++){const h=round(12*(1-sqrt(max(0,1-((i-(step-9)/2)/((step-7)/2))**2))));box(x+5+i,y-9,1,9+h,p[2]);box(x+5+i,y+h,1,1,p[4])}
      box(x-4,y-10,step+1,3,p[3]);box(x-4,y-10,step+1,1,p[4]);for(let i=0;i<step;i+=5)box(x-3+i,y-13,2,3,p[2]);
      if(k%3===1){box(x,y-22,1,12,p[3]);lit(240,()=>box(x-1,y-24,3,3,'#e0a45a'));glow(x,y-23,13,'lantern','#d9a25c')}
    }
  }
  function* oldTown(){
    const mist=(base,amp,s)=>x=>round(base-amp*ring(x,0,150,s));
    // Two rows of spires so far away that the haze has all but swallowed them.
    towers(OX,OX+PW-14,mist(40,40,31),['#23272d','#2a2e35','#30353c','#363b43','#444a52','#565c65'],5,150,0);yield;veil(-250,100,'#4a4f58',.1,.55);
    // Columns of a hall that nobody remembers stand taller than any roof.
    for(const [x,h,b] of [[96,300,9],[238,214,8],[402,338,10],[596,246,8],[1118,270,9],[1296,352,11],[1444,232,8]]){
      const p=['#14171b','#1b1f24','#23272d','#2b3037','#3a4048','#515861'];shaft(x,100,b,h,p);box(x-b-4,100-h-5,2*b+9,6,p[3]);box(x-b-6,100-h-8,2*b+13,4,p[2]);box(x-b-6,100-h-8,2*b+13,1,p[5]);
      for(let i=-b-6;i<b+7;i+=3)box(x+i,100-h-8-round(h2(i,x,3)*9),3,round(h2(i,x,3)*9),p[2]);yield;
    }
    towers(OX,OX+PW-14,mist(78,30,37),['#14171b','#191c21','#1f2329','#262a31','#353a42','#4a5059'],11,104,.05);yield;veil(-160,100,'#545a63',0,.72);
  }
  function* massif(){
    E=FAR;
    if(T.gothic)return yield* oldTown();
    if(T.id===1){
      // Under the earth the mountains are pillars of rock with veins that glow.
      const p=['#15112c','#231c46','#342a5e','#4a3c78','#6a5798','#9b86c0'];
      yield* mountains(100,[[60,250,90],[250,330,84],[470,240,96],[690,300,70],[900,210,100],[1090,330,86],[1330,270,96],[1500,320,80]],p,null,501,1.7);
      for(let i=0;i<64;i++){
        const x=OX+rnd(PW),y=-250+rnd(300),q=ink(p[0]);if(!px[(round(y)-OY)*PW+round(x)-OX])continue;
        const c=pick([R.ice,R.pink,R.violet]);lit(225,()=>{let u=x,v=y;for(let k=0;k<9+rnd(16);k++){box(u,v,1,2,c[4]);u+=rnd(3)-1;v+=2}});
      }
      yield;veil(-60,100,'#4b4a92',0,.6);return;
    }
    const ice=T.id===2,p=ice?['#1c3a63','#27507f','#3b6c9a','#5688b0','#7ca9c6','#b4d6e2']:['#3b3a63','#4c4a78','#67618e','#867ba3','#ab9bb6','#d8c4c8'];
    yield* mountains(100,[[0,235,190],[170,300,230],[420,390,250],[640,250,180],[900,350,260],[1080,215,150],[1370,400,240]],p,['#a9b6da','#dfe6f6','#fffdf6'],ice?540:520);
    yield;veil(-150,100,ice?'#8fc6d8':'#c9a3bd',0,.62);
  }
  // The ceiling of the cave hangs low: long stalactites with a wet edge, some with a crystal tip.
  function* icicles(){
    if(T.id!==1)return;
    E=FAR;
    for(let k=0;k<2;k++)for(let x=OX+rnd(20);x<OX+PW;x+=(k?34:19)+rnd(26)){
      const n=(k?74:40)+rnd(k?150:70),b=(k?9:6)+rnd(k?13:7),c=k?['#120e28','#1d1740','#2f2656','#5a4c8c']:['#0e0b20','#171232','#221b45','#3c3266'];
      for(let j=0;j<n;j++){const u=b*(1-j/n)**.8+(j%11===0?1:0);box(x-u,-NORTH+j,2*u+1,1,c[1]);box(x-u,-NORTH+j,max(1,u*.7),1,c[2]);if(j%3)box(x-u,-NORTH+j,1,1,c[3]);box(x+u*.5,-NORTH+j,max(1,u*.5),1,c[0])}
      if(k&&rnd(3)===0){const q=pick([R.ice,R.pink]);lit(235,()=>{for(let j=0;j<10;j++){const u=2.6*(1-abs(j-3)/7);box(x-u,-NORTH+n-5+j,2*u+1,1,q[j<4?4:3])}});glow(x,-NORTH+n,34,'crystal',q[4]);E=FAR}
    }
    yield;for(let y=0;y<34;y++)for(let x=OX;x<OX+PW;x+=2)if(ring(x,0,40,7)*34+6>y)box(x,-NORTH+y,2,1,'#171232');
  }
  // Solid rock over the ceiling, for a window that is taller than the world: seams of ore,
  // bones of something old and small hollows where mushrooms keep a light.
  function* crust(){
    if(T.id!==1)return;
    E=FAR;const c=['#0f0c22','#171232','#1f1840','#2a2152'],top=OY,low=OY+PH;
    for(let y=top;y<low;y+=2){
      if((y-top)%16===14)yield;
      const calm=min(1,(y-top)/70,(low-2-y)/70);
      for(let x=OX;x<OX+PW;x+=2){
        const bed=y+18*ring(x,0,150,42)+8*ring(x,3,46,43),n=ring(x,y*2.2,64,44)*.6+ring(x,y*1.6,17,45)*.4;
        let t=1+(n>.6?1:0)+(n>.74?1:0)-(n<.34?1:0);if(floor(bed/26)%2&&n>.44)t++;if(abs(bed%52)<2)t=0;
        box(x,y,2,2,c[calm<h2(x,y,6)*.9+.1?1:clamp(t,0,3)]);
      }
    }
    for(let i=0;i<26;i++){
      let x=OX+rnd(PW),y=top+60+rnd(PH-130);const p=pick([R.ice,R.pink,R.violet,R.gold]),n=10+rnd(26),d=rnd(2)?1:-1;
      lit(p===R.gold?FAR:225,()=>{for(let k=0;k<n;k++){box(x,y,2,2,p[h2(k,i,3)>.5?3:2]);if(k%6===3)box(x+1,y-2,2,2,p[4]);x+=1+rnd(3);y+=(rnd(3)-1)+d*(k%4===0)}});if(i%5===4)yield;
    }
    for(let i=0;i<7;i++){ // hollows
      const x=OX+90+i*215+rnd(80),y=top+90+rnd(PH-190),a=20+rnd(20),b=9+rnd(6),p=pick([R.ice,R.pink,R.violet]);
      E=FAR;oval(x,y,a+3,b+3,c[3]);oval(x,y,a,b,'#0a0819');E=0;for(let k=0;k<4;k++)lit(200,()=>mush(x-a*.6+k*a*.4,y+b*.7,3+rnd(4),p));lamp(x,y,70,.7,[ink(p[4]).r/255,ink(p[4]).g/255,ink(p[4]).b/255]);yield;
    }
    E=FAR;const x=OX+1010,y=top+250,q=['#3b3368','#5a5088','#8478a6']; // a long spine and its ribs
    for(let i=0;i<34;i++){const u=x+i*6,v=y+10*sin(i*.24),n=13*sin(PI*min(1,i/30))+2;box(u-1,v-2,5,5,q[1]);box(u,v-2,3,2,q[2]);if(i>3&&i<30&&i%2)for(let j=2;j<n;j++)box(u+j*j*.03,v+j,2,1,q[j<4?2:j%3?1:0])}
    ball(x-10,y-1,11,8,[q[0],q[0],q[1],q[1],q[2],q[2]]);oval(x-13,y-2,3,2,c[0]);
  }
  const hillsOf=[
    [[-10,120,220],[292,190,210],[600,84,200],[860,96,210],[1300,146,280],[1560,116,190],[1850,172,240],[2110,104,210],[2290,120,200],[-300,158,250],[-540,100,220]],
    [[-20,120,170],[330,95,150],[760,70,190],[1190,105,160],[1560,130,170],[1850,90,190],[2160,120,200],[-300,110,190],[-600,90,200]],
    [[-10,120,220],[206,150,250],[600,84,200],[860,96,210],[1380,150,270],[1700,104,210],[1930,164,240],[2240,110,210],[-300,150,240],[-580,104,220]]
  ];
  // The city on the western peak grows out of the rock like a tree of pale stone: galleries, strands
  // that wind round the tower and a road that climbs against them. High up the tower breaks off, and
  // what stood above still hangs there: a crown with a ring of light, terraces and splinters.
  // No dice are used here, only hashes, so the rest of the hills stays as it was. What hangs in the
  // air is not painted with the hills: it comes as a list of pieces for a sheet of its own.
  function citadel(cx,land){
    const s=['#4b3d5c','#7d6883','#ab97a0','#d3c0b2','#ecdcc2','#fff5da'],rock=['#33263f','#4b3850','#6b4f63','#8d6b78','#b38c8c','#d2a99c'],deep='#3a2c4c',G=land(cx)+34;
    const px1=(x,y,h,c)=>box(round(x),round(y),1,h,c),of=(l,p=s)=>p[clamp(round(l),0,5)];
    // Light comes from the left. The bands of a round wall bend, because all of it stands above the eye.
    const light=u=>4.3-(u<-.4?1.8*(-.4-u):2.2*(u+.4)),sag=(r,u)=>round(r*.17*(1-sqrt(max(0,1-u*u))));
    const drum=(x,y,r,h,dim=0)=>{for(let i=-r;i<=r;i++){const u=i/(r+.4),a=sag(r,u);for(let j=0;j<h;j++)px1(x+i,y-h+a+j,1,of(light(u)-dim-(j%6===5?.8:0)-(h2((i+x)>>2,floor(j/6)+round(y),5)>.84?.7:0)))}};
    const ledge=(x,y,r)=>{for(let i=-r;i<=r;i++){const u=i/(r+.4),a=sag(r,u),l=light(u);px1(x+i,y+a,1,of(l+1));px1(x+i,y+a+1,2,of(l));px1(x+i,y+a+3,1,s[0])}};
    const arcade=(x,y,r,h,w,n,hot=0,seed=0)=>{for(let k=0;k<n;k++){
      const q=(-.5+(k+.5)/n)*PI*.94,b=w/2*cos(q),a=x+r*sin(q),v=y+sag(r,sin(q));if(b<.7)continue;
      for(let d=-round(b);d<=round(b);d++){const n=h-round((1-sqrt(max(0,1-(d/(b+.6))**2)))*b);px1(a+d,v-n,n,deep)}
      px1(a+round(b)+1,v-h+2,h-2,of(light(sin(q))+1));
      if(h2(k,seed,9)<hot)lit(255,()=>{const e=max(0,round(b)-1);box(round(a)-e,round(v-h+3),2*e+1,h-3,R.amber[4]);box(round(a)-e,round(v-h+3),1,h-3,R.amber[5])});
    }};
    const spire=(x,y,b,h,cone,lean=0)=>{
      const at=j=>x+round(lean*(j/h)**1.6);
      for(let j=0;j<h;j++)for(let i=-b;i<=b;i++)px1(at(j)+i,y-j,1,of(light(i/(b+.4))-(j%7===6?.8:0)));
      for(let j=16;j<h-14;j+=19){const a=at(j);box(a-1,y-j-6,3,6,deep);if(h2(j,x,3)<.6)lit(255,()=>box(a-1,y-j-5,2,4,R.amber[4]))}
      const a=at(h);ledge(a,y-h,b+2);for(let i=-b;i<=b;i+=3)box(a+i,y-h-7,1,7,of(light(i/b)));box(a-b,y-h-7,2*b+1,5,deep);for(let i=-b;i<=b;i+=3)box(a+i,y-h-7,1,7,of(light(i/b)+.4));
      ledge(a,y-h-9,b+1);
      for(let j=0;j<cone;j++){const n=(b+.6)*(1-j/cone)**1.35;for(let i=-round(n);i<=round(n);i++)px1(a+i,y-h-10-j,1,of(light(i/(n+.6))-(j%8===7?.7:0)))}
      lit(220,()=>box(a,y-h-13-cone,1,5,R.gold[4]));
    };
    const rib=(x0,y0,x1,y1,h)=>{for(let i=0,n=abs(x1-x0);i<=n;i++){const u=i/n,y=y0+(y1-y0)*u-h*4*u*(1-u),x=x0+(x1-x0)*u;px1(x,y,1,s[4]);px1(x,y+1,2,s[2]);px1(x,y+3,1,s[0])}};
    // Land that hangs in the air: a lawn on top, a root of rock below.
    const islet=(x,y,a,b)=>{for(let i=-a;i<=a;i++){const u=i/(a+.5),n=round(b*(1-u*u)**.9*(.62+.6*noise(x+i,y,5,41)))+2;for(let j=0;j<n;j++)px1(x+i,y+j,1,j<2?R.olive[u<.2?4:3]:of(3.4-u*1.5-j/n*1.7+(noise(x+i,y+j*.5,5,42)-.5)*2,rock))}};
    const chip=(x,y,n,c=0)=>{box(x-n,y-n,2*n,2*n-1,s[1]);box(x-n,y-n,2*n-1,1,s[5-c]);box(x-n,y-n+1,n,2*n-3,s[3-c])};

    const top=118,y0=G-26,R0=q=>31-14*q**.8,mid=q=>cx+round(6*sin(q*PI*1.2)),turn=q=>1.3-2*PI*2.6*q;
    const wind=(k,q)=>k*2*PI/3+.5+q*2*PI*.8;
    const strand=(x,y,w,l)=>{w=max(0,round(w));for(let i=-w;i<=w;i++)px1(x+i,y,1,of(l+1.1-(i+w)/(2*w+1)*2.2));px1(x+w+1,y,1,s[0])};
    const y1=y0-top,c1=mid(1),branch=front=>{for(let k=0;k<3;k++){const a0=wind(k,1);for(let i=0;i<=74;i++){const u=i/74,a=a0+u*1.15,r=18+17*sin(u*PI*.72);if(cos(a)>0!==front)continue;strand(c1+r*sin(a),y1+6-u*70,2.6*(1-u)**.8,light(sin(a))-(front?0:1.2))}}};
    const K=y1-13,oy=K-66,woven=(x,y,q)=>q>=[.15,.65,.9,.4][(round(x)&1)+(round(y)&1)*2];
    const lamps=()=>{lamp(cx,G-10,110,.7,amberGlow);lamp(cx-10,G-84,95,.6,amberGlow);lamp(c1,oy,90,.75,amberGlow);lamp(cx-84,G-104,40,.5,amberGlow)};
    function* ground(){
      // The spur of rock: steep under the walls, wide where it meets the slope.
      const edge=i=>{const e=abs(i);return e<48?G+round(noise(cx+i,2,7,8)*3):min(land(cx+i)+1,G+3+round(((e-48)/20)**1.5*30))};
      const shelf=i=>edge(i)+(abs(i)<48?0:1);
      for(let i=-92;i<=92;i++){
        const e=abs(i),up=edge(i),rib=h2(floor((cx+i+noise(i,1,11,9)*5)/6),2,23),low=G+26+round(86*(1-(e/93)**1.7)+rib*26-noise(i,3,30,9)*22);
        for(let y=up;y<low;y++){
          const n=noise(cx+i+y*.12,y*.22,8,19)*2.1+noise(cx+i,y*.5,3,20)*.8,f=(y-up)/(low-up);
          px1(cx+i,y,1,y<up+3?R.olive[n>1.5?4:3]:of(n+.8+(i<-14?.7:i>20?-.7:0)+(rib-.5)*.9-(low-y<3?1.2:f>.7?.4:0),rock));
        }
      }
      yield;
      // A stair climbs the face of the rock to the gate.
      const terrace=(x,y,w,n)=>{box(x-w-1,y-1,2*w+3,12,s[0]);for(let i=-w;i<=w;i++)px1(x+i,y+2,9,of(light(i/w)-.5));box(x-w-1,y-1,2*w+3,2,s[5]);for(let k=0;k<n;k++){const a=round(x-w+(k+.5)*2*w/n);box(a-2,y+5,4,6,deep);box(a-1,y+4,2,1,deep);if(k%2===0)lit(255,()=>box(a-1,y+6,2,5,R.amber[4]))}};
      terrace(cx-24,G+45,13,3);terrace(cx+27,G+72,11,3);
      for(let k=0,x=cx+22,y=G+74;y>G+4;k++){const d=y>G+46?-1:1;x+=d*1.5;y-=d<0?.95:1.35;const c=k%2?s[5]:s[3];box(round(x)-2,round(y),5,1,c);box(round(x)-2,round(y)+1,5,2,s[1])}

      // Behind the tower stand the furthest spires and the back of the winding road.
      spire(cx-24,G,5,112,30,-3);spire(cx+27,G,5,96,26,4);yield;
      const road=front=>{for(let q=0,arc=0;q<.9;q+=.0016){
        const r=R0(q)+7-2*q,a=turn(q),u=sin(a),z=cos(a);arc+=r*2*PI*2.6*.0016;if(z>0!==front)continue;
        const x=mid(q)+r*u,y=y0-q*top+(front?sag(r,u):-sag(r,u)),l=front?light(u):1.4-u*.6;
        px1(x,y-3,1,of(l+1));px1(x,y-2,3,of(l));px1(x,y+1,1,of(l-1.6));
        if(!front)continue;const w=arc%8;if(w<2)px1(x,y+2,8,of(l-.6));else px1(x,y+2,w<3||w>7?4:2,of(l-1));
      }};
      road(false);
      // The tower itself, with a broken rim, and three strands that wind round it.
      for(let j=0;j<=top;j++){
        const q=j/top,r=R0(q),c=mid(q);
        for(let i=-round(r);i<=r;i++){if(j>top-1-noise(i,7,5,33)*17)continue;const u=i/(r+.4);px1(c+i,y0-j+sag(r,u),1,of(light(u)-1.1-(j%7===6?.7:0)-(h2((i+40)>>2,floor(j/7),6)>.86?.6:0)))}
      }
      for(let k=0;k<3;k++)for(let j=9;j<top-14;j+=17){const q=j/top,a=wind(k,q)+PI/3,z=cos(a);if(z<.35)continue;const r=R0(q),x=mid(q)+r*sin(a),y=y0-j+sag(r,sin(a)),b=round(2.4*z);
        box(round(x)-b,y-9,2*b+1,10,deep);box(round(x)-b+1,y-10,2*b-1,1,deep);if(h2(j,k,12)<.7)lit(255,()=>box(round(x)-b+1,y-7,max(1,2*b-1),7,R.amber[4]))}
      for(let k=0;k<3;k++)for(let j=0;j<=top;j++){const q=j/top,a=wind(k,q),z=cos(a);if(z<-.1)continue;const r=R0(q)+1;strand(mid(q)+r*sin(a),y0-j+sag(r,sin(a)),1+2.4*max(0,z),light(sin(a)))}
      road(true);yield;

      // The lower city: two galleries round the foot of the tower, a gate, near spires and flying ribs.
      drum(cx,G+9,47,20);arcade(cx,G+8,47,13,8,13,.35,1);ledge(cx,G-13,49);
      drum(cx,G-13,38,15);arcade(cx,G-14,38,10,6,13,.5,2);ledge(cx,G-29,40);
      for(let i=-7;i<=7;i++)px1(cx+i,G-16+round(abs(i)**1.5*.5),27-round(abs(i)**1.5*.5),abs(i)>5?s[4]:deep);
      lit(255,()=>{for(let i=-4;i<=4;i++)px1(cx+i,G-10+round(i*i*.3),19-round(i*i*.3),R.amber[abs(i)<2?5:4])});
      rib(cx-52,G-58,cx-28,G-74,-5);rib(cx+53,G-44,cx+29,G-62,-5);
      for(const [i,b,h,cone,lean] of [[-66,4,48,16,1],[66,4,38,14,-1],[-52,6,60,22,2],[53,6,60,22,-2]]){
        const y=shelf(i+(i<0?-b-2:b+2))+2;for(let j=-b-2;j<=b+2;j++)px1(cx+i+j,min(y,shelf(i)-2),max(2,y+3-min(y,shelf(i)-2)),of(light(j/(b+2))-1));
        spire(cx+i,y,b,h+y-G-9,cone,lean);box(cx+i-b-2,y,2*b+5,2,s[2]);box(cx+i-b-2,y+2,2*b+5,1,s[0]);
      }
      for(const [a,b,n,p] of [[-60,0,5,R.crimson],[-43,9,4,R.amber],[43,9,4,R.orange],[60,0,5,R.crimson],[-76,0,5,R.orange],[76,0,5,R.amber],[-83,0,5,R.crimson],[84,0,5,R.orange],[-28,9,3,R.olive],[29,9,3,R.olive]])clump(cx+a,b?G+b:shelf(a)-1,n,n*.6,p);
      // Woods hide the seam between the rock and the slope.
      for(let i=-84;i<=84;i+=5){
        const x=cx+i+floor(h2(i,1,61)*4),y=G+36+round(86*(1-(abs(i)/93)**1.7)+h2(i,2,61)*16),p=[R.orange,R.crimson,R.pine,R.amber,R.pine][floor(h2(i,3,61)*5)];
        if(p===R.pine)for(let j=0;j<9;j++)box(x-(8-j)*.45,y-8-j,(8-j)*.9+1,1,p[j%3?1:2]);else{oval(x,y-5,4,4,p[1]);oval(x-1,y-6,3,2,p[2]);box(x-2,y-8,2,1,p[3])}
      }
      yield;

      // Free ends of the strands reach up around the gap like branches.
      branch(false);
      // Light rises out of the broken tower and holds the crown.
      lit(255,()=>{for(let y=K-9;y<y1+12;y++)for(let i=-7;i<=7;i++){const n=2+sin(y*.7)*.8,q=1.15-abs(i)/7-(y1+12-y<6?.4:0);if(abs(i)<=n)px1(c1+i,y,1,abs(i)<1?'#fffbe6':R.amber[5]);else if(woven(c1+i,y,q))px1(c1+i,y,1,R.amber[4])}});
      lamps();glow(cx,G-2,26,'lantern');glow(c1,oy,34,'lantern');glow(c1,y1,22,'lantern');yield;
    }
    const span=(x,y,n)=>{for(let i=-n;i<=n;i++){const h=round(5*(1-sqrt(max(0,1-(i/(n+1))**2))));px1(x+i,y,1,s[5]);px1(x+i,y+1,2+h,s[i<0?3:2]);px1(x+i,y+3+h,1,s[0])}};
    const crown=()=>{
      for(let j=0;j<19;j++){const n=15*(j/18)**.62;for(let i=-round(n);i<=n;i++){if(noise(i,j,4,51)<.2&&j<12)continue;px1(c1+i,K-j,1,of(light(i/(n+.5))-.7-(j%5===0?.7:0)))}}
      ledge(c1,K-21,19);drum(c1,K-20,14,15);arcade(c1,K-21,14,10,5,6,1,4);ledge(c1,K-37,17);drum(c1,K-36,9,13);arcade(c1,K-38,9,8,4,4,1,5);ledge(c1,K-51,12);
      lit(255,()=>{for(let j=-11;j<=11;j++)for(let i=-11;i<=11;i++){const d=hypot(i,j);if(d<4.5)px1(c1+i,oy+j,1,d<2.6?'#fffbe6':R.amber[5]);else if(d<11&&woven(c1+i,oy+j,1.25-d/11))px1(c1+i,oy+j,1,R.amber[d<8?5:4])}});
      for(let j=-15;j<=15;j++)for(let i=-15;i<=15;i++){const d=hypot(i,j);if(d<10.2||d>14.6)continue;px1(c1+i,oy+j,1,d>13.7&&(i>4||j>6)?s[0]:of(light((i*.8+j*.5)/14)+(d<11.2?.8:0)))}
      for(const e of [-1,1])for(let i=0;i<26;i++){const u=i/26;strand(c1+e*(13+5*sin(u*PI)),oy-2-i,1.6*(1-u),light(e*.4))}
      for(let i=0;i<20;i++)strand(c1,oy-14-i,2*(1-i/20),3.6);lit(255,()=>box(c1,oy-40,1,8,R.gold[5]));
    };
    const rotunda=()=>{
      const x=cx-84,y=G-96;islet(x+2,y,17,20);
      drum(x,y,9,3);for(const i of [-8,-4,0,4,8])box(x+i,y-14,2,12,of(light(i/9)));ledge(x,y-17,10);
      for(let j=0;j<8;j++){const n=round(9*sqrt(1-(j/8)**2));for(let i=-n;i<=n;i++)px1(x+i,y-18-j,1,of(light(i/(n+.5))))}
      lit(250,()=>{box(x-1,y-10,3,7,R.amber[4]);box(x,y-30,1,5,R.gold[4])});
      clump(x+13,y-5,5,4,R.amber);clump(x+14,y-8,3,2.4,R.orange);span(cx-60,G-92,8);
    };
    const outpost=()=>{islet(cx+84,G-124,15,19);spire(cx+86,G-124,4,24,13);clump(cx+76,G-128,4,3,R.crimson);span(cx+63,G-119,8)};
    const arch=()=>{islet(cx+66,G-172,9,12);for(let i=-6;i<=6;i++){const h=round(9*sqrt(max(0,1-(i/6.4)**2)));px1(cx+66+i,G-173-h,abs(i)>4?h:3,of(light(i/7)))}};
    // Every piece with its frame [x, y, width, height], and how it moves: how far up and down, seconds
    // for one swing, where in the swing it starts, how far aside and the seconds for that.
    const air=[
      [[cx-103,G-129,54,60],[3,11,0,1,19],rotunda],[[cx-53,G-92,14,12],[2,11,-.9,0,9],()=>span(cx-46,G-88,5)],
      [[cx+53,G-179,50,84],[3,13,2.1,1,23],outpost],[[cx+40,G-114,16,16],[2,13,1.2,0,9],()=>span(cx+48,G-112,6)],[[cx+30,G-107,13,15],[1,13,.4,0,9],()=>span(cx+36,G-105,4)],
      [[cx+55,G-185,23,32],[4,9,4,1,16],arch],[[cx-70,G-204,21,56],[4,10,5.2,1,17],()=>{islet(cx-60,G-166,8,10);spire(cx-60,G-166,2,12,9)}],
      [[c1-22,oy-42,46,115],[2,14,1,0,9],crown],[[c1-18,y1-66,48,74],[0,9,0,0,9],()=>branch(true)]
    ];
    // Splinters in the gap go round the light, the others only drift.
    [[-13,3,2,0],[12,-1,2,1],[-19,-9,1,0],[18,-12,1,0],[8,6,1,1],[-7,-4,1,0],[23,1,1,1],[-25,2,1,1]].forEach(([a,b,n,c],i)=>air.push([[c1+a-n-1,y1+b-n-1,2*n+2,2*n+1],[2,16+i%3*4,i*1.7,3+i%2,16+i%3*4],()=>chip(c1+a,y1+b,n,c)]));
    [[-98,-84,1],[-72,-70,2],[-92,-68,1],[98,-98,1],[74,-96,2],[90,-92,1],[56,-158,1],[-50,-150,1],[-70,-152,1],[76,-156,1],[44,-190,1],[-38,-196,1]].forEach(([a,b,n],i)=>air.push([[cx+a-n-1,G+b-n-1,2*n+2,2*n+1],[2+i%3,7+i%4*1.5,i*2.3,1+i%2,12+i%5],()=>chip(cx+a,G+b,n,1)]));
    // The thread of water hangs from the first piece, and sparks rise with the light in the gap.
    return {ground,air,lamps,thread:[cx-91,G-90,G-38],gap:[c1,y1+6,oy]};
  }
  // Each piece is painted and lit by itself, then all are laid out on one sheet, row by row.
  function* aloft(owner){
    const [,,w,h]=strips.aloft,{air,lamps,thread,gap}=citadel(292,x=>round(100-rise(x,hillsOf[0]))),pieces=[],own=[];let u=0,v=0,row=0;
    for(const [[x,y,a,b],move,draw] of air){
      // Light is worked out in cells of four pixels, so a frame is a whole number of them, two at least.
      const S=yield* easel([x,y,max(8,a+3&~3),max(8,b+3&~3)],false,(function*(){lamps();draw()})(),owner);
      if(u+S.w>w){u=0;v+=row;row=0}
      pieces.push({...S,u,v});own.push([u,v,S.w,S.h,S.x,S.y,...move]);u+=S.w;row=max(row,S.h);yield;
    }
    (owner.strips??={}).aloft={pieces,own:{aloft:own,thread,gap,lamps:[],height:v+row}};
  }
  function* foothills(){
    E=FAR;const id=T.id,around=list=>list.flatMap(([a,h,w])=>[[a-PW,h,w],[a,h,w],[a+PW,h,w]]);
    if(id===1){
      yield* mountains(100,hillsOf[1],['#0f0c22','#181233','#251c47','#33285c','#4a3d78','#6a5a9a'],null,611,1.2);
      for(let i=0;i<92;i++){const x=OX+rnd(PW),y=20+rnd(60),q=pick([R.ice,R.violet,R.pink]);E=0;lit(190,()=>mush(x,y,3+rnd(5),q));E=FAR}
      veil(20,100,'#4b4a92',0,.45);return;
    }
    if(T.gothic){
      const list=[[-520,58,300],[-160,40,260],[250,46,300],[760,34,420],[1270,50,300],[1700,42,320],[2100,60,300]],hills=around(list),land=x=>round(104-rise(x,hills));
      yield* mountains(104,list,soot,null,633,.45);
      towers(OX,OX+PW-14,x=>land(x)-2,glint(['','#101318','#171a1f','#1f2329','#2d323a','#434a53']),21,58,.07);yield;
      viaduct(-250,620,8,land);yield;viaduct(916,1800,14,land);yield;
      belfry(214,land(214)+6,150);yield;belfry(1886,land(1886)+6,170);ruin(1330,land(1330)+8);ruin(-470,land(-470)+8);yield;
      minster(768,74);yield;minster(-1130+2*W,land(-1130+2*W)+4);yield;
      towers(OX,OX+PW-14,x=>land(x)+34,soot,33,30,.1);yield;
      // Bare trees and stones on the slopes in front.
      for(let i=0;i<150;i++){const x=OX+rnd(PW),y=min(96,land(x)+22+rnd(26)),h=8+rnd(13);line(x,y,x+rnd(5)-2,y-h,soot[0],2);for(let k=0;k<4;k++){const a=y-h*(.45+k*.16);line(x,a,x+(k&1?1:-1)*(4+rnd(5)),a-3-rnd(5),soot[0])}if(i%3===0){box(x+9,y-5,4,6,soot[3]);box(x+10,y-6,2,1,soot[4])}}
      veil(-30,100,'#5a6069',0,.66);return;
    }
    const lab=id===2,p=lab?['#0f2f4d','#17415f','#235a74','#357889','#5a9da2','#9ed0c4']:['#2d2447','#41305a','#5b3f69','#7b5273','#a56e7c','#d79a86'];
    yield* mountains(100,hillsOf[id],p,null,lab?640:630,.45);
    const hills=around(hillsOf[id]),land=x=>round(100-rise(x,hills));
    // Woods on the slopes: every tree is a few pixels, darker towards the valley.
    const wood=lab?[R.teal,R.blue,R.pink]:[R.orange,R.crimson,R.amber,R.pine,R.pine];
    for(let y=-50;y<70;y+=7){yield;for(let x=OX+rnd(9);x<OX+PW;x+=7+rnd(9)){
      const i=(y-OY)*PW+round(x)-OX;if(!px[i]||!px[i-9*PW]||noise(x,y,46,33)<.42)continue;
      const c=pick(wood);
      if(c===R.pine||lab&&c===R.blue)for(let j=0;j<9;j++)box(x-(8-j)*.45,y-8+(8-j)-8,(8-j)*.9+1,1,c[j%3?1:2]);
      else{oval(x,y-5,4,4,c[1]);oval(x-1,y-6,3,2,c[2]);box(x-2,y-8,2,1,c[3])}
    }}
    yield;veil(-40,100,lab?'#7cc0cc':'#e09a86',0,.42);yield;
    if(lab){
      for(const [x,b] of [[206,36],[118,20],[1366,38],[1452,22],[-306,34],[-230,20],[1936,40],[2030,22],[1850,18]]){
        const y=land(x)+(b>30?16:12);E=0;for(let j=0;j<16;j++)box(x-b-9-j*1.6,y+4+j,2*b+19+j*3.2,1,j<2?R.hull[3]:p[j%5?1:2]);box(x-b-5,y-1,2*b+11,6,R.hull[1]);box(x-b-5,y-1,2*b+11,2,R.hull[4]);
        lit(140,()=>{for(let j=0;j<b;j++){const n=round(b*sqrt(1-(j/b)**2));box(x-n,y-2-j,2*n+1,1,j%8===0?'#8fd6e0':'#2a7f98');box(x-n+2,y-2-j,max(1,n*.4),1,'#7fe0e0')}});
        lit(235,()=>{for(let i=-b+6;i<b-4;i+=9)box(x+i,y-8,3,4,R.amber[4])});lamp(x,y-14,b*3,.5,[.4,.8,.9]);glow(x,y-10,b*1.4,'screen','#7ff0ff');yield;
      }
      for(const [k,x,v] of [['mast',300,1],['mast',1262,0],['turbine',40,1],['turbine',372,.8],['turbine',1150,.8],['turbine',1520,1],['mast',1830,1],['turbine',2120,.8],['turbine',2200,1],['dish',-396,0],['turbine',-560,1],['turbine',-480,.7]])put(k,x,land(x)+10,v);
      return;
    }
    // A tower city hangs over the western peak, hamlets sleep below, and further on stand
    // an abbey in the east and the arches of a broken aqueduct in the west.
    E=0;const q=R.slate,roof=R.crimson;
    const keep=(x,y,b,n,cone)=>{
      box(x-b-1,y-n,2*b+3,n,q[0]);box(x-b,y-n,2*b+1,n,q[2]);box(x-b,y-n,max(2,b*.7),n,q[3]);box(x-b,y-n,1,n,q[4]);box(x+b-1,y-n,2,n,q[1]);
      for(let j=5;j<n;j+=6)for(let i=-b+(j%12?0:3);i<b;i+=6)box(x+i,y-n+j,3,1,q[1]);
      if(cone)for(let j=0;j<cone;j++){const u=(b+3)*(j+1)/cone;box(x-u,y-n-cone+j,2*u+1,1,roof[1]);box(x-u,y-n-cone+j,u*.8,1,roof[3])}
      else for(let i=-b-1;i<=b;i+=4)box(x+i,y-n-3,2,4,q[3]);
      lit(255,()=>{for(let j=9;j<n-5;j+=13)box(x-1,y-n+j,2,4,R.amber[4])});
      if(cone){box(x,y-n-cone-8,1,9,q[1]);box(x+1,y-n-cone-8,6,3,R.gold[3])}
    };
    const rock=['#33263f','#4b3850','#6b4f63','#8d6b78','#b38c8c'],crag=(c,half,top)=>{
      for(let i=-half;i<=half;i+=2){
        const e=abs(i)/half,edge=min(land(c+i)+2,top+round(e**5*20+noise(i,1,7,8)*3)),foot=max(edge+4,top+20+round(46*(1-e**4)+h2(floor((c+i)/7),2,23)*20));
        for(let y=edge;y<foot;y+=2){const n=noise(c+i,y*.34,8,19)*1.1+(i<-10?.2:i>22?-.22:0);box(c+i,y,2,2,y<edge+3?R.olive[n>.6?4:3]:rock[clamp(floor(n*4.4),0,4)])}
      }
    };
    yield* citadel(292,land).ground();
    const abbey=land(1850)+26;crag(1850,58,abbey);keep(1812,abbey+4,10,66,26);keep(1862,abbey+4,30,26,0);
    for(let j=0;j<20;j++){const b=34-j*.5;box(1862-b,abbey-22-j,2*b,1,roof[j%4===3?1:3]);box(1862+b*.4,abbey-22-j,b*.6,1,roof[2])}
    lit(255,()=>{for(let i=0;i<4;i++){box(1842+i*13,abbey-16,4,10,R.amber[4]);box(1843+i*13,abbey-18,2,2,R.amber[4])}oval(1812,abbey-46,3,3,R.amber[4])});lamp(1856,abbey-12,110,.7,amberGlow);glow(1812,abbey-46,20,'lantern');yield;
    for(let k=0;k<9;k++){ // the aqueduct crosses the valley between two western hills
      const x=-544+k*22,y=land(-420)-26,foot=land(x)+20,cut=k===6?22:0,g=['#4b3850','#6b4f63','#8d6b78','#b38c8c','#d8b0a0'];
      box(x-3,y+cut,7,foot-y-cut,g[1]);box(x-3,y+cut,3,foot-y-cut,g[3]);for(let j=cut+5;j<foot-y;j+=6)box(x-3,y+j,7,1,g[0]);
      if(k===6||k===5||k===8)continue;box(x-4,y-8,27,8,g[2]);box(x-4,y-8,27,2,g[4]);for(let i=2;i<24;i+=6)box(x+i,y-6,1,5,g[1]);
      for(let i=0;i<15;i++){const h=8*sqrt(1-((i-7)/7.7)**2);box(x+4+i,y,1,max(1,9-h),g[2]);dot(x+4+i,y+max(1,9-h)-1,g[0])}
    }
    yield;
    for(const [x,d] of [[1262,22],[1296,16],[1300,48],[1338,26],[1226,38],[1376,40],[-318,26],[-282,20],[-300,50],[-250,40],[2090,22],[2124,18],[2140,44],[1700,54],[1734,46]]){const y=land(x)+d;
      box(x-9,y-10,19,11,R.walnut[1]);box(x-8,y-9,17,9,R.plaster[3]);for(let j=0;j<8;j++)box(x-11+j,y-18+j,23-2*j+(j?0:0),1,j<1?roof[4]:roof[2]);for(let j=0;j<8;j++)box(x-3-j*1.1,y-18+j,7+j*2.2,1,roof[j%3?2:3]);
      lit(255,()=>{box(x-4,y-7,3,4,R.amber[4]);box(x+3,y-7,3,4,R.amber[4])});box(x+5,y-20,3,6,R.stone[2]);smoke(x+6,y-21,.8);lamp(x,y-4,40,.6,amberGlow)}
  }
  // Where the map already hangs with small stalactites, the rock they hang from.
  function* ledge(){
    if(T.id!==1)return;
    E=FAR;const c=['#0f0c22','#171230','#1f1838','#2b2150','#3d3168','#5a4a8a'],hang2=x=>x<W?noise(x,0,90,21)*34:between(x,u=>noise(u,0,90,21)*34);
    for(let x=0;x<PW;x+=2){
      if(x>468&&x<1068)continue;if(x%256===254)yield;
      const u=round(26+hang2(x)+noise(x,0,17,22)*10)*min(1,min(abs(x-468),abs(x-1068))/70+.1);
      for(let y=0;y<u;y+=2){const n=noise(x,y,14,23)+(y>u-5?.4:y>u-12?.12:-.1);box(x,-y-2,2,2,c[clamp(floor(n*4.6),0,5)])}
    }
    E=0;for(const [x,v,n] of [[52,0,30],[118,1,42],[150,0,24],[286,2,34],[352,1,22],[1140,2,30],[1214,0,44],[1252,1,24],[1392,1,38],[1470,2,28],[1640,1,40],[1690,0,26],[1890,2,36],[2130,1,30],[2170,0,44],[2410,1,28],[2600,2,40],[2650,0,24],[2860,1,36],[2980,2,26]])put('crystal',x,-round(26+hang2(x))+6,v,n);
    for(const [x,v] of [[84,3],[230,4],[404,3],[1180,4],[1330,3],[1510,4],[1780,3],[2010,4],[2300,3],[2500,4],[2740,3]])put('toadstool',x,-round(24+hang2(x))+4,v);
  }
  const deepTone=(d,n,x,y)=>{const far=clamp((d-120+(h2(x,y,5)-.5)*70)/110,0,1);let t=d<2?5:d<5?4:d<13?3:2-far*.95;if(n>.66)t++;if(n<.32&&d>18)t--;if(n>.8)t++;return clamp(round(t),0,5)};
  const swell=(x,y)=>noise(x,y*4.6,38,4)*.6+noise(x,y*3,12,6)*.4;
  // The last rows of a strip thin out into the open lake below it.
  function fade(rows){for(let y=PH-rows;y<PH;y+=2)for(let x=0;x<PW;x+=2)if((y-PH+rows)/rows>[.12,.62,.87,.37][(x>>1&1)+(y>>1&1)*2])for(const i of [0,1,PW,PW+1])px[y*PW+x+i]=0}
  // Shore, sand and water below the southern road. bank tells where the water begins.
  function* waterside(from,to,bank,calm=(x,y)=>noise(x,y,120,1)*1.7+noise(x,y,34,2)*1.2+noise(x,y,7,3)*.7,wave=swell){
    const id=T.id,p=T.soil,w=T.water;
    for(let y=H;y<OY+PH;y++){if(y%8===7)yield;for(let x=from;x<to;x+=2){
      const d=y-bank(x);let c;
      if(d<-14){c=p[clamp(floor(calm(x,y)*1.12),0,3)];E=0}
      else if(d<0){c=T.id===0?R.cream[d>-4?1:d>-9?2:3]:T.path[d>-4?1:d>-9?2:3];if(h2(x,y,4)>.86)c=T.path[4];E=0}
      else{c=w[deepTone(d,wave(x,y),x,y)];E=id===0?30:90}
      box(x,y,2,1,c);
    }}
    E=0;yield;
    for(let i=0;i<220;i++){const x=from+rnd(to-from),y=H+126+rnd(SOUTH-130);lit(id?90:30,()=>box(x,y,6+rnd(18),1,w[4]+'90'))}
    fade(56);
  }
  function* lakeside(){
    const id=T.id;
    yield* waterside(0,W,shore);
    for(const x of [174,768,1362]){road(x,H-2,shore(x)-H-2);yield;scene([['post',x-44,H+66,0],['post',x+44,H+66,0],['dock',x,shore(x)-14,x>768?1:0]])}
    // The wood goes on down to the water, with clearings, a camp and a few boats at the bank.
    const rows=[],gap=x=>[174,768,1362].some(a=>abs(a-x)<62);
    for(const [y,step,k] of [[H+16,30,.76],[H+42,38,.84],[H+70,58,.92]])for(let x=6+rnd(20);x<W;x+=step+rnd(16))
      if(!gap(x)&&!(y>H+50&&(abs(x-470)<78||abs(x-1070)<78)))rows.push(['tree',x,min(y+rnd(12),shore(x)-10),[0,1,2,3,5,1,0,4,3,2,y>H+50?7:1][rnd(11)],k]);
    for(let x=20;x<W;x+=46+rnd(30))if(!gap(x))rows.push([['rock',x,shore(x)+2,rnd(3)],['bush',x,shore(x)-8,rnd(6)],['bloom',x,shore(x)-6,id?5:rnd(5)]][rnd(3)]);
    const camp=[['tent',470,H+84,id===2?1:0],['fire',530,H+88,id===2?1:id],['logs',430,H+94,id===0?2:0],['bench',1050,H+88,id===2?1:0,50],['hay',1106,H+90,0],['sign',820,H+84,1]],gone=givesWay(rows,[...camp,...rows.filter(r=>r[0]==='tree'&&r[3]===7&&id!==1)]);
    yield* place([...rows.filter(r=>!gone.has(r)),...camp]);
    for(let x=9;x<W;x+=17+rnd(34))if(!gap(x))hang('reed',x,shore(x)+3,13+rnd(12),rnd(3));
    scene([['boat',300,H+146,id===2?1:0],['boat',930,H+152,2,70],['lily',600,H+150,0],['lily',1240,H+154,1],['lily',90,H+160,1],['lily',660,H+168,0]]);
  }
  // Buildings of the wide land: a home, a tower that works and an old gate, one of each per world.
  Object.assign(P,{
    cottage(x,y,v){
      const st=T.stone,window=(a,b,w=9,h=10)=>{box(a-1,b-1,w+2,h+2,T.frame[0]);lit(255,()=>{box(a,b,w,h,R.amber[3]);box(a+1,b+1,w-3,h-3,R.amber[4])});box(a+(w>>1),b,1,h,T.frame[1]);box(a,b+(h>>1),w,1,T.frame[1]);box(a-2,b+h+1,w+4,2,T.frame[4])};
      shade(x+5,y,v===1?34:50,9);
      if(v===0){ // timber frame, steep shingles, a chimney that smokes
        box(x-38,y-39,77,39,R.walnut[0]);box(x-37,y-38,75,31,R.plaster[3]);for(let i=0;i<120;i++)box(x-36+h2(i,1,x)*72,y-37+h2(i,2,x)*28,3,1,R.plaster[h2(i,3,x)>.5?4:2]);
        masonry(x-37,y-8,75,8,R.stone,x);
        for(const a of [-38,-14,12,35]){box(x+a,y-38,4,31,R.walnut[2]);box(x+a,y-38,1,31,R.walnut[4])}box(x-38,y-24,77,3,R.walnut[2]);box(x-38,y-24,77,1,R.walnut[4]);for(const [a,b] of [[-34,-15],[16,34]])line(x+a,y-9,x+b,y-23,R.walnut[2],3);
        box(x-9,y-23,18,23,R.walnut[0]);cut(x-8,y-22,16,22,R.oak[1]);for(let i=0;i<4;i++)box(x-7+i*4,y-21,3,20,R.oak[i?2:3]);dot(x+4,y-11,R.gold[4]);
        window(x-31,y-36);window(x+19,y-36);
        box(x+20,y-80,13,28,R.stone[0]);masonry(x+21,y-80,11,28,R.stone,3);box(x+18,y-82,17,4,R.stone[4]);
        for(let j=0;j<38;j++){const b=26+j*.62;for(let i=-round(b);i<=b;i++){const k=j%6,m=(i+(floor(j/6)&1)*4+120)%8,q=h2((i+(floor(j/6)&1)*4+120)>>3,floor(j/6),x);dot(x+i,y-74+j,R.crimson[k===5||m===0?1:k===0?4:i>b*.6?2:q>.7?4:q<.2?2:3])}}
        box(x-27,y-76,55,3,R.crimson[1]);box(x-27,y-76,55,1,R.crimson[5]);for(let i=-50;i<51;i++)box(x+i,y-37,1,2+(i&3?1:0),R.crimson[(i+90)%8?1:0]);
        window(x-6,y-61,11,9);box(x-11,y-68,21,4,R.crimson[1]);box(x-10,y-68,19,1,R.crimson[4]);
        for(const [a,l] of [[-33,3],[-26,2.6],[24,2.8],[31,3]])clump(x+a,y-1,5,l,pick([R.olive,R.orange,R.green]));for(let i=0;i<5;i++)dot(x-34+i*3,y-5-(i&1)*2,R.pink[4]);
        smoke(x+26,y-84,1.1);lamp(x,y-24,96,.75,amberGlow);glow(x-26,y-30,14,'lantern');glow(x+24,y-30,14,'lantern');
      }
      if(v===1){ // a mushroom with a door
        for(let j=0;j<40;j++){const b=20+4*cos(j*.11)+(j<6?(6-j)*.8:0);row(x,y-j-1,b,R.cream)}for(let i=0;i<26;i++)box(x-17+h2(i,4,x)*34,y-3-h2(i,5,x)*32,1,4,R.cream[2]);
        for(let j=0;j<22;j++){const b=j>14?8*sqrt(1-((j-14)/8.5)**2):8;box(x-b-9,y-j-1,2*b+3,1,R.walnut[0]);box(x-b-8,y-j-1,2*b+1,1,R.violet[j%5===4?1:2]);box(x-b-8,y-j-1,b*.6,1,R.violet[3])}dot(x-3,y-9,R.gold[4]);
        lit(255,()=>{oval(x+10,y-17,6,6,T.frame[0]);oval(x+10,y-17,5,5,R.amber[3]);oval(x+9,y-18,3,3,R.amber[4])});box(x+10,y-22,1,11,T.frame[1]);box(x+5,y-17,11,1,T.frame[1]);
        lit(120,()=>{for(let j=0;j<34;j++){const b=50*sqrt(1-(j/35.5)**1.9);for(let i=-round(b);i<=b;i++){const u=i/b;dot(x+i,y-38-j,R.pink[clamp(round(3.1-u*1.2+j*.035-(j<3?1.9:0)+h2(i>>1,j>>1,x)*.6-.3),1,5)])}}
          for(const [a,b,r] of [[-28,12,6],[-6,22,7],[18,10,5],[33,8,4],[14,27,4],[-16,5,3]]){oval(x+a,y-38-b,r,r*.7,R.cream[3]);oval(x+a-1,y-39-b,r-2,r*.5,R.cream[5])}});
        for(let i=-46;i<47;i+=4)box(x+i,y-38,1,3+(i&4),R.pink[1]);lit(190,()=>{mush(x-30,y+1,5,R.ice);mush(x+31,y+2,6,R.violet);mush(x+24,y+3,4,R.ice)});
        lamp(x,y-30,110,.75,[1,.5,.72]);glow(x+10,y-17,16,'lantern');
      }
      if(v===2){ // a living dome with a garden inside
        const h=R.hull;slab(x-42,y,84,9,8,h);
        lit(130,()=>{for(let j=0;j<40;j++){const b=38*sqrt(1-(j/41)**2);for(let i=-round(b);i<=b;i++){const g=abs(((i/b+1)*4)%1-.5)>.44||j%13===12;dot(x+i,y-15-j,g?h[4]:T.water[clamp(round(2.2-i/b*.9+j*.02+h2(i>>2,j>>2,x)*.6),1,4)])}}
          for(let i=0;i<9;i++)clump(x-28+i*7,y-17,5,2.8,pick([R.green,R.teal,R.pink]));for(let i=0;i<10;i++)box(x-24+i*.5,y-48+i*2.2,4-i*.2,2,'#d9fff2')});
        box(x-11,y-29,22,26,h[0]);skin(x-10,y-28,20,25,h,x,true,1);lit(235,()=>{box(x-6,y-24,12,17,R.ice[3]);box(x-5,y-23,5,14,R.ice[5])});box(x,y-24,1,18,h[1]);lit(255,()=>{box(x-9,y-31,18,1,R.amber[4]);for(const a of [-34,-26,26,34])box(x+a-1,y-7,3,2,R.amber[4])});
        pipe(x+20,y-74,2,24,R.panel);lit(255,()=>ball(x+21,y-75,2,2,R.orange,2));lamp(x,y-30,110,.7,[.4,.85,.95]);glow(x,y-34,30,'screen','#7ff0ff');
      }
    },
    mill(x,y,v){
      shade(x+6,y,34,10);
      if(v===0){ // the windmill
        for(let j=0;j<78;j++){const b=24-j*.13;row(x,y-j-1,b,j<14?R.stone:R.plaster);if(j<14&&j%5===4)box(x-b,y-j-1,2*b,1,R.stone[1])}
        for(let j=16;j<78;j+=20){const b=24-j*.13;box(x-b,y-j,2*b+1,3,R.walnut[2]);box(x-b,y-j,2*b+1,1,R.walnut[4])}for(const s of [-1,1])line(x+s*20,y-15,x+s*13,y-76,R.walnut[2],2);
        box(x-8,y-24,17,24,R.walnut[0]);for(let i=0;i<4;i++)box(x-7+i*4,y-23,3,23,R.oak[i?2:3]);for(const b of [44,64]){box(x-5,y-b-1,10,12,R.walnut[0]);lit(255,()=>box(x-4,y-b,8,10,R.amber[4]));box(x,y-b,1,10,R.walnut[1])}
        for(let j=0;j<20;j++){const b=5+j*.95;for(let i=-round(b);i<=b;i++)dot(x+i,y-97+j,T.top[j%5===4?1:i<-b*.2?4:i>b*.5?2:3])}box(x-16,y-78,33,3,T.top[1]);
        const cx=x,cy=y-80;for(let k=0;k<4;k++){const a=k*PI/2+.42,c=cos(a),d=sin(a);line(cx,cy,cx+c*50,cy+d*50,R.walnut[1],3);line(cx,cy,cx+c*50,cy+d*50,R.walnut[4]);
          for(let q=12;q<49;q+=1)for(let w=1;w<11;w++)if(q%9===0||w===10)dot(cx+c*q-d*w,cy+d*q+c*w,R.oak[2]);else if((q+w)&1||q%9<7)dot(cx+c*q-d*w,cy+d*q+c*w,R.cream[w<4?3:q%9<2?5:4])}
        ball(cx,cy,4,4,R.gold);for(let i=0;i<3;i++)P.sack(x+29+i*9,y+2-(i&1)*4,i);lamp(x,y-40,90,.6,amberGlow);glow(x,y-58,16,'lantern');
      }
      if(v===1){ // a tower that feeds on one great crystal
        turret(x,y,21,46,R.basalt,x);oval(x,y-47,25,8,R.basalt[0]);oval(x,y-49,24,7,R.basalt[3]);hoop(x,y-49,23,7,R.basalt[5]);
        lit(180,()=>{shard(x-10,y-46,-PI/2-.32,30,9,R.pink);shard(x+11,y-46,-PI/2+.3,34,10,R.violet);shard(x,y-44,-PI/2,62,17,R.ice);shine(x-3,y-92,paper,3)});
        for(let i=0;i<3;i++){const q=.6+i*.95;lit(220,()=>art(x-22+i*17,y-32,['..3..','.343.','34.43','.343.','..3..'],[0,0,0,R.ice[3],R.ice[5]]))}
        box(x-8,y-20,17,20,night);lit(235,()=>{box(x-6,y-17,13,17,R.violet[2]);box(x-4,y-14,9,14,R.violet[3])});for(const s of [-1,1])lit(120,()=>shard(x+s*26,y+2,-PI/2+s*.4,18,7,s>0?R.ice:R.pink));lamp(x,y-66,150,.9,[.4,.8,1]);glow(x,y-70,40,'crystal','#9ef3e8');
      }
      if(v===2){ // a silo of light
        const h=R.hull;slab(x-24,y,48,8,8,h);pipe(x-17,y-82,35,70,R.panel);for(const j of [22,42,62])lit(235,()=>{box(x-17,y-j-4,35,4,R.ice[3]);box(x-15,y-j-4,12,2,R.ice[5])});for(let j=14;j<80;j+=4)box(x+9,y-j,5,1,h[1]);box(x+8,y-82,1,68,h[1]);box(x+14,y-82,1,68,h[1]);
        for(let j=0;j<13;j++){const b=18*sqrt(1-(j/13.5)**2);row(x,y-83-j,b,h)}pipe(x-1,y-112,3,17,R.panel);lit(255,()=>ball(x,y-113,3,3,R.orange,2));box(x-9,y-28,12,16,h[0]);lit(240,()=>box(x-7,y-26,8,12,R.ice[4]));
        for(const s of [-1,1]){pipe(x+s*30-5,y-34,11,34,h);oval(x+s*30,y-34,5,2,h[5]);line(x+s*24,y-24,x+s*17,y-24,h[3],3)}lamp(x,y-46,120,.7,[.4,.85,.95]);glow(x,y-50,34,'screen','#7ff0ff');
      }
    },
    arch(x,y,v){ // what is left of an old gate
      const s=T.stone;shade(x+4,y,42,9);
      if(v===2){const h=R.hull;slab(x-36,y,72,7,8,h);for(let q=0;q<150;q++){const a=q*2*PI/150;if(sin(a)>.86)continue;for(let w=0;w<7;w++)dot(x+cos(a)*(30+w),y-44+sin(a)*(30+w),h[w<1?0:w<3?4:w<5?3:1])}
        lit(200,()=>{for(let j=-28;j<29;j++){const b=sqrt(29*29-j*j);for(let i=-round(b);i<=b;i++)if(j<22&&noise(x+i+j*.6,y+j*1.7,9,5)>.58)dot(x+i,y-44+j,R.ice[noise(x+i,y+j,5,7)>.5?4:2])}});lit(255,()=>{for(let q=0;q<10;q++){const a=q*.628+.3;if(sin(a)<.8)box(x+cos(a)*33-1,y-45+sin(a)*33,2,2,R.amber[4])}});lamp(x,y-44,110,.7,[.4,.9,.95]);glow(x,y-44,36,'screen','#7ff0ff');return}
      for(const [a,n] of [[-30,62],[24,50]]){turret(x+a+3,y,10,n,s,a);box(x+a-10,y-7,27,7,s[0]);masonry(x+a-9,y-6,25,6,s,2);box(x+a-9,y-n-5,25,6,s[0]);box(x+a-8,y-n-5,23,3,s[4]);box(x+a-8,y-n-5,23,1,s[5])}
      for(let i=0;i<44;i++){const q=i/43,h=15*sqrt(1-(q*2-1)**2);if(i>27&&i<34)continue;box(x-28+i,y-66-h+(i>33?12:0),2,10,s[i%8?3:1]);box(x-28+i,y-66-h+(i>33?12:0),2,2,s[5])}
      for(const [a,b,w] of [[2,2,12],[14,6,8],[-12,5,7]])ashlar(x+a,y+b-7,w,7,s,a);
      if(v===0)for(const [a,b] of [[-36,-60],[-31,-50],[-35,-40],[-29,-69],[-14,-79],[20,-52],[30,-46],[-34,-6],[28,-5]])clump(x+a,y+b,5,2.8,pick([R.olive,R.green,R.orange]));
      else lit(190,()=>{shard(x-34,y-64,-PI/2-.3,18,7,R.ice);shard(x+28,y-52,-PI/2+.3,22,8,R.pink);for(let i=0;i<4;i++)art(x-30,y-52+i*11,['.3.','343','.3.'],[0,0,0,R.ice[3],R.ice[5]])});
      lamp(x,y-30,80,.5,v?[.5,.75,1]:[1,.7,.45]);
    },
    // The lighthouse of the lake. It runs by itself, so it has no door and no windows and stays as
    // tall as the trees beside it. Its lamp, gears and beams move in weather.js.
    beacon(x,y,v){
      const s=T.stone;shade(x+3,y+1,25,7);
      if(v===1){ // columns of basalt with two horns that hold a floating crystal
        for(const [a,w,h] of [[-17,9,17],[9,9,21],[-10,9,31],[1,10,38]]){pipe(x+a,y-h,w,h+3-abs(a+4)*.12,s);box(x+a,y-h,w,1,s[5]);box(x+a+1,y-h+1,w-2,2,s[4]);box(x+a,y-h+3,w,1,s[1])}
        for(const d of [-1,1])for(let k=0;k<30;k++){const p=k/29,w=round(5-3.4*p),u=x+d*(5+15*sin(p*PI*.62)-(p>.7?(p-.7)*16:0))-(w>>1),z=y-30-k*1.55;box(u-1,z,w+2,2,s[0]);box(u,z,w,2,s[d<0?4:3]);dot(u,z,s[5])}
        lit(235,()=>{for(let k=0;k<26;k++){const z=y-3-k;dot(x-5+round(sin(k*.55)*2),z,R.ice[k%5?3:5]);if(k<18)dot(x+6+round(sin(k*.7+2)*2),z,R.violet[k%4?4:5])}
          shard(x-16,y+1,-PI/2-.5,11,5,R.violet);shard(x+19,y+1,-PI/2+.4,13,5,R.ice);shard(x+14,y+3,-PI/2-.1,7,4,R.pink)});
        for(const [a,b] of [[-14,2],[4,4],[16,2]])clump(x+a,y+b,3,2.4,T.leaf[1]);
      }else if(v===2){ // a mast on three feet, solar wings and running lights
        const h=R.hull;for(const a of [-17,17]){line(x+a,y+1,x+a*.2,y-26,h[0],5);line(x+a,y+1,x+a*.2,y-26,h[4],3);slab(x+a-4,y+2,9,3,3,h)}
        slab(x-8,y+3,17,4,5,h);pipe(x-4,y-52,9,52,R.panel);for(const j of [9,24,39]){box(x-6,y-j-2,13,5,h[0]);box(x-5,y-j-1,11,3,h[3]);box(x-5,y-j-1,11,1,h[5])}
        for(const d of [-1,1]){box(d<0?x-13:x+5,y-31,9,2,h[2]);const l=d<0?x-29:x+13;box(l,y-38,17,15,h[0]);box(l+1,y-37,15,13,R.blue?R.blue[1]:h[1]);for(let i=0;i<3;i++)for(let k=0;k<3;k++){box(l+2+i*5,y-36+k*4,4,3,R.ice[1]);box(l+2+i*5,y-36+k*4,4,1,R.ice[2])}}
        box(x-11,y-57,23,6,h[0]);box(x-10,y-56,21,4,h[3]);box(x-10,y-56,21,1,h[5]);
      }else{ // an open frame of timber with a clockwork inside
        slab(x-20,y+2,41,6,6,s);slab(x-16,y-5,33,5,4,s);const O=R.oak;
        for(const a of [-9,9])line(x+a,y-12,x+a*.62,y-54,O[1],2);
        box(x-1,y-54,3,44,R.gold[1]);box(x-1,y-54,1,44,R.gold[4]);
        for(const j of [0,1]){const a=12-j*2.6,b=y-14-j*20;line(x-a,b,x+a-2.4,b-19,R.iron[1],2);line(x+a,b,x-a+2.4,b-19,R.iron[2],2);box(x-a-1,b-20,2*a+2,2,O[1]);box(x-a-1,b-20,2*a+2,1,O[4])}
        for(const a of [-15,15]){line(x+a,y-10,x+a*.62,y-54,O[0],5);line(x+a,y-10,x+a*.62,y-54,O[2],3);line(x+a-1,y-10,x+a*.62-1,y-54,O[4],1)}
        slab(x-15,y-54,31,4,4,O);for(let a=-14;a<16;a+=4)box(x+a,y-63,1,6,R.iron[3]);box(x-14,y-63,29,1,R.iron[5]);
        for(let j=0;j<11;j++){const b=1+j*.98;row(x,y-88+j,b,R.copper)}box(x-12,y-77,25,2,R.copper[1]);box(x-12,y-77,25,1,R.copper[4]);box(x,y-95,1,8,R.iron[4]);
        clump(x-19,y+2,4,2.6,T.leaf[4]);clump(x+18,y+3,4,2.4,T.leaf[4]);
      }
      const z=y-(v===2?64:67);lamp(x,z,150,1,v===1?[.6,.75,1]:v===2?[.5,.9,1]:amberGlow);anchors.beacon=[x,z];
    }
  });
  // Woods, glades, the river and the shore beside the map. The strip fits the right edge of
  // the map with its left side and the left edge with its right side. Only plants lap over.
  function* outland(){
    const id=T.id,L=W-2,R0=2*W+2,at=u=>W+u,p=T.soil,mix3=(x,y)=>between(x,u=>noise(u,y,120,1)*1.7+noise(u,y,34,2)*1.2+noise(u,y,7,3)*.7);
    const bt=x=>round(between(x,bankTop)),bl=x=>round(between(x,bankLow)),sh=x=>round(between(x,shore));
    for(let y=70;y<H;y+=2){if(y%12===10)yield;for(let x=L;x<R0;x+=2)box(x,y,2,2,p[clamp(floor(mix3(x,y)*1.12),0,3)])}
    for(let i=0;i<9000;i++){const x=L+rnd(W+4),y=74+rnd(H+30),c=p[clamp(floor(mix3(x,y)*1.12)+1,1,4)];if(i%3)box(x,y-2,1,3,c);else{box(x-1,y-2,1,2,c);box(x+1,y-3,1,3,c);dot(x,y,c)}if(i%700===699)yield}
    // The same horizon as over the map.
    E=FAR;
    const range=(base,amp,k,s,c,top)=>{for(let x=L;x<R0;x++){const a=round(amp*(between(x,u=>noise(u,0,k,s)*.75+noise(u,0,k/4,s+1)*.25)+.12)),y=base-a;box(x,y,1,90-y,c);if(top)box(x,y,1,2+h2(x,1,s)*3,top)}};
    if(id===1){
      range(82,34,150,3,'#1a1540','#4c3f86');range(86,20,70,8,'#120e2c');
      for(let x=W+4;x<2*W;x+=9+rnd(12)){const n=10+rnd(40),b=3+rnd(6);for(let j=0;j<n;j++){const u=b*(1-j/n);box(x-u,j,2*u+1,1,'#1f1838');box(x-u,j,max(1,u*.6),1,'#352a58')}}
    }else if(T.gothic){range(86,30,130,9,'#1c2026','#2b3037');range(90,18,70,15,'#101318')}else{range(84,54,210,3,id?'#355f86':'#8a4a80',id?'#8fd0d0':'#ffc29a');range(86,36,120,9,id?'#24466d':'#5d3a6e',id?'#5fa8b8':'#d9748a');range(90,20,60,15,id?'#1a3557':'#432d59')}
    yield;
    for(let y=78;y<102;y+=6)for(let x=W+(y%4)*3;x<2*W;x+=9+rnd(5)){
      if(id===1){mush(x,y+3,3+rnd(3),pick([R.ice,R.violet,R.pink]));continue}
      if(T.gothic){const n=9+rnd(12),b=2+rnd(2);for(let j=0;j<n;j++)box(x-b*(1-j/n),y-j,b*2*(1-j/n)+1,1,j%4?'#0c0e11':'#171a1e');box(x-2,y-n-1,1,5,'#101216');continue}
      const q=pick(id?[R.teal,R.blue,R.pink]:[R.orange,R.crimson,R.amber,R.pine]);oval(x,y-3,5,5,q[1]);oval(x-1,y-5,4,3,q[2]);box(x-3,y-7,3,1,q[3]);
    }
    for(let j=0;j<44;j++)box(L,66+j,W+4,1,(T.gothic?'#5d626b':id===1?'#4b4a92':id?'#6fb8c4':'#f0967a')+floor(70*(1-abs(j-14)/32)).toString(16).padStart(2,'0'));
    E=0;yield;
    // The river between dressed banks near the hall and wild ones further out.
    const w=T.water;
    for(let x=L;x<R0;x++){
      if(x%64===0)yield;const a=bt(x),b=bl(x);box(x,a-10,1,11,T.path[0]);box(x,b,1,9,T.path[0]);
      for(let y=a;y<b;y++){const d=min(y-a,b-y),n=between(x,u=>noise(u,y*5,30,4)*.6+noise(u,y*3,11,6)*.4);let t=d<2?4:d<5?3:d<12?2:1;if(n>.66)t++;if(n<.3&&d>16)t=0;if(n>.78)t++;E=id===0?30:90;box(x,y,1,1,w[clamp(t,0,5)])}
      E=0;
    }
    for(const s of [0,1])for(let x=W-1,k=0;x<2*W;k++){
      const n=9+floor(h2(k,s,5)*10),y=s?bl(x+n/2):bt(x+n/2)-10,h=8+floor(h2(k,s,6)*2),out=min(x-W,2*W-x)/HALF;
      if(h2(k,s,9)>out*1.15-.1){ashlar(x,y,n,h,T.stone,k);if(!s)box(x+1,y+h-1,n-1,2,T.stone[1])}else for(let i=0;i<n;i+=4)oval(x+i+2,y+4+(s?0:3),3,2+h2(k,i,4)*2,p[h2(k,i,s)>.5?2:3]);
      if(h2(k,s,7)>.6)clump(x+n*h2(k,s,8),y+(s?h-1:1),3+(k&1),2.6,T.leaf[id?(k&1?1:3):4]);
      if(!s)for(let i=0;i<n;i++)for(let j=0;j<4;j++)box(x+i,bt(x+i)+j,1,1,'#0a0d2a'+['60','48','30','18'][j]);x+=n;
    }
    for(let i=0;i<120;i++)box(W+rnd(W-20),984+rnd(76),5+rnd(13),1,w[4]+'b0');
    if(id)for(let i=0;i<8;i++)lamp(W+95+i*192,1022,150,.5,id===1?[.25,.6,.85]:[.2,.6,.8]);
    yield* waterside(L,R0,sh,mix3,(x,y)=>between(x,u=>swell(u,y)));
    // Glades: [u, y, half width, half height]. Paths join them to the road along the river.
    const cross=at(430),glades=[[196,470,104,58],[520,352,84,42],[470,640,108,50],[250,690,84,38],[770,470,86,44],[905,330,84,40],[1030,560,112,54],[1318,452,108,58],[1228,690,112,48],[770,690,70,34]].map(([u,...r])=>[at(u),...r]);
    const ways=[[[96,884],[196,846],[330,872],[430,892],[600,880],[770,896],[930,872],[1100,886],[1260,866],[1430,884]],[[196,846],[212,760],[190,600],[196,500]],[[196,560],[330,560],[430,470],[520,372]],[[430,892],[452,800],[470,690]],[[770,896],[752,800],[770,700],[790,600],[770,500],[840,420],[905,346]],[[790,600],[900,590],[1030,580]],[[1100,886],[1130,800],[1228,706]],[[1228,680],[1290,590],[1318,480]]].map(l=>l.map(([u,y])=>[at(u),y]));
    for(const l of ways){trail(l,l===ways[0]?22:15);yield}
    road(cross,876,84);road(cross,1086,sh(cross)-1086);yield;
    const far=(x,y,l,d)=>{for(let k=1;k<l.length;k++){const [a,b]=l[k-1],[c,e]=l[k],n=(c-a)**2+(e-b)**2,q=clamp(((x-a)*(c-a)+(y-b)*(e-b))/n,0,1);if(hypot(x-a-(c-a)*q,(y-b-(e-b)*q)*1.3)<d)return false}return true};
    const open=(x,y,k=1)=>glades.every(([a,b,r,h])=>hypot((x-a)/r,(y-b-6)/h)>k)&&ways.every(l=>far(x,y,l,24)&&far(x,y-30,l,16));
    let rows=[];const trees=[],kinds=[0,1,2,3,0,1,5,3,6,2,4,3],bushes=()=>[['bush',rnd(6)],['rock',rnd(3)],['bloom',id?5:rnd(5)],['toadstool',id===1?3+rnd(2):rnd(3)],['logs',2]][rnd(id===2?3:5)];
    // Along both edges stands a hedge of trees, so that no crown of the map ends in the air.
    for(const s of [0,1])for(let y=124;y<790;y+=y<290?25:21){const x=(s?2*W-1:W+1)+(s?-1:1)*(rnd(id===1?20:9)+(y>290?4:0));trees.push([x,y]);const wild=id===1&&y>270;if(!wild||rnd(3)===0)rows.push(wild?[['crystal',x,y,rnd(4),16+rnd(12)],['rock',x,y,rnd(2)],['drip',x,y,rnd(2)]][rnd(3)]:['tree',x,y,kinds[rnd(12)],y<290?.62+(y-112)/186*.36:.86])}
    const hedge=rows.length;
    for(let i=0;i<5200&&trees.length<(id===1?250:430);i++){
      const y=112+rnd(680),x=W+20+rnd(W-40),k=.62+min(1,(y-112)/200)*.36;
      if(!open(x,y)||noise(x,y*1.4,150,88)<(id===1?.46:.3)||trees.some(([a,b])=>hypot(a-x,(b-y)*1.55)<(id===1?47:y<300?38:44)))continue;
      trees.push([x,y]);rows.push(['tree',x,y,kinds[rnd(12)],k]);
    }
    yield;
    for(let i=0;i<620&&rows.length<trees.length+88;i++){const x=W+30+rnd(W-60),y=300+rnd(640);if(!open(x,y,.98)||y>820&&!far(x,y,ways[0],30)||abs(x-cross)<52&&y>850)continue;const [k,v]=bushes();rows.push([k,x,y,v])}
    const grown=rows.length;
    if(id===0)for(const [a,b,r,h] of glades)litter(a,b+4,r*.9,h*.8,60,T.leaf.slice(0,3));
    for(const [a,b,r,h] of glades){put('lawn',a,b+h*.35,id,r*.62,h*.42);yield}
    const g=(u,y,...list)=>{for(const [k,a,b,...more] of list)rows.push([k,at(u)+a,y+b,...more])};
    const pickOf=(...l)=>l[id];
    g(196,470,['cottage',0,2,id],['post',-58,16,0],['fence',62,22,id===2?1:0,50],pickOf(['logs',-52,34,0],['toadstool',-54,36,3],['crate',-54,34,3]),pickOf(['pumpkin',50,40,2],['crystal',56,40,1,18],['planter',54,40,3,44]),['birdhouse',74,-6,id]);
    g(520,352,['arch',0,14,id],['rock',-54,20,3],pickOf(['bloom',44,26,2],['crystal',50,24,2,20],['bloom',46,26,5]),['toadstool',-36,30,id===1?4:1]);
    g(470,640,['mill',0,6,id],pickOf(['hay',-62,18,0],['crystal',-60,18,4,26],['battery',-60,18,0]),pickOf(['hay',-74,34,1],['toadstool',-72,34,4],['solar',-74,36,1]),['cart',62,34,id===1?1:0],['fence',90,8,id===2?1:0,46],['sign',-28,46,1]);
    g(250,690,pickOf(['scarecrow',0,4,0],['altar',0,4,0],['tower',0,4,0]),...[[-46,8],[-26,20],[26,18],[46,6]].map(([a,b],i)=>pickOf(['pumpkin',a,b,i+1],['toadstool',a,b,3+(i&1)],['planter',a,b+4,3+i%3,30])),['fence',0,-22,id===2?1:0,110]);
    g(770,470,['pool',0,8,id===1?2:0,46,17],['rock',-58,14,0],['bench',4,40,id===2?1:0,50],pickOf(['bush',58,4,2],['drip',58,6,0],['bush',58,4,5]),['birdbath',70,28,id]);
    g(905,330,['tent',-30,14,id===2?1:0],['fire',18,20,id===2?1:id],['logs',48,30,id===0?2:1],['barrel',-80,20,id===2?2:0]);
    g(1030,560,...(id===2?[['solar',-60,2,0],['solar',0,-6,1],['solar',60,2,0],['drone',-24,34,0],['battery',36,34,1]]:id===1?[['tree',-70,2,8,.7],['toadstool',-30,18,3],['toadstool',14,10,4],['toadstool',50,24,3],['hoard',-4,36,0],['crystal',76,8,0,26]]:[['hive',-70,2,0],['hive',-42,-6,1],['hive',-14,0,0],['tree',44,-6,1,.7],['basket',26,22,0],['barrow',64,30,0],['hive',-56,26,1]]));
    g(1318,452,['cottage',0,4,id],['well',66,24,id?0:1],['post',-62,20,0],pickOf(['hay',-54,36,1],['skull',-54,36,0],['tank',-58,34,1]),['bloom',46,40,id?5:1],['bush',-76,2,4]);
    g(1228,690,['pool',0,4,id===1?1:0,70,24],['rock',78,10,0],['bench',-10,42,id===2?1:0,50],['tree',-86,0,7,.8],['lily',-20,6,1],['lily',28,0,0],['reeds',64,-8,1]);
    g(770,690,['statue',0,8,id===0?1:2],['bush',-36,10,1],['bush',36,10,3],['bloom',-20,24,id?5:2],['bloom',22,24,id?5:1]);
    // Meadow and garden along the river.
    for(const u of [150,330,520,700,880,1060,1240,1410])rows.push(['post',at(u),846+(u*7)%13,(u/10&1)]);
    g(560,926,['fence',0,-6,id===2?1:0,130],pickOf(['hay',-44,18,0],['drip',-44,18,1],['planter',-40,18,4,60]),pickOf(['hay',0,22,1],['bloom',0,20,5],['planter',30,18,5,60]),['barrow',86,18,id]);
    g(170,930,['bench',0,0,id===2?1:0,50],['bush',-52,4,2],['bloom',44,8,id?5:3]);
    g(810,940,['dock',40,26,0],['barrel',-4,6,1],['crate',-28,2,id===2?5:2]);
    g(1000,928,['easel',0,0,id],['bench',44,8,id===2?1:0,44],['bush',-44,6,5]);
    g(1190,936,pickOf(['greenhouse',0,0,0],['grove',0,10,1],['greenhouse',0,0,0]),['planter',74,6,id?5:0,60],['basket',-62,6,id?3:0]);
    g(1370,930,['fence',0,0,id===2?1:0,90],['bloom',-20,16,id?5:0],['bloom',24,16,id?5:4],['birdhouse',58,-8,id]);
    for(const [u,k] of [[54,6],[352,2],[660,6],[1130,0],[1306,7],[1470,6]])rows.push(['tree',at(u),906+(u%23),k,.88]);
    const gone=givesWay(rows.slice(hedge,grown),[...rows.slice(0,hedge),...rows.slice(grown)]);rows=rows.filter(r=>!gone.has(r));
    yield* place(rows,2);
    bridge(cross);yield;
    const south=[],gap=x=>abs(x-cross)<60;
    for(let u=4;u<W;u+=31){const y=1118+rnd(12);if(!gap(at(u)))south.push(['tree',at(u),y+(u%2?30:18),[0,1,2,3,5,1,0,4,6,2][rnd(10)],.72])}
    for(let u=24;u<W;u+=66)if(!gap(at(u)))south.push([['bush',at(u),1108,rnd(6)],['rock',at(u),1104,rnd(4)],['bloom',at(u),1106,id?5:rnd(5)]][rnd(3)]);
    for(const [y,step,k] of [[H+16,30,.76],[H+42,38,.84],[H+70,58,.92]])for(let u=rnd(20);u<W+4;u+=step+rnd(16)){const x=at(u);if(!gap(x)&&!(y>H+50&&(abs(u-820)<80||abs(u-1240)<78)))south.push(['tree',x,min(y+rnd(12),sh(x)-10),[0,1,2,3,5,1,0,4,3,2,y>H+50?7:1][rnd(11)],k])}
    for(let u=20;u<W;u+=46+rnd(30)){const x=at(u);if(!gap(x))south.push([['rock',x,sh(x)+2,rnd(3)],['bush',x,sh(x)-8,rnd(6)],['bloom',x,sh(x)-6,id?5:rnd(5)]][rnd(3)])}
    const wild=south.length;
    south.push(['post',cross-44,H+66,0],['post',cross+44,H+66,0],['dock',cross,sh(cross)-14,1],['cottage',at(820),H+80,id],['fire',at(880),H+92,id===2?1:id],['tent',at(1240),H+84,id===2?0:1],['bench',at(1188),H+90,id===2?1:0,50]);
    const less=givesWay(south.slice(0,wild),[...south.slice(wild),...south.filter(r=>r[0]==='tree'&&r[3]===7&&id!==1)]);
    yield* place(south.filter(r=>!less.has(r)),2);
    for(let x=W+9;x<2*W-8;x+=17+rnd(34))if(!gap(x))hang('reed',x,sh(x)+3,13+rnd(12),rnd(3));
    for(const u of [60,250,640,930,1100,1300,1480])hang('reed',at(u),bt(at(u))-1,14+u%9,u%3);
    scene([['boat',at(560),1034,2,64],['boat',at(1130),1024,id===0?0:1],['lily',at(240),1040,1],['lily',at(700),1000,0],['lily',at(980),1050,1],['lily',at(1350),1020,0],['float',at(330),1030,id],['float',at(890),1042,id],['float',at(1270),1050,id],['boat',at(300),H+154,2,60],['boat',at(1050),H+150,id===0?1:0],['lily',at(640),H+158,1],['lily',at(1420),H+160,0]]);
  }
  // An island: its shadow in the water, a ring of foam, a steep bank and a green crown.
  function* isle(x,y,a,b,rows,k=16){
    (anchors.sites.isle||=[]).push([x,y,a]);
    const w=T.water,rim=(i,q)=>1+.1*sin(i*3+q)+.07*sin(i*7+q*2),grass=T.soil,cliff=T.id===0?R.walnut:T.id===1?R.basalt:R.slate;
    const slice=(dx,q)=>{const u=dx/(a*rim(dx/a*2,x));return abs(u)>=1?-1:sqrt(1-u*u)*b*q};
    for(let u=-a*1.2;u<=a*1.2;u++){
      const n=slice(u*.93,1);if(n<0)continue;
      lit(T.id?90:30,()=>{box(x+u,y+n*.4+k,1,n*.6+13,w[0]);if((u&3)<2)box(x+u,y+n+k+11,1,3,w[1]);box(x+u,y+n+k+2+round(1.4*sin(u*.2)),1,2,w[5]);box(x+u,y+n+k+7+round(2*sin(u*.13)),1,1,w[4])});
    }
    for(let u=-a*1.2;u<=a*1.2;u++){
      const n=slice(u,1);if(n<0)continue;
      for(let j=0;j<k;j++){const q=noise(x+u,j*2,9,91)*2+(u<0?.7:-.4)-j/k*1.6;box(x+u,y+n+j,1,1,cliff[clamp(round(2.4+q),0,5)])}
      for(let v=-n;v<=n;v++){const q=noise(x+u,y+v,60,1)*1.7+noise(x+u,y+v,20,2)*1.4+noise(x+u,y+v,5,3)*.7;let c=grass[clamp(floor(q*1.1)+(v<-n+3?1:0),0,4)];if(n-v<4)c=T.id===0?R.cream[n-v<2?3:2]:T.path[n-v<2?4:3];box(x+u,y+v,1,1,c)}
    }
    for(let i=0;i<a*.8;i++){const u=(rnd(200)/100-1)*a*.9,n=slice(u,.86);if(n<0)continue;const v=(rnd(200)/100-1)*n;box(x+u,y+v-2,1,3,grass[4]);if(i%5===0)dot(x+u+1,y+v-3,pick([R.pink,R.amber,R.cream])[4])}
    yield;yield* place(rows.map(([kind,dx,dy,...more])=>[kind,x+dx,y+dy,...more]));yield;
  }
  function* islands(){
    const id=T.id,tent=id===2?1:0,three=(...l)=>l[id];
    yield* isle(1010,H+186,46,12,[['bush',-14,2,1],['rock',16,4,1]],9);
    yield* isle(566,H+176,38,10,[['tree',-4,2,3,.6],['rock',18,3,0]],8);
    yield* isle(-420,H+182,44,11,[['tree',-6,2,1,.6],['bush',20,3,4]],9);
    yield* isle(1890,H+180,42,11,[['rock',-14,3,1],['tree',10,2,0,.62]],9);
    yield* isle(330,H+262,168,46,[['tree',-140,14,0,.7],['tree',-30,-18,1,.86],['tree',14,-26,3,.9],['tree',66,-22,2,.92],['tree',112,-8,0,.8],['beacon',-88,4,id],
      three(['tent',30,18,tent],['crystal',52,10,1,28],['greenhouse',40,24,0]),['fire',108,21,id===2?1:id],['bench',-22,26,0,44],['bush',138,8,2],['rock',-128,24,1],['barrel',-54,20,0]]);
    yield* isle(870,H+318,196,46,[['tree',-168,2,1,.8],['tree',-128,-16,2,.9],['tree',-86,-28,0,.96],['tree',96,-28,3,.9],['tree',136,-14,1,.92],['tree',172,4,0,.74],
      ['statue',-46,-2,id===1?2:id===2?2:0],['well',0,12,id?0:1],three(['scarecrow',58,8,0],['altar',56,8,0],['dish',56,8,1]),three(['pumpkin',90,18,4],['crystal',90,18,0,20],['crystal',90,18,1,20]),['bloom',-90,16,id?5:2],['bloom',34,28,id?5:1],['rock',-146,22,0],['bush',146,18,3]]);
    yield* isle(1330,H+244,150,42,[three(['hay',-84,8,1],['crystal',-80,4,2,40],['turbine',-78,0,1]),['tree',-116,8,3,.76],['tree',-34,-22,0,.9],['tree',12,-24,5,.84],['tree',104,-6,2,.86],
      three(['hive',40,10,0],['toadstool',42,14,4],['solar',40,16,0]),three(['hive',72,16,1],['pool',62,18,0,34,11],['battery',74,14,0]),['fence',-20,26,id===2?1:0,70],['bloom',38,35,id?5:3],['rock',122,16,2]]);
    yield* isle(84,H+344,86,20,[['tree',-40,-2,2,.7],['tree',30,-6,1,.8],['rock',58,6,1]],11);
    yield* isle(1560,H+350,80,18,[['tree',-30,-4,0,.8],['tree',24,-2,3,.76],['bush',52,6,4]],11);
    yield* isle(1840,H+282,170,46,[['tree',-138,6,3,.82],['tree',-100,-14,1,.9],['tree',-58,-26,2,.94],['mill',18,6,id],['tree',84,-20,0,.9],['tree',128,-6,1,.8],['fence',-50,28,id===2?1:0,80],['bush',74,20,1],three(['hay',104,16,0],['toadstool',104,16,3],['battery',104,16,1]),['bloom',-104,18,id?5:4]]);
    yield* isle(2150,H+336,118,30,[['arch',-10,8,id],['tree',-84,4,0,.78],['tree',64,-8,2,.86],['tree',92,6,3,.7],['rock',-54,18,3],['bloom',34,18,id?5:0]],13);
    yield* isle(-190,H+330,150,40,[['tree',-118,4,2,.84],['tree',-76,-16,0,.92],['cottage',4,8,id],['tree',72,-16,3,.88],['tree',114,2,1,.8],['bench',-40,26,id===2?1:0,44],['barrel',54,16,id===2?2:0],['bloom',-92,18,id?5:1],['bush',96,16,2]]);
    yield* isle(-590,H+276,132,36,[['tree',-96,4,1,.84],['tree',-52,-14,3,.9],['tree',-6,-18,2,.94],['tree',46,-14,0,.88],three(['tent',84,14,1],['altar',84,14,0],['dish',84,14,0]),['fire',30,18,id===2?1:id],['rock',-70,20,0]]);
    // They lie clear of the lane that the sails of the lake follow.
    scene([['boat',610,H+262,1],['boat',1290,H+350,0],['boat',-480,H+392,2,34],['boat',1950,H+388,1]]);
  }
  // The open lake goes on for as long as the window does. Both pairs of sides of this tile meet.
  function* openLake(){
    const id=T.id,w=T.water,three=(...l)=>l[id],Y=OY;
    const wave=(x,y)=>{const f=soft((y-Y-PH+110)/110),n=v=>ring(x,v*4.6,38,4)*.6+ring(x,v*3,12,6)*.4;return f?n(y)*(1-f)+n(y-PH)*f:n(y)};
    for(let y=Y;y<Y+PH;y++){if(y%8===7)yield;for(let x=0;x<W;x+=2){E=id===0?30:90;box(x,y,2,1,w[deepTone(400,wave(x,y),x,y)])}}
    E=0;for(let i=0;i<300;i++){const x=rnd(W),y=Y+4+rnd(PH-8);lit(id?90:30,()=>box(x,y,6+rnd(18),1,w[4]+'90'))}
    yield* isle(300,Y+190,104,28,[['tree',-70,2,1,.8],['tree',-28,-12,3,.88],['tree',20,-10,0,.9],['tree',66,2,2,.74],three(['tent',4,16,0],['crystal',-4,14,1,30],['tower',-4,14,0]),['rock',60,13,1],['bush',-54,16,2]],12);
    yield* isle(860,Y+300,140,38,[['arch',-6,8,id],['tree',-108,4,2,.82],['tree',-66,-14,1,.9],['tree',62,-16,0,.92],['tree',104,0,3,.78],['bloom',-46,22,id?5:2],['rock',56,20,0],['bush',84,16,4]]);
    yield* isle(1270,Y+170,60,15,[['tree',-14,0,5,.78],['rock',24,5,2],['bush',-38,9,1]],9);
    yield* isle(480,Y+470,72,18,[['tree',-28,-2,0,.78],['tree',18,-4,2,.84],['rock',46,6,0]],11);
    yield* isle(1210,Y+490,116,30,[['tree',-82,2,3,.8],['tree',-42,-12,1,.88],['statue',2,6,id?2:1],['tree',44,-10,2,.86],['tree',84,2,0,.76],['bloom',22,18,id?5:3]],12);
    yield* isle(90,Y+400,34,8,[['rock',0,3,2]],7);
    scene([['boat',610,Y+170,2,90],['boat',1030,Y+440,0],['boat',150,Y+540,1],['lily',430,Y+260,1],['lily',1080,Y+214,0],['lily',700,Y+520,1],['lily',1440,Y+390,0],['float',560,Y+330,id],['float',1430,Y+270,id],['float',890,Y+560,id]]);
    for(const [x,y] of [[660,Y+90],[1390,Y+590],[210,Y+300]])for(const [a,b,r] of [[-14,2,6],[0,0,9],[13,3,5]]){oval(x+a,y+b+3,r+3,3,w[0]);ball(x+a,y+b-r*.5,r,r*.8,T.stone);box(x+a-r-2,y+b+3,2*r+4,1,w[5])}
  }
  // One part of a boat in one light, on a sheet of its own: 88 by 84, the waterline at 44, 76.
  // It takes the lamps that stand round its place on the map or on a strip.
  function craft(region,name,[x,y,v],part,wind,turn,mood){
    if(!kept||kept.T!==(themes[region]||themes.guild))return null;
    const end=job=>{for(;;){const r=job.next();if(r.done)return r.value}},l=x-44,t=y-76;
    const S=end(easel([l,t,88,84],false,(function*(){P.boat(x,y,v,part,wind,turn)})(),kept)),near=(name==='map'?kept:kept.strips?.[name])?.lamps||[];
    S.lamps=near.filter(([a,b,r])=>a+r>l&&a-r<l+88&&b+r>t&&b-r<t+84);if(part==='rig')S.lamps.push([x+(turn<0?-34:34),y-25,46,.75,[1,.7,.4],0]);
    const to=new Uint32Array(88*84);end(expose(S,mood,to,true));return to;
  }
  // Paints a strip or the map in one light, a few milliseconds at a time.
  function bake(name,mood,to){
    if(name==='map')return expose(kept,mood,to);
    if(name==='sky'||name==='vault'&&kept.T.id!==1)return (function*(T){to.set(heaven(mood,T,NORTH,name==='vault'?TILE:0))})(kept.T);
    return (function*(owner){
      if(!owner.strips?.[name])yield* strip(name,owner);
      const S=owner.strips[name];if(!S.pieces)return yield* expose(S,mood,to,true);
      for(const p of S.pieces){
        const one=new Uint32Array(p.w*p.h),w=strips[name][2];yield* expose(p,mood,one,true);
        for(let j=0;j<p.h;j++)to.set(one.subarray(j*p.w,(j+1)*p.w),(p.v+j)*w+p.u);
      }
    })(kept);
  }
  // Where the map leaves the sky open: an own small mask, so that peaks can stand behind its edge.
  function crest(){const to=new Uint32Array(W*DOME);for(let i=0;i<to.length;i++)if(kept.px[i]>>>24===SKY)to[i]=0xff000000;return to}
  // x, y, width, height, drift and stride. The rock of the cave moves with its ceiling, the sky with the stars.
  const extent=name=>name==='map'?[0,0,W,H,0,0]:name==='sky'?[0,-NORTH,W,NORTH+DOME,.26,W]:name==='vault'&&kept?.T.id===1?strips.vault.with(4,.08):strips[name];

  function furnishHallOther(){
    const id=T.id;
    if(id===1)scene([
      ['site',558,498,1,54,25],['booth',550,448,1],['hearth',552,403,1],['web',444,318,0],['shelf',476,401,1,54,52],['rack',476,456,0,56],['ingots',626,424,3],['pool',470,512,1,17,8],['drip',452,474,0],['crystal',602,430,4,18],
      ['dais',977,500,1],['crystal',954,404,1,34],['shelf',1066,404,5,58,72],['chart',1008,372,3],['globe',1072,446,1],['chest',1078,476,1],['tome',1080,510,1],
      ['mindboard',662,470,1],['globe',854,466,1],['candelabra',660,526,1],['candelabra',883,470,1],['crystal',712,436,2,17],['crystal',824,436,1,17],
      ['site',535,666,10,56,27],['booth',540,627,10],['shelf',470,648,1,46,46],['table',474,694,1,54],['toadstool',452,722,3],
      ['site',651,654,4,58,26],['booth',651,618,4],['candles',698,628,1],['tome',604,692,0],['rug',768,652,2,66,120],
      ['site',856,667,13,52,25],['booth',858,628,13],['hourglass',816,642,1],['site',984,662,16,56,26],['booth',976,622,16],['toadstool',1054,690,4],['crystal',1068,716,3,20],['counter',1044,640,1,66],['stool',1078,664,0],
      ['braid',540,750,2,84,16],['mossbed',498,752,0,92],['lowtable',574,752,1],['capseat',620,752,0],['crystal',686,758,0,18],['skull',446,764,1],['capseat',884,752,1],['lowtable',932,754,0],['hoard',1000,756,1],['chest',1040,756,2],['pot',850,758,9],['drip',1080,756,2]
    ]);
    if(id===2)scene([
      ['site',558,498,2,54,25],['booth',550,448,2],['hearth',552,403,2],['rackmount',458,402,0],['rackmount',488,402,1],['arm',470,458,0],['battery',624,424,0],['console',470,512,3],['ingots',596,428,1],
      ['dais',977,500,2],['console',964,406,0],['console',1018,406,1],['rackmount',1062,404,1],['tank',1080,440,0],['drone',914,440,1],['crate',1078,478,3],['pot',1080,512,8],
      ['mindboard',662,470,2],['globe',854,466,0],['candelabra',660,526,1],['candelabra',883,470,0],['pot',712,440,1],['pot',824,440,0],
      ['site',535,666,11,56,27],['booth',540,627,11],['tank',466,650,1],['table',474,694,1,54],['barrel',452,724,2],
      ['site',651,654,5,58,26],['booth',645,618,5],['holo',704,628,0],['tome',604,692,0],['rug',768,652,3,66,120],
      ['site',856,667,14,52,25],['booth',858,628,14],['hourglass',816,642,1],['site',984,662,17,56,26],['booth',976,622,17],['tower',1062,704,1],['counter',1044,640,2,66],['stool',1078,664,1],
      ['braid',540,750,3,84,16],['settee',498,752,0,92],['lowtable',574,752,3],['pod',620,752,1],['pot',686,758,6],['drone',446,742,0],['pod',884,752,2],['lowtable',932,754,2],['settee',1006,752,1,92],['pot',850,758,2],['pot',1084,752,3]
    ]);
    if(id){put('banner',450,322,id===1?3:4,44);put('banner',1040,322,2,36)}
  }
  function paint(region){
    leaf=new Uint16Array(W*H);under=new Uint32Array(W*H);used=new Uint8Array(H);crowns=[];tag=0;deep=new Uint16Array(W*H);base=new Uint8Array(W*H);foot=0;pads=[];
    T=themes[region]||themes.guild;seed=98;lamps=[];ambient=[];lights=[];E=0;fresh();
    if(T.gothic){anchors.falls=[];anchors.waterfall=null}
    px=new Uint32Array(W*H);em=new Uint8Array(W*H);sun=new Uint8Array(W*H);wade=new Uint8Array(W*(bandLow-bandTop));
    soil();horizon();river();
    if(T.gothic){
      for(const x of [8,1068]){
        terrace(x,109,10);
        for(const d of [54,178,319,391]){
          const u=x+d,j=55+floor(h2(u,0,55)*21);
          box(u-10,j,21,110-j,T.frame[1]);spire(u,j,12,j-15);
          lancet(u,102,5,94-j,true);
        }
      }
    }
    for(const x of [174,768,1362]){road(x,770,184);road(x,1086,66)}
    woods();observatory();wing(27,0);wing(1141,1);hall();garden();
    for(const x of [174,768,1362])bridge(x);
    anchors.decks=rafts();
    // Birds also keep out of the water where boats lie or sail.
    for(const [x,y,,r=0] of anchors.sites.boat||[])for(let j=max(bandTop,y-19);j<min(bandLow,y+3);j++){const n=(j<y-14?35:33-(j-y+14)**2*.07)+r|0;wade.fill(1,(j-bandTop)*W+x-n,(j-bandTop)*W+x+n)}
    plan();wade=deep=base=null;
    const found=gather();leaf=under=used=null;return found;
  }
  // Without a canvas the scene is only prepared, and bake() lights it later.
  function create(g,region,mood='dusk'){
    const foliage=paint(region);
    // Glow travels in the unused alpha byte and sunlight as one cropped patch, so
    // a scene that waits for its next mood keeps little more than one map in memory.
    for(let i=0;i<px.length;i++)px[i]=(px[i]&0xffffff|em[i]<<24)>>>0;
    kept={px,w:W,h:H,sun:patch(sun),lamps,ambient,T,foliage};px=em=sun=null;
    const rank=['flame','crystal','lantern','candle','screen'];
    anchors.lamps=lights.sort((a,b)=>rank.indexOf(a[4])-rank.indexOf(b[4]));if(g)show(g,mood);
  }
  // Repaint the last created theme at another hour. Nothing is drawn again.
  function relight(g,mood){
    if(!kept)return false;
    T=kept.T;show(g,mood);return true;
  }
  // Lists the objects painted into one theme. A variant counts once, and only if
  // its pixels at a common spot and size differ from every other variant.
  function inventory(region='guild'){
    const items=new Map(),live={...anchors};let total=0;
    count=(kind,x,y,v)=>{
      total++;
      const name=kind+' '+v,known=items.get(name);
      if(known){known.placed++;return}
      const kept=seed,lit0=lamps.length,cells=px.slice(),glow=em.slice();let mark=2166136261;
      seed=98;log=(a,b,w,h,c)=>{for(const n of [a,b,w,h,ink(c).v])mark=imul(mark^n,16777619)};
      P[kind](400,400,v);
      log=null;seed=kept;lamps.length=lit0;px.set(cells);em.set(glow);
      items.set(name,{name,at:[round(x),round(y)],placed:1,mark:mark>>>0});
    };
    try{paint(region)}finally{count=log=null;px=em=sun=leaf=under=used=deep=base=null;tag=0;Object.assign(anchors,live)}
    const list=[...items.values()],unique=new Set(list.map(i=>i.mark));
    return {region,count:unique.size,placed:total,items:list};
  }
  return {width,height,center,spots,zone,names,destinations,places,growth,lightAt,create,relight,foliage,moods:Object.keys(moods),anchors,inventory,bake,craft,extent,layers,need,beyond:{north:NORTH,south:SOUTH,spare:SPARE},dome:DOME,crest,ready:()=>!!kept,strip:name=>kept?.strips?.[name]};
})();
