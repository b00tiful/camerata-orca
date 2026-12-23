// What answers to the pointer: a frame of map pixels round the thing under it, and the show that
// the thing above the command desk gives in every world.
globalThis.GuildTouch=(()=>{
  const {sin,cos,round,floor,min,max,sqrt,PI}=Math,ink='#14101f',clip=v=>max(0,min(1,v));
  const fade=(c,a)=>c+round(clip(a)*255).toString(16).padStart(2,'0');
  const tones={guild:['#8a4b22','#ffcf66','#fff6cf'],vesper:['#5b1019','#d8363c','#ffdcae'],cave:['#43307e','#b48cff','#f3e6ff'],lab:['#14507a','#5fe3f2','#f0ffff']};
  // Half width, half height and a step down of what a frame goes round, where the button is not the measure.
  const shape={board:[39,29],desk:[38,11,10],trophies:[28,33],directory:[40,40],gust:[61,60],spin:[37,36],bell:[11,12]};
  function aim({grid,r},{key,at:[x,y,d]},t,region){
    const [dark,mid,high]=tones[region]||tones.guild,[a,b,lower=0]=shape[key]||[d+3,d+2],breath=[0,1,1,0][floor(t*2)%4];
    y+=lower;
    grid(x,y,()=>{
      const w=a+breath,h=b+breath,n=min(15,max(5,round(min(w,h)*.42)));
      for(const s of [-1,1])for(const u of [-1,1]){
        // One corner in its own steps: right and down lead into the frame.
        const part=(i,j,p,q,c)=>r(x+(s<0?i-w:w-i-p),y+(u<0?j-h:h-j-q),p,q,c);
        part(-1,-1,n+2,5,ink);part(-1,-1,5,n+2,ink);
        part(0,0,n,3,mid);part(0,0,3,n,mid);part(2,2,n-2,1,dark);part(2,2,1,n-2,dark);part(0,0,n-2,1,high);part(0,0,1,n-2,high);
        if(region==='vesper'){ // a wrought finial with a drop of red glass
          part(-4,-4,4,4,ink);part(-3,-3,3,3,mid);part(-3,-3,1,1,high);part(n,-3,3,5,ink);part(n,-2,2,3,high);part(-3,n,5,3,ink);part(-2,n,3,2,high);
        }else if(region==='cave'){ // two shards
          part(-5,-2,5,4,ink);part(-4,-1,5,2,high);part(-2,-5,4,5,ink);part(-1,-4,2,5,mid);part(-1,-4,1,3,high);
        }else if(region==='lab'){ // a sensor and the marks of a ruler
          part(-6,-6,5,5,ink);part(-5,-5,3,3,floor(t*3)%2?high:mid);for(let k=0;k<2;k++){part(n+2+k*4,-1,4,4,ink);part(n+2+k*4,0,2,2,mid)}
        }else{ // a leaf of gold
          part(-4,-4,6,6,ink);part(-3,-3,4,4,mid);part(-3,-3,2,2,high);part(0,0,2,2,dark);part(n,-1,3,5,ink);part(n,0,2,3,high);
        }
      }
    });
  }
  // The glass of Vesper takes fire lobe by lobe and lays its rose on the floor of the hall. Ravens
  // leave the gable and lose a few feathers.
  function rose({grid,r,circle},f,queue){
    const x=768,y=342,hold=clip((7-f)/1.6),lobe=i=>clip((f-i*.13)/.3)*hold;
    if(f<7)queue.push([1,()=>{
      grid(x,y,()=>{
        for(let i=0;i<12;i++){
          const q=i*PI/6-PI/2,p=lobe(i);if(!p)continue;
          circle(x+cos(q)*28,y+sin(q)*28,5,5,fade('#ff8a5c',p*.8));circle(x+cos(q)*28,y+sin(q)*28,2,2,fade('#fff0c0',p));circle(x+cos(q)*17,y+sin(q)*17,2,2,fade('#fff6d8',p));
        }
        const p=lobe(13);if(p)for(let j=-9;j<=9;j++){const n=round(6*(1-Math.abs(j)/10));r(x-n,y+j,2*n+1,1,fade(n<4?'#fff6d8':'#ff6a4a',p*.9))}
      });
      const p=clip((f-1.5)/1.6)*hold,Y=634;if(p)grid(x,Y,()=>{
        // Coloured light has the grain of the stone it falls on: every second pixel.
        const pane=(u,v,a,b,c,k)=>{for(let j=-b;j<=b;j++){const n=round(a*sqrt(1-(j/(b+.4))**2));for(let i=-n+((round(u)+n+round(v)+j)&1);i<=n;i+=2)r(u+i,v+j,1,1,fade(c,p*k))}};
        for(let i=0;i<12;i++){const q=i*PI/6;pane(x+cos(q)*62,Y+sin(q)*26,13,6,i%3?'#d3283c':'#ff7a4c',.72);pane(x+cos(q)*35,Y+sin(q)*14,5,2,'#ffc07a',.6)}
        pane(x,Y,15,7,'#e33a48',.75);pane(x,Y,6,3,'#ffd79a',.8);
      });
    }]);
    for(let i=0;i<7;i++){
      const p=(f-.5-i*.21)/5;if(p<=0||p>=1)continue;
      const s=i%2?1:-1,u=x+s*(26+i%3*18+330*p**1.25),v=296-i%4*9+20*sin(p*PI)-(120+i*13)*p*p+4*sin(f*2.1+i*2),w=[-4,-2,1,3,1,-2][floor(f*7+i*1.7)%6];
      queue.push([1300,()=>grid(u,v,()=>{
        const X=round(u),V=round(v),c='#0b0a10',rim='#8790a8';
        for(const e of [-1,1])for(let j=1;j<=8;j++){const h=V+round(w*sin(j*.24))-(j>5?1:0);r(X+e*j-(e<0?0:0),h-1,1,j<6?4:2,c);r(X+e*j,h-2,1,1,j%3?c:rim)}
        r(X-2,V-2,5,5,c);r(X+(s>0?2:-4),V-3,3,3,c);r(X+(s>0?5:-5),V-2,1,1,'#b99a63');r(X+(s>0?3:-3),V-3,1,1,'#ff5a4a');r(X+(s>0?-5:3),V+1,3,2,c);
      })]);
    }
    for(let i=0;i<9;i++){
      const p=(f-1.1-i*.24)/4.4;if(p<=0||p>=1)continue;
      const low=566+i*37%130,s=i%2?1:-1,u=x+s*(50+i*31%150)+sin(f*1.7+i*2)*11*(1-p),v=300+(low-300)*p,k=round(sin(f*1.7+i*2)*2);
      queue.push([low,()=>grid(u,v,()=>{const c=fade('#0d0c12',min(1,(1-p)*5)),e=fade('#6a7288',min(1,(1-p)*5));for(let j=-3;j<=3;j++)r(u+j,v+round(j*k*.4),2,2,c);r(u-2,v-round(k*.8),3,1,e)})]);
    }
  }
  // Light runs up the arch of the grotto, the pool answers and lets out its glowing moths.
  function grotto({grid,r,circle},f,queue){
    const x=768,y=372;
    if(f<4.4)queue.push([1,()=>grid(x,y,()=>{
      for(let n=0;n<2;n++)for(const s of [-1,1])for(let j=0;j<9;j++){
        const p=(f-n*1.3-j*.045)/1.5;if(p<0||p>1)continue;
        const q=PI/2-s*p*PI*.98,c=['#f3fffb','#a9fff0','#e6a8ff'][min(2,floor(j/3))];r(x+cos(q)*60-1,y+sin(q)*60-1,j<3?4:3,j<3?4:3,fade(c,1-j/10));
      }
      for(let n=0;n<3;n++){const p=(f-.2-n*.7)/1.9;if(p>0&&p<1)circle(x,391,46*p,11*p,null,fade(n%2?'#e6a8ff':'#c8fff6',1-p),1)}
      for(let j=0;j<8;j++){const p=(f-1.1-j*.16)/1.2;if(p<0||p>1)continue;const a=682+j*41%30,b=300+j*29%48,n=round(3*sin(p*PI));r(a-n,b,2*n+1,1,'#f3fffb');r(a,b-n,1,2*n+1,'#f3fffb')}
    })]);
    for(let i=0;i<20;i++){
      const p=(f-.7-i*.11)/5.6;if(p<=0||p>=1)continue;
      const at=p=>{const d=10+p*(74+i*47%170),q=i*2.4+p*(4.2+i%3);return [x+cos(q)*d,388-64*sin(min(1,p*2.2)*PI/2)+p*(120+i*53%190)+sin(q)*d*.22+3*sin(f*3+i)]};
      const [u,v]=at(p),c=['#9ff7ea','#e6a8ff','#ffc4e4'][i%3],a=min(1,p*8,(1-p)*4),wing=[3,2,1,2][floor(f*7+i)%4];
      queue.push([v+20+30*(1-p),()=>grid(u,v,()=>{
        for(let j=1;j<4;j++){const [k,l]=at(max(0,p-j*.012));r(k,l+2,1,1,fade(c,a*(.6-j*.14)))}
        r(u-wing-1,v-3,2*wing+3,6,fade('#1b1236',a*.62));r(u-wing,v-1,wing,3,fade(c,a));r(u+1,v-1,wing,3,fade(c,a));r(u-wing,v-2,max(1,wing-1),1,fade('#ffffff',a));r(u+2,v-2,max(1,wing-1),1,fade('#ffffff',a));r(u,v-2,1,5,fade('#2a1d4d',a));
      })]);
    }
  }
  // The ring of the laboratory starts block by block, a scan goes through it and two carps of light
  // swim round the desk until they fall apart into bits.
  function portal({grid,r,circle},f,queue){
    const x=768,y=372;
    if(f<6)queue.push([1,()=>grid(x,y,()=>{
      for(let i=0;i<24;i++){
        const p=clip((f-i*.06)/.15)*clip((5.8-f)/1.1),q=i*PI/12-PI/2;if(!p||sin(q)>.86)continue;
        r(x+cos(q)*60-3,y+sin(q)*60-3,6,6,fade('#0d3a5c',p));r(x+cos(q)*60-2,y+sin(q)*60-2,4,4,fade((i-floor(f*8)+96)%8<2?'#ffffff':'#7ff4ff',p));
      }
      const p=(f-1.3)/1.7;if(p>0&&p<1){
        const v=round(-50+76*p),wide=k=>round(sqrt(max(0,51*51-k*k)));
        for(let k=-50;k<v;k+=5)for(let i=-wide(k)+(k/5&1?4:0);i<wide(k);i+=8)r(x+i,y+k,2,1,fade('#a6f6ff',(1-p)*.75*(1-(v-k)/90)));
        r(x-wide(v),y+v,2*wide(v),1,'#f0ffff');r(x-wide(v),y+v+1,2*wide(v),2,'#5fe3f2a0');
      }
    })]);
    for(const s of [-1,1]){
      const p=(f-1.9)/4.6;if(p<=0||p>=1.16)continue;
      const go=(p,j)=>{const a=(p*p*(3-2*p))*PI-j*.027,k=clip(p*6);return [x+s*160*sin(max(0,a)),478-86*cos(max(0,a))-8*sin(f*3+j*.25)*k-26*sin(clip(p*5)*PI)]};
      const e=min(1,p),[u,v]=go(e,0);
      if(p<1)queue.push([v+34,()=>grid(u,v,()=>{
        // Round links follow one another along the same way, so the body bends by itself.
        const body=[];for(let j=14;j>=0;j--){const [a,b]=go(e,j),[c,d]=go(e,j+1),l=Math.hypot(a-c,b-d)||1,w=sin(f*6-j*.5)*j*.14;body.push([a-(b-d)/l*w,b+(a-c)/l*w,[3,4,5,6,6,6,5,5,4,3,2,2,3,5,6][j],j])}
        const k=min(1,p*9);
        for(const [a,b,,j] of body)if(j%4===0)r(a-4,b+22,8,1,fade('#5fe3f2',k*.45));
        for(const [a,b,n] of body)circle(a,b,n+1,n*.8+1,fade('#0b2f4c',k));
        for(const [a,b,n,j] of body)circle(a,b,n,n*.8,fade(j>11?'#8feaf6':(j*5+(s>0?2:0))%9<4?'#ffae62':'#e9ffff',k));
        const [a,b]=body[13];r(a-2,b-2,1,2,ink);r(a+2,b-2,1,2,ink);
      })]);
      else for(let j=0;j<12;j++){const q=(p-1)/.16,a=j*2.4;queue.push([v+34,()=>r(u+cos(a)*(5+24*q),v+sin(a)*(3+12*q)-10*q,j%3?2:3,j%3?2:3,fade(j%2?'#a6f6ff':'#ffd9b0',1-q))])}
    }
  }
  const shows={vesper:rose,cave:grotto,lab:portal};
  // The hall of the guild keeps its own: the leaves in art.js.
  function show(kit,f,region,queue){if(f>=0&&f<8)shows[region]?.(kit,f,queue)}
  return {aim,show,own:region=>!!shows[region]};
})();
