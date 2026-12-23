// The animals of the map. Every species is modelled from volumes: bones, muscles, fur, shell or
// feathers, lit from the upper left and drawn in the pixels of the map itself. A pose is painted once,
// kept as a small picture and used again, so a herd costs no more than a few stamps.
globalThis.GuildFauna=(()=>{
  const {sin,cos,PI,abs,round,max,min,floor,sqrt,hypot}=Math,tau=2*PI;
  const ink='#271936',cream='#fff5ce',pink='#fa997b',sky='#97f5f9',sun='#ffca54';
  const clamp=(v,a,b)=>v<a?a:v>b?b:v,mix=(a,b,p)=>a+(b-a)*p,soft=p=>{p=clamp(p,0,1);return p*p*(3-2*p)};
  const hash=(x,y=0,s=0)=>{const n=sin(x*127.1+y*311.7+s*74.7)*43758.5453;return n-floor(n)};
  let g,shade=null,heaven=null,now=0;
  // Berries and seeds on the ground take the light of the hour, like the fur of the animals.
  function pixel(x,y,w,h,c){g.fillStyle=shade?GuildWeather.dye(c,shade):c;g.fillRect(round(x),round(y),round(w),round(h))}

  // ---- The modelling table: a small sheet of cells, feet at (X0, Y0). -------------------------------
  const BW=132,BH=104,X0=66,Y0=84,cell=new Int32Array(BW*BH),owner=new Int32Array(BW*BH);
  const colors=[''],known=new Map();
  const ink3=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16));
  const blend=(a,b,p)=>{const u=ink3(a),v=ink3(b);return '#'+u.map((n,i)=>round(mix(n,v[i],p)).toString(16).padStart(2,'0')).join('')};
  const flat=c=>{let i=known.get(c);if(!i){i=colors.push(c)-1;known.set(c,i)}return i};
  // Six tones of one material. Shadows run to violet and lights to warm gold, as on the map.
  const coats=new Map();
  function coat(c,shine='#fff0c0',dark='#1d1030'){
    const key=c+shine+dark;let r=coats.get(key);
    if(!r)coats.set(key,r=[blend(c,dark,.8),blend(c,dark,.5),blend(c,dark,.25),c,blend(c,shine,.28),blend(c,shine,.58)].map(flat));
    return r;
  }
  let part=0,side=1,mine=[],stack=[1,0,0,1,0,0],grow=1,turned=0;
  const at=(x,y)=>[stack[0]*x+stack[2]*y+stack[4],stack[1]*x+stack[3]*y+stack[5]];
  // Everything inside is moved, turned and scaled together: a head on its neck, a young animal.
  function joint(x,y,angle,size,fn){
    const old=stack,k=grow,q=turned,[X,Y]=at(x,y),c=cos(angle)*size,s=sin(angle)*size;
    stack=[old[0]*c+old[2]*s,old[1]*c+old[3]*s,old[2]*c-old[0]*s,old[3]*c-old[1]*s,X,Y];grow*=size;turned+=angle;
    fn();stack=old;grow=k;turned=q;
  }
  const put=(x,y,c)=>{if(x<1||y<1||x>=BW-1||y>=BH-1)return;const i=y*BW+x;cell[i]=c;owner[i]=part;mine.push(i)};
  const tone=(nx,ny,nz,bias)=>clamp(round(2.75+(nx*-.42*side+ny*-.74+nz*.5)*2.05+bias),1,5);
  // Where a part lies over another one, a darker edge keeps the two apart.
  function close(rim){
    if(rim)for(const i of mine){
      const o=owner[i];
      if([1,-1,BW,-BW].some(d=>cell[i+d]&&owner[i+d]!==o)){const r=ramps.get(cell[i]);if(r)cell[i]=r[0][max(rim>1?0:1,r[1]-2)]}
    }
    mine=[];part++;
  }
  const ramps=new Map();
  const dyed=(r,n)=>{const c=r[n];if(!ramps.has(c))ramps.set(c,[r,n]);return c};
  // o.b makes a part lighter or darker, o.fur roughens it, o.rim sets it apart, o.m(u,v,x,y) paints a
  // pattern: another coat, or a number that shifts the tone. false leaves the cell open.
  const pick=(r,o,nx,ny,nz,u,v,x,y)=>{
    let bias=o.b||0,c=r;const m=o.m?.(u,v,x,y);
    if(m===false)return 0;if(typeof m==='number')bias+=m;else if(m)c=m;
    if(o.fur)bias+=(hash((x*side+(y>>1))>>1,y>>1,3)-.5)*o.fur;
    return dyed(c,tone(nx,ny,nz,bias));
  };
  function ball(x,y,a,b,r,o={}){
    const [X,Y]=at(x,y),q=(o.turn||0)+turned,c=cos(q),s=sin(q);a=max(.6,a*grow);b=max(.6,b*grow);const R=max(a,b)+1;
    for(let j=floor(Y-R);j<=Y+R;j++)for(let i=floor(X-R);i<=X+R;i++){
      const dx=i-X,dy=j-Y,u=(dx*c+dy*s)/a,v=(dy*c-dx*s)/b,d=u*u+v*v;if(d>1)continue;
      const n=pick(r,o,u*c-v*s,u*s+v*c,sqrt(1-d),u,v,i,j);if(n)put(i,j,n);
    }
    close(o.rim);
  }
  // A chain of rounded bones: points with a radius each.
  function limb(points,radii,r,o={}){
    const P=points.map(p=>at(...p)),Q=radii.map(n=>max(.55,n*grow)),R=max(...Q)+1;
    const l=floor(min(...P.map(p=>p[0]))-R),t=floor(min(...P.map(p=>p[1]))-R),e=max(...P.map(p=>p[0]))+R,b=max(...P.map(p=>p[1]))+R,n=P.length-1;
    for(let j=t;j<=b;j++)for(let i=l;i<=e;i++){
      let best=1,bx=0,by=0,along=0,across=0;
      for(let k=0;k<n;k++){
        const [x,y]=P[k],[X,Y]=P[k+1],dx=X-x,dy=Y-y,q=clamp(((i-x)*dx+(j-y)*dy)/(dx*dx+dy*dy||1),0,1),w=mix(Q[k],Q[k+1],q),u=(i-x-dx*q)/w,v=(j-y-dy*q)/w,d=u*u+v*v;
        if(d<=best){best=d;bx=u;by=v;along=(k+q)/n;across=(dx*(j-y-dy*q)-dy*(i-x-dx*q))/(hypot(dx,dy)||1)/w}
      }
      if(best>=1)continue;const c=pick(r,o,bx,by,sqrt(1-best),along,across,i,j);if(c)put(i,j,c);
    }
    close(o.rim);
  }
  // A flat piece: an ear, a feather, a fin. n is its tone or a function of the place.
  function sheet(points,r,n=3,rim=0){
    const P=points.map(p=>at(...p)),t=floor(min(...P.map(p=>p[1]))),b=max(...P.map(p=>p[1]));
    for(let j=t;j<=b;j++){
      const cuts=[];for(let k=0;k<P.length;k++){const [x,y]=P[k],[X,Y]=P[(k+1)%P.length];if(y<=j!==Y<=j)cuts.push(x+(X-x)*(j-y)/(Y-y))}
      cuts.sort((a,b)=>a-b);
      for(let k=0;k+1<cuts.length;k+=2)for(let i=Math.ceil(cuts[k]-.5);i<=cuts[k+1]+.49;i++)put(i,j,dyed(r,clamp(round(typeof n==='function'?n(i,j):n),0,5)));
    }
    close(rim);
  }
  // Something too small for volumes is set pixel by pixel.
  function bitmap(x,y,c,rows){const [X,Y]=[round(stack[4]),round(stack[5])];rows.forEach((row,j)=>{for(let i=0;i<row.length;i++)if(row[i]!=='.')put(X+x+i,Y+y+j,flat(c[row[i]]))});mine=[];part++}
  function wire(x,y,X,Y,r,n=3){
    const [a,b]=at(x,y),[c,d]=at(X,Y),k=max(1,round(max(abs(c-a),abs(d-b))));
    for(let i=0;i<=k;i++)put(round(a+(c-a)*i/k),round(b+(d-b)*i/k),typeof r==='string'?flat(r):dyed(r,n));
    mine=[];part++;
  }
  const spot=(x,y,c,w=1,h=1)=>{const [a,b]=at(x,y);for(let j=0;j<h;j++)for(let i=0;i<w;i++)put(round(a)+i,round(b)+j,flat(c));mine=[]};
  // An eye with a point of light. A closed one is a line of the coat.
  function eye(x,y,blink,c='#1b1024',big=0,lid=c){
    if(blink){spot(x,y+big,lid,2+big,1);return}
    spot(x,y-1+(big?0:0),c,big?3:2,big?3:2);spot(x+(side>0?0:big?2:1),y-1,'#ffffff');
  }
  // The finished sheet becomes rows of one colour each, with an outline in the dark tone of its coat.
  function finish(small){
    const line=new Map();
    for(let i=BW;i<BW*BH-BW;i++)if(!cell[i]){let c=0;for(const d of [-BW,-1,1,BW])if(cell[i+d]){const r=ramps.get(cell[i+d]);c=r?r[0][small||d===BW?1:0]:flat('#241531');break}if(c)line.set(i,c)}
    for(const [i,c] of line)cell[i]=c;
    let l=BW,t=BH,r=0,b=0;const runs=[];
    for(let j=0;j<BH;j++)for(let i=0;i<BW;){const c=cell[j*BW+i];let e=i+1;while(e<BW&&cell[j*BW+e]===c)e++;if(c){runs.push(i,j,e-i,c);l=min(l,i);r=max(r,e);t=min(t,j);b=max(b,j+1)}i=e}
    return {runs,x:l,y:t,w:max(1,r-l),h:max(1,b-t)};
  }

  // ---- Four legs ------------------------------------------------------------------------------------
  // The joint between two bones of given length, bent to one side.
  function knee([x,y],[X,Y],a,b,bend){
    const dx=X-x,dy=Y-y,d=clamp(hypot(dx,dy),.01,a+b-.01),q=(d*d+a*a-b*b)/(2*d),h=sqrt(max(0,a*a-q*q))*bend,n=hypot(dx,dy)||1;
    return [x+dx/n*q+dy/n*h,y+dy/n*q-dx/n*h];
  }
  // Where a foot is: on the ground it stays behind with the ground, then it swings forward.
  function stepping(ph,stride,lift,duty){
    ph=((ph%1)+1)%1;if(ph<duty)return [stride*(.5-ph/duty),0];
    const u=(ph-duty)/(1-duty);return [stride*(soft(u)-.5),-lift*sin(PI*u)**.8];
  }
  // A walking or running body. Hind legs bend at knee and hock, fore legs at the wrist.
  function quad(p,o){
    const run=p.fast&&p.go,duty=run?.38:.62,go=p.go,L=o.len/2,ph=p.phase,wave=run?sin(tau*(ph+.12)):0;
    const bob=go*(run?1.6*sin(tau*ph+.6):.7*cos(tau*2*ph)),up=-bob-(p.breath?.4:0),hip=[-L-(run?wave*1.2:0),-o.hip+up+wave*1.1],sho=[L+(run?wave*1.2:0),-o.sho+up-wave*1.1];
    const order=run?[0,.12,.46,.58]:[0,.5,.25,.75]; // near hind, far hind, near fore, far fore
    const leg=(hind,near)=>{
      const q=order[(hind?0:2)+(near?0:1)],[fx,fy]=stepping(ph+q,o.stride*(run?1.35:1),o.lift*(run?1.4:1),duty),r=near?o.coat:o.far||o.coat,b=near?0:-1.15;
      const rest=o.stance?.[(hind?0:2)+(near?0:1)]??[-1,2.5,.5,-2.5][(hind?0:2)+(near?0:1)];
      const F=[(hind?-L+(o.back||0):L+(o.front||0))+fx*go+rest*(1-go*.5),fy*go],T=hind?[hip[0]+(near?0:1.5),hip[1]+o.rh*.25]:[sho[0]-(near?0:1),sho[1]+o.rc*.3];
      const sock=o.sock,m=sock?(u,v)=>u>(o.cuff||.62)?sock:0:undefined,[w0,w1,w2]=hind?o.thigh:o.arm;
      const swing=min(1,-fy*go/o.lift||0);
      if(o.plump){ // a short sturdy leg with a flat paw
        limb([T,[mix(T[0],F[0],.55)+(hind?-.6:.6),mix(T[1],F[1],.55)],[F[0],F[1]-1.4]],[w0,w1,w2],r,{b,m,fur:o.fur,rim:near});
        ball(F[0]+1.1,F[1]-1.2,w2*1.25,1.7,sock||r,{b:b-.2});if(near&&o.claw)for(let i=0;i<3;i++)spot(F[0]+w2*.6+i-.3,F[1]-1,o.claw);
        return;
      }
      if(hind){
        const H=hypot(T[0]-F[0],T[1]-F[1]),J=[F[0]-o.hock*(.32+swing*.35),F[1]-o.hock],K=knee(T,J,(o.hip-o.hock)*.62,(o.hip-o.hock)*.6,-1);
        limb([T,K,J,[F[0]-.2,F[1]-1]],[w0,w1,w2,w2*.92],r,{b,m,fur:o.fur,rim:near});
      }else{
        const W=knee(T,[F[0],F[1]-1],o.sho*.5,o.sho*.42,swing>.05?-1:-.35);
        limb([T,W,[F[0],F[1]-1]],[w0,w1,w2],r,{b,m,fur:o.fur,rim:near});
      }
      if(o.hoof){const [X,Y]=at(F[0],F[1]);for(let i=-1;i<2;i++)for(let j=0;j<2;j++)put(round(X)+i+(j?0:0),round(Y)-1-j,flat(near?o.hoof:'#1c1226'));close()}
      else ball(F[0]+w2*.7,F[1]-1,w2*1.45,1.35,sock||r,{b:b-.1});
    };
    leg(true,false);leg(false,false);
    o.behind?.(hip,sho);
    limb([[hip[0],hip[1]],[mix(hip[0],sho[0],.5),mix(hip[1],sho[1],.5)+(o.sag||0)],[sho[0],sho[1]]],[o.rh,o.rb,o.rc],o.coat,{m:o.m,fur:o.fur});
    o.over?.(hip,sho);
    leg(true,true);leg(false,true);
    // The neck carries the head, up while the animal walks and down to the grass while it feeds.
    const [nx,ny]=o.neck,[gx,gy]=o.graze||o.neck,h=p.head,N=[sho[0]+mix(nx,gx,h),sho[1]+mix(ny,gy,h)+(go?sin(tau*2*ph)*.6:0)],B=[sho[0]+(o.nape?.[0]??1),sho[1]+(o.nape?.[1]??-2)];
    limb([B,[mix(B[0],N[0],.5)+(o.arch||0)*(1-h),mix(B[1],N[1],.5)-(o.arch||0)*.4],N],o.rn,o.mane||o.coat,{fur:o.fur,m:o.mn});
    o.collar?.(B,N);
    joint(N[0],N[1],mix(o.tilt||0,o.dip??.9,h),o.skull||1,()=>o.face(p));
  }
  const sunset=coat('#f7b03c'),crystal=coat('#8fd8f4','#ffffff','#24407c'),bone=coat('#e2c08a'),night=coat('#3a2c40'),snow=coat('#f2e6d2'),black=coat('#352a3c','#a9a0c4'),blush=coat('#e58a7c');
  const ears=(x,y,w,h,r,inner,lean=0,flick=0)=>{
    sheet([[x-w,y],[x-w*.5+lean+flick,y-h],[x+w*.35+lean+flick,y-h*.9],[x+w,y+.6]],r,3,1);
    if(inner)sheet([[x-w*.35,y],[x-w*.2+lean+flick,y-h*.66],[x+w*.5,y]],inner,3);
  };
  const flick=p=>p.beat%8===3?-1:0;

  const land={
    stag(p){
      const c=coat('#b4623a'),m=coat('#8c4731'),b=coat('#e9c391'),horn=(far)=>{
        const r=bone,n=far?-1.5:.1,k=far?3.4:0,q=far?1.1:1;
        limb([[-1+k,-3.4],[-4.6+k,-7.6],[-8*q+k,-12.4],[-7.6+k,-18],[-3.4+k,-22.6]],[1.5,1.4,1.25,1,.55],r,{b:n,rim:!far});
        for(const [x,y,X,Y,U,V] of [[-2.6,-5.6,1.6,-7.6,4.6,-11.6],[-6.6,-10.6,-2.6,-12.8,-.4,-16.6],[-7.8,-15,-4,-16.6,-2.4,-19.4],[-7.6,-17.4,-10,-20,-10.4,-23]])limb([[x+k,y],[X+k,Y],[U+k,V]],[1,.85,.55],r,{b:n+.2,rim:!far});
      };
      quad(p,{len:21,hip:24,sho:25,rh:7,rb:6.4,rc:7.6,sag:1.2,coat:c,fur:.7,thigh:[5.2,2.8,1.35],arm:[3.8,1.9,1.25],hock:9.5,stride:13,lift:4,hoof:'#3a2430',
        m:(u,v)=>v>.55?b:u<.06&&v<.5?b:v<-.66?m:0,neck:[8.5,-14],graze:[13,8],rn:[6.4,4.6,3.5],arch:-1.5,mane:m,mn:(u,v)=>v>.5&&u<.7?0:u>.75?c:0,tilt:.12,dip:1.05,
        behind:h=>{limb([[h[0]-5.5,h[1]-3],[h[0]-8.5,h[1]+1.5+(p.beat%4?0:-1.5)]],[2.2,1.2],b)},
        collar:(B,N)=>{for(let i=0;i<5;i++)limb([[mix(B[0],N[0],i/5)+3,mix(B[1],N[1],i/5)+3],[mix(B[0],N[0],i/5)+3.4,mix(B[1],N[1],i/5)+7-i*.4]],[1.7,.7],m,{b:-.3})},
        face:q=>{horn(true);ears(-3.2,-2.6,1.9,5.4,c,0,-3.4);ball(0,0,4.6,3.9,c,{});limb([[2,.5],[8.4,2.3]],[3,1.9],c,{m:(u,v)=>v>.35?b:u>.82?night:0});spot(9.4,1.2,'#21142a',1,2);
          horn(false);ears(-2.4,-1.8,1.9,6,c,blush,-4.6,flick(q));ball(1.4,-.8,1.7,1.4,b,{b:.2});eye(1.2,-.6,q.blink)}});
    },
    fawn(p){
      const c=coat('#c77a45'),b=coat('#f2d6a6');
      quad(p,{len:12,hip:16,sho:16,rh:4.7,rb:4.2,rc:4.8,sag:.4,coat:c,fur:.4,thigh:[3.5,2,1.1],arm:[2.6,1.4,1.05],hock:6.4,stride:9,lift:3.4,hoof:'#3a2430',
        m:(u,v,x,y)=>v>.5?b:v<.25&&hash(x>>1,(y>>1)*3+(x>>2),4)>.8?b:0,neck:[4.6,-8.4],graze:[8.4,6],rn:[3.6,2.7,2.3],tilt:.1,dip:1,
        behind:h=>limb([[h[0]-3.6,h[1]-2],[h[0]-6,h[1]-3+(p.beat%4?1.5:-1)]],[1.9,1.1],b),
        face:q=>{ears(-2.4,-2,1.8,6,c,0,-3.2);ball(0,0,4,3.6,c);limb([[2,.7],[6,1.9]],[2.4,1.5],c,{m:(u,v)=>v>.2?b:0});spot(6.6,1,'#21142a',1,1);ears(-1.7,-1.4,2,6.6,c,blush,-4.4,flick(q));eye(1.2,-.2,q.blink,'#1b1024',0)}});
    },
    ram(p){
      const w=coat('#e6d8bd'),d=coat('#6a5150'),h=coat('#c89b54');
      quad(p,{len:15,hip:15,sho:15,rh:7.6,rb:8,rc:7.8,sag:.2,coat:d,fur:.3,thigh:[4,2.2,1.5],arm:[3.2,1.9,1.4],hock:5.6,stride:9,lift:2.6,hoof:'#2a1b2c',stance:[-1,2,1,-1.5],
        neck:[7.4,-5.4],graze:[10.5,5.5],rn:[6.5,5.4,3.6],mane:w,tilt:.2,dip:.95,
        over:(a,b)=>{ // curls of wool in rows, the lower ones first
          for(let j=3;j>=0;j--)for(let i=0;i<8;i++){const u=(i+(j&1)*.5)/7.4,x=mix(a[0]-6,b[0]+6,u),y=mix(a[1],b[1],u)+5.6-j*4+abs(u-.5)*(j>1?5:-3);ball(x,y,3.3,3,w,{b:j*.28-.55,rim:1})}
          limb([[a[0]-7,a[1]-1],[a[0]-9,a[1]+3]],[2.6,1.6],w,{b:-.3});
        },
        collar:(B,N)=>{for(let i=0;i<4;i++)ball(mix(B[0],N[0],i/4),mix(B[1],N[1],i/4)+(i&1?2:-2.4),3.2,3,w,{rim:1})},
        face:q=>{ball(0,-.4,4,3.7,d);limb([[1.5,.4],[6.8,3]],[3,2],d,{b:.2});spot(7.6,2.2,'#21142a');ball(-1,-3.6,3.4,2.2,w,{b:.3});
          // The horn winds once around the ear.
          for(let i=0;i<20;i++){const a=-1.9+i*.31,r=5.4-i*.17;ball(-2.2+cos(a)*r*.95,-.4+sin(a)*r*.95,2.15-i*.062,2.1-i*.06,h,{b:i%3===0?-.8:.25})}
          eye(2,-.6,q.blink)}});
    },
    boar(p){
      const c=coat('#7c5240'),d=coat('#4c3434'),n=coat('#c98472');
      quad(p,{len:17,hip:14.5,sho:16.5,rh:7.2,rb:8,rc:9.4,sag:.4,coat:c,far:d,fur:1.3,thigh:[5,2.6,1.6],arm:[4.2,2.4,1.5],hock:5.2,stride:9,lift:2.6,hoof:'#2a1b2c',sock:d,cuff:.6,
        m:(u,v)=>v>.6?-.6:v<-.6?d:0,neck:[8.4,-.5],graze:[9.5,6.5],rn:[8.4,7.2,5.4],tilt:.22,dip:.6,
        behind:h=>{const s=sin(p.beat*PI/4)*2;limb([[h[0]-6,h[1]-2],[h[0]-9,h[1]+1],[h[0]-9.5+s,h[1]+6]],[1,.8,.7],d);ball(h[0]-9.5+s,h[1]+7,1.3,2,d)},
        over:(a,b)=>{for(let i=0;i<15;i++){const u=i/14,x=mix(a[0]-2,b[0]+7,u),y=mix(a[1]-6.4,b[1]-9,u);limb([[x,y+2.5],[x-1.6,y-1.6-hash(i,2)*2]],[1.3,.55],d,{b:i&1?.5:-.2})}},
        face:q=>{ears(-4,-3.6,2.2,4.4,d,0,-1.2);ball(-1,-.2,6.2,5.4,c,{fur:1});limb([[2.5,1],[10.4,3.2]],[4.1,2.7],c,{fur:.6,m:u=>u>.5?.3:0});ball(11.6,3.4,1.7,2.7,n,{rim:1});spot(12,2.4,'#53262c',1,1);spot(12,4.4,'#53262c',1,1);
          limb([[7,4.6],[8.6,2.4],[8.2,.4]],[1,.8,.55],coat('#f6ead0'));ears(-2.6,-3.4,2.4,5,c,d,-1.8,flick(q));eye(2.8,-1.2,q.blink);wire(3,5,8,5.6,d,1)}});
    },
    fox(p){
      const c=coat('#e06a2c'),w=coat('#fbe7cb'),s=black;
      quad(p,{len:14,hip:12.5,sho:12.5,rh:4.6,rb:3.9,rc:4.9,sag:-.2,coat:c,fur:.6,thigh:[3.7,2,1.3],arm:[2.7,1.6,1.25],hock:5,stride:10,lift:3,sock:s,cuff:.58,
        m:(u,v)=>v>.52?w:0,neck:[5.6,-5.4],graze:[8.4,4],rn:[4.4,3.7,3],mn:(u,v)=>v>.35?w:0,tilt:.1,dip:.75,
        behind:h=>{const q=p.go?sin(tau*p.phase)*1.2:sin(p.beat*PI/4)*2.4;limb([[h[0]-3,h[1]-1],[h[0]-8,h[1]+1+q*.4],[h[0]-14,h[1]+2.4+q],[h[0]-19.5,h[1]-.6+q*1.6]],[1.7,3.4,4,1.2],c,{fur:1,m:u=>u>.8?w:0})},
        face:q=>{ears(-2.6,-2.4,1.9,5.4,c,s,-.6);ball(0,0,4.4,3.8,c,{m:(u,v)=>v>.36?w:0});limb([[1.6,.8],[8.2,2.3]],[2.5,1.1],c,{m:(u,v)=>v>.05?w:0});spot(8.6,1.4,'#1c1126',1,2);
          limb([[-2.4,1.6],[-4,3.4]],[2,.8],w);ears(-.8,-2.4,2,6.2,c,s,-.8,flick(q));eye(1.8,-.2,q.blink,'#2a1420',0)}});
    },
    wolf(p){
      const c=coat('#7485a0','#f2f0ff'),d=coat('#475470','#d8dcff'),w=coat('#cfd5dc');
      quad(p,{len:18.5,hip:17.5,sho:18.5,rh:5.8,rb:5.2,rc:7,sag:-.2,coat:c,fur:1,thigh:[4.8,2.6,1.55],arm:[3.6,2.1,1.5],hock:6.8,stride:13,lift:3.6,
        m:(u,v)=>v>.55?w:v<-.3?d:0,neck:[8,-6.6],graze:[11.5,5],rn:[7,6,4.4],mn:(u,v)=>v>.4?w:v<-.4?d:0,tilt:.14,dip:.75,
        behind:h=>{const q=p.go?sin(tau*p.phase)*1.4:sin(p.beat*PI/4)*1.8;limb([[h[0]-4,h[1]-1],[h[0]-9,h[1]+3],[h[0]-12+q*.5,h[1]+9],[h[0]-13+q,h[1]+14]],[1.9,3.2,3.3,.9],c,{fur:1.2,m:(u,v)=>u>.82?d:v>0?d:0})},
        collar:(B,N)=>{for(let i=0;i<6;i++)limb([[mix(B[0],N[0],i/6)+1,mix(B[1],N[1],i/6)+2],[mix(B[0],N[0],i/6)-1,mix(B[1],N[1],i/6)+8-i*.6]],[2.2,.7],i&1?w:c,{b:-.2})},
        face:q=>{ears(-3,-3,2,5.2,d,0,-.4);ball(0,0,5.2,4.5,c,{fur:.8,m:(u,v)=>v>.4?w:v<-.45?d:0});limb([[2,1],[9.6,2.8]],[3.2,1.7],c,{m:(u,v)=>v>.15?w:0});spot(10,1.6,'#1c1126',2,2);wire(5,4,9,4,d,1);
          limb([[-3,1],[-5.4,4.6]],[2.6,.8],w,{fur:1});ears(-1,-3,2.2,6,c,blush,-.6,flick(q));if(q.blink)eye(2,-.4,1);else{spot(2,-1,'#1b1024',3,2);spot(3,-1,'#ffd75c',1,2)}}});
    },
    bear(p){
      const c=coat('#8a4e34'),l=coat('#d09a68'),d=coat('#5a3029');
      quad(p,{len:21,hip:17,sho:18.5,rh:10.4,rb:10.6,rc:10.8,sag:.8,coat:c,far:d,fur:1.2,plump:1,claw:'#f1dfc0',thigh:[7,5,3.7],arm:[6,4.6,3.7],stride:11,lift:2.8,stance:[-2,3,2,-3],
        m:(u,v)=>v>.6?-.5:0,neck:[11,-4.4],graze:[13.5,5.6],rn:[10,8.6,6.6],tilt:.1,dip:.7,
        behind:h=>ball(h[0]-10,h[1]-2,2.4,2.2,c),
        over:(a,b)=>ball(b[0]-2,b[1]-4.6,8.4,7.4,c,{fur:1.2,b:.15}),
        face:q=>{ball(-5,-5.4,2.7,2.7,d,{});ball(0,0,7.4,6.6,c,{fur:1});ball(6.4,2.2,4.6,3.5,l,{rim:1});ball(9.8,.7,1.9,1.5,coat('#2c1a28','#c9b8d8'));wire(7,4.4,10,4,d,1);
          ball(-2.6,-6,2.9,2.9,c,{rim:1});ball(-2.4,-5.6,1.4,1.4,blush,{b:-.6});eye(3,-1.6,q.blink)}});
    },
    badger(p){
      const c=coat('#8d8895','#f6f2ff'),d=black,w=snow;
      quad(p,{len:14,hip:8.4,sho:8.2,rh:6.6,rb:7,rc:5.8,sag:.2,coat:c,fur:1.5,far:d,plump:1,claw:'#f1dfc0',thigh:[4,3,2.2],arm:[3.6,2.8,2.2],stride:7,lift:1.8,sock:d,cuff:.1,stance:[-1,2,1,-2],
        m:(u,v)=>v>.35?d:0,neck:[7.4,-1.4],graze:[8.6,3],rn:[5.4,4.6,3.8],mn:(u,v)=>v>.3?d:0,tilt:.18,dip:.55,
        behind:h=>limb([[h[0]-6,h[1]],[h[0]-10,h[1]+1.6+(p.beat%4?0:1)]],[2.4,1.3],c,{fur:1.5}),
        face:q=>{ball(-2.6,-3.2,1.5,1.5,d);limb([[-1,0],[4,.6],[8.4,1.8]],[4.2,3.3,1.7],w,{m:(u,v)=>v>-.35&&v<.36&&u<.84?d:0});spot(8.8,1,'#1c1126',2,2);ball(-2.4,-2.8,1.7,1.6,d,{rim:1});spot(-3,-4,'#f2e6d2',2,1);if(q.blink)spot(2,0,'#8d8895',2,1);else{spot(2,0,'#0f0a18',2,2);spot(side>0?2:3,0,'#ffffff')}}});
    },
    raccoon(p){
      const c=coat('#8b7f8e','#f4eeff'),d=black,w=snow;
      quad(p,{len:12,hip:9.4,sho:8.6,rh:6.2,rb:5.8,rc:4.8,sag:-1.2,coat:c,fur:1.3,far:d,thigh:[4,2.3,1.5],arm:[3,1.9,1.4],hock:3.6,stride:7,lift:2.2,sock:d,cuff:.6,
        m:(u,v)=>v>.6?w:v<-.55?-.7:0,neck:[6.4,-3.4],graze:[7.6,2.6],rn:[4.6,4.1,3.6],tilt:.12,dip:.6,
        behind:h=>{const q=sin(p.beat*PI/4)*1.8;limb([[h[0]-4.6,h[1]],[h[0]-9,h[1]+.6],[h[0]-14,h[1]-.6+q],[h[0]-19,h[1]-3+q*1.4]],[2.4,3.3,3.4,1.5],c,{fur:.7,m:u=>u>.9||floor(u*7)%2===1?d:0})},
        face:q=>{ears(-3,-2.8,1.9,3.8,d,0,-.4);ball(0,0,5,4.3,c,{fur:.9,m:(u,v)=>v<-.38&&u>-.2&&v>-.62?w:0});limb([[2,1.2],[7,2.2]],[2.7,1.4],w);limb([[-1.4,1.6],[2.2,.1],[4.4,.4]],[1.7,2,1.1],d);spot(7,1.2,'#1c1126',2,2);limb([[-3.6,1.8],[-4.8,3.6]],[1.8,.8],w);
          ears(-1.4,-3,2,4.2,c,w,-.5,flick(q));if(q.blink)spot(2,0,'#8b7f8e',2,1);else{spot(2,-1,'#ffffff');spot(3,-1,'#0f0a18');spot(2,0,'#0f0a18',2,1)}}});
    },
    panda(p){
      const c=coat('#b9472a'),d=coat('#40242a'),w=snow,r=coat('#e58a42');
      quad(p,{len:13,hip:9.8,sho:9.6,rh:5.8,rb:5.4,rc:5.4,sag:-.6,coat:c,fur:1.1,far:d,plump:1,thigh:[4.2,3,2.2],arm:[3.6,2.8,2.2],stride:7,lift:2.2,sock:d,cuff:.18,stance:[-1,2,1,-2],
        m:(u,v)=>v>.42?d:0,neck:[6.6,-4.2],graze:[8,2.4],rn:[5,4.6,4],tilt:.08,dip:.55,
        behind:h=>{const q=sin(p.beat*PI/4)*2;limb([[h[0]-4,h[1]-1],[h[0]-9,h[1]+.6],[h[0]-15,h[1]-1+q],[h[0]-21,h[1]-4+q*1.5]],[2.6,3.9,4.1,2],c,{fur:.9,m:u=>u>.93?d:floor(u*8)%2===1?r:0})},
        face:q=>{sheet([[-5,-2],[-4.6,-7],[-1,-4]],w,3);ball(0,0,5.4,4.7,c,{fur:.7});ball(-3,2,2.4,2.3,w);limb([[2.2,1.6],[6,2.2]],[2.7,1.8],w);ball(2.4,-3,1.5,1,w);limb([[2.6,.6],[1.4,3.6]],[1.1,.9],d,{b:.6});spot(6.4,1,'#1c1126',2,2);wire(5,3.6,7,3.4,d,1);
          sheet([[-3.6,-2.6],[-2.4+flick(q),-8],[1,-3.8]],w,4,1);sheet([[-2.4,-3.2],[-1.8+flick(q),-6],[0,-3.8]],d,2);eye(2.2,-.4,q.blink)}});
    },
    otter(p){
      const c=coat('#7d4a35'),b=coat('#d9ad7e');
      quad(p,{len:16,hip:7.6,sho:7.8,rh:4.9,rb:4.3,rc:4.4,sag:p.go&&p.fast?-2:-.9,coat:c,fur:.6,plump:1,thigh:[3.4,2.5,1.9],arm:[2.8,2.2,1.8],stride:6.5,lift:1.8,stance:[-1,2,1,-2],
        m:(u,v)=>v>.42?b:0,neck:[7,-4],graze:[8.4,2.6],rn:[4.1,3.6,3.3],mn:(u,v)=>v>.2?b:0,tilt:.06,dip:.5,
        behind:h=>{const q=sin(p.beat*PI/4)*1.4;limb([[h[0]-2,h[1]+.4],[h[0]-9,h[1]+2.6],[h[0]-16,h[1]+4.6+q*.4],[h[0]-22,h[1]+4+q]],[4,3,1.9,.8],c,{fur:.5})},
        face:q=>{ball(-2.6,-2.6,1.3,1.2,c);ball(0,0,4.9,4.1,c);ball(4,1.5,3,2.4,b,{b:.3});spot(6,0,'#1c1126',2,1);ball(-2.6,-2.6,1.3,1.3,c,{rim:1});eye(1,-1,q.blink)}});
    },
    // Two that leap: the hind legs push, stretch out behind and land in front of the hands.
    hare(p){
      const c=coat('#a8825f'),w=snow,d=coat('#6a4a42'),f=p.go?p.phase:0,air=p.go?sin(PI*clamp((f-.12)/.7,0,1)):0,push=p.go?soft(f/.12)*(1-soft((f-.12)/.3)):0,land=p.go?soft((f-.62)/.2):0,y=-air*8,q=p.go?(f<.45?-.3:.28)*air:0,sit=p.go?0:1-p.head;
      const H=[-5,-6.6+y+q*-6],F=[5,-6-sit*2.4+y+q*7];
      limb([[H[0]-4,H[1]-.6],[H[0]-6,H[1]-1.4]],[1.7,1.9],w);
      const hind=b=>{const X=H[0]+1-air*9*(1-land)+land*6+b,Y=-.9+y*(.55-land*.3);limb([[H[0]+.6+b*.5,H[1]+1.2],[H[0]+3+b-air*3,H[1]+4],[X-2,Y-1.6]],[4,2.6,1.2],c,{b:b?-1.1:0,rim:!b});limb([[X-2.4,Y],[X+3.4,Y]],[1.3,1.1],c,{b:b?-1:.2})};
      const fore=b=>limb([[F[0]+b*.6,F[1]+1],[F[0]+1+b+air*3.6*(1-land),F[1]*.45],[F[0]+2+b+air*5*(1-land)-land*3,-1+y*.75]],[2,1.3,1],c,{b:b?-1.1:0,rim:!b});
      hind(1.6);fore(1.6);limb([H,[0,mix(H[1],F[1],.5)-.8-push],F],[5.2,4.7,3.9],c,{fur:1,m:(u,v)=>v>.55?w:v<-.5?-.4:0});hind(0);fore(0);
      const N=[F[0]+3.4+p.head*2.4,F[1]-4.6+p.head*6];limb([F,N],[3.6,2.9],c,{fur:.8});
      joint(N[0],N[1],p.head*.5-q*.5,1,()=>{const l=air*.9+p.head*.3,e=(b,k)=>limb([[-1.6+b,-2.2],[-3.2+b-l*4+k,-7+l*2.4],[-3.4+b-l*8+k*1.6,-12.4+l*6]],[1.3,1.9,.8],c,{b:b?-.9:0,rim:!b,m:(u,v)=>u>.86?d:v>-.2&&v<.5&&u>.2?blush:0});
        e(-1.4,0);ball(0,0,3.7,3.2,c,{fur:.5});ball(2.8,1.1,2,1.7,w,{b:.2});spot(4,-.2,'#a34d52',1,1);e(0,flick(p));eye(.6,-.6,p.blink)});
    },
    squirrel(p){
      const c=coat('#b8502c'),w=snow,f=p.go?p.phase:0,air=p.go?sin(PI*clamp((f-.12)/.7,0,1)):0,y=-air*6,sit=p.go?0:1-p.head,H=[-3,-5+y],F=[3.4,-4.6-sit*4+y],q=sin(p.beat*PI/4)*.8;
      // The tail is as big as the rest and follows a moment later.
      limb([[H[0]-2,H[1]+2],[H[0]-6-air*3,H[1]+.6+air*2],[H[0]-8-air*5,H[1]-6+air*6+q*.4],[H[0]-6-air*8+q,H[1]-12+air*11],[H[0]-9-air*8+q*1.6,H[1]-14.6+air*13]],[1.6,3.4,4,3.4,1.4],c,{fur:1.6,m:(u,v)=>abs(v)>.62?.8:abs(v)<.2?-.8:0});
      const leg=(b,k)=>{limb([[H[0]+b,H[1]+1],[H[0]+2+b-air*3,-1.6+y*.8],[H[0]+4.4+b-air*6,-.8+y*.7]],[3,1.6,1],c,{b:k,rim:!k});limb([[F[0]+b*.6,F[1]+.6],[F[0]+1.6+b+air*3-sit,F[1]+2.8+(1-sit)*.6],[F[0]+2.6+b+air*4,sit>.5?F[1]+1.2:-.9+y*.8]],[1.6,1.1,.8],c,{b:k})};
      leg(1.4,-1.1);limb([H,F],[4,3.1],c,{fur:.9,m:(u,v)=>v>.3?w:0});leg(0,0);
      if(sit>.5){const n=coat('#8a5a2c');ball(F[0]+4,F[1]+.4,1.7,1.5,n);ball(F[0]+4,F[1]-.9,1.8,.9,coat('#5a3a2c'))}
      joint(F[0]+2.6+p.head*1.4,F[1]-3+p.head*3.4,p.head*.5,1,()=>{limb([[-1.4,-2],[-2.2,-5.2+(flick(p)?1:0)]],[1.1,.6],c,{b:-.8});ball(0,0,3.2,2.8,c,{fur:.4});ball(2.3,.9,1.8,1.4,w);spot(3.6,0,'#1c1126');limb([[-.6,-2],[-1.2+flick(p),-5.8]],[1.2,.6],c,{rim:1});eye(.6,-.5,p.blink)});
    },
    hedgehog(p){
      const f=coat('#caa07a'),s=coat('#6b4a4a','#ffe6c4'),step=i=>stepping(p.phase+i,4,1.2,.6),B=p.breath*.4;
      for(const [x,i,b] of [[-4.5,.5,-1],[4.5,0,-1],[-5.5,0,0],[3.5,.5,0]]){const [u,v]=step(i);limb([[x,-4],[x+u*p.go+.4,-1+v*p.go]],[1.6,1.2],f,{b:b-.4});spot(x+u*p.go+1,-1+v*p.go,'#5a3436',2,1)}
      const h=p.head;joint(8.4+h*.6,-4.4+h*1.6,.1+h*.3,1,()=>{limb([[-3,-.4],[0,0],[4.4,1.2]],[3.6,3,1.1],f);ball(5,1,1,.9,coat('#2c1a28','#c9b8d8'));ball(-2,-2.4,1.5,1.5,f,{rim:1,b:-.3});eye(.6,-.4,p.blink,'#1b1024',0)});
      // Spines grow in rows, each with a pale tip, and rise a little when it listens.
      ball(-1,-6.6-B*.5,9.4,6.6+B,s,{m:(u,v)=>v>.72?false:0,b:-.4});
      for(let j=0;j<4;j++)for(let i=0;i<9;i++){const a=PI*(1.02-(i+(j&1)*.5)/9*.98),k=.5+j*.17,x=-1+cos(a)*9*k,y=-6-sin(a)*6.6*k,n=2.6+B*2,z=a+.5;wire(x,y,x+cos(z)*n,y-sin(z)*n,s,2);spot(x+cos(z)*n,y-sin(z)*n,j>1?'#f0d2a8':'#b98d74')}
    },
    mole(p){
      const c=coat('#5a4a62','#d9cdf2'),k=coat('#e79a90'),dig=p.go?p.phase:p.beat/8,s=sin(dig*tau);
      limb([[-8,-3.4],[-11.6,-4.4]],[1,.6],k);
      const paw=(x,b,u)=>{limb([[x,-3.4],[x+3+u,-1.6]],[1.8,1.8],c,{b});for(let i=0;i<4;i++)wire(x+3+u,-2.4+i*.6,x+6+u,-2.8+i,k,i&1?4:3)};
      paw(3.6,-1,s*1.6);limb([[-6,-4.8],[0,-5.6-p.breath*.4],[6,-4.4]],[4.6,5.6,3.8],c,{fur:.5});
      joint(8,-4+p.head*1.2,.12+p.head*.2,1,()=>{limb([[-1,0],[4,.8]],[3,1.4],c);ball(5,.8,1.6,1.4,k,{b:.5});for(const y of [-1,2.4])spot(6,y,'#ffc6b8');wire(3,2,5.4,3.6,'#a99ab8');spot(1.2,-1,'#120b1c')});
      paw(2.4,0,-s*1.6);
      if(!p.go||p.fast)for(let i=0;i<4;i++)spot(8+i*2-(dig*4%2),-1-((i+p.beat)%3===0?1:0),i&1?'#6a4632':'#8a5f42',2,1);
    },
    // Skin, shell and slime
    snail(p){
      const c=coat('#d9a08a'),s=coat('#b0568a'),s2=coat('#f0a86a'),w=sin((p.go?p.phase:p.beat/8)*tau),L=9+w*.8;
      limb([[-L-3,-1],[-3,-1.8],[5,-2.2],[8+w*.5,-3.4]],[.8,1.8,2.2,2],c,{m:(u,v)=>v>.4?.6:0});for(let i=0;i<5;i++)spot(-9+i*4+w,-1,'#a86a66');
      ball(-2,-8,7,6.8,s);
      for(let i=0;i<46;i++){const a=.5+i*.24,r=6.2-i*.128;ball(-2+cos(a)*r,-8+sin(a)*r,.8,.8,i%9<5?s2:s,{b:i%9<5?.2:-1.4})}ball(-4,-11.4,1.5,.9,coat('#ffe9d8'),{turn:-.6});
      joint(9+w*.5,-4.4+p.head*1.4,p.head*.3,1,()=>{ball(0,0,2.3,2.1,c);for(const [x,n] of [[-1,-.6],[1,0]]){limb([[x,-1.4],[x+1.4+w*.4,-6-n]],[.75,.6],c,{b:n});ball(x+1.6+w*.4,-6.6-n,1.1,1.1,c);if(!p.blink)spot(x+1.8+w*.4,-7-n,'#1b1024')}spot(1.4,.8,'#8a4a4e')});
    },
    frog(p){
      const c=coat('#4f9e4a','#f4ffb0'),b=coat('#e6e9a0'),d=coat('#2f6d4a'),f=p.go?p.phase:0,air=p.go?sin(PI*clamp((f-.1)/.75,0,1)):0,y=-air*9,q=air*(f<.5?-.35:.3),puff=p.go?0:p.beat%4<2?.6:0;
      const hind=(x,k)=>{if(air>.25)limb([[-4+x,-4+y],[-9+x-air*3,-1+y*.8],[-14+x-air*2,1+y*.7]],[2.6,1.4,.9],c,{b:k});else{limb([[-5+x,-3],[1+x,-4.4]],[3,2],c,{b:k,rim:!k});limb([[0+x,-3.6],[-5+x,-1]],[1.4,1],c,{b:k-.3});limb([[-5+x,-.8],[1+x,-.7]],[.9,.8],c,{b:k+.3})}};
      const arm=(x,k)=>limb([[4+x,-4+y],[6+x+air*3,-2+y*.9],[5.6+x+air*4,-.8+y*.95]],[1.5,1,.9],c,{b:k});
      hind(1.5,-1);arm(1.4,-1);
      joint(0,-5+y,q-.18,1,()=>{limb([[-5,1],[0,-.6],[4.6,-1.6]],[3.4,4.6,3.8],c,{m:(u,v)=>v>.3?b:abs(v+.3)<.12&&u<.75?d:hash(floor(u*7),floor(v*3),2)>.82?d:0});
        if(puff)ball(6,1.2,2.6,2.2,b,{b:.5});wire(5,-.2,9,-1,d,1);ball(4.4,-5.4,2.4,2.4,c,{rim:1});ball(5,-5.4,1.5,1.6,coat('#f3cf52'));if(p.blink)wire(4,-5,7,-5,d,1);else spot(5,-6,'#160e1e',2,2)});
      hind(0,0);arm(0,0);
    },
    slime(p){
      const c=coat('#3fc4a6','#f2fff0','#123048'),d=coat('#23858c','#c9fff2','#101e3c'),f=p.go?p.phase:0,air=p.go?sin(PI*clamp((f-.2)/.6,0,1)):0,sq=p.go?(f<.2?sin(f/.2*PI):f>.8?sin((f-.8)/.2*PI):-air*.5):sin(p.beat/8*tau)*.25,y=-air*9,h=8.6*(1-sq*.28),w=9.6*(1+sq*.2);
      ball(0,-h*.9+y,w,h,c,{m:(u,v)=>v>.86&&!air?false:u*u+v*v>.8?d:v>.35?-.5:.35});
      if(!air)limb([[-w*.86,-1.3],[w*.86,-1.3]],[1.4,1.4],c,{b:-.4});
      ball(-w*.42,-h*1.36+y,w*.22,h*.16,coat('#ffffff'),{turn:-.5});ball(w*.4,-h*.44+y,1.5,1.5,d,{b:.6});ball(-w*.5,-h*.5+y,1,1,d,{b:.8});ball(w*.05,-h*.36+y,.9,.9,d,{b:.8});
      // Something shiny was swallowed long ago.
      ball(-1.4,-h*.62+y,2,2,sunset,{b:.1});
      for(const x of [1.6,6])if(p.blink)spot(x,-h*.94+y,'#123048',2,1);else{spot(x,-h*1.06+y,'#0f2338',2,3);spot(x,-h*1.06+y,'#ffffff')}wire(3.6,-h*.72+y,5,-h*.72+y,'#0f2338');
      if(air>.3)for(const x of [-4,3])ball(x,-1+y*.3,1.2,1,c);
    },
    mushroom(p){
      const r=coat('#c8453e'),w=snow,g2=coat('#d9b48f'),f=p.go?p.phase:0,s=sin(f*tau)*p.go,lean=s*.08,B=p.breath*.5;
      for(const [x,q,b] of [[2.6,.5,-1],[-2.6,0,0]]){const [u,v]=stepping(f+q,4,2,.55);limb([[x,-5],[x+u*p.go,-1.4+v*p.go]],[2.2,2],g2,{b});ball(x+u*p.go+.8,-1.1+v*p.go,2.5,1.4,coat('#8a5a3c'),{b})}
      joint(0,-4,lean,1,()=>{limb([[0,0],[0,-8]],[5.4,4.6],w,{m:(u,v)=>v>.5?-.5:0});limb([[-5,-4],[-7,-1.5+s*2]],[1.3,1.1],w,{b:-.3});
        // Gills under the cap, then the cap with warts that catch the light.
        ball(0,-9+B,10.4,3.6,g2,{m:(u,v)=>v<0?false:floor(u*11)&1?-1.2:-.4});ball(0,-11-B,11.6,8.6+B,r,{m:(u,v)=>v>.28?false:0});
        for(const [x,y,n] of [[-6,-14,1.7],[0,-17,2],[6,-14.6,1.5],[-2.4,-12.8,1.1],[3,-11.8,1.3],[9,-11.4,1],[-9.6,-11.2,1]])ball(x,y,n,n*.8,w,{b:.4,rim:1});
        for(const x of [.4,4])if(p.blink)spot(x,-4,'#6a4a42',2,1);else{spot(x,-5,'#1b1024',2,3);spot(x,-5,'#ffffff')}ball(-.6,-2.2,1,.7,blush);ball(6,-2.2,.8,.7,blush);wire(2.4,-2,3.8,-2,'#8a4a4e');limb([[5,-4],[7,-1.5-s*2]],[1.3,1.1],w)});
    },
    golem(p){
      const c=coat('#8d86a8','#f2f4ff'),d=coat('#665d86','#dcd8ff'),m=coat('#5f9a4e','#e6ffa8'),e='#7df3ff',f=p.go?p.phase:0,B=p.breath*.6,s=sin(f*tau)*p.go;
      const rock=(x,y,a,b,r,o={})=>ball(x,y,a,b,r,{m:(u,v)=>abs(u)**2.6+abs(v)**2.6>.96?-.4:hash(floor(u*4),floor(v*4),floor(a))>.8?-.9:0,...o});
      for(const [x,q,b] of [[4.6,.5,-1],[-4.6,0,0]]){const [u,v]=stepping(f+q,7,2.4,.6);rock(x+u*p.go*.4,-6+v*p.go*.5,4.2,4.6,d,{b});rock(x+u*p.go+.6,-2.4+v*p.go,5,2.6,c,{b,rim:1})}
      const arm=(x,k,b)=>{rock(x,-21-B,4.6,4.4,d,{b});rock(x+k*1.4,-15+B*.5,3.4,4,c,{b,rim:1});rock(x+k*2,-9,4.6,4.2,d,{b,rim:1})};
      arm(11,s*2.4,-1.1);rock(0,-11,7.6,4.6,d);rock(0,-18.6-B,10.6,8.6,c,{rim:1});for(let i=0;i<6;i++)ball(-8+i*2.6,-26.4-B+abs(i-2)*.7,2.4,1.5,m,{rim:1,fur:1});
      // The rune on its chest breathes with it.
      for(const [x,y,w,h] of [[1,-22,2,7],[-1,-20,6,1],[-1,-17,2,1],[3,-17,2,1]])spot(x,y-B,p.breath?'#d8ffff':e,w,h);
      joint(2,-29-B+p.head*3,p.head*.12,1,()=>{rock(0,0,6,5,c,{rim:1});limb([[-4.6,-2.4],[5.6,-2]],[1.4,1.4],d,{b:-.4});for(const x of [0,4])p.blink?spot(x,0,'#4a4266',2,1):spot(x,-1,e,2,2);sheet([[-4.6,-3],[-6,-9],[-1.8,-4]],crystal,(x,y)=>x%2?4:3,1);sheet([[-1.4,-4],[-.4,-7.6],[1.6,-4]],crystal,4,1)});
      arm(-11,-s*2.4,.1);limb([[-13,-22],[-9.6,-24]],[1.5,1.6],m,{fur:1,rim:1});
    },
    snowsprite(p){
      const c=coat('#a8dcf6','#ffffff','#243a78'),d=coat('#6aa6e0','#eaffff','#1e2c66'),q=sin(p.beat*PI/4),y=-4-q*1.4;
      // A spirit of frost has no feet, only a cold veil that thins out.
      limb([[0,y-8],[-1.6-q,y-2],[-4-q*2,y+2.4]],[6,3.6,.8],d,{m:u=>u>.72&&(floor(u*30)&1)?false:0});limb([[1,y-8],[2.4,y-1.4],[1+q*1.6,y+3]],[5,2.4,.7],c,{m:u=>u>.72&&(floor(u*30)&1)?false:0});
      ball(0,y-10,6.6,6.6,c);for(let i=0;i<5;i++){const a=-PI*.86+i*PI*.18;sheet([[cos(a-.26)*5.4,y-10+sin(a-.26)*5.4],[cos(a)*(10.6+(i&1?0:2)),y-10+sin(a)*(10.6+(i&1?0:2))],[cos(a+.26)*5.4,y-10+sin(a+.26)*5.4]],crystal,i<2?5:4,1)}
      ball(-2.6,y-12.6,1.8,1.3,coat('#ffffff'),{turn:-.5});for(const x of [.6,4])if(p.blink)spot(x,y-9,'#2b4a90',2,1);else{spot(x,y-10,'#1d2c60',2,3);spot(x,y-10,'#ffffff')}ball(-.6,y-6.8,1.1,.7,coat('#f3a8c8'));ball(5.4,y-6.8,.9,.7,coat('#f3a8c8'));
      for(const k of [-1,1])limb([[k*5.6,y-8],[k*8.4,y-6+q*k*1.4]],[1.4,.9],c,{b:k>0?-.4:0});
      for(let i=0;i<5;i++){const a=i*1.26+p.beat*PI/4*.5;spot(cos(a)*12,y-9+sin(a)*7,'#ffffff')}
    },
    gecko(p){
      const c=coat('#3fae8c','#f2ffb8'),s=coat('#f29a4a'),b=coat('#e8f0b0'),f=p.phase,w=sin(f*tau)*p.go,q=p.go?w:sin(p.beat*PI/4)*.6;
      const leg=(x,k,i)=>{const [u,v]=stepping(f+i,7,1.6,.6),X=x+u*p.go+(k?2.6:0),Y=-.8+v*p.go-(k?1.8:0);limb([[x,-3.4-(k?1:0)],[x+(k?1.6:-.4)+u*p.go*.4,-3-(k?1.6:0)],[X,Y]],[1.7,1.1,.9],c,{b:k?-1:0});for(const n of [-1,1])spot(X+n,Y+(k?0:.4),k?'#1f6a68':'#86d89a')};
      leg(-5,1,.5);leg(5,1,0);
      limb([[-6,-4],[-11,-3+q],[-16,-2.4-q*1.6],[-21.5,-3.6-q*2.4]],[2.7,2.1,1.3,.6],c,{m:u=>floor(u*8)&1?s:0});limb([[-6,-4],[0,-4.4-q*.3],[6,-4.4]],[2.9,3.5,2.8],c,{m:(u,v)=>v>.5?b:v<.2&&hash(floor(u*8),v<-.3?1:2,5)>.55?s:0});
      joint(9,-5.4+p.head*1.4,p.head*.3-.06,1,()=>{limb([[-1,0],[4.6,.8]],[3.5,2.1],c,{m:(u,v)=>v>.45?b:0});wire(2,1.6,6,1.6,'#1f6a68');ball(1.2,-2.4,2.1,2.1,coat('#ffd45e'),{rim:1});if(p.blink)wire(0,-2,3,-2,'#1f6a68');else spot(1.6,-4,'#160e1e',1,3);if(p.beat===5&&!p.go){wire(6.6,1.4,9.6,.6,'#ef6f86')}});
      leg(-5.6,0,0);leg(4.6,0,.5);
    },
    tortoise(p){
      const c=coat('#8aa04c'),s=coat('#7a5636'),l=coat('#d8a552'),step=i=>stepping(p.phase+i,5,1.2,.68),B=p.breath*.3;
      for(const [x,i,b] of [[-6,.5,-1.1],[8,0,-1.1]]){const [u,v]=step(i);limb([[x,-5],[x+u*p.go,-1.6+v*p.go]],[2.6,2.2],c,{b})}
      limb([[-10,-4],[-14,-2.6+(p.beat&4?.6:0)]],[1.7,.6],c);const h=p.head;limb([[9,-6],[13,-8+h*3.4]],[2.8,2.4],c);
      joint(16,-9.4+h*5.4,h*.35,1,()=>{ball(0,0,3.7,3.1,c,{m:(u,v)=>hash(floor(u*3),floor(v*3),1)>.78?-.8:0});ball(3,.8,1.6,1.4,c,{b:.3});wire(1.4,1.6,4.4,1.6,'#4a5a30');eye(.8,-.6,p.blink)});
      for(const [x,i] of [[-7.6,0],[6.4,.5]]){const [u,v]=step(i);limb([[x,-5],[x+u*p.go,-1.8+v*p.go]],[3.1,2.6],c,{m:(a,b)=>hash(floor(a*4),floor(b*2),6)>.7?-.8:0});for(let n=0;n<3;n++)spot(x+u*p.go-1.4+n*1.5,-1+v*p.go,'#efe2b8')}
      // Shields on the shell: each one lighter in the middle, dark grooves between.
      ball(-1,-7-B,13,10.4,s,{m:(u,v)=>{if(v>.34)return false;if(v>.18)return l;const k=v<-.62?1:0,x=u*(k?2.2:2.7)+(k?.5:0),fx=abs(x-floor(x)-.5),fy=k?(v+.81)*3:(v+.22)*2.4,d=max(fx,abs(fy));return d>.41?-1.7:d<.2?l:0}});
      limb([[-13,-5],[-1,-3.8],[11.4,-5]],[1.4,1.6,1.4],l,{rim:1,m:u=>floor(u*12)&1?-.7:0});
    },
    axolotl(p){
      const c=coat('#ee9ab0','#fff4e6'),g3=coat('#d8416f'),f=p.phase,w=p.go?sin(f*tau):sin(p.beat*PI/4)*.7;
      limb([[-5,-4.4],[-11,-4.6+w*.8],[-18,-5.4-w*1.6]],[3.4,2.4,.8],c);sheet([[-6,-6.8],[-12,-9+w],[-19,-6.6-w*1.6],[-13,-4]],g3,3);limb([[-6,-4.4],[-13,-4.4+w*.8]],[2.6,1.6],c);
      const leg=(x,b,i)=>{const [u,v]=stepping(f+i,5,1.4,.6);limb([[x,-3.4],[x+1.4+u*p.go,-.9+v*p.go]],[1.4,1],c,{b});for(const n of [0,1,2])spot(x+1.4+u*p.go+n-.4,-.6+v*p.go,b?'#a85a80':'#f7c2cc')};
      leg(-4,-1,.5);leg(5,-1,0);limb([[-6,-4.6],[0,-4.8-p.breath*.3],[6,-5]],[3.4,4,3.7],c,{m:(u,v)=>v>.5?.6:hash(floor(u*9),floor(v*4),3)>.86?-.9:0});
      const h=p.head,X=9.4,Y=-6+h*1.2;for(const [a,n] of [[-2.7,6.4],[-2.2,7.4],[-1.75,6.6]]){const x=X-2+cos(a+w*.08)*n,y=Y+sin(a+w*.08)*n;limb([[X-1,Y-1],[x,y]],[1,.6],g3,{b:-.3});for(let i=1;i<4;i++)spot(mix(X-1,x,i/3)+(i&1),mix(Y-1,y,i/3)-1,'#ff8fae')}
      ball(X,Y,5.4,4.3,c);limb([[X+2,Y+1.6],[X+4,Y+1.2]],[1.6,1.4],c,{b:.5});wire(X+1,Y+1.8,X+5,Y+1.4,'#b0476a');ball(X-.6,Y+1.4,1.1,.7,g3,{b:.8});if(p.blink)wire(X+1,Y-1,X+3,Y-1,'#b0476a');else{spot(X+1.4,Y-2,'#1b1024',2,2);spot(X+(side>0?1.4:2.4),Y-2,'#ffffff')}
      for(const [a,n] of [[-2.9,5],[-3.4,4.4]])limb([[X-2,Y+.4],[X-2+cos(a)*n,Y+.4+sin(a)*n]],[.9,.6],g3);leg(-4.8,0,0);leg(4.2,0,.5);
    },
    beetle(p){
      const c=coat('#4c4fa8','#c8fff2'),d=coat('#2f2f5e','#d8dcff'),f=p.phase,B=p.breath*.4;
      for(const b of [-1,0])for(let i=0;i<3;i++){const x=-6+i*6+(b?1.4:0),[u,v]=stepping(f+(i&1?.5:0)+(b?.5:0),4,1.6,.55);limb([[x,-5],[x+(i-1)*2.4,-7+(b?0:1)],[x+(i-1)*4+u*p.go,-.8+v*p.go]],[1.1,.9,.7],d,{b})}
      ball(-3.4,-7-B,9.4,6.6,c,{m:(u,v)=>v>.5?d:abs(v+.62-u*u*.1)<.06?-1.6:v<-.05&&v>-.42&&abs(u+.2)<.4&&v+abs(u)*.3<-.16?1.6:0});for(let i=0;i<3;i++)spot(-8+i*4,-5,'#8fe8d8');
      ball(5,-6.4,4.4,4.6,c,{rim:1});joint(9.4,-5+p.head*1.4,p.head*.2,1,()=>{ball(0,0,3.2,2.8,d);const o=p.beat&4?.7:0;limb([[2,.8],[6,2+o],[9.4,.4+o]],[1.2,1.1,.55],coat('#c8743a'));limb([[1.6,-1.4],[5,-5-o],[9.6,-5.4-o]],[1.3,1.3,.6],coat('#c8743a'),{b:.3});limb([[5,-5-o],[6.4,-7.6-o]],[.8,.5],coat('#c8743a'));limb([[.4,-2],[2,-6],[4,-8-o]],[.6,.5,.6],d);ball(4.2,-8.4-o,1.1,1,c);spot(1,-1,'#ffe08a',2,1);spot(1,0,'#1b1024',2,1)});
    },
    crab(p){
      const c=coat('#d8493a'),l=coat('#f7a06a'),q=p.go?p.phase:0,w=sin(p.beat*PI/4);
      for(const k of [1,-1])for(let i=0;i<3;i++){const s=sin((q+i*.33+(k>0?.5:0))*tau)*p.go;limb([[k*6,-4.4],[k*(10.4+i*.4),-6+i*1.7-max(0,s)*1.6],[k*(12.4-i*1.6)+s,-.8-max(0,s)*1.4]],[1.2,1,.6],c,{b:k>0?-.8:-.2})}
      const claw=(k,o)=>{limb([[k*7,-6.4],[k*11,-8.6]],[1.6,1.5],c,{b:k>0?-.5:0});joint(k*12.2,-11.4-o,0,1,()=>{ball(0,0,3.4,3,c,{rim:1});sheet([[-1.6,-1.6],[-2.6,-6],[.2,-3.4]],c,4);sheet([[1.8,-1.4],[2.8,-5.6+max(0,w)*1.2],[.4,-3]],c,3);spot(-1,0,'#ffb07a',2,1)})};
      claw(1,w*1.2);ball(0,-5.2,9,4.8,c,{m:(u,v)=>v>.42?l:hash(floor(u*6),floor(v*4),7)>.84?1:0});for(let i=0;i<5;i++)spot(-5+i*2.6,-8.6+abs(i-2)*.7,'#ffc48f');
      for(const x of [-2.4,3]){limb([[x,-8.6],[x,-12]],[.8,.8],c);ball(x,-12.6,1.7,1.7,snow);if(p.blink)spot(x-1,-13,'#d8493a',3,1);else spot(x,-13,'#160e1e',1,2)}wire(-1.4,-3.6,2,-3.6,'#7a2030');spot(-2,-4.2,'#7a2030');spot(2.4,-4.2,'#7a2030');claw(-1,-w*1.2);
    },
    robot(p){
      const c=coat('#dfe8ee','#ffffff','#1c3558'),d=coat('#4f7f9c','#e0fbff','#132540'),o=coat('#f2a23c'),e=p.blink?'#2c6f7e':'#8bfff0',f=p.go?p.phase:0,s=sin(f*tau)*p.go,y=-abs(s)*.8-p.breath*.4;
      for(const [x,q,b] of [[3.6,.5,-1.1],[-3,0,0]]){const [u,v]=stepping(f+q,6,2.2,.58),X=x+u*p.go,Y=v*p.go,K=knee([x,-9+y],[X,Y-2],4,4,-1);limb([[x,-9+y],K,[X,Y-2]],[1.4,1.5,1.2],d,{b});ball(X+1,Y-1.4,3,1.6,o,{b})}
      const arm=(x,k,b)=>{const a=k*.5,X=x+sin(a)*4,Y=-13+y+cos(a)*4;limb([[x,-16+y],[X,Y]],[1.5,1.3],d,{b});limb([[X,Y],[X+3+k*.5,Y+1.4]],[1.2,1],d,{b});for(const n of [-1,1])wire(X+3+k*.5,Y+1.4,X+5.6+k*.5,Y+1.4+n*1.4,o,b?2:4)};
      arm(6,-s*1.6,-1.1);limb([[-.4,-10+y],[.4,-16+y]],[6,6.6],c,{m:(u,v)=>u<.16?d:0});ball(2.6,-13+y,2.4,2.4,d,{rim:1});ball(2.6,-13+y,1.4,1.4,coat('#7ff2e2','#ffffff'),{b:p.breath?1:.2});spot(-4,-12+y,'#f2a23c',2,1);spot(-4,-10+y,'#7d9ab0',3,1);
      joint(1,-24+y+p.head*2.4,p.head*.16,1,()=>{limb([[-3,0],[4,0]],[5.6,5.4],c);limb([[-.6,.2],[4.8,.2]],[3.9,3.7],coat('#17324e','#4f86a8'),{rim:1});for(const x of [.4,5])p.blink?spot(x,0,e,2,1):spot(x,-2,e,2,3);wire(2.6,2.6,4.6,2.6,e);ball(-4.4,.4,1.9,2.3,o,{rim:1});limb([[-2.4,-5],[-3.4+s,-9]],[.7,.6],d);ball(-3.4+s,-10,1.5,1.5,coat('#ff7a5c'),{b:p.beat&4?.9:-.2})});
      arm(-5,s*1.6,.1);
    },
    // ---- Natives: each map has animals of its own -------------------------------------------------
    grim(p){ // the hound that keeps the churchyard: all ribs, rags and embers
      const c=coat('#33323c','#9aa0b4','#07060b'),d=coat('#1f1e27','#747a90','#040307'),b=coat('#575460','#b9bccb','#121018');
      quad(p,{len:19,hip:19.5,sho:21,rh:5,rb:3.7,rc:7,sag:-2.6,coat:c,far:d,fur:1.2,thigh:[4.6,2,1.25],arm:[3.3,1.7,1.25],hock:8,stride:13,lift:3.6,
        m:(u,v)=>u>.5&&u<.98&&v>-.35&&v<.75&&floor(u*30)%2===0?b:v<-.5?d:0,neck:[8.4,-6],graze:[12.4,7.5],rn:[6,5,3.9],mane:d,tilt:.16,dip:.8,
        behind:h=>{const q=p.go?sin(tau*p.phase)*1.6:sin(p.beat*PI/4)*1.6;limb([[h[0]-3,h[1]-1],[h[0]-9,h[1]+2],[h[0]-12.5+q*.5,h[1]+8],[h[0]-15+q,h[1]+14]],[1.5,1.1,.9,.5],d,{fur:1.4})},
        over:(a,b0)=>{for(let i=0;i<12;i++){const u=i/11,x=mix(a[0],b0[0]+5,u),y=mix(a[1]-4.4,b0[1]-6.6,u);limb([[x,y+2],[x-2.4,y-1.8-hash(i,7)*2.6]],[1.2,.5],d,{b:i&1?.6:-.2})}},
        collar:(B,N)=>{for(let i=0;i<6;i++)limb([[mix(B[0],N[0],i/6)+2,mix(B[1],N[1],i/6)+2],[mix(B[0],N[0],i/6)+1,mix(B[1],N[1],i/6)+8.6-hash(i,3)*3]],[1.9,.5],i&1?c:d,{b:-.2})},
        face:q=>{ears(-3.4,-2.6,1.7,6.6,d,0,-2.6);ball(0,0,4.9,4.2,c,{fur:.8,m:(u,v)=>v<-.4?d:0});limb([[2,2.6],[9,4.6]],[1.7,.9],d);for(let i=0;i<4;i++)spot(5+i*1.7,3.2+i*.4,'#e9e2cf',1,i%2?1:2);
          limb([[2,.2],[10.6,2]],[2.9,1.5],c,{m:(u,v)=>v<-.3?d:0});spot(11,1,'#08070c',2,2);ears(-1.4,-2.6,1.9,7,c,d,-2.8,flick(q));
          if(q.blink)spot(2,-1,'#8a3022',3,1);else{spot(2,-1,'#ff6a3a',3,2);spot(3,-1,'#ffe2a0')}}});
    },
    bonestag(p){ // a white stag that wears its own skull
      const c=coat('#a7a49f','#f4f2ec','#1c1b22'),m=coat('#55545c','#b4b6c0','#0f0e14'),w=coat('#ddd6c6','#ffffff','#2a2630'),h=coat('#4a4247','#a89c98','#0d0b10');
      const horn=far=>{const k=far?3.4:0,q=far?1.12:1,n=far?-1.3:.2;
        limb([[-1+k,-3.4],[-6+k,-8],[-10*q+k,-14],[-10*q+k,-21],[-5+k,-27]],[1.6,1.4,1.2,.95,.5],h,{b:n,rim:!far});
        for(const [x,y,X,Y,U,V] of [[-3,-5.4,2.4,-7.4,6.4,-12.6],[-8.2,-11.4,-3,-14.4,0,-20],[-10,-16,-15,-19,-16,-24.6],[-10,-20,-6,-21.6,-3.4,-25.4],[-9.4,-22.6,-12.6,-26,-12.4,-30]])limb([[x+k,y],[X+k,Y],[U+k,V]],[1,.8,.45],h,{b:n+.3,rim:!far})};
      quad(p,{len:21,hip:25,sho:26,rh:6.4,rb:4.9,rc:7.2,sag:-.8,coat:c,fur:.9,thigh:[4.9,2.4,1.25],arm:[3.5,1.7,1.15],hock:10,stride:13,lift:4,hoof:'#15131a',
        m:(u,v)=>u>.42&&u<.9&&v>-.2&&v<.7&&floor(u*24)%2===0?.9:v>.62?-.8:v<-.62?m:0,neck:[8.5,-14],graze:[13,9],rn:[6.2,4.4,3.2],arch:-1.5,mane:m,mn:(u,v)=>u>.8?c:0,tilt:.12,dip:1.05,
        behind:z=>limb([[z[0]-5,z[1]-2],[z[0]-8,z[1]+3+(p.beat%4?0:-1)],[z[0]-8.6,z[1]+8]],[1.9,1.3,.5],m,{fur:1.4}),
        collar:(B,N)=>{for(let i=0;i<7;i++)limb([[mix(B[0],N[0],i/6)+2.6,mix(B[1],N[1],i/6)+2.6],[mix(B[0],N[0],i/6)+2.8,mix(B[1],N[1],i/6)+12-i*.9]],[1.7,.5],i&1?c:m,{b:-.3,fur:1})},
        face:q=>{horn(true);ears(-3.4,-2,1.6,5.4,m,0,-4);ball(0,0,4.5,3.9,w,{});limb([[2,.6],[9.4,3]],[2.7,1.3],w,{m:(u,v)=>v>.5?-1.6:0});for(let i=0;i<3;i++)spot(6.4+i*1.5,4+i*.4,'#2a2630',1,1);spot(8.4,1.6,'#1a1720',2,1);
          horn(false);ball(1.7,-.4,1.8,1.7,coat('#17141c','#3a3644','#050408'));if(!q.blink){spot(1.6,-.8,'#9fd8ff',2,1);spot(1.6,0,'#5c9ad0',1,1)}}});
    },
    plaguerat(p){
      const c=coat('#5a514c','#c9bba6','#110d10'),k=coat('#b0776e','#f2c7b6','#2a1216'),b=coat('#8d6f64');
      quad(p,{len:12,hip:7.6,sho:6.6,rh:6.4,rb:6.2,rc:4.8,sag:-2.4,coat:c,fur:1.9,plump:1,claw:'#d9c7b0',thigh:[4.2,2.4,1.5],arm:[2.8,1.8,1.3],stride:6,lift:1.8,sock:k,cuff:.55,stance:[-1,2,1,-2],
        m:(u,v,x,y)=>hash(floor(u*4),floor(v*2+4),6)>.8?b:v<-.55?-.6:0,neck:[6.4,-1],graze:[7.6,2.4],rn:[4.6,4,3.2],tilt:.16,dip:.4,
        behind:h=>{const q=sin(p.beat*PI/4)*1.6;limb([[h[0]-5,h[1]+1.6],[h[0]-11,h[1]+5],[h[0]-17,h[1]+4+q],[h[0]-23,h[1]+1+q*1.6]],[1.7,1.2,.9,.5],k,{m:u=>floor(u*16)&1?-.9:0})},
        face:q=>{ball(-3,-3.4,2.3,2.5,c,{b:-.8});ball(0,0,4.1,3.5,c,{fur:1.4});limb([[1.6,.6],[7.6,2.4]],[2.6,1],c,{fur:.8});ball(8,2.2,1.1,1,k,{b:.4});spot(6.4,3.6,'#f2e4bc',1,2);spot(7.6,3.6,'#f2e4bc',1,2);
          ball(-1.4,-3.4,2.7,2.8,k,{rim:1,m:(u,v)=>u*u+v*v>.62?c:0});wire(6,2,10,.6,'#a59a90');wire(6,2.8,10,3.6,'#a59a90');if(q.blink)spot(2,-1,'#7a2a22',2,1);else{spot(2,-1,'#ff4a36',2,2);spot(2,-1,'#ffd0b0')}}});
    },
    lynx(p){
      const c=coat('#c98d55'),w=snow,d=coat('#5e3a34');
      quad(p,{len:16.5,hip:16.5,sho:15,rh:5.8,rb:5,rc:5.8,sag:-.2,coat:c,fur:.9,plump:1,thigh:[4.8,3,2.1],arm:[3.7,2.6,2.1],stride:11,lift:3,stance:[-1,2.5,1,-2],
        m:(u,v,x,y)=>v>.5?w:hash(x>>1,(y>>1)*3,5)>.84?d:0,neck:[6.6,-5],graze:[9.4,5],rn:[5,4.4,3.8],tilt:.08,dip:.7,
        behind:h=>limb([[h[0]-4,h[1]-2],[h[0]-8.4,h[1]-3.4+(p.beat%4?0:1.6)]],[2.1,1.7],c,{m:u=>u>.55?d:0}),
        face:q=>{const tuft=(x,f)=>{ears(x,-3,2.1,5.4,c,f?blush:0,-.4,f?flick(q):0);limb([[x-.8,-7.6],[x-1.6,-11.6]],[.9,.45],d)};
          tuft(-3.2,0);ball(0,0,5,4.4,c,{m:(u,v)=>v>.3?w:v<-.3&&floor(u*8)%2===0?-1.2:0});for(const [x,X] of [[-3,-5.8],[-1.6,-3.8]])limb([[x,1.6],[X,6.6]],[2,.6],w,{b:-.2,fur:1});wire(-3,2,-4.8,5.4,d,2);
          ball(3.2,1.7,2.5,2,w,{b:.2});spot(4.6,.4,'#a34d52',2,1);wire(3.4,3,5.4,2.6,d,1);tuft(-.6,1);if(q.blink)eye(2,-.6,1);else{spot(1.8,-1.4,'#1b1024',3,2);spot(2.8,-1.4,'#d8f07a',1,2)}}});
    },
    leafling(p){ // a bundle of autumn leaves that got up and went for a walk
      const o=coat('#e07a2c'),y=coat('#f0b53a'),r=coat('#b8402e'),b=coat('#7a4c34'),f=p.go?p.phase:0,s=sin(f*tau)*p.go,B=p.breath*.5,leafy=[o,y,r,o,y];
      for(const [x,q,k] of [[2.4,.5,-1],[-2.2,0,0]]){const [u,v]=stepping(f+q,5,2,.56);limb([[x,-6],[x+u*p.go*.5,-3.4],[x+u*p.go,-.9+v*p.go]],[1.1,.9,.8],b,{b:k});limb([[x+u*p.go-1,-.8+v*p.go],[x+u*p.go+2,-.8+v*p.go]],[.8,.6],b,{b:k})}
      const twig=(x,k,z)=>{limb([[x,-12],[x+k*3.4,-9.4+z],[x+k*6,-11.6+z*1.6]],[1,.8,.6],b,{b:k>0?-.6:0});for(const n of [-1,1])wire(x+k*6,-11.6+z*1.6,x+k*7.6,-13+n*1.3+z*1.6,b,3)};
      twig(3.4,1,-s*2);
      for(let j=0;j<4;j++)for(let i=0;i<6;i++){const a=(i+(j&1)*.5)/6*tau,R=8.4-j*1.6,x=cos(a)*R*.86,Y=-10-B-j*1.7+sin(a)*R*.62,t=a+.5+(p.beat&4?.12:0),l=4.4-j*.4;if(sin(a)<-.75&&j<2)continue;
        sheet([[x-cos(t)*l*.5,Y-sin(t)*l*.5],[x-sin(t)*l*.5,Y+cos(t)*l*.42],[x+cos(t)*l,Y+sin(t)*l],[x+sin(t)*l*.5,Y-cos(t)*l*.42]],leafy[(i*2+j)%5],3+(sin(a)<-.1?1:0)-(j<1?1:0),1)}
      joint(1,-16-B+p.head*2,s*.06+p.head*.1,1,()=>{ball(0,0,5,4.4,coat('#f0cf9a'));for(const x of [.8,4])if(p.blink)spot(x,0,'#5a3a2c',2,1);else{spot(x,-1.4,'#2a1a1e',2,3);spot(x,-1.4,'#ffffff')}ball(-1,1.8,1,.7,blush);wire(2.4,2,3.8,2,'#8a4a3a');
        // An acorn cap for a hat, with a scaly brim.
        ball(-.4,-3.4,6.4,3.4,b,{m:(u,v)=>v>.35?false:(floor(u*7)+floor(v*4))&1?-.8:.4});limb([[-.6,-6],[-1.6,-9.4]],[.9,.6],b);sheet([[-1.4,-8.6],[-6,-11],[-7.4,-8.2],[-4,-7]],y,4,1)});
      twig(-3.4,-1,s*2);
    },
    spider(p){
      const c=coat('#5b4d7e','#ead9ff','#130c24'),d=coat('#3a3058','#c6b8f0','#0b0716'),e='#8af0ff',f=p.phase,B=p.breath*.5;
      const leg=(i,near)=>{const x=-1+i*1.6,[u,v]=stepping(f+(i&1?.5:0)+(near?0:.5),5,2,.58),k=[-1.35,-.62,.62,1.35][i],X=x+k*13+u*p.go,Y=-.8+v*p.go-(near?0:1.6),b=near?.1:-1.1;
        limb([[x,-9],[x+k*8,-18-B-(near?0:1.6)+abs(k)*2],[X,Y]],[1.25,.95,.5],near?c:d,{b,rim:near,m:u=>abs(u-.5)<.07?1.4:0})};
      for(let i=0;i<4;i++)leg(i,false);
      ball(-8,-13-B,6.8,5.8,d,{fur:1,m:(u,v)=>v<-.1?c:0});for(const [x,y,a,n] of [[-11,-17,-2.1,5],[-7.6,-18,-1.6,7.6],[-4,-16.6,-1.1,4.6]])sheet([[x-1.8,y+1],[x+cos(a)*n,y+sin(a)*n],[x+1.8,y+1]],crystal,(i)=>i%2?5:4,1);
      for(const [x,y] of [[-11,-12],[-8,-10],[-5.6,-13]])spot(x,y-B,e,2,1);
      ball(2,-9.4,3.8,3.2,c,{rim:1,fur:.5});joint(7,-9.4+p.head*2,p.head*.2,1,()=>{ball(0,0,3.1,2.8,c);for(const k of [0,1.8])limb([[1.6+k*.5,1.6],[3+k*.6,4.6+(p.beat&4?.7:0)]],[.95,.5],bone);
        if(p.blink)wire(.6,-1,3.4,-1,'#3f6f86');else{spot(.4,-2,e,2,2);spot(2.8,-1.4,e,2,2);spot(1,-3.4,e);spot(3,-3,e);spot(.4,-2,'#ffffff')}});
      for(let i=0;i<4;i++)leg(i,true);
    },
    crystalback(p){
      const c=coat('#4f6c96','#e2f6ff','#0f1630'),b=coat('#c6d6e6'),v=coat('#b58cf0','#ffffff','#2a1a5c');
      quad(p,{len:18,hip:8.6,sho:8.8,rh:5.6,rb:6,rc:5.6,sag:.6,coat:c,plump:1,claw:'#e8f2ff',thigh:[4.2,3,2.4],arm:[3.8,2.8,2.3],stride:7,lift:1.7,stance:[-2,2,2,-2],
        m:(u,w,x,y)=>w>.42?b:hash(x>>1,y>>1,4)>.78?-.9:0,neck:[8,-1.4],graze:[9.6,3.4],rn:[4.9,4.4,3.8],tilt:.06,dip:.4,
        behind:h=>{const q=sin(p.beat*PI/4)*1.2;limb([[h[0]-4,h[1]+.6],[h[0]-11,h[1]+3],[h[0]-18,h[1]+5.4+q*.4],[h[0]-24,h[1]+4+q]],[4.4,3,1.7,.7],c,{m:(u,w)=>w>.4?b:floor(u*10)&1?-.5:0});for(const [x,y,n] of [[-9,-1.4,4],[-14,1.6,3.2]])sheet([[h[0]+x-1.6,h[1]+y+1.6],[h[0]+x-2,h[1]+y-n],[h[0]+x+1.6,h[1]+y+1.4]],crystal,4,1)},
        over:(a,z)=>{[[0,7,0],[.18,11,1],[.36,8,0],[.52,14,0],[.7,9.6,1],[.88,7,0]].forEach(([u,n,k],i)=>{const x=mix(a[0]-2,z[0]+4,u),y=mix(a[1],z[1],u)-4.4,l=(i-2.6)*.5;sheet([[x-2.5,y+2.4],[x-2+l*.7,y-n*.7],[x+l,y-n],[x+1.8+l*.7,y-n*.62],[x+2.5,y+2.4]],k?v:crystal,X=>X<at(x+l*.4,0)[0]?5:3,1)})},
        face:q=>{ball(0,0,4.6,3.7,c);limb([[1.6,.8],[8,2]],[3.1,2],c,{m:(u,w)=>w>.35?b:0});wire(3.4,3,8.6,2.8,'#22304e');spot(9,1,'#22304e');sheet([[-3.4,-2],[-6.4,-7],[-1,-3.2]],crystal,4,1);sheet([[-.6,-3],[-1,-7.4],[1.8,-2.8]],v,4,1);
          if(q.blink)eye(2.2,-.8,1);else{spot(2,-1.6,'#121a30',3,2);spot(3,-1.6,'#8af0ff',1,2)}}});
    },
    robodog(p){
      const c=coat('#e3e9ee','#ffffff','#1c3558'),d=coat('#45657f','#d6f2ff','#12233e'),o=coat('#f2a23c'),e='#8bfff0';
      quad(p,{len:17,hip:16.5,sho:16.5,rh:4,rb:3.7,rc:4.4,sag:0,coat:d,thigh:[3.2,1.7,1.2],arm:[2.7,1.6,1.2],hock:6.4,stride:11,lift:3.2,sock:o,cuff:.84,neck:[6.4,-5.6],graze:[9.4,4.6],rn:[2.4,2,2],mane:d,tilt:.02,dip:.7,
        behind:h=>{const q=p.go?sin(tau*p.phase*2)*1.4:sin(p.beat*PI/2)*1.8;limb([[h[0]-3,h[1]-2],[h[0]-7,h[1]-6],[h[0]-8+q,h[1]-11]],[.9,.7,.6],d);ball(h[0]-8+q,h[1]-12,1.4,1.4,coat('#ff7a5c'),{b:p.beat&4?.9:-.2})},
        over:(a,b)=>{limb([[a[0]-1,a[1]-.8],[mix(a[0],b[0],.5),mix(a[1],b[1],.5)-1],[b[0]+1.6,b[1]-.8]],[4.5,4.6,4.8],c,{m:(u,v)=>v>.5?false:abs(u-.34)<.03||abs(u-.7)<.03?-2:0,rim:1});for(let i=0;i<3;i++)spot(mix(a[0],b[0],.42+i*.1),mix(a[1],b[1],.5)-2,i===p.beat%3?'#ffffff':e,2,1);limb([[a[0]+3,a[1]-5],[b[0]-4,b[1]-5]],[.8,.8],o)},
        face:q=>{limb([[-2.6,-.4],[4.6,.2]],[4,3.6],c,{});limb([[1.6,.2],[5.4,.4]],[2.9,2.7],coat('#17324e','#4f86a8'),{rim:1});if(q.blink)wire(2,.4,6,.4,'#2c6f7e');else{spot(2,-.6,e,2,2);spot(5.4,-.6,e,2,2)}sheet([[-3.6,-3],[-4.8+flick(q),-8.4],[-.8,-3.6]],o,3,1);sheet([[-1.4,-3.4],[-1.8+flick(q),-8],[1,-3.6]],c,4,1)}});
    },
    holocat(p){ // light in the shape of a cat, drawn in scan lines
      const c=coat('#3fc8e0','#f0ffff','#0e3a6a'),d=coat('#2a8fc4','#c8ffff','#0c2a58'),scan=(u,v,x,y)=>((y+(p.beat>>1))%3+3)%3===0?1.7:hash(y,p.beat,9)>.95?-1.6:0;
      quad(p,{len:13,hip:11.6,sho:11.4,rh:4.2,rb:3.7,rc:4.2,sag:-.6,coat:c,far:d,plump:1,thigh:[3.4,2,1.4],arm:[2.5,1.7,1.3],stride:9,lift:2.4,m:scan,mn:scan,neck:[5,-4.4],graze:[7.4,3.4],rn:[3.6,3.1,2.9],tilt:.04,dip:.6,
        behind:h=>{const q=sin(p.beat*PI/4)*2;limb([[h[0]-3,h[1]-1],[h[0]-8,h[1]-1.4],[h[0]-11,h[1]-7],[h[0]-9+q,h[1]-13]],[1.5,1.3,1.2,.8],c,{m:scan})},
        face:q=>{ears(-2.6,-2.4,1.8,4.8,d,0,-.4);ball(0,0,4.6,3.9,c,{m:scan});ball(2.4,1.5,2,1.5,coat('#c8ffff','#ffffff','#2a8fc4'));ears(-.4,-2.4,1.9,5.2,c,coat('#f07ad0'),-.2,flick(q));spot(3.8,.4,'#f07ad0',1,1);if(q.blink)wire(.6,-1,2.6,-1,'#0e3a6a');else{spot(.8,-1.6,'#0c2348',2,2);spot(.8,-1.6,'#ffffff');spot(3.6,-1.6,'#0c2348',1,2)}}});
      for(let i=0;i<4;i++)spot(-9+i*6+(p.beat*3+i*5)%4,-22+(p.beat*2+i*7)%20,'#c8ffff');
    }
  };
  // ---- Wings ----------------------------------------------------------------------------------------
  // f runs from 1 (wing raised) to -1 (pressed down). A wing has an arm, a hand and separate quills.
  const lift=(f,far)=>far?f>0?mix(-.62,-1.05,f):mix(-.62,-.12,-f):f>0?mix(.52,-1,f):mix(.52,.98,-f);
  function wing(x,y,f,o,far){
    const r=o.coat,q=o.quill||r,b=far?-1.2:0,S=o.span,C=o.chord,up=lift(f,far),n=o.quills||7;
    const E=[x-S*(.02+(o.sweep||0)*.3),y+S*.44*up],T=[x-S*(.42+(o.sweep||0)-abs(up)*.14),y+S*.92*up];
    for(let i=0;i<n;i++){
      const u=i/(n-1),p=u<.5?[mix(x,E[0],u*2),mix(y,E[1],u*2)]:[mix(E[0],T[0],u*2-1),mix(E[1],T[1],u*2-1)];
      const L=C*(o.point?.7+u*.62:1-.18*abs(u-.6)),a=mix(PI*(1-up*.06),PI*(1-up*.3),u)+(o.fan||0)*(u-.5);
      const e=[p[0]+cos(a)*L,p[1]+sin(a)*L*.9+(1-u)*C*.26];
      limb([p,[mix(p[0],e[0],.6),mix(p[1],e[1],.6)],e],[C*.17,C*.15,.6],i&1&&o.bar?o.bar:q,{b:b+(i&1?-.7:.1),m:o.tip?v=>v>.72?o.tip:0:undefined});
    }
    limb([[x+1,y],E,T],[C*.27,C*.2,.9],r,{b:b+.35,rim:!far});
    if(o.band)limb([[mix(x,E[0],.3)-2,mix(y,E[1],.3)+1],[E[0]-C*.32,E[1]+1],[mix(E[0],T[0],.6)-C*.3,mix(E[1],T[1],.6)+1]],[.9,.9,.6],o.band,{b});
  }
  // Skin stretched between long fingers, for bats and dragons.
  function skinwing(x,y,f,o,far){
    const r=o.coat,w=o.web,b=far?1:0,S=o.span,up=lift(f,far),E=[x-S*.04,y+S*.46*up],W=[x-S*.16+S*.1*abs(up),y+S*.84*up];
    const tips=[[.62,1.02],[.86,.66],[.92,.22],[.7,-.12]].map(([a,c])=>[x-S*a,y+S*c*up+S*.12]);
    const edge=[[x+2,y],E,W];
    tips.forEach((p,i)=>{edge.push(p);const n=tips[i+1]||[x-S*.34,y+S*.16];edge.push([mix(p[0],n[0],.5)+S*.1,mix(p[1],n[1],.5)-S*.03*up])});edge.push([x-S*.3,y+S*.12]);
    sheet(edge,w,(i,j)=>(far?1.6:2.9)+((i+j)%7===0?-.6:0)+(j&1?.2:0));
    for(const p of tips)limb([W,p],[.95,.55],r,{b:-b});limb([[x+2,y],E,W],[2,1.5,1],r,{b:.3-b,rim:!far});spot(W[0]+1,W[1]-1,'#fff0c8');
  }
  // A bird in the air: far wing, tail, body, head, near wing.
  // The same bird with folded wings, feet at zero: act 2 looks around, act 3 pecks.
  function sitting(p,o){
    const T=o.thick,peck=p.act===3,w=o.tail.len*.4;
    for(const x of [-.8,1.2])wire(x,-2.4,x+.4,-1,o.feet||coal,3);spot(-.6,-1,'#2a1c26',3,1);
    joint(0,-T*.95-1.6,peck?.72:0,1,()=>{
      limb([[-T*.6,T*.4],[-T*1.1-w,T*.8+w*.8]],[1.7,1.2],o.tail.coat||o.coat,{m:u=>o.tail.tip&&u>.8?o.tail.tip:0});
      limb([[-T*.45,T*.3],[T*.25,-T*.55]],[T*.98,T*.86],o.coat,{m:(u,v)=>v>.1?o.belly:0,fur:.5});
      limb([[T*.02,-T*.75],[-T*.5,0],[-T*1.35,T*.95]],[T*.42,T*.56,.7],o.quill||o.coat,{rim:1});
      if(o.band)limb([[-T*.2,-T*.2],[-T*.8,T*.5]],[.8,.6],o.band);
      joint(T*.6+(p.beat&4?.5:0),-T*1.5,peck?-.1:0,1,()=>o.face(p));
    });
  }
  function bird(p,o){
    if(p.act>1){sitting(p,o);return}
    const f=p.f,y=-f*(o.heave??1.6),L=o.long,T=o.thick,w={...o};
    joint(0,y,o.pitch||0,1,()=>{
      wing(o.at?.[0]??2.4,-T*.6,f,w,true);
      const k=o.tail,n=k.n||4;for(let i=0;i<n;i++){const a=PI+(i/(n-1||1)-.5)*(k.fan??.5)-.02,l=k.len*(k.fork?.55+abs(i/(n-1)-.5)*1:1-abs(i/(n-1||1)-.5)*.22);limb([[-L*.72,.2],[-L*.72+cos(a)*l,.2+sin(a)*l+(k.drop||0)]],[k.w||1.5,k.fork?.6:1],k.coat||o.coat,{b:i&1?-.7:0,m:k.tip?u=>u>.75?k.tip:0:undefined})}
      limb([[-L*.8,0],[-L*.2,.3],[L*.36,-.4],[L*.7,-1.6]],[T*.42,T*.92,T,T*.72],o.coat,{m:(u,v)=>v>(o.split??.25)?o.belly:o.mark?.(u,v)||0,fur:.5});
      joint(L*.86,-T*.78,-(o.pitch||0)*.6,1,()=>o.face(p));
      if(o.feet)limb([[-L*.34,T*.8],[-L*.72,T*.86]],[.8,.6],o.feet);
      wing(o.at?.[0]??.5,-T*.42,f,w,false);
    });
  }
  const beak=(x,y,l,h,r,hook=0)=>{sheet([[x,y-h],[x+l*.6,y-h*.45],[x+l,y+hook],[x+l*.4,y+h*.6],[x,y+h]],r,(i,j)=>j<at(x,y)[1]?4:2,1)};
  const amber=coat('#f2a02e'),coal=coat('#3a3548','#cfc8e8');
  const insect=(p,o)=>{ // body on a curve, wings above it
    const f=p.f;for(const far of [true,false])o.wings(f,far);o.body(f);
  };
  const wings={
    finch(p){const c=coat('#d9703a'),d=coat('#7a4a3a');bird(p,{coat:c,belly:coat('#f6cfa0'),quill:d,band:snow,long:7.4,thick:3.6,span:10.5,chord:6.4,quills:6,tail:{len:6.4,coat:d,n:3,fan:.35},split:.35,
      face:q=>{ball(0,0,3.1,2.8,coat('#6f86a8'),{m:(u,v)=>v>.2?c:0});beak(2.6,.4,2.8,1.3,coat('#8a7c86'));eye(.9,-.2,q.blink,'#160e1e')}})},
    bluejay(p){const c=coat('#3a7fd0'),w=snow;bird(p,{coat:c,belly:coat('#e4e8f2'),quill:coat('#2c5cb0'),bar:c,tip:w,band:coat('#17274e'),long:9.4,thick:4.2,span:14,chord:8,quills:7,tail:{len:10.5,n:4,fan:.4,coat:coat('#2c5cb0'),tip:w},
      face:q=>{limb([[-1,-1.6],[-4,-5.4]],[2.2,.7],c,{b:.3});ball(0,0,3.7,3.3,c,{m:(u,v)=>v>.25?w:0});limb([[-1.6,2.8],[1,3]],[.8,.8],coal);beak(3,.4,4,1.4,coal);wire(1,0,3,.4,'#17274e');eye(1,-.6,q.blink,'#0d0a16')}})},
    kingfisher(p){const c=coat('#1f9aa8','#e6fff0');bird(p,{coat:c,belly:coat('#ee8a3c'),quill:coat('#176b8c'),band:coat('#7df0ea','#ffffff'),long:7,thick:4.1,span:10.5,chord:6.6,quills:6,split:.1,tail:{len:4.6,n:3,fan:.4},feet:coat('#e0603a'),
      face:q=>{ball(0,0,4.1,3.7,c,{m:(u,v)=>v>.35?snow:u<-.1&&v>0?coat('#ee8a3c'):hash(floor(u*5),floor(v*4),8)>.7?1:0});beak(3.2,.6,8.4,1.3,coal);wire(4,1.6,9,1.2,'#c9604a');eye(1.2,-.4,q.blink,'#0d0a16')}})},
    raven(p){const c=coat('#2f313e','#93a3cc','#0b0a12');bird(p,{coat:c,belly:coat('#282a36','#7f8eb8','#0b0a12'),quill:coat('#222430','#7c8ab4','#09080f'),bar:c,long:11,thick:4.9,span:18.5,chord:10,quills:8,fan:.5,tail:{len:9.6,n:5,fan:.7,w:1.9},feet:coal,
      face:q=>{ball(0,0,4.2,3.6,c);limb([[-2,2],[-.4,4.4]],[2,1],c,{fur:1.5});beak(3.2,.3,6.4,1.8,coal,1);if(q.blink)spot(1.4,-1,'#8f9cf8',2,1);else{spot(1.4,-1,'#f3d06a',2,2);spot(2,-1,'#0d0a16',1,2)}}})},
    swallow(p){const c=coat('#33508c','#c4dcff');bird(p,{coat:c,belly:coat('#f7e3c6'),quill:coat('#263a68'),point:1,sweep:.32,long:7.6,thick:3,span:13.5,chord:7.4,quills:7,split:.2,tail:{len:12.5,n:4,fan:.62,fork:1,w:1.1},pitch:-.06,
      face:q=>{ball(0,0,3,2.6,c,{m:(u,v)=>v>.15?coat('#c8503a'):0});beak(2.6,.2,1.9,.9,coal);eye(.7,-.4,q.blink,'#0d0a16')}})},
    kestrel(p){const c=coat('#b8683e'),s=coat('#5c4048');bird(p,{coat:c,belly:coat('#f1d3a4'),quill:s,point:1,sweep:.1,tip:coat('#3a2c40'),long:10,thick:4.3,span:17.5,chord:9,quills:8,mark:(u,v)=>hash(floor(u*11),floor(v*4),3)>.76?-1.6:0,tail:{len:11,n:5,fan:.55,coat:coat('#8f9ab4'),tip:coal,w:1.6},feet:amber,
      face:q=>{ball(0,0,3.7,3.3,coat('#8f9ab4'),{m:(u,v)=>v>.4?snow:0});limb([[1.2,1],[.8,3]],[.8,.6],coal);beak(3,.6,2.8,1.4,coal,1.4);spot(3,0,'#f2c13e',1,2);if(q.blink)spot(1,-1,'#4c5470',2,1);else{spot(1,-1,'#f7cf4c',2,2);spot(2,-1,'#0d0a16',1,2)}}})},
    phoenix(p){const c=coat('#ee5a26','#fff2a0','#5a0f22'),h=coat('#ffb02e','#fffbd0','#a03018'),f=p.f,y=-f*2.2,T=p.beat*PI/4;
      // The tail is a train of burning plumes with an eye at the end of each.
      for(let i=0;i<5;i++){const s=sin(T-i*.8),a=(i-2)*3.6;limb([[-7,y],[-15,y+a*.55+s*1.4],[-23,y+a*1.05+2-s*2],[-30-(i&1)*3,y+a*1.25+4+s*2.4]],[2,1.9,1.4,.7],i&1?h:c,{b:i<2?-.6:0,rim:1});const X=-29-(i&1)*3,Y=y+a*1.25+4+s*2.4;ball(X,Y,2.4,1.9,h);ball(X,Y,1.1,1,coat('#3fb8c8','#ffffff'))}
      bird({...p},{coat:c,belly:h,quill:h,bar:c,tip:coat('#fff0a0','#ffffff','#c8501e'),band:h,long:11.5,thick:5,span:21,chord:12,quills:9,fan:.7,heave:2.2,tail:{len:9,n:4,fan:.8,coat:h},feet:h,
        face:q=>{limb([[-4,4],[-1,1]],[4,3.2],c);for(let i=0;i<3;i++){const s=sin(T+i)*.8;limb([[-1.4,-2.4],[-4-i*1.6,-6.4-i*.6+s]],[1,.6],h,{b:i?-.4:.6});ball(-4.4-i*1.6,-7-i*.6+s,1.2,1.2,c)}ball(0,0,3.9,3.5,c);beak(3,.6,4.6,1.6,h,1.4);if(q.blink)spot(1.2,-1,'#7a1c1c',2,1);else{spot(1.2,-1,'#fff6c8',2,2);spot(2,-1,'#40101c',1,2)}}})},
    bat(p){const c=coat('#6b4a86','#f0d0ff'),w=coat('#8a4f7c','#ffc0c8'),f=p.f,y=-f*1.8;skinwing(.6,y-2,f,{coat:c,web:w,span:19},true);limb([[-4,y+4.6],[-6,y+6.4]],[.9,.6],c);limb([[-3.4,y+1.6],[0,y-.4],[3,y-2.4]],[2.8,3.9,3.2],c,{fur:1.7,m:(u,v)=>v>.5?.8:0});
      joint(5.4,y-4.4,.1,1,()=>{ears(-1.8,-1.8,1.8,5.4,c,0,-1);ball(0,0,3.5,3.1,c,{fur:.8});ball(2.6,1,1.8,1.4,coat('#c98aa0'));ears(.4,-1.8,2,6,c,blush,-.6);spot(4,.4,'#2a1430',1,1);spot(2.4,2.4,'#fffbe8',1,2);if(p.blink)spot(.6,-1,'#2a1430',2,1);else{spot(.8,-1,'#ffe08a',2,2);spot(1.6,0,'#1b1024')}});skinwing(.5,y-2,f,{coat:c,web:w,span:19},false)},
    wyvern(p){const c=coat('#6f7fd8','#f0ecff','#1b1440'),w=coat('#a56fc8','#ffd8f0','#2a1240'),b=coat('#d8d4f4'),f=p.f,y=-f*2.6,s=sin(p.beat*PI/4);
      skinwing(1.6,y-4,f,{coat:c,web:w,span:32},true);limb([[-8,y],[-16,y+2+s*1.2],[-25,y+1-s*2],[-33,y-3-s*3]],[4,2.8,1.7,.7],c,{m:(u,v)=>v>.4?b:floor(u*14)&1?-.4:0});sheet([[-32,y-3-s*3],[-37,y-8-s*3],[-40,y-3-s*3.4],[-36,y+1-s*3]],w,3,1);
      for(const k of [2,0]){limb([[-5+k,y+3],[-7+k,y+7],[-12+k,y+7.4+s*.4]],[2.6,1.7,1.1],c,{b:k?-1:0});for(const n of [0,1,2])spot(-13+k-n%2,y+7+n,'#f6e8c8')}
      limb([[-9,y+.6],[0,y+.8],[8,y-2]],[4.2,6.2,4.8],c,{m:(u,v)=>v>.36?b:hash(floor(u*13),floor(v*5),2)>.75?-.7:0});limb([[8,y-3],[13,y-8],[18,y-8.6]],[4,3,2.6],c,{m:(u,v)=>v>.45?b:0});for(let i=0;i<9;i++){const u=i/8,X=mix(-9,12,u),Y=y+(u<.7?-3.6-sin(u*4.4)*1.8:-6.4-(u-.7)*9);sheet([[X-1.4,Y+1],[X-1,Y-2.4],[X+1.6,Y+1]],w,4)}
      joint(20,y-9,.12,1,()=>{for(const k of [1.6,0])limb([[-1.4+k,-2.4],[-5+k,-4.6],[-8+k,-4]],[1.3,1,.55],bone,{b:k?-1:0});ball(0,0,4.3,3.6,c);limb([[2,.4],[9.4,1.6]],[2.9,1.7],c);limb([[2,2.4],[8.4,3.6]],[1.4,.9],b,{b:-.6});for(const x of [5,8])spot(x,3,'#fffbe8');spot(10,.4,'#1b1440');if(p.blink)wire(1,-1,3,-1,'#1b1440');else{spot(1.4,-2,'#ffd45e',3,2);spot(2.4,-2,'#1b1024',1,2)}});
      skinwing(1,y-3,f,{coat:c,web:w,span:32},false)},
    drake(p){const c=coat('#3fae72','#f4ffc0','#0f2a38'),w=coat('#f0a04a','#fff0c0','#6a2a28'),b=coat('#f4e2a4'),f=p.f,y=-f*2,s=sin(p.beat*PI/4);
      skinwing(.4,y-4,f,{coat:c,web:w,span:19},true);limb([[-6,y+1],[-12,y+4+s],[-18,y+3-s*1.6],[-23,y-1-s*2]],[3.6,2.5,1.4,.7],c,{m:(u,v)=>v>.4?b:0});sheet([[-22,y-1-s*2],[-27,y-5-s*2],[-27,y+1-s*2]],w,4,1);
      for(const [X,k] of [[-2,1],[5,1],[-4,0],[3.4,0]]){limb([[X,y+3],[X-1,y+7+s*.4]],[2.1,1.6],c,{b:k?-1.1:0});spot(X-2,y+8,'#fff3d0',3,1)}
      limb([[-6,y+.6],[0,y+1],[5,y-1.4]],[4.2,5.4,4.4],c,{m:(u,v)=>v>.3?b:0});ball(1,y+3.4,4.4,2.6,b,{m:(u,v)=>floor(v*3)&1?-.6:0});for(let i=0;i<4;i++)sheet([[-7+i*3,y-3-i*.5],[-6.4+i*3,y-6.4-i*.5],[-4+i*3,y-3.4-i*.5]],w,4,1);
      joint(9.4,y-6,.06,1,()=>{for(const k of [2,0])limb([[-2+k,-4],[-4+k,-8.4]],[1.4,.6],bone,{b:k?-1:0});ears(-3.4,-1.6,1.6,4,w,0,-3);ball(0,0,5.6,5,c);ball(5,1.6,3.6,2.8,c,{b:.4,rim:1});spot(7.4,0,'#173b34',1,1);wire(4,3.4,7.4,3,'#173b34');spot(6,3.6,'#fffbe8');ball(.4,2.4,1.3,.8,blush);eye(2,-1.4,p.blink,'#160e1e',1,'#173b34')});
      skinwing(0,y-3.4,f,{coat:c,web:w,span:19},false);if(p.beat===2)for(let i=0;i<3;i++)ball(20+i*3,y-4+i*.3,1.4+i*.4,1.2+i*.3,sunset,{b:i*.4})},
    butterfly(p){const a=abs(p.f);bitmap(-6,-7,{d:'#40243a',o:'#f28c34',O:'#ffb65c',h:'#ffd98a',b:'#4a8fd0',w:'#fff6dc',k:'#2a1830',e:'#140c18',g:'#ffd77a'},a>.7?
      ['.....dddd...','...ddoowd...','..dooOood..g','.ddoOood..k.','dhhdood..k..','dbhhdod.kk..','.dddkkkkkek.','dbhhdod.kk..','dhhdood..k..','.ddoOod...k.','..dooowd...g','...dddd.....']:a>.35?
      ['............','............','....dddd....','..ddoowd...g','.dhooOod..k.','dbhhdod..k..','.dddkkkkkek.','dbhhdod..k..','.dhooood..k.','..dddddd...g','............','............']:
      ['.....ddd....','...ddowwd...','..doOoood..g','.ddoOodood.k','dhhdoOood.k.','dbhhdood.kk.','.ddddkkkkek.','...kkkkk.kk.','.....k.k....','............','............','............'])},
    moth(p){const c=coat('#b4dcc8','#ffffff','#2c4a5e'),d=coat('#6f93a0'),s=coat('#f2b870'),a=.36+.64*abs(p.f);
      for(const k of [-1,1]){const b=k<0?-.3:.3,q=k<0?1:.86;limb([[-3,k*2.4*a],[-7,k*4.4*a*q],[-12,k*6*a*q]],[2.8*a+.8,1.8,.6],c,{b:b-.3});
        ball(-.4,k*5*a*q,4.4,4.8*a+.6,c,{turn:-k*.4,b,m:(u,v)=>{const e=(u+.05)**2+v*v;return e<.05?coal:e<.17?s:u*u+v*v>.8?d:0}})}
      limb([[-4.6,.4],[0,0],[2.8,-.2]],[1.5,2,1.7],snow,{fur:1.4});for(const k of [-1,1])for(let i=0;i<4;i++){spot(4+i,k*(1+i*.9),'#c98f5e');spot(4.6+i,k*(1.8+i*.9),'#f0c48c')}spot(4,-.6,'#1b1024');spot(4,.6,'#1b1024')},
    bee(p){const up=abs(p.f)>.5;bitmap(-6,-7,{w:'#dff4fa',W:'#a9cfe0',y:'#ffc83c',Y:'#e2962a',k:'#3a2430',e:'#140c18',h:'#f7dc8c'},up?
      ['..ww.WW.....','..www.WW....','...wwwWW..k.','....wwW..k..','..yyky.hhk..','.kYykykyhek.','kkYykykyhhk.','..Yyky.yy...','...k.k.k....']:
      ['............','............','.wwwww....k.','wwwwwWWW.k..','..wwkyWhhk..','.kYykykyhek.','kkYykykyhhk.','..Yyky.yy...','...k.k.k....'])},
    dragonfly(p){const c=coat('#2f8fd0','#e0ffd8'),w=coat('#b4e8f0','#ffffff','#5a9ab8'),a=.62+.38*abs(p.f);
      for(const k of [-1,1])for(const [x,X,n] of [[2,3.4,9],[-.4,-3.4,8]]){const q=(k<0?1:.82)*a;limb([[x,k*.8],[mix(x,X,.5),k*n*.5*q],[X,k*n*q]],[.8,1.4,1],w,{b:k<0?-.3:.4,m:(u,v)=>u>.84?c:0})}
      limb([[0,0],[-7,.4],[-15,-.2]],[1.3,.9,.9],c,{m:u=>floor(u*8)&1?-1:0});ball(1,0,2.6,2,coat('#3fb07c'));ball(4.2,0,1.8,1.9,c);spot(4.6,-1.4,'#e0524a',2,1);spot(4.6,1,'#a8322f',2,1)},
    firefly(p){const l=p.breath?'#f6ffb0':'#d8f25c',L=p.breath?'#ffffff':'#f0ff9a';bitmap(-4,-3,{w:'#c4d8d0',W:'#8fa8a8',l,L,d:'#5a4438',D:'#3a2a30',r:'#d8503a',k:'#2a1a24'},abs(p.f)>.5?
      ['..ww.W...','...wwW.k.','.llddrk..','lLLddrr..','.lldDk...']:['.........','.wwwW..k.','.llwdrk..','lLLddrr..','.lldDk...'])},
    sprite(p){const s=coat('#f7c79e'),h=coat('#ee94d0','#ffffff','#6a2a78'),e=coat('#5fc98c','#f8ffd0','#1c4a50'),w=coat('#c8f0ff','#ffffff','#5a86c8'),f=p.f,q=sin(p.beat*PI/4),a=.55+.45*abs(f);
      for(const far of [true,false]){const k=far?2.4:0,b=far?-.7:.4;ball(-6.4+k,-6.6*a-1.4,3,6.2*a+.6,w,{turn:-.72,b,m:(u,v)=>u*u+v*v>.74?h:abs(u)<.16?-.9:0});ball(-5.4+k,1.6,2.4,3.6*a+.4,w,{turn:.7,b,m:(u,v)=>u*u+v*v>.74?h:0})}
      limb([[.2,2.4],[-2.4,6],[-4.6-q*.5,9]],[1.1,.9,.6],s,{b:-.8});limb([[1,2.4],[-.4,6.4],[-2.6+q*.5,9.8]],[1.1,.9,.6],s);
      sheet([[-1,-3],[2.4,-3],[4,2.4],[2.2,1.6],[1.6,4.4],[.2,2.4],[-1.6,4.6],[-2,1.8],[-3.8,3]],e,(i,j)=>(i+j)%3?3:4,1);
      limb([[2,-2.4],[5,-.6],[7.4,-3+q]],[.9,.8,.7],s);wire(7,-3+q,9,-7+q,'#f3dca0');spot(8,-8+q,'#fff2a0',3,1);spot(9,-9+q,'#ffffff',1,3);
      limb([[-1.6,-8],[-3.6,-5],[-5,-.6+q]],[2.8,2.2,.8],h,{b:-.4});ball(.9,-6.4,3.3,3.2,s);limb([[-2.4,-6.6],[-1,-9],[2.6,-9]],[1.5,1.8,1.3],h,{b:.5});for(let i=0;i<3;i++)spot(-2+i*2,-11,'#8fe08a',2,1);if(p.blink)spot(1.6,-6,'#6a3a5a',3,1);else{spot(1.4,-7,'#3a2050',1,2);spot(3.4,-7,'#3a2050',1,2)}spot(.6,-4.6,'#f08a94')},
    // A guest of the night, not in the field book: it lives on its branch.
    owl(p){const c=coat('#9a6244'),d=coat('#5c3a3a'),w=coat('#f0d9b0'),f=p.beat>5?1:p.beat>3?-1:0;
      if(p.act<2){bird(p,{coat:c,belly:w,quill:d,bar:c,tip:w,long:9,thick:5,span:17,chord:10.5,quills:8,fan:.5,tail:{len:6,n:4,fan:.6},face:q=>{ball(0,0,4.6,4.3,c);ball(1.6,.4,3,3.2,w);limb([[-1.4,-3],[-2.6,-6]],[1.2,.6],d);spot(2,-1,'#ffcf4a',2,2);spot(3,-1,'#1b1024',1,2);beak(3.6,1,1.8,1,coal,1)}});return}
      for(const x of [-2,1.6])limb([[x,-1.4],[x+.6,-1]],[1.2,1.1],amber);sheet([[-3,-3],[-2.6,1.6],[1,1.6],[1.6,-3]],d,3);
      limb([[0,-4.6],[0,-10]],[5.6,5],c,{m:(u,v,x,y)=>abs(v)<.62?((x+(y>>1)%2*2)%4===0&&y%2?d:w):0});for(const k of [-1,1])limb([[k*4.4,-11],[k*5.6,-6],[k*3.6,-1.4]],[1.6,2.1,.8],d,{rim:1,b:k<0?.4:0,m:u=>floor(u*7)&1?c:0});
      joint(f*.7,-15,0,1,()=>{for(const k of [-1,1])sheet([[k*2,-3],[k*5.4,-7.4],[k*5.4,-1.6]],d,k<0?4:3);ball(0,0,6.2,5,c);for(const k of [-1,1])ball(k*2.5+f*.8,.3,2.9,3,w,{b:.2});limb([[-4,-3],[0,-1.6],[4,-3]],[.9,1,.9],d);
        for(const k of [-1,1]){const x=k*2.5+f*.8;if(p.blink)wire(x-1.4,.4,x+1.2,.4,d,1);else{spot(x-1.4,-.8,'#ffcf4a',3,3);spot(x-.6+f*.5,-.6,'#1b1024',2,2);spot(x-1.4,-.8,'#fff6d0')}}sheet([[-1.2+f*.9,.8],[1.2+f*.9,.8],[f*.9,3.6]],amber,4)})},
    // The cat of the library, curled up on its shelf.
    cat(p){const c=coat('#ee984c'),d=coat('#b9583a'),w=snow,s=sin(p.beat*PI/4),up=p.head*3,b=p.breath*.35;
      limb([[-7,-3],[-11.6,-1.8],[-15.6,-2.6+s*.8],[-18.4,-6+s*1.8]],[1.9,1.8,1.6,1.1],c,{m:u=>u>.9?w:floor(u*8)&1?d:0});
      limb([[-6,-4.8-up*.5],[0,-5.6-b-up],[4,-5.2-up]],[4.5,4.9,4],c,{fur:.5,m:(u,v)=>v<.25&&floor(u*8)%2===1?d:0});ball(-5.4,-3.8,4,3.6,c,{rim:1,m:(u,v)=>v<-.1&&floor(u*4+4)%3===1?d:0});limb([[-6,-1],[-1.6,-.8]],[1,1],c,{b:.3});
      limb([[4,-4-up],[5,-1]],[2.4,1.4],w);limb([[4,-1],[8.6,-.9]],[1.3,1.3],w);spot(8.4,-1,'#c99a86');
      joint(7.4,-8.2-up*1.2-b,p.act?-.06:.12,1,()=>{const e=flick(p);ears(-1.6,-2.6,1.8,4.4,c,0,-.4);ball(0,0,5,4.3,c,{m:(u,v)=>v<-.35&&abs(u-.1)<.5&&floor(u*8+8)%2===0?d:u<-.45&&abs(v)<.4&&floor(v*7+7)%3===1?d:0});ball(2.6,1.7,2.5,1.8,w);ears(1.8,-2.6,1.8,4.6,c,blush,.4,e);spot(4,.4,'#d8606e',2,1);
        if(p.act)for(const x of [0,3.4]){spot(x,-1.4,'#9fe07a',2,2);spot(x+1,-1.4,'#1b1024',1,2)}else{wire(-.8,-.2,1,-.2,d,0);wire(3.4,-.6,4.6,-.6,d,0)}wire(5,2,8,1.4,'#fff5e2');wire(5,2.8,7.6,3,'#fff5e2')})},
    drone(p){const c=coat('#dfe8ee','#ffffff','#1c3558'),d=coat('#3f6684','#d0f4ff','#12233e'),o=coat('#f2a23c'),f=p.f,y=-abs(f)*.6,n=p.beat;
      const rotor=(x,Y,b)=>{limb([[x*.4,y-1],[x,Y]],[1.3,1],d,{b});ball(x,Y-1,1.7,1.7,o,{b});wire(x-7,Y-3,x+7,Y-3,b?'#6f94aa':'#9cc0d2');const e=[-5,-1,3,0][n&3];wire(x+e-2,Y-3,x+e+2,Y-3,'#ffffff')};
      rotor(9,y-5.6,-1);rotor(-7,y-5.6,-1);limb([[-5,y+.4],[4.6,y+.4]],[4.2,4.4],c,{m:(u,v)=>v>.45?d:0});limb([[-5,y-1.6],[1,y-2]],[1,1],o);ball(5,y+.6,3,2.9,coat('#17324e','#5fd8e8'),{rim:1});if(p.blink)wire(4,y+.6,7,y+.6,'#8bfff0');else ball(5.6,y+.4,1.5,1.5,coat('#7ff2e2','#ffffff'));
      for(const x of [-4,3]){limb([[x,y+4],[x-1.4,y+7.4]],[.7,.7],d);wire(x-4,y+8,x+1.4,y+8,d,3)}rotor(12,y-2.6,0);rotor(-10.4,y-2.6,0);spot(-8,y+.4,p.breath?'#ff6a5a':'#7a2a34',2,2)},
    crane(p){const c=coat('#d9dce2','#ffffff','#3a3f5c'),d=coal,l=coat('#5a4a56'),y=-p.f*1.6;
      for(const k of [1.4,0])limb([[-9,y+1.6-k*.5],[-17,y+2.4-k],[-25,y+3.4-k]],[1.1,.7,.6],l,{b:k?-.8:.2});
      bird(p,{coat:c,belly:c,quill:c,tip:d,sweep:.04,long:10.5,thick:4,span:23,chord:10,quills:9,fan:.5,tail:{len:6,n:4,fan:.5,coat:d},
        face:q=>{limb([[-2.4,2],[3,1.4],[8,-.6],[13,-1.4]],[2.6,1.7,1.4,1.3],c,{m:(u,v)=>u>.35&&v>0?d:0});ball(14.6,-1.8,2.3,1.9,c,{m:(u,v)=>v>.3?d:0});spot(13.6,-3.6,'#d8432e',3,1);beak(16.4,-1.6,6.4,1,coat('#c9a06a'));eye(15,-1.8,q.blink,'#1b1024')}})},
    gargoyle(p){const c=coat('#6d727b','#d9dee4','#14151b'),d=coat('#474b54','#a5abb5','#0b0c11'),w=coat('#51545e','#aab0ba','#0d0e13'),crack=(u,v)=>hash(floor(u*6),floor(v*4+4),7)>.82?-1.1:0;
      const head=()=>{for(const k of [1.8,0])limb([[-1.6+k,-3.4],[-4.4+k,-6.4],[-3.6+k,-9.6]],[1.4,1.1,.5],bone,{b:k?-1.4:-.4});ears(-3.4,-1,1.6,5,d,0,-3.4);ball(0,0,4.7,4.1,c,{m:crack});limb([[2,1],[6.6,2]],[2.7,1.7],c,{m:crack});limb([[2,-1.8],[5.6,-1]],[1.2,.8],d,{b:.2});wire(3.6,3.2,8,3,'#14151b');spot(5,3,'#e4dfd0',1,2);spot(7,2.8,'#e4dfd0');if(p.blink)spot(2.6,-.6,'#3a2a22',2,1);else{spot(2.6,-.8,'#ffa53c',2,2);spot(3.4,-.8,'#fff0b0')}};
      if(p.act>1){ // it crouches on a ledge like any other statue
        for(const k of [2.4,0])sheet([[-2+k,-13],[-7+k,-21],[-10+k,-12],[-9.4+k,-4],[-5+k,-5]],w,(i,j)=>(i+j)%6===0?1:k?2:3,1);limb([[-3,-3],[-8,-1.4],[-12,-2.4]],[1.4,1,.6],c);
        limb([[-1,-4.6],[0,-10],[2.4,-13]],[4.4,4.8,3.6],c,{m:crack});for(const [x,b] of [[3.6,-1],[-.6,.2]]){limb([[x-1.4,-4],[x+3,-5.6],[x+2.4,-1.2]],[2.8,2,1.3],c,{b,rim:1});for(let i=0;i<3;i++)spot(x+1.6+i*1.4,-1,'#d9d3c2')}
        for(const [x,b] of [[4.6,-1],[2.6,.2]])limb([[x-.6,-12],[x+2.4,-8],[x+2,-2]],[1.7,1.3,1.1],c,{b,rim:!b});joint(4.4,-16.4+(p.act===3?2:0),p.act===3?.4:.1,1,head);return}
      const f=p.f,y=-f*2,s=sin(p.beat*PI/4);skinwing(.6,y-4,f,{coat:c,web:w,span:23},true);limb([[-6,y+1],[-12,y+3.6+s],[-18,y+3-s*1.4]],[2.4,1.5,.7],c,{m:crack});sheet([[-17,y+3-s*1.4],[-22,y-.6-s*2],[-21.6,y+5-s*2]],d,3,1);
      for(const [X,k] of [[-3,1],[4.6,1],[-5,0],[3,0]]){limb([[X,y+2.6],[X-1.6,y+6],[X-3.4,y+8.4+s*.4]],[2.1,1.4,1],c,{b:k?-1.1:0});for(const n of [0,2])spot(X-4.4+n,y+9,'#d9d3c2')}
      limb([[-6,y+.6],[0,y+.8],[5.4,y-1.6]],[3.8,5,4.4],c,{m:crack});joint(9,y-5.6,.08,1,head);skinwing(0,y-3.4,f,{coat:c,web:w,span:23},false)},
    wisp(p){ // a small soul in a pale flame
      const c=coat('#7fc4c0','#f4ffff','#173848'),d=coat('#3f8f9c','#c8fff8','#0f2a3c'),w=coat('#e4ded0','#ffffff','#2c3a44'),T=p.beat*PI/4,q=sin(T);
      limb([[0,2],[-5,3+q],[-11,1.4-q*1.4],[-17,3+q*2]],[5.4,3.6,2,.6],d,{m:(u,v,x,y)=>u>.6&&(x+y&1)?false:0});
      for(const [x,n,k] of [[-3.4,8,0],[0,12,1],[3.2,7,2]])limb([[x,-1],[x-1.4+sin(T+k)*.8,-n*.7],[x-3-sin(T+k)*1.4,-n]],[3,1.8,.5],k&1?c:d,{b:.4});
      ball(0,0,6.6,6,c,{m:(u,v)=>u*u+v*v>.8?d:.6});ball(1,.2,4.4,4,w,{rim:1});limb([[1.4,3],[3.6,3.4]],[1.7,1.3],w,{b:-.3});
      for(const x of [.2,3.6]){spot(x,-.8,'#14222e',2,3);if(!p.blink)spot(x+(side>0?1:0),0,'#8bfff0')}spot(2.6,2,'#14222e');for(let i=0;i<3;i++)spot(1+i*1.4,4,'#14222e',1,1);
      for(let i=0;i<4;i++){const k=((p.beat+i*2)%8)/8;spot(-4+i*3-k*4,-5-k*11,k<.5?'#d8fff6':'#6fb8b8')}},
    jelly(p){const c=coat('#a884ec','#ffffff','#241858'),d=coat('#6a58c8','#e0d4ff','#160f40'),k=coat('#f0a0d8','#ffffff','#5a2a7a'),a=p.f*.5+.5,w=9.6-a*2,h=7+a*2.4,T=p.beat*PI/4;
      for(let i=0;i<6;i++){const x=(i-2.5)*w*.3,s=q=>sin(T-q*2+i*.9)*(1+q*1.4);limb([[x,1],[x*.86+s(.5),6+a*2],[x*.7+s(1),12+a*2.4],[x*.6+s(1.6),18-(i%3)*2.4+a*3]],[.9,.8,.7,.45],i&1?k:d,{b:i&1?.4:-.2})}
      for(const x of [-2.4,1.6])limb([[x,1],[x+sin(T+x)*1.6,7],[x-sin(T+x)*1.4,12]],[1.9,1.5,.6],k,{fur:1.2});
      ball(0,0,w,h,c,{m:(u,v)=>v>.3?false:v>.12?((floor(u*9)&1)?d:k):u*u+v*v>.8?d:abs(u+.35)<.12&&v<-.2?1.6:0});for(const [x,y] of [[-3.6,-3],[.4,-4.6],[4,-2.6]])ball(x,y,1.3,1,k,{b:.9})},
    colibri(p){const c=coat('#25b0a0','#eafff0','#0d3444'),d=coat('#4f7f9c','#e0fbff','#132540'),o=coat('#f2a23c'),f=p.f,y=-abs(f)*.5;
      const blade=(k,b)=>{const T=[-6-abs(f)*2,y-3-f*9*k];limb([[1,y-2],[mix(1,T[0],.5),mix(y-2,T[1],.5)-.6],T],[1.6,2.1,.8],coat('#a8f0f4','#ffffff','#2f6f98'),{b,m:u=>floor(u*7)&1?-1:0});limb([[1.6,y-2],T],[.7,.5],d,{b})};
      blade(.82,-1);limb([[-4,y+2],[-9,y+4.4],[-13,y+5]],[1.6,1.3,.8],d,{m:u=>floor(u*8)&1?1:-.6});limb([[-4.4,y+1.6],[0,y-.4],[3.6,y-3]],[2,3.4,2.7],c,{m:(u,v)=>v>.3?coat('#e4e9ee','#ffffff','#1c3558'):abs(u-.5)<.05?-2:0});ball(.4,y+.6,1.2,1.2,o,{rim:1});
      ball(5.6,y-5,3.1,2.8,c,{m:(u,v)=>v>.4?o:0});limb([[8,y-4.8],[15,y-4]],[.8,.45],d);p.blink?spot(6,y-6,'#0d3444',2,1):(spot(6,y-6,'#8bfff0',2,2),spot(6,y-6,'#ffffff'));blade(1,.3)}
  };

  // ---- Water: y=0 is the surface --------------------------------------------------------------------
  function fish(p,o){
    const w=x=>sin(p.phase*tau-x*.14)*(.4+max(0,-x)*.1)*(o.sway||1),L=o.long,H=o.high,y=o.deep??-2.4,n=7,P=[],Q=[];
    for(let i=0;i<n;i++){const u=i/(n-1),x=mix(-L,L,u);P.push([x,y+w(x)]);Q.push(max(.8,H*(sin(PI*(u*.86+.1))**.75)*(u<.2?.6+u*2:1)))}
    const e=[-L,y+w(-L)],T=o.tail,s=w(-L-T.len)*1.4;
    for(const k of [-1,1])sheet([[e[0]+1.4,e[1]-1],[e[0]-T.len*.5,e[1]+k*T.high*.7+s*.5],[e[0]-T.len,e[1]+k*T.high+s],[e[0]-T.len*.62,e[1]+k*T.high*.3+s*.7],[e[0]+1.4,e[1]+1]],T.coat||o.fin,(i,j)=>(i+j)&1?3:4,1);
    if(o.back)sheet([[L*.34,y-H*.7],[L*.05,y-H-o.back],[-L*.3,y-H-o.back*.72+w(-3)],[-L*.62,y-H*.5+w(-6)]],o.fin,(i,j)=>i%3?3:1,1);
    limb([[0,y+H*.7],[-3,y+H*.9+2]],[1.5,.7],o.fin,{b:-.8});
    limb(P,Q,o.coat,{m:(u,v,x,Y)=>v>(o.split??.45)?o.belly:o.mark?.(u,v,x,Y)??((x+(Y&1)*2)%4===0&&v<.3&&u<.76&&u>.1?-.8:0)});
    const h=[L*.62,y+w(L*.6)];wire(h[0]-1,h[1]-H*.42,h[0]-1.4,h[1]+H*.42,o.coat,1);
    const f=sin(p.phase*tau+1);limb([[L*.3,y+H*.3],[L*.3-3.4,y+H*.6+1+f*1.4]],[1.5,.7],o.fin,{b:.4,rim:1});o.over?.(h,w);
    eye(h[0]+1,h[1]-1,p.blink,'#160e1e');
  }
  // Water birds: hull of feathers, folded wing, tail, neck and head. calm 1 dabbles, 2 preens.
  function floater(p,o){
    const b=sin(p.beat*PI/4)*.5,L=o.long,H=o.high,y=-H*.55-b*.6,dab=p.act===1&&!o.neck,w=sin(p.beat*PI/2);
    if(dab){ // tail up, head under water
      limb([[0,2],[0,-H*1.5]],[H*.9,H*.95],o.coat,{m:(u,v)=>u>.98?false:0,fur:.6});limb([[0,-H*1.7],[-1,-H*2.5-b]],[H*.6,.8],o.tail||o.coat,{b:.4});for(const x of [-3,2])limb([[x,-1],[x-3+w*x*.4,-3.4]],[1,1.4],o.feet);limb([[-H*.5,-1],[-1,-H*1.5]],[H*.35,H*.3],o.wing,{rim:1});return;
    }
    limb([[-L*.8,y-H*.2],[-L*1.15,y-H*.62-b*.4]],[H*.5,.8],o.tail||o.coat);
    limb([[-L*.72,y],[0,y+H*.16],[L*.66,y]],[H*.66,H,H*.78],o.coat,{m:(u,v)=>v>.9?false:o.mark?.(u,v)||0,fur:.4});
    for(let j=2;j>=0;j--)limb([[L*.36-j*.6,y-H*.22+j*1.4],[-L*.3,y-H*.24+j*1.5],[-L*.92+j*2.4,y-H*.5+j*1.3]],[H*.42,H*.46,.8],o.wing,{b:j?-.5*j+.2:.3,rim:1});
    if(o.gleam)limb([[-L*.1,y+H*.1],[-L*.5,y-.2]],[1,.9],o.gleam);
    const n=o.neck,B=[L*.68,y-H*.3];
    if(n){
      const pre=p.act===1,N=pre?[-L*.06,y-H*1.4+w*.8]:[L*.98,y-n+(p.act?1:0)-b*.4];
      limb(pre?[B,[L*.95,y-n*.62],[L*.62,y-n*.98],[L*.16,y-n*.8],N]:[B,[L*1.06,y-n*.28],[L*.62,y-n*.66],[L*.66,y-n*.96],N],[H*.5,H*.36,H*.3,H*.29,H*.3],o.coat,{rim:1});
      joint(N[0],N[1],pre?2.3:.16,1,()=>o.face(p));
    }else{const N=[L*.86+(p.beat%4===1?.6:0),y-H*1.24-b*.3];limb([B,N],[H*.62,H*.5],o.neckCoat||o.coat);if(o.ring)limb([[mix(B[0],N[0],.5)-H*.5,mix(B[1],N[1],.5)],[mix(B[0],N[0],.5)+H*.5,mix(B[1],N[1],.5)+.6]],[.7,.7],o.ring);joint(N[0],N[1],0,1,()=>o.face(p))}
  }
  const water={
    duck(p){const g1=coat('#2c8a62','#d8ffb0','#0f2a38');floater(p,{long:9.6,high:5.4,coat:coat('#cfc4b8'),wing:coat('#8f7f7a'),tail:coal,feet:amber,mark:(u,v)=>u>.76?coat('#7a4636'):0,neckCoat:g1,ring:snow,gleam:coat('#4a7ae0','#ffffff'),
      face:q=>{ball(0,0,3.9,3.5,g1);limb([[2.6,.8],[6.8,1.6]],[1.6,1.2],amber,{rim:1});eye(1.2,-.4,q.blink,'#0d0a16')}})},
    duckling(p){const c=coat('#f7cf4e'),d=coat('#a8783e');floater(p,{long:5.4,high:3.6,coat:c,wing:coat('#e8b440'),feet:amber,mark:(u,v)=>v<-.5?d:0,face:q=>{ball(0,0,3,2.8,c,{m:(u,v)=>v<-.45?d:0});limb([[2,.8],[4.6,1.2]],[1.1,.8],amber,{rim:1});eye(.6,-.2,q.blink,'#0d0a16')}})},
    swan(p){const c=coat('#f4f1ee','#ffffff','#4a5688');floater(p,{long:14.5,high:7,neck:19,coat:c,wing:coat('#ffffff','#ffffff','#6a78b0'),tail:c,feet:coal,face:q=>{ball(0,0,3.5,2.9,c);limb([[2.6,.6],[7.6,1.8]],[1.5,1],coat('#ee8434'),{rim:1});ball(2.6,-.6,1.1,1,coal);limb([[1.4,.2],[3,.4]],[.7,.7],coal);eye(.6,-.4,q.blink,'#0d0a16')}})},
    koi(p){const w=coat('#fbeee2'),r=coat('#ee5c30');fish(p,{long:10.5,high:4.3,coat:w,belly:w,fin:coat('#ffc9a8'),back:2.4,tail:{len:8.5,high:5,coat:coat('#ffd2b4')},mark:(u,v)=>{const n=v<.34-.3*hash(floor(u*13),2);return n&&(u>.16&&u<.36||u>.5&&u<.7||u>.82)?r:0},over:h=>{wire(h[0]+4,h[1]+1,h[0]+5,h[1]+3,'#d87a4e')}})},
    perch(p){const c=coat('#6aa856','#f8ffb8');fish(p,{long:9.4,high:4.6,coat:c,belly:coat('#f2e4b0'),fin:coat('#e0643a'),back:4,tail:{len:5.6,high:4.4},mark:(u,v)=>floor(u*11)%2===1&&v<.4&&u<.82?coat('#2f5c48'):0})},
    carp(p){const c=coat('#b07a44');fish(p,{long:11.5,high:5.4,coat:c,belly:coat('#f0d49a'),fin:coat('#9a5a3e'),back:2.8,tail:{len:6.6,high:5.2},mark:(u,v,x,y)=>u>.08&&u<.76&&(x+(y&1)*2)%4===0?1:u>.08&&u<.76&&(x+(y&1)*2)%4===1?-.9:0,over:h=>{wire(h[0]+4,h[1]+1.4,h[0]+6,h[1]+3.6,'#f0d49a')}})},
    ray(p){const c=coat('#7a6cc0','#f0e4ff'),s=coat('#c8c0f4'),f=sin(p.phase*tau),y=-2,q=f*3.4;limb([[-6,y],[-14,y+1-f],[-23,y-1+f*2]],[1.6,.9,.55],c);
      sheet([[9,y],[2,y-6],[-4,y-11-q],[-6.4,y-5.4-q*.4],[-8,y]],c,(i,j)=>hash(i>>1,j>>1,2)>.85?5:2,1);sheet([[9,y],[2,y+4.4],[-4,y+7+q],[-7,y+3.4+q*.4],[-8,y]],c,(i,j)=>hash(i>>1,j>>1,2)>.85?5:3,1);
      limb([[-7,y],[0,y-.4],[8,y]],[1.6,4.2,1.8],c,{m:(u,v)=>hash(floor(u*8),floor(v*4),9)>.82?s:0});for(const k of [-2.4,1.8]){ball(5.4,y+k,1.3,1.2,s);p.blink||spot(5.6,y+k-.4,'#160e1e')}},
    seahorse(p){const c=coat('#f2b63c','#fff8c8','#6a2a30'),d=coat('#e07a3a'),f=sin(p.beat*PI/4),y=-1-f*.7;
      limb([[1,y-9],[2.6,y-5],[1,y-.6],[-.8,y+3],[.4,y+6.4],[3.6,y+6.6],[4.6,y+4],[2.8,y+3.2]],[3.4,3.3,2.4,1.7,1.4,1.1,.9,.7],c,{m:u=>floor(u*18)&1?-.8:0});
      sheet([[-1.4,y-9],[-7,y-10+f],[-7.4,y-6-f],[-1,y-5]],d,(i,j)=>j&1?4:2,1);limb([[.4,y-11],[1.4,y-14.4]],[3,2.5],c);
      joint(2,y-17,.16,1,()=>{for(let i=0;i<4;i++)limb([[-2+i*1.3,-2.4],[-3.4+i*1.6,-5.4+abs(i-1)*.6]],[.8,.55],d);ball(0,0,3.5,3.1,c);limb([[2.6,.8],[8,1.8]],[1.4,1],c);ball(8.4,1.8,1.1,1.4,c,{b:.4});eye(.8,-.6,p.blink);spot(-1,1.6,'#e07a3a',2,1)})},
    eel(p){const c=coat('#3f8fa8','#e8ffd8'),b=coat('#d8f0c0'),P=[],Q=[];for(let i=0;i<9;i++){const u=i/8,x=mix(-21,11,u);P.push([x,-2.4+sin(p.phase*tau-u*7.4)*(3.2-u*2)]);Q.push(.8+min(1,u*2.6)*2.1)}
      limb(P.map(([x,y])=>[x,y-2]),Q.map(n=>n*.8),coat('#2c6a90'),{b:.2});limb(P,Q,c,{m:(u,v)=>v>.35?b:hash(floor(u*22),floor(v*2),3)>.72?-1:0});const [x,y]=P[8];ball(x+1.4,y,3.2,2.7,c);wire(x+2,y+1.4,x+5,y+1,'#1c4458');eye(x+2,y-1,p.blink);limb([[x-3,y+.6],[x-5,y+2.4]],[1.2,.6],b)},
    puffer(p){const c=coat('#e8b84a','#fff8d0'),b=coat('#fdf2da'),f=sin(p.phase*tau),n=8.2+p.breath*.7,y=-3;sheet([[-7,y-1],[-12,y-3.6+f*1.4],[-12.4,y+3+f*1.4],[-7,y+1]],coat('#e07a3a'),(i,j)=>j&1?4:3,1);
      for(let i=0;i<16;i++){const a=i/16*tau;wire(cos(a)*(n-1),y+sin(a)*(n-2),cos(a)*(n+2),y+sin(a)*(n+.8),c,2);spot(cos(a)*(n+2),y+sin(a)*(n+.8),'#fff6dc')}
      ball(0,y,n,n*.88,c,{m:(u,v)=>v>.28?b:hash(floor(u*4),floor(v*4),4)>.66?coat('#8a5a3c'):0});for(let j=0;j<3;j++)for(let i=0;i<4;i++)spot(-5+i*3+(j&1),y-4+j*3.4,'#fff6dc');limb([[-1,y+1],[-4,y+2+f*1.8]],[1.8,1],coat('#e07a3a'),{rim:1});ball(7.6,y+1,1.5,1.4,coat('#f0a08a'),{rim:1});spot(8,y+1,'#7a2f3a');ball(4,y-2.6,2.2,2.2,snow,{rim:1});if(p.blink)wire(3,y-2,6,y-2,'#8a5a3c');else spot(4,y-4,'#160e1e',2,3)},
    whale(p){const c=coat('#3f7fc0','#e8fbff','#14204c'),b=coat('#dcecf4'),f=sin(p.beat*PI/4),y=-5+f*.6;
      limb([[-13,y+1],[-19,y-2-f],[-22,y-5-f*1.6]],[3.6,2.2,1.5],c);for(const k of [-1,1])sheet([[-21,y-5-f*1.6],[-24+k*4,y-11-f*2],[-23+k*7,y-9-f*2],[-21+k*2,y-4-f*1.6]],c,k>0?2:4,1);
      limb([[-12,y+1.4],[-3,y],[7,y],[13,y+1]],[4.4,7.6,8.4,6],c,{m:(u,v)=>v>.36?(floor(v*14)&1?b:-.4):hash(floor(u*16),floor(v*7),3)>.9?1.2:0});limb([[6,y+3.6],[13,y+3.4],[17.4,y+1]],[1,.8,.6],coat('#1d3a70'));limb([[2,y+5],[-2,y+9+f]],[2.5,1.2],c,{rim:1});ball(-6,y-7,2.4,1.5,c);
      eye(11,y+.4,p.blink,'#0d0a16');ball(8.6,y+2.6,1.4,.8,coat('#f0a0b0'));if(p.act===3)for(let i=0;i<14;i++){const q=(i*.37+p.beat/8)%1,k=(i%7-3);spot(6+k*q*2.6,y-9-22*q*(1.25-q)-2,q>.7?'#8fdcf4':'#e8fbff',i%3?1:2,2)}},
    salamander(p){const c=coat('#2f2a3e','#c0c8ff','#0a0614'),s=coat('#f6b42e'),w=x=>sin(p.phase*tau-x*.3)*(.5+max(0,-x)*.13);limb([[-5,-2+w(-5)],[-11,-2+w(-11)],[-17,-2.4+w(-17)]],[2.6,1.9,.7],c,{m:(u,v)=>hash(floor(u*4),0,4)>.4&&abs(v)<.6?s:0});
      const leg=(x,k)=>{const q=sin(p.phase*tau+x)*1.8;limb([[x,-2],[x-1.4+q,-2+k*4.4]],[1.3,.8],c,{b:k<0?-.8:0});spot(x-2+q,-2+k*5,'#f6b42e',2,1)};leg(-4,-1);leg(4,-1);limb([[-5,-2+w(-5)],[0,-2.2+w(0)],[6,-2.2]],[3,3.5,2.7],c,{m:(u,v)=>hash(floor(u*6),floor(v*1.6),8)>.52&&abs(v)<.8?s:0});leg(-4,1);leg(4,1);ball(9,-2.6,4,3.3,c,{m:(u,v)=>v<-.25&&u<.2?s:0});wire(9,-1,12.4,-1.6,'#6a5a86');ball(9.6,-4.6,1.3,1.2,s);p.blink||spot(9.6,-5,'#160e1e')},
    lamprey(p){const c=coat('#a9a0a6','#f8f4f2','#241f2a'),b=coat('#d8cfca'),m=coat('#7a2f3a','#e08a86','#23090f'),P=[],Q=[];for(let i=0;i<9;i++){const u=i/8;P.push([mix(-23,10,u),-2.4+sin(p.phase*tau-u*7)*(3.4-u*2.2)]);Q.push(.8+min(1,u*2.2)*2.4)}
      limb(P.slice(0,6).map(([x,y])=>[x,y-2.4]),Q.slice(0,6).map(n=>n*.8),coat('#6c646e'),{b:.2,m:u=>floor(u*18)&1?-.7:0});limb(P,Q,c,{m:(u,v)=>v>.4?b:hash(floor(u*20),floor(v*2),5)>.78?-.9:0});const [x,y]=P[8];
      for(let i=0;i<4;i++)spot(x-7+i*1.9,y+.4,'#2a1a24',1,1);ball(x+2.4,y+.2,3,3.4,c);ball(x+4,y+.4,1.9,2.9,m,{rim:1});ball(x+4.2,y+.4,.9,1.4,coat('#1a070c','#3a1a20','#0a0305'));for(const n of [-2,0,2])spot(x+4,y+n,'#f2ead6');p.blink||(spot(x+.6,y-1.6,'#120d16',2,2),spot(x+.6,y-1.6,'#e8f4ff'))},
    angler(p){const c=coat('#454a7c','#cfd8ff','#0d0c24'),s=sin(p.phase*tau),e='#c8fff0';fish(p,{long:9.4,high:6.4,coat:c,belly:coat('#8a86b8'),fin:coat('#6a5aa8'),back:3,split:.5,tail:{len:6.4,high:5},mark:(u,v)=>hash(floor(u*10),floor(v*5),3)>.82?-1.1:0,
      over:h=>{limb([[h[0]-4,h[1]-4],[h[0]-1,h[1]-10+s*.6],[h[0]+5,h[1]-11+s],[h[0]+7.6,h[1]-8+s]],[.8,.6,.55,.5],c,{b:.6});ball(h[0]+8,h[1]-6.4+s,2.2,2.2,coat('#8af0ff','#ffffff','#2a6a9c'),{b:.9});spot(h[0]+7.4,h[1]-7+s,'#ffffff',2,2);limb([[h[0]-1,h[1]+2.6],[h[0]+4,h[1]+1.8]],[1.1,.9],coat('#17122c'));for(let i=0;i<4;i++)spot(h[0]-1+i*1.6,h[1]+1+(i&1),i&1?e:'#f4f0ff',1,2)}})}
  };

  // ---- From a pose to the map -----------------------------------------------------------------------
  // [size, length of a step in the drawing, way of moving]
  const build={
    stag:[.86,13],fawn:[.88,9],ram:[.82,9],boar:[.84,9],fox:[.86,10],wolf:[.86,13],bear:[1,11],badger:[.86,7],raccoon:[.84,7],panda:[.86,7],otter:[.86,6.5],
    hare:[.86,19,'hop'],squirrel:[.8,14,'hop'],frog:[.84,18,'hop'],slime:[.84,15,'hop'],hedgehog:[.82,4],mole:[.96,6],snail:[.76,6],mushroom:[.84,4],golem:[.84,7],
    snowsprite:[.86,0],gecko:[.8,7],tortoise:[.84,5],axolotl:[.82,5],beetle:[.8,4],crab:[.8,6],robot:[.84,6],
    grim:[.88,13],bonestag:[.88,13],plaguerat:[.9,6],lynx:[.86,11],leafling:[.92,5],spider:[.86,5],crystalback:[.88,7],robodog:[.84,11],holocat:[.88,9],
    finch:[.72],bluejay:[.78],kingfisher:[.78],raven:[.8],swallow:[.76],kestrel:[.82],phoenix:[.78],bat:[.8],wyvern:[.76],drake:[.76],
    butterfly:[.9],owl:[.86],cat:[.84],moth:[.84],bee:[.8],dragonfly:[.84],firefly:[.7],sprite:[.9],drone:[.84],crane:[.86],gargoyle:[.84],wisp:[.9],jelly:[.9],colibri:[.86],
    duck:[.8],duckling:[.84],swan:[.84],koi:[.86],perch:[.76],carp:[.82],ray:[.84],seahorse:[.84],eel:[.82],puffer:[.76],whale:[1],salamander:[.8],lamprey:[.84],angler:[.88]
  };
  // How fast they go on their own account, in pixels a second.
  const legs={hare:58,fox:60,wolf:60,squirrel:52,stag:50,fawn:50,ram:38,boar:44,raccoon:36,panda:34,badger:30,otter:36,robot:32,gecko:34,frog:34,slime:28,crab:26,hedgehog:22,beetle:20,mushroom:20,mole:20,axolotl:18,golem:18,tortoise:9,snail:5,grim:56,bonestag:44,plaguerat:36,lynx:56,leafling:22,spider:34,crystalback:20,robodog:46,holocat:46};
  // Beats of the wings in a second. The big ones rest on spread wings between two series.
  const beats={wyvern:1.05,phoenix:1.2,drake:1.9,kestrel:1.7,raven:1.7,bluejay:2.6,kingfisher:3.6,finch:3.6,swallow:3,bat:3.4,butterfly:3.2,moth:4.6,sprite:4.4,bee:9,dragonfly:9,firefly:8,drone:3,crane:1.4,gargoyle:1.3,wisp:1,jelly:.8,colibri:8};
  const gliders=new Set(['wyvern','phoenix','kestrel','raven','drake','swallow','crane','gargoyle']),tiny=new Set(['butterfly','moth','bee','dragonfly','firefly']);
  const tailed=new Set(['stag','fox','squirrel','raccoon','panda','bonestag','plaguerat','crystalback','grim']); // the shadow is that of the body alone
  // These carry a light of their own: its strength at dusk and its colour.
  const glows={firefly:[1,'#e8ff7a'],phoenix:[.8,'#ffa53c'],sprite:[.8,'#ffc8f4'],slime:[.45,'#5cf0cc'],snowsprite:[.45,'#a8e8ff'],robot:[.35,'#8bfff0'],drone:[.35,'#8bfff0'],moth:[.3,'#d8fff0'],golem:[.3,'#7df3ff'],wisp:[.9,'#a8fff0'],jelly:[.8,'#c9a0ff'],holocat:[.6,'#7df3ff'],spider:[.25,'#8af0ff'],crystalback:[.3,'#a8d8ff']};
  const models=new Map(),prints=new Map();
  let nextShade=0;
  const keep=(map,key,value,most)=>{if(map.size>=most)map.delete(map.keys().next().value);map.set(key,value);return value};
  function model(k,p,left){
    const key=[k,left?1:0,p.tilt||0,p.go,p.fast?1:0,p.phase,p.head,p.beat,p.blink?1:0,p.act,p.f].join();
    const known=models.get(key);if(known)return known;
    const size=build[k][0],kind=land[k]?land:wings[k]?wings:water;
    cell.fill(0);owner.fill(0);mine=[];part=1;side=left?-1:1;stack=[size,0,0,size,X0,kind===wings?52:Y0];grow=size;turned=0;
    // A leaping fish turns as a whole.
    if(p.tilt){const c=cos(p.tilt)*size,n=sin(p.tilt)*size;stack=[c,n,-n,c,X0,Y0];turned=p.tilt}
    kind[k]({...p,breath:p.beat<4?1:0});
    const out=finish(tiny.has(k));out.y-=kind===wings?52:Y0;out.key=key;out.x-=X0;
    for(let i=0;i<out.runs.length;i+=4){out.runs[i]-=X0+out.x;out.runs[i+1]-=(kind===wings?52:Y0)+out.y}
    // The drawing looks to the right and is mirrored here, its light still comes from the left.
    if(left){for(let i=0;i<out.runs.length;i+=4)out.runs[i]=out.w-out.runs[i]-out.runs[i+2];out.x=1-out.x-out.w}
    return keep(models,key,out,900);
  }
  function stamp(m,x,y){
    const ink=c=>shade?GuildWeather.dye(colors[c],shade):colors[c];
    if(typeof document==='undefined'||!g.drawImage){for(let i=0;i<m.runs.length;i+=4){g.fillStyle=ink(m.runs[i+3]);g.fillRect(x+m.x+m.runs[i],y+m.y+m.runs[i+1],m.runs[i+2],1)}return}
    if(shade)shade.mark??=++nextShade;
    const key=m.key+'/'+(shade?.mark||0);let c=prints.get(key);
    if(!c){
      c=document.createElement('canvas');c.width=m.w;c.height=m.h;const d=c.getContext('2d');
      for(let i=0;i<m.runs.length;i+=4){d.fillStyle=ink(m.runs[i+3]);d.fillRect(m.runs[i],m.runs[i+1],m.runs[i+2],1)}
      keep(prints,key,c,420);
    }
    g.imageSmoothingEnabled=small;g.drawImage(c,x+m.x,y+m.y);
  }
  let small=false;
  // The state of an animal, in steps that can be drawn once and kept.
  const seeds=new Map(),seedOf=k=>{let n=seeds.get(k);if(n===undefined)seeds.set(k,n=hash(k.length,k.charCodeAt(0),k.charCodeAt(1)));return n};
  const notch=(v,n)=>((floor(v*n)%n)+n)%n/n;
  function pose(k,t,o={}){
    const s=seedOf(k),n=t/3.1+s*7,u=n-floor(n),blink=u<.05||u>.1&&u<.14&&floor(n)%3===0,beat=((floor(t*(o.act===1?7:3.4)+s*8)%8)+8)%8;
    const p={go:o.go?1:0,fast:!!o.fast,phase:0,head:round((o.head||0)*3)/3,beat,blink,act:o.act||0,f:0};
    if(land[k]){p.phase=o.go?notch(o.phase||0,12):0;if(p.go&&k!=='snowsprite')p.beat=beat&1?4:0}
    else if(wings[k]){
      const w=t*beats[k]+s*3,rest=gliders.has(k)&&sin(t*.9+s*20)>.1,q=notch(w,tiny.has(k)?4:8);
      // The stroke down is stronger and shorter than the way back up.
      p.f=rest?-.1:round((q<.45?cos(q/.45*PI):-cos((q-.45)/.55*PI))*10)/10;
      if(k==='butterfly'&&sin(t*1.7+s)>.55)p.f=.9;if(k==='drone')p.f=0;
      if(tiny.has(k))p.beat=beat&4;
    }else p.phase=notch(t*(k==='eel'?.8:k==='ray'?.55:1.15)+s,8);
    return p;
  }
  const strideOf=(k,fast)=>{const [size,step,way]=build[k];return way==='hop'?step*size:step*size*(fast?3.4:1.62)};
  // One animal on the ground, with everything that stands in front of it left in front.
  function walker(kit,v,k,x,y,facing,t,o={}){
    if(!v.covers({x,y}))return;
    const way=build[k][2],p=pose(k,t,o);
    // A leap covers its ground in the air, not while the feet are still down.
    if(way==='hop'&&o.go){const f=p.phase;x+=facing*(soft((f-.12)/.7)-(o.phase-floor(o.phase)))*strideOf(k)}
    x=round(x);y=round(y);const m=model(k,p,facing<0),hidden=GuildPaths.behind(g,x+m.x+m.w/2,y,m.w+4,m.h+8);
    light(kit,v,k,x,y-m.h*.45,t);
    shade=heaven?GuildWeather.tint(heaven,now,x,y,glows[k]?.[0]||0,muted(k)):null;
    const high=way==='hop'&&o.go?sin(PI*clamp((p.phase-.12)/.7,0,1)):0,w=round(m.w*(tailed.has(k)?.34:.42)-high*3),X=x+round(k==='snowsprite'?0:(m.x+m.w/2)*.35);
    g.fillStyle='#150c2458';g.fillRect(X-w,y-1,w*2,2);g.fillRect(X-w+3,y-2,w*2-6,4);
    stamp(m,x,y-(k==='snowsprite'?2+round(1.4*sin(t*1.8)):0));
    if(hidden)g.restore();shade=null;
  }
  function light(kit,v,k,x,y,t){
    const own=glows[k];if(!own||!kit?.light)return;
    const dark=max(heaven?.weight?.('night',now)||0,cave*.7,.18);if(dark<.05)return;
    kit.light(round(x),round(y),round((tiny.has(k)?13:22)+2*sin(t*2.6+x*.1)),own[1]+round(clamp(dark*own[0]*(.42+.1*sin(t*3+y)),0,1)*255).toString(16).padStart(2,'0'));
  }
  function flier(kit,v,k,x,y,facing,t){
    if(!v.covers({x,y}))return;
    light(kit,v,k,x,y,t);shade=heaven?GuildWeather.tint(heaven,now,x,y,glows[k]?.[0]||0,muted(k)):null;
    stamp(model(k,pose(k,t),facing<0),round(x),round(y));shade=null;
  }
  // calm: 0 swimming, 1 at rest. A resting duck dabbles, a swan bends its neck to preen.
  function swimmer(v,k,x,y,facing,t,calm=0){
    if(!v.covers({x,y}))return;
    x=round(x);y=round(y);const bird=k!=='whale'&&families.some(f=>f.includes(k)),act=bird&&calm>.8&&sin(t*1.15)>.1?1:k==='whale'&&(t%7)<1.6?3:0;
    shade=heaven?GuildWeather.tint(heaven,now,x,y,0,muted(k)):null;const p=pose(k,t,{act}),m=model(k,p,facing<0);
    if(!bird&&k!=='whale'){ // under the surface: a little of the water lies over it
      const a=g.globalAlpha;g.globalAlpha=a*.84;stamp(m,x,y);g.globalAlpha=a;shade=null;return;
    }
    // Its picture in the water is broken into rows by the waves.
    const L=round(m.w*.42),a=g.globalAlpha;
    for(let j=0;j<6;j++){const w=L-j*2-round(hash(j,floor(t*3),k.length)*4),d=round(sin(t*2.1+j*1.3)*1.4);pixel(x-w+d,y+1+j,w*2,1,j&1?'#1c3f6a':k==='whale'?'#2f6aa8':'#d8dcea');g.globalAlpha=a*(j&1?.35:.42-j*.05)}
    g.globalAlpha=a;stamp(m,x,y);
    const go=calm>.5?0:1,far=round(t*5%6);
    if(go){pixel(x-facing*(L+3+far)-3,y+1,7,1,'#9cdff9');pixel(x-facing*(L+9+far)-2,y+3,5,1,'#6eabc8');pixel(x+facing*(L+1)-2,y,4,1,'#d8f6ff')}
    else{const w=L+2+round(t*3%5);pixel(x-w,y+2,5,1,'#9cdff9');pixel(x+w-5,y+2,5,1,'#9cdff9');pixel(x-4,y+5,9,1,'#6eabc8')}
    pixel(x-L+2,y,L*2-4,1,'#bfeaf6');shade=null;
  }
  // Free grazing: a few steps to another spot along a bent line, then a rest of its own
  // length. A pure function of time, so nothing jumps when the map comes back into view.
  function roam(t,seed,w,h,pace=26){
    const B=5.4,T=t/B+seed*.373,n=floor(T),u=T-n,dice=GuildPaths.dice;
    const spot=k=>{const a=dice(seed,k,1)*PI*2,r=sqrt(dice(seed,k,2));return [cos(a)*r*w,sin(a)*r*h]};
    let [x,y]=spot(n),[X,Y]=spot(n+1);const long=hypot(X-x,Y-y),most=pace*B*.9;
    // A slow one goes only as far as its feet carry it, and starts there next time.
    if(long>most){const f=most/(2*max(w,h)+1);[x,y,X,Y]=[x*f,y*f,X*f,Y*f]}
    const d=hypot(X-x,Y-y),go=min(.9,.08+d/pace/B),late=(1-go)*dice(seed,n,3);
    const q=clamp((u-late)/go,0,1),e=q*q*(3-2*q),bend=(dice(seed,n,4)-.5)*min(14,d*.5)*sin(q*PI);
    return {x:x+(X-x)*e,y:y+(Y-y)*e+bend*h/(w+h)*1.4,dir:X<x?-1:1,moving:q>0&&q<1&&d>2,far:d*e};
  }
  // The open lawns of this map: west, east, garden, bank by the pier. Every way over the grass is laid
  // out in one of them, so no animal steps on a parasol, a bench or the edge of a roof.
  const lawns=i=>HubWorld.anchors.meadows?.[i]||[[340,200,100,20],[1196,200,76,24],[660,890,56,20],[372,948,26,3]][i];
  const fit=(i,w,h)=>{const [x,y,a,b]=lawns(i);return {x,y,w:min(1,a/w),h:min(1,b/h),l:x-a,r:x+a,t:y-b,b:y+b}};
  const inside=(f,x,y)=>[clamp(x,f.l,f.r),clamp(y,f.t,f.b)];
  // At rest an animal feeds for a while, then lifts its head and listens.
  const graze=(t,j)=>clamp(.55+1.7*sin(t*.95-j*1.9)+.5*sin(t*.41+j),0,1);
  const herds=[
    [['stag','fawn'],['ram','ram'],['boar','boar'],['fox','fox'],['bear','bear']],
    [['wolf','wolf'],['golem','slime'],['mushroom','mushroom'],['badger','mole'],['snowsprite','snowsprite']],
    [['panda','panda'],['robot','robot'],['axolotl','gecko'],['tortoise','snail'],['beetle','beetle']]
  ];
  // The animals that belong to a map. Most visits there are theirs, on the other maps they are rare guests.
  const natives={
    guild:{meadow:[['lynx','lynx'],['stag','fawn'],['leafling','leafling'],['fox','fox']],play:[['leafling','hare'],['lynx','lynx'],['squirrel','hedgehog'],['leafling','leafling']],air:['crane','bluejay','crane','finch'],river:['koi','carp','perch']},
    vesper:{meadow:[['bonestag','bonestag'],['grim','grim'],['plaguerat','plaguerat'],['bonestag','grim']],play:[['grim','grim'],['plaguerat','plaguerat'],['wolf','grim']],air:['raven','gargoyle','wisp','bat','gargoyle','raven'],river:['lamprey','eel','lamprey']},
    cave:{meadow:[['crystalback','crystalback'],['spider','spider'],['golem','slime'],['mushroom','mushroom']],play:[['spider','spider'],['slime','slime'],['crystalback','mushroom']],air:['jelly','bat','jelly','sprite'],river:['angler','salamander','angler']},
    lab:{meadow:[['robodog','robodog'],['holocat','holocat'],['robot','robot'],['axolotl','gecko']],play:[['holocat','robodog'],['robot','gecko'],['robodog','robodog'],['holocat','holocat']],air:['colibri','drone','colibri','drake'],river:['ray','seahorse','puffer']}
  };
  let home='guild';
  const muted=k=>home!=='vesper'||['grim','raven','gargoyle','plaguerat','wisp','firefly'].includes(k)?1:glows[k]?.62:.74;
  // Seven visits of ten are native, two come from the common list and one from another map.
  function comer(what,n,common){
    const q=GuildPaths.dice(n,what.length*7+3),k=n%997,own=natives[home][what];
    if(q<.7)return own[k%own.length];
    if(q<.9)return common[k%common.length];
    const far=Object.keys(natives).filter(r=>r!==home&&!(home==='vesper'&&r==='lab')),list=natives[far[floor(GuildPaths.dice(n,61)*far.length)]][what]; // bright machines would spoil the gloom
    return list[k%list.length];
  }
  const guests=(region,what,n)=>{home=region;const one=comer(what,n,{meadow:herds,play:games,air:flybys}[what]?.[region==='cave'?1:region==='lab'?2:0]||school);return [one].flat()};
  const games=[
    [['fox','hare'],['squirrel','hedgehog'],['raccoon','badger'],['hare','hare'],['panda','squirrel']],
    [['slime','slime'],['beetle','mushroom'],['mole','hedgehog'],['wolf','fox'],['ram','boar']],
    [['robot','gecko'],['tortoise','frog'],['gecko','beetle'],['otter','crab'],['axolotl','snail']]
  ];
  const nights=['firefly','firefly','firefly'];
  // Only one of the two clearings has visitors at a time, unless somebody leaves berries.
  function clearing(kit,v,t,index,region,night,rain,feed,out){
    const east=index===1,f=east?fit(1,74,23):fit(0,100,17),{x,y}=f;
    if(!v.covers({x,y}))return;
    const visit=floor((t+6)/28),phase=(t+6)%28,period=28;
    const pair=comer(east?'play':'meadow',visit>>1,(east?games:herds)[region]);
    const food=feed>=0&&feed<7,empty=visit%2!==index;
    if(empty&&!food)return;
    const side=east?-1:1;
    const blend=food?min(1,feed/1.3,(7-feed)/1.6):0;
    if(food)out.push([y,()=>{for(let j=0;j<8;j++){const X=round(x+sin(j*17)*13),Y=round(y+13+cos(j)*4);pixel(X,Y,3,2,j%2?sun:pink);pixel(X,Y,1,1,cream)}}]);
    const speed=min(...pair.map(k=>legs[k]||26));
    for(let j=0;j<2;j++){
      const k=pair[j],u=phase-j*.86;
      if(!food&&(u<0||u>period-1))continue;
      const m=u/(period-1);
      const forage=!east&&m>.3&&m<.66;
      // The east clearing is for a game of tag, the west one for grazing.
      const own=east?roam(t-j*.8,visit+40,58,15,speed):roam(t,visit*2+j,17,8,min(18,speed)),wide=forage?sin((m-.3)/.36*PI):0;
      const path=east?own.x:m<.3?-82+270*m:m<.66?-1+own.x*wide:240*(m-.66);
      const gap=pair[0]==='bear'?34:east?30:24;
      const dx=(path-j*gap+(east?15:gap/2))*f.w*(1-blend)+blend*(j?24:-24);
      const dy=(east?own.y+j*13-6:j*22-11+own.y*wide*.6)*f.h*(1-blend)+(j*6+4)*blend;
      const dir=blend>.55?(j?-1:1):east||forage&&wide>.3?own.dir*(east?side:1):1;
      const pause=east?!own.moving:forage&&(!own.moving||wide<.3)||blend>.9;
      const fast=east&&speed>40,far=(east||forage?own.far:abs(path))*f.w;
      const fade=empty?blend:max(blend,min(1,u,(period-1)-u)),[X,Y]=inside(f,x+side*dx,y+dy);
      out.push([Y,()=>{const a=g.globalAlpha;g.globalAlpha=a*fade;walker(kit,v,k,X,Y,dir*side,t+j*1.7,{go:!pause,fast,phase:far/strideOf(k,fast)+j*.31,head:pause?graze(t,j):0});g.globalAlpha=a}]);
    }
    // The insect hovers, then one animal jumps after it.
    const k=night?'firefly':home==='vesper'?'moth':rain?'dragonfly':east?'butterfly':'bee';
    out.push([y+10,()=>{
      flier(kit,v,k,x+sin(t*.76)*58,y-29+sin(t*2.3)*9,cos(t*.76)>0?1:-1,t);
      if(night)nights.forEach((n,i)=>{const a=t*.31+i*2.1;if(sin(t*1.3+i*2)>-.4)flier(kit,v,n,x+cos(a)*(38+i*13),y-20+sin(a*1.7)*14-i*5,-sin(a)>0?1:-1,t+i)});
    }]);
  }
  const flybys=[
    ['bluejay','swallow','finch','phoenix','kestrel','kingfisher'],
    ['bat','wyvern','raven','sprite','moth','firefly'],
    ['drake','drone','dragonfly','bee','butterfly','moth']
  ];
  // Everybody in the air at this moment: [kind, x, y, direction, own time].
  function flock(t,region,night){
    const out=[];
    for(let j=0;j<3;j++){
      const u=t+11*j+7,pass=floor(u/26),x=(u%26)/26*1700-82;
      if((pass+j)%3===2||j===1&&pass%2)continue; // an empty sky between visits
      const k=night&&j===0&&home!=='vesper'?'bat':comer('air',pass+j*2+j*31,flybys[region]);
      const dir=j===1?-1:1;
      const yy=j===0?64:j===1?872:249;
      if(j!==1&&x>451&&x<1085)continue;
      for(let n=0;n<(['phoenix','wyvern','drake','drone','kestrel','gargoyle'].includes(k)?1:2);n++){
        const a=u-.39*n;
        out.push([k,(dir<0?1536-x:x)-dir*n*26+17*sin(u*.83+pass*2+n),yy+13*sin(u*.41+pass*1.7)+sin(a*1.04)*11+(n===1?10:-5),dir,t+n*.37]);
      }
    }
    return out;
  }
  // One family tours the river. It comes out from under the middle bridge, rounds the
  // piers and boats on open water, rests at a few places and returns below the bridge.
  // The way is found on the lagoon map, so every theme has its own clear course.
  const calls=[[768,1047],[704,1041],[640,1027,7],[578,1018],[546,1006,6],[518,1016],[494,1042],[372,1040],[354,1052,4],[374,1064],[480,1064],[606,1057,3],[704,1041],[768,1047,3],
    [872,1040],[930,1034],[962,1040,4],[984,1014],[1012,994,6],[1046,994],[1066,1006],[1056,1023],[1010,1024],[964,1048,3],[880,1050],[768,1047]];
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
    const who=families[(tour+region)%3],gap=who[0]==='swan'?38:26;
    return who.map((k,i)=>{
      const s=d-i*gap*(1+.1*sin(t*.19+i*2.1)),[x,y]=along(c,s),[a]=along(c,s-7),[b]=along(c,s+7);
      const turn=abs(b-a)>1.5?b-a:along(c,s+34)[0]-along(c,s-1)[0];
      return {k,x,y:y+sin(t*2+i)*.8+1.6*sin(t*.37+i*2.6),facing:turn<0?-1:1,calm:s<=0?0:calm,hidden:abs(x-768)<80};
    });
  }
  const school=['koi','perch','ray','seahorse','eel','puffer','salamander','carp'];
  function fishes(v,t,region){
    if(!v.covers({x:v.x,y:1013}))return;
    const level=(x,r)=>{
      const [lo,hi]=HubWorld.anchors.riverAt?.(x)||[977,1067];
      return lo+(hi-lo)*r;
    };
    // Fish are under water, so piers and boats hide them.
    g.save();
    if(HubWorld.anchors.openWater){g.beginPath();HubWorld.anchors.openWater(g);g.clip('evenodd')}
    for(let j=0;j<3;j++){
      const turn=t+j*11,k=comer('river',floor(turn/22)+j*37,school),left=turn%22;
      g.globalAlpha=min(1,left/1.4,(22-left)/1.4);
      for(let i=0;i<(['koi','perch','carp'].includes(k)?3:1);i++){
        const p=(t-i*1.7+j*3.2)*.36;
        const x=[992,596,1196][j]+[52,72,46][j]*sin(p);
        const y=level(x,[.52,.56,.62][j])+sin(p*7)*3+(i%2)*9-(i>1?5:0);
        swimmer(v,k,x,y,cos(p)>0?1:-1,t+i*.34);
      }
    }
    g.restore();
  }
  function banks(kit,v,t,region,rain,night,scene,out){
    if(!v.covers({x:v.x,y:1013}))return;
    // Birds are on the surface. Only the bridge that they come from stands over them.
    for(const b of family(t,region))if(v.covers(b))out.push([b.y,()=>{
      if(b.hidden){g.save();g.beginPath();g.rect(500,900,225,260);g.rect(811,900,225,260);g.clip()}
      swimmer(v,b.k,b.x,b.y,b.facing,t,b.calm);
      if(b.hidden)g.restore();
    }]);
    const k=home==='vesper'?'plaguerat':night?'snowsprite':rain?'frog':['hedgehog','slime','robot'][region];
    for(let j=0;j<2;j++){
      // Seeds from the gardener call both to one place, where they peck side by side.
      const pace=legs[k]||22,p=roam(t-j*1.3,71,32,10,pace),near=roam(t,83,8,4,12),f=scene?.forage,age=f?t-f.at-.6-j*.5:-1;
      const q=age>0&&age<f.time?min(1,age/1.4,(f.time-age)/1.4):0,ease=q*q*(3-2*q);
      const m=fit(2,56,18),x=m.x+(p.x+(j?near.x-p.dir*22:0))*m.w,y=m.y+(p.y+(j?near.y+5:-3))*m.h,still=!p.moving,goal=f?f.x+(j?15:-15):x,eat=q>.9,stay=eat||still&&!q;
      const [X,Y]=inside(m,x+(goal-x)*ease,y+((f?f.y+j*3:y)-y)*ease);
      if(q>.2&&!j)out.push([f.y-8,()=>{for(let i=0;i<7;i++)pixel(f.x+sin(i*17)*12,f.y+3+cos(i*5)*4,2,2,i%2?sun:cream)}]);
      out.push([Y,()=>walker(kit,v,k,X,Y,q>.7?(j?-1:1):p.dir,t-j*1.3,{go:!stay,phase:(q&&!eat?age*pace:p.far*m.w)/strideOf(k)+j*.4,head:eat?(sin(t*4+j*2)>0?1:.34):still?graze(t,j+3):0})]);
    }
    // The otter waits upright for its share while the fisher stands on the bank.
    const p=t*.69,w=scene?.treat,age=w?t-w.at:99,q=w&&age>0&&age<w.time?min(1,age/.8,(w.time-age)/1.2):0,who=rain?'crab':'otter',own=roam(t,19,16,2,15),bank=fit(3,16,2),here=bank.x+own.x*bank.w,X=here+(bank.x-8-here)*q,wait=q>.9,Y=bank.y;
    out.push([Y,()=>walker(kit,v,who,X,Y,q>.4?-1:own.dir,t,{go:!wait&&(own.moving||q>0),phase:(q&&!wait?age*16:own.far)/strideOf(who),act:wait&&age<2.4||!q&&!own.moving&&sin(t*.5)>.3?2:0,head:wait&&age>2.4?1:!q&&!own.moving?graze(t,5):0})]);
    const [mx,my]=lawns(2);
    if(night||rain)out.push([my+20,()=>flier(kit,v,night?'moth':'dragonfly',mx+sin(p*2)*38,my-28+cos(p*4)*8,cos(p*2)>0?1:-1,t)]);
  }
  const shore=()=>lawns(3).slice(0,2); // open bank between the pier and the hay
  // An animal invited from the field book stays for a while in a ring of golden sparks.
  function visitor(scene,t){
    const {k,x,y,at}=scene.guest,age=t-at,free=land[k]&&roam(age+3,floor(at)%997,groups[2].includes(k)?16:36,groups[2].includes(k)?2:9,min(34,legs[k]||26)),u=age*.95,m=free&&fit(groups[2].includes(k)?3:0,groups[2].includes(k)?16:36,groups[2].includes(k)?2:9);
    if(free){const [X,Y]=inside(m,m.x+free.x*m.w,m.y+free.y*m.h);return {k,age,free,x:X,y:Y,dir:free.dir,up:0}}
    return {k,age,free,x:x+sin(u)*(wings[k]?67:46),y:y+(wings[k]?sin(t*3)*9:cos(u*2)*4),dir:cos(u)>0?1:-1,up:wings[k]?20:0};
  }
  function invited(kit,v,t,one){
    const {k,x,y,free}=one,a0=g.globalAlpha;g.globalAlpha=a0*min(1,14-one.age);
    for(let i=0;i<8;i++){const a=i*PI/4+one.age*1.9,px=round(x+cos(a)*30),py=round(y+sin(a)*9+one.up);pixel(px-2,py,5,1,sun);pixel(px,py-2,1,5,sun);pixel(px,py,1,1,cream)}
    if(land[k])walker(kit,v,k,x,y,one.dir,t,{go:free.moving,phase:free.far/strideOf(k),head:free.moving?0:graze(t,1)});
    else if(wings[k])flier(kit,v,k,x,y,one.dir,t);
    else{
      // A swimmer invited to the river passes under piers and boats like the others.
      g.save();if(HubWorld.anchors.openWater){g.beginPath();HubWorld.anchors.openWater(g);g.clip('evenodd')}
      swimmer(v,k,x,y,one.dir,t);g.restore();
    }
    g.globalAlpha=a0;
  }
  // Birds come to a branch or a roof, hop, peck, look around and fly on. After dark the owl takes over.
  const crows=['raven','gargoyle','raven'],callers=[['bluejay','finch','kingfisher'],['raven','kestrel','finch'],['kingfisher','bluejay','swallow']];
  function perch(ctx,v,t,[x,y,kind],i,night,region,sky){
    if(!v.covers({x,y}))return;
    g=ctx;heaven=sky;now=t;small=v.scale<1;const id=region==='cave'?1:region==='lab'?2:0;
    if(kind==='moth'){flier(null,v,'moth',x+sin(t*1.9+x)*11,y+cos(t*3.8)*5,cos(t*1.9+x)>0?1:-1,t);return}
    const owl=kind==='owl',p=(t+x*.29)%21,d=max(0,abs(p-8.5)-6.5)/2;
    if(owl?night<.35:night>.6)return;
    if(p>17)return;
    const k=owl?'owl':(region==='vesper'?crows:callers[id])[(floor((t+x*.29)/21)+i+floor(x/7))%3],fly=d>0,a=g.globalAlpha;
    home=natives[region]?region:'guild';shade=sky?GuildWeather.tint(sky,t,x,y,0,muted(k)):null;g.globalAlpha=a*clamp((1-d)*5,0,1);
    if(fly)stamp(model(k,{...pose(k,t),f:round(sin(t*(owl?9:21))*4)/4},false),round(x+(p<2?-1:1)*d*98),round(y-7-d*72));
    else stamp(model(k,pose(k,t,{act:!owl&&p>4&&sin(p*2.3)>.75?3:2}),p>10),round(x),round(y-(p<4?5*abs(sin(p*PI*2)):0)));
    g.globalAlpha=a;shade=null;
  }
  // A koi over the water: q is the slope of its path.
  function leap(ctx,x,y,q,t,sky){
    g=ctx;heaven=sky;now=t;shade=sky?GuildWeather.tint(sky,t,x,y,0,muted('koi')):null;
    stamp(model('koi',{...pose('koi',t),phase:notch(t*2.4,8),tilt:round(q*8)/8},false),round(x),round(y));shade=null;
  }
  // It sleeps, and opens its eyes and stretches for whoever strokes it (0 to 1).
  function cat(kit,x,y,t,stroke=0){
    g=kit.g();shade=kit.hush?.()||null;stamp(model('cat',{...pose('cat',t),f:0,act:stroke>0||sin(t*.37)>.8?1:0,head:round(stroke*3)/3},true),x,y);shade=null;
  }
  let cave=0;
  const enter=(kit,t,region,view,scene)=>{g=kit.g();heaven=scene?.sky;now=t;small=view.scale<1;cave=region==='cave'?1:0;home=natives[region]?region:'guild';return region==='cave'?1:region==='lab'?2:0};
  // Below everything that stands: fish in the river and the shadows of birds.
  function below(kit,view,t,region,scene){
    const id=enter(kit,t,region,view,scene),day=1-(scene?.sky?.weight?.('night',t)||0)*.7;
    fishes(view,t,id);
    for(const [k,x,y] of flock(t,id,scene?.sky?.look?.(t)==='night')){
      const Y=y+(tiny.has(k)?24:40);if(!view.covers({x,y})||HubWorld.anchors.cover?.(x,Y)!=='ground')continue;
      const w=tiny.has(k)?2:round(8*build[k][0]+(gliders.has(k)?3:0)),a=g.globalAlpha;g.globalAlpha=a*day;g.fillStyle='#150c2440';g.fillRect(round(x)-w,round(Y),w*2,2);g.fillRect(round(x)-w+3,round(Y)-1,max(1,w*2-6),4);g.globalAlpha=a;
    }
  }
  // Between people and furniture, each at the line where it stands: [ground line, draw].
  function layers(kit,scene,t,region,view){
    const id=enter(kit,t,region,view,scene),out=[],mood=scene?.sky?.look(t),night=mood==='night',rain=mood==='rain';
    if(view.covers({x:view.x,y:200})){
      clearing(kit,view,t,0,id,night,rain,t-scene?.feed,out);
      clearing(kit,view,t,1,id,night,rain,t-scene?.play,out);
    }
    banks(kit,view,t,id,rain,night,scene,out);
    if(scene?.guest){
      if(t-scene.guest.at>14)scene.guest=null;
      else{const one=visitor(scene,t);if(!wings[one.k]&&view.covers(one))out.push([one.y,()=>invited(kit,view,t,one)])}
    }
    return out;
  }
  // Over the heads of all: birds, dragons and whatever else has wings.
  function above(kit,view,t,region,scene){
    const id=enter(kit,t,region,view,scene);
    for(const [k,x,y,dir,own] of flock(t,id,scene?.sky?.look?.(t)==='night'))flier(kit,view,k,x,y,dir,own);
    if(scene?.guest&&t-scene.guest.at<=14){const one=visitor(scene,t);if(wings[one.k]&&view.covers(one))invited(kit,view,t,one)}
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
    puffer:['Иглобрюх','Pufferfish'],whale:['Китёнок','Whale calf'],salamander:['Саламандра','Salamander'],carp:['Карп','Carp'],
    grim:['Кладбищенский пёс','Churchyard grim'],bonestag:['Костяной олень','Bone stag'],plaguerat:['Чумная крыса','Plague rat'],gargoyle:['Горгулья','Gargoyle'],
    wisp:['Блуждающая душа','Lost soul'],lamprey:['Бледная минога','Pale lamprey'],lynx:['Рысь','Lynx'],leafling:['Листовик','Leafling'],
    crane:['Журавль','Crane'],spider:['Пещерный паук','Cave spider'],crystalback:['Кристальный ящер','Crystalback'],jelly:['Парящая медуза','Drifting jelly'],
    angler:['Удильщик','Anglerfish'],robodog:['Робопёс','Robodog'],holocat:['Голокот','Holocat'],colibri:['Механический колибри','Clockwork hummingbird']
  };
  const groups=[
    'stag fawn fox hare squirrel raccoon bear panda badger hedgehog boar ram wolf mole slime mushroom golem snowsprite beetle snail gecko tortoise axolotl robot lynx leafling grim bonestag plaguerat spider crystalback robodog holocat',
    'finch bluejay kingfisher swallow kestrel phoenix raven wyvern sprite bat drake drone butterfly bee moth firefly crane gargoyle wisp jelly colibri',
    'duck duckling swan whale koi perch carp eel ray seahorse puffer salamander lamprey angler otter crab frog dragonfly'
  ].map(list=>list.split(' '));
  // One reliable sighting per animal. Invited visitors can appear in every theme.
  const native='grim bonestag plaguerat gargoyle wisp lamprey lynx leafling crane spider crystalback jelly angler robodog holocat colibri'.split(' ');
  function hint(k){
    if(native.includes(k))return Hall.regions[Object.keys(natives).find(r=>Object.values(natives[r]).flat(2).includes(k))];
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
    if(land[k]&&groups[2].includes(k))return shore();
    return water[k]?[636,1030]:wings[k]?[1196,150]:lawns(0).slice(0,2);
  }
  // Keep the pivot and integer zoom fixed for the whole stride, including
  // the top of a jump, spread wings and the ground shadow.
  const portraits=new Map();
  function portraitFrame(k){
    if(portraits.has(k))return portraits.get(k);
    let l=Infinity,r=-Infinity,top=Infinity,bottom=-Infinity;
    const ground=!!land[k],count=ground?12:8;
    for(let i=0;i<count;i++){
      const p=pose(k,0,{go:ground,phase:0}),phase=i/count;
      const m=model(k,{...p,phase,beat:i%8,blink:false,f:cos(phase*tau)},false);
      const w=ground?round(m.w*.4):0;
      l=min(l,m.x,-w);r=max(r,m.x+m.w,w);
      top=min(top,m.y);bottom=max(bottom,m.y+m.h,ground?2:0);
    }
    const z=max(1,min(4,floor(min(100/(r-l+1),70/(bottom-top+1)))));
    const frame={z,x:round(52-z*(l+r)/2),y:ground?min(68,73-z*bottom):round(37-z*(top+bottom)/2)};
    portraits.set(k,frame);return frame;
  }
  function portrait(ctx,k,t){
    g=ctx;heaven=null;shade=null;small=false;
    g.clearRect(0,0,104,74);
    const {x,y,z}=portraitFrame(k),m=model(k,pose(k,t,{go:!!land[k],phase:t*.95}),false);
    const w=land[k]?round(m.w*.4):0;
    g.save();g.translate(x,y);g.scale(z,z);
    if(w){g.fillStyle='#150c2458';g.fillRect(-w,-1,w*2,2);g.fillRect(3-w,-2,w*2-6,4)}
    stamp(m,0,0);
    g.restore();
  }
  return {below,layers,above,perch,leap,cat,family,shore,guests,natives:native,species:groups.flat(),groups,names,portrait,hint,habitat,build};
})();
