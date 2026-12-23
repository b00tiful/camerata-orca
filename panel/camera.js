// View coordinates are CSS pixels. World coordinates are tile art pixels.
globalThis.HubCamera=(()=>{
  const {width:W,height:H,center,beyond={north:0,south:0}}=HubWorld;
  const clamp=(a,l,r)=>Math.max(l,Math.min(r,a));
  class View{
    constructor(w,h){
      this.x=center[0];this.y=center[1];this.zoom=1;
      this.resize(w,h);
    }
    resize(w,h){
      this.w=Math.max(1,w);this.h=Math.max(1,h);
      this.base=Math.max(.56,Math.min(this.w/650,this.h/454));
      this.limit();
    }
    limit(){
      // One step past the whole map there is the whole world: mountains, map and islands at once.
      this.zoom=clamp(this.zoom,Math.min(this.w/W,this.h/(H+beyond.north+beyond.south))/this.base,3.2);
      this.scale=this.base*this.zoom;
      const a=Math.min(W/2,this.w/(2*this.scale)),half=this.h/(2*this.scale),b=Math.min(H/2,half);
      // Only a view of the whole map opens the land beyond it, up and down.
      const seen=clamp((this.h/this.scale/H-.69)/.26,0,1);this.reach=seen*seen*(3-2*seen);
      this.x=clamp(this.x,a,W-a);
      this.top=Math.min(H/2,this.reach?half-beyond.north*this.reach:b,b);this.low=Math.max(H/2,this.reach?H-half+beyond.south*this.reach:H-b,H-b);
      this.y=clamp(this.y,this.top,this.low);
      this.tx=Math.round(this.w/2-this.scale*this.x);
      this.ty=Math.round(this.h/2-this.scale*this.y);
    }
    // -1 when the view has left for the mountains, 1 for the islands, 0 over the map.
    get side(){
      if(this.reach<.5)return 0;
      return this.y<H/2&&this.y-this.top<(H/2-this.top)*.45?-1:this.y>H/2&&this.low-this.y<(this.low-H/2)*.45?1:0;
    }
    center(x,y){this.x=x;this.y=y;this.limit()}
    home(){this.zoom=1;this.center(...center)}
    toScreen(x,y){return [this.tx+x*this.scale,this.ty+y*this.scale]}
    toWorld(x,y){return [(x-this.tx)/this.scale,(y-this.ty)/this.scale]}
    magnify(factor,sx=this.w/2,sy=this.h/2){
      const [x,y]=this.toWorld(sx,sy);
      this.zoom*=factor;this.limit();
      this.center(x-(sx-this.w/2)/this.scale,y-(sy-this.h/2)/this.scale);
    }
    // Interpolate the whole transform. A wheel gesture keeps its cursor pivot.
    blend(from,to,p){
      this.zoom=from.zoom+(to.zoom-from.zoom)*p;
      const k=to.zoom*p/this.zoom;
      this.center(from.x+(to.x-from.x)*k,from.y+(to.y-from.y)*k);
    }
    covers(a){const [x,y]=this.toScreen(a.x,a.y),m=this.scale*110;
      return x>-m&&x<this.w+m&&y>-m&&y<this.h+m}
  }
  function attach(el,notify,stop=()=>{},magnify){
    const v=new View(el.clientWidth,el.clientHeight);
    let hold,dragged=false;
    el.onpointerdown=e=>{
      if(e.button!==0||hold||e.target.closest('[data-ui]'))return;
      stop();dragged=false;
      hold={id:e.pointerId,x:v.x,y:v.y,left:e.clientX,top:e.clientY};
      // Capture on the initial element so a stationary click can edit a hero.
      e.target.setPointerCapture(e.pointerId);
    };
    el.onpointermove=e=>{
      if(!hold||hold.id!==e.pointerId)return;
      const dx=e.clientX-hold.left,dy=e.clientY-hold.top;
      if(!dragged&&Math.hypot(dx,dy)<4)return;
      dragged=true;el.classList.add('dragging');
      v.center(hold.x-dx/v.scale,hold.y-dy/v.scale);notify();
    };
    el.onpointerup=el.onpointercancel=el.onlostpointercapture=e=>{
      if(hold?.id===e.pointerId){hold=null;el.classList.remove('dragging')}
    };
    el.addEventListener('click',e=>{
      if(dragged&&e.detail&&!e.target.closest('[data-ui]')){e.stopPropagation();e.preventDefault()}
      dragged=false;
    },true);
    el.addEventListener('wheel',e=>{
      if(e.ctrlKey||e.target.closest('[data-ui]'))return;
      e.preventDefault();
      const b=el.getBoundingClientRect();
      const factor=Math.exp(-clamp(e.deltaY*(e.deltaMode===1?18:1),-180,180)*.0018);
      if(magnify)return magnify(factor,e.clientX-b.left,e.clientY-b.top);
      v.magnify(factor,e.clientX-b.left,e.clientY-b.top);
      notify();
    },{passive:false});
    el.onkeydown=e=>{
      if(e.altKey||e.metaKey||e.ctrlKey||e.target.closest('[data-ui]'))return;
      stop();
      const keys={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
      if(Object.hasOwn(keys,e.key)){
        const [x,y]=keys[e.key];v.center(v.x+65*x/v.scale,v.y+65*y/v.scale);
      }else if(e.key==='Home'||e.key==='0')v.home();
      else if(['=','+','-'].includes(e.key))v.magnify(e.key==='-'?.8:1.25);
      else return;
      e.preventDefault();notify();
    };
    return v;
  }
  // Snap every rectangle to whole device pixels. A fractional zoom otherwise
  // leaves half-transparent edges and seams, which read as blur. Neighbours
  // round the same edge, so no gap appears and no 1 px detail is lost.
  function sharpen(g){
    if(!g.fillRect||!g.setTransform)return g;
    const raw={};
    for(const k of ['fillRect','save','restore','translate','scale','rotate','setTransform'])raw[k]=g[k].bind(g);
    let a=1,d=1,e=0,f=0,free=false;
    const stack=[];
    g.save=()=>{stack.push([a,d,e,f,free]);raw.save()};
    g.restore=()=>{if(stack.length)[a,d,e,f,free]=stack.pop();raw.restore()};
    g.translate=(x,y)=>{e+=a*x;f+=d*y;raw.translate(x,y)};
    g.scale=(x,y)=>{a*=x;d*=y;raw.scale(x,y)};
    g.rotate=q=>{if(q)free=true;raw.rotate(q)};
    g.setTransform=(m,b,c,n,x,y)=>{a=m;d=n;e=x;f=y;free=!!(b||c);raw.setTransform(m,b,c,n,x,y)};
    g.fillRect=(x,y,w,h)=>{
      if(free||!a||!d)return raw.fillRect(x,y,w,h);
      const l=Math.round(a*x+e),t=Math.round(d*y+f);
      const r=Math.round(a*(x+w)+e)||0,b=Math.round(d*(y+h)+f)||0;
      const u=r===l?Math.sign(a*w):r-l,v=b===t?Math.sign(d*h):b-t;
      raw.fillRect((l-e)/a,(t-f)/d,u/a,v/d);
    };
    return g;
  }
  // Backing pixels per CSS pixel: native density, bounded for very large screens.
  function density(w,h,ratio=1){
    return Math.max(1,Math.min(ratio||1,3,Math.sqrt(8.3e6/(w*h))));
  }
  return {View,attach,sharpen,density};
})();
