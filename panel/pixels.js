// A small grid of whole pixels for everything an agent works with. Lines, rings and turned
// parts get hard steps here instead of smooth edges, then the grid is enlarged as it is.
globalThis.GuildPixels=(()=>{
  const W=300,H=232,buf=new Uint32Array(W*H),inks=new Map();
  let size=1,ox=0,oy=0,l=W,t=H,r=0,b=0,sheets,image;
  const round=Math.round,min=Math.min,max=Math.max;
  // '#rrggbb' or '#rrggbbaa' as one little-endian pixel.
  function ink(c){
    let v=inks.get(c);
    if(v===undefined){
      const n=parseInt(c.slice(1,7),16),a=c.length>7?parseInt(c.slice(7,9),16):255;
      v=(a<<24|(n&255)<<16|n&0xff00|n>>16)>>>0;
      if(inks.size>900)inks.clear();
      inks.set(c,v);
    }
    return v;
  }
  function over(under,c){
    const a=(c>>>24)/255,q=(under>>>24)/255*(1-a),o=a+q;if(!o)return 0;
    const mix=s=>round(((c>>>s&255)*a+(under>>>s&255)*q)/o);
    return (round(o*255)<<24|mix(16)<<16|mix(8)<<8|mix(0))>>>0;
  }
  function span(x,X,y,c){
    if(y<0||y>=H)return;
    if(x<0)x=0;if(X>W)X=W;if(x>=X)return;
    if(x<l)l=x;if(X>r)r=X;if(y<t)t=y;if(y>=b)b=y+1;
    const row=y*W;
    if(c>>>24===255)buf.fill(c,row+x,row+X);
    else for(let i=row+x;i<row+X;i++)buf[i]=over(buf[i],c);
  }
  function box(x,y,X,Y,c,cut){
    for(let j=y;j<Y;j++){const k=cut&&(j===y||j===Y-1)?1:0;span(x+k,X-k,j,c)}
  }
  // World coordinates of a drawing under its matrix, in pixels of the grid.
  const at=(m,x,y)=>[(m[0]*x+m[2]*y+m[4]-ox)/size,(m[1]*x+m[3]*y+m[5]-oy)/size];
  const scale=m=>Math.hypot(m[0],m[1])/size;
  // An outline is one unit wide. On a coarse grid it still keeps a whole pixel on each side.
  function rect(m,x,y,w,h,color,rounded=false,outline=false){
    const c=ink(color),u=scale(m);
    if(Math.abs(m[1])>.001||Math.abs(m[2])>.001){
      const e=outline&&u<1&&w>2&&h>2?(1-u)/u*.6:0;
      fill([at(m,x-e,y-e),at(m,x+w+e,y-e),at(m,x+w+e,y+h+e),at(m,x-e,y+h+e)],c);return;
    }
    let [x0,y0]=at(m,x,y),[x1,y1]=at(m,x+w,y+h);
    if(x1<x0)[x0,x1]=[x1,x0];
    if(y1<y0)[y0,y1]=[y1,y0];
    if(outline&&u<.99&&w>2&&h>2){
      const a=round(x0+u),q=round(y0+u);
      x0=a-1;x1=max(a+1,round(x1-u))+1;y0=q-1;y1=max(q+1,round(y1-u))+1;
    }else{x0=round(x0);y0=round(y0);x1=max(x0+1,round(x1));y1=max(y0+1,round(y1))}
    box(x0,y0,x1,y1,c,rounded&&x1-x0>2&&y1-y0>2);
  }
  function fill(points,c){
    let top=Infinity,low=-Infinity;
    for(const [,y] of points){top=min(top,y);low=max(low,y)}
    for(let y=max(0,Math.floor(top));y<min(H,Math.ceil(low));y++){
      const v=y+.5,hits=[];
      points.forEach(([x,q],i)=>{
        const [X,Q]=points[(i+1)%points.length];
        if(q<=v!==Q<=v)hits.push(x+(X-x)*(v-q)/(Q-q));
      });
      hits.sort((p,q)=>p-q);
      for(let i=0;i+1<hits.length;i+=2)span(round(hits[i]),max(round(hits[i])+1,round(hits[i+1])),y,c);
    }
  }
  // Edges have odd widths and stay centred. A dark line is one pixel wider on both sides
  // than the bright line that will be drawn over it.
  const edging=(w,u)=>2*max(0,round((w*u-1)/2))+1;
  const width=(w,u,dark)=>dark&&w>2?max(1,round((w-2)*u))+2:max(1,round(w*u));
  function stroke(x,y,X,Y,c,T){
    const lo=-Math.floor((T-1)/2),hi=Math.floor(T/2);
    x=round(x-.5);y=round(y-.5);X=round(X-.5);Y=round(Y-.5);
    const n=max(1,Math.abs(X-x),Math.abs(Y-y));let px,py;
    for(let i=0;i<=n;i++){
      const u=round(x+(X-x)*i/n),v=round(y+(Y-y)*i/n);
      if(u===px&&v===py)continue;px=u;py=v;
      for(let j=lo;j<=hi;j++){const e=T>2&&(j===lo||j===hi)?1:0;span(u+lo+e,u+hi+1-e,v+j,c)}
    }
  }
  function line(m,x,y,X,Y,color,w=1,dark=false){stroke(...at(m,x,y),...at(m,X,Y),ink(color),width(w,scale(m),dark))}
  function poly(m,points,color,edge,w=1){
    const p=points.map(([x,y])=>at(m,x,y));
    if(color)fill(p,ink(color));
    if(edge){const c=ink(edge),k=edging(w,scale(m));p.forEach((q,i)=>stroke(...q,...p[(i+1)%p.length],c,k))}
  }
  function ellipse(m,x,y,a,q,color,edge,w=1){
    const u=scale(m),[X,Y]=at(m,x,y),cx=round(X),cy=round(Y);
    if(Math.abs(m[1])>.001&&Math.abs(a-q)>1){
      const p=Array.from({length:32},(_,i)=>[x+Math.cos(i*Math.PI/16)*a,y+Math.sin(i*Math.PI/16)*q]);
      return poly(m,p,color,edge,w);
    }
    const A=max(.8,a*u),B=max(.8,q*u),T=edging(w,u);
    const half=(A,B,v)=>B>0&&Math.abs(v)<B?A*Math.sqrt(1-v*v/B/B):0;
    for(let j=-Math.ceil(B);j<Math.ceil(B);j++){
      const v=j+.5,out=round(half(A,B,v)),next=round(half(A,B,Math.abs(v)+1));if(!out)continue;
      if(color)span(cx-out,cx+out,cy+j,ink(color));
      if(!edge)continue;
      // The ring never breaks: every row reaches over to the shorter row next to it.
      const c=ink(edge),inn=min(out-1,round(half(A-T,B-T,v)),next);
      if(inn<=0)span(cx-out,cx+out,cy+j,c);
      else{span(cx-out,cx-inn,cy+j,c);span(cx+inn,cx+out,cy+j,c)}
    }
  }
  function star(m,x,y,color,k){
    const c=ink(color),u=scale(m),n=max(1,round(k*u)),[X,Y]=at(m,x+.5,y+.5),a=Math.floor(X),q=Math.floor(Y);
    const h=max(1,round(n*.78));
    for(let j=-h;j<=h;j++){
      const e=round((h-Math.abs(j))*.63);
      span(a-e,a+e+1,q+j,c);
    }
    if(h>2)span(a,a+1,q,ink('#fffced'));
  }
  function ready(){
    if(sheets===undefined){
      sheets=null;
      // Drawing from a canvas copies all of it, so small things get small sheets.
      const made=globalThis.document?.createElement?[[40,40],[110,110],[W,H]].map(([w,h])=>{
        const el=document.createElement('canvas');el.width=w;el.height=h;
        return {el,w,h,g:el.getContext?.('2d',{willReadFrequently:true})};
      }):[];
      image=made[2]?.g?.createImageData?.(W,H);
      if(image?.data?.buffer)sheets=made;
    }
    return !!sheets;
  }
  // The feet of the hero stand low in the middle of the grid, tools reach upwards.
  function begin(pixel,x,y,whole=false){
    size=pixel>0?pixel:1;pixel=size;
    ox=(whole?round(x/pixel):x/pixel)*pixel-W/2*pixel;oy=(whole?round(y/pixel):y/pixel)*pixel-(H-52)*pixel;
    l=W;t=H;r=b=0;
  }
  function end(g){
    if(r<=l||b<=t)return;
    const w=r-l,h=b-t,data=new Uint32Array(image.data.buffer);
    for(let y=t;y<b;y++){const i=y*W;data.set(buf.subarray(i+l,i+r),i+l);buf.fill(0,i+l,i+r)}
    const sheet=sheets.find(s=>w<=s.w&&h<=s.h);
    sheet.g.putImageData(image,-l,-t,l,t,w,h);
    g.imageSmoothingEnabled=false;
    g.drawImage(sheet.el,0,0,w,h,ox+l*size,oy+t*size,w*size,h*size);
    l=W;t=H;r=b=0;
  }
  return {ready,begin,end,rect,line,poly,ellipse,star,width:W,height:H,buf,area:()=>[l,t,r,b]};
})();
