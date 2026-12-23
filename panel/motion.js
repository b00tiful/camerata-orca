// Moving details share the map clock, depth queue and integer sprite grid.
globalThis.GuildMotion=(()=>{
  const {sin,cos,round,abs,max,PI}=Math,ink='#20172e',ice='#8cfaff',gold='#ffbe51',white='#fff8da';
  function clock({line,circle,r},t){
    const swing=sin(t*PI),dx=round(3*swing);
    line(0,-43,dx,-21,'#cc7937',2);line(0,-43,dx,-21,gold);
    circle(dx,-21,3,3,gold,'#904128');r(dx-1,-23,2,2,white);
    // One full day per half hour, matching the sky cycle.
    for(const [period,angle,length,c] of [[900,1.1,3,ink],[75,-1.8,5,ink],[1.25,0,5,'#ba4337']]){
      const a=angle+t*2*PI/period;
      line(0,-56,round(length*sin(a)),-56-round(length*cos(a)),c);
    }
    r(0,-56,1,1,gold);
  }
  function flame({r},t,scale,blue,base){
    const [edge,mid,hot]=blue?['#236de0','#43eaff','#deffff']:['#f2421c','#ff9821','#fff49c'];
    for(let i=-2;i<=2;i++){
      const phase=t*6.5+i*2.35,h=round(scale*(31-6*abs(i)+4*sin(phase)+2*sin(phase*1.7)));
      for(let j=0;j<h;j++){
        const q=j/h,x=round(scale*(i*8+q*(3*sin(phase-5*q)+2*sin(3*t-q*8))));
        const w=round(scale*(6.8-abs(i))*(1-q)*(1+.22*sin(phase-8*q)));
        r(x-w,base-j,2*w+1,1,edge);
        if(q<.78)r(x-round(w*.64),base-j,2*round(w*.64)+1,1,mid);
        if(q<.42)r(x-(w>>2),base-j,2*(w>>2)+1,1,hot);
      }
      const u=(t*.84+i*.23+1)%1;
      if(scale>.5&&u<.85)r(round((i*8+3*sin(u*7+i))*scale),base-round((15+u*28)*scale),1,2,u>.55?edge:hot);
    }
  }
  function arm({circle,line,r},t,v){
    const a=-1.87+.35*sin(t*1.27),b=-.26+.68*sin(t*1.27+.8);
    const x=round(26*cos(a)),y=-9+round(26*sin(a)),u=x+round(27*cos(b)),z=y+round(27*sin(b));
    const paint=v?gold:'#f57c3c';
    for(const [i,j,k,l] of [[0,-9,x,y],[x,y,u,z]]){
      line(i,j,k,l,ink,9);line(i,j,k,l,paint,6);line(i,j-2,k,l-2,'#ffdfa0',1);
      line(i,j+4,k,l+4,'#52617e',2);
    }
    for(const [i,j] of [[0,-9],[x,y],[u,z]]){
      circle(i,j,5,5,'#b7cbe3',ink);circle(i,j,3,3,'#47536e');r(i-1,j-1,2,2,ice);
    }
    const jaw=round(4+2*cos(t*2.54));
    for(const s of [-1,1]){
      line(u+s*3,z+3,u+s*jaw,z+10,ink,4);line(u+s*3,z+3,u+s*jaw,z+10,'#adbed9',2);
      r(u+s*jaw-1,z+10,3,2,gold);
    }
    if(v&&jaw===2)for(let i=0;i<5;i++)r(u+round(7*sin(t*22+i)),z+12+round(5*cos(t*16+i)),2,2,i%2?ice:white);
  }
  function rover({r,pill,circle,line},t,v){
    // Limited travel on the charging pad. Wheel angle follows actual displacement.
    const drive=round(7*sin(t*.86));
    for(const i of [-20,0,20]){
      circle(i,-6,7,7,ink);circle(i,-6,6,6,'#414360');
      for(let j=0;j<8;j++){
        const phase=drive/7+j*PI/4;
        r(i+round(6*cos(phase)),-6+round(6*sin(phase)),1,1,'#8f97aa');
      }
    }
    pill(-27,-27,55,18,ink);pill(-26,-26,53,15,v?'#dc6937':'#87a7bf');
    r(-24,-26,49,2,v?'#ffb662':'#e6f9ff');r(-24,-13,49,2,'#475b7f');
    for(let i=0;i<4;i++){r(-23+i*9,-33,8,6,'#1e3151');r(-23+i*9,-33,8,1,'#71b2e2')}
    for(let i=0;i<3;i++)r(10+i*3,-21,2,7,'#47536f');
    const pan=round(5*sin(t*.87)),y=-51+round(3*cos(t*1.74)),x=17+pan;
    line(17,-28,x,y,ink,5);line(17,-28,x,y,'#a5bed0',3);
    pill(x-10,y-6,21,13,ink);pill(x-9,y-5,19,11,v?'#ee8038':'#9ab9ca');
    pill(x-7,y-4,15,8,'#24304a');
    for(const i of [-4,4])circle(x+i+round(pan*.28),y,2,2,ice);
    r(x-7,y-5,13,1,white);r(x+6,y-9,1,4,ink);r(x+5,y-10,3,2,sin(6*t)>0?gold:'#bd4144');
    for(let i=0;i<4;i++)for(let j=0;j<2;j++)r(-22+i*9+j*3,-31,2,3,'#3970b2');
    pill(-21,-22,28,8,ink);
    for(let i=0;i<6;i++)r(-19+i*4,-20,2,4,i<3+3*sin(t*2)?ice:'#45557b');
    for(const i of [-20,0,20]){
      circle(i,-6,4,4,'#828da4',ink);circle(i,-6,2,2,'#394059');
      r(i+round(3*cos(drive/7)),-6+round(3*sin(drive/7)),1,1,gold);
    }
    r(22,-20,4,3,sin(t*5)>0?white:gold);
  }
  function drone({circle,r,line,pill},t,v){
    const y=round(5*sin(3*t)),x=round(24*cos(t*.93)),scan=round(15*sin(2*t));
    circle(x,23,11,3,'#17182b58');
    if(sin(t*.93)>.1){
      for(let j=0;j<36-y;j++){
        const p=j/(36-y),w=round(9*p);
        r(x+round(scan*p)-w,y-12+j,2*w+1,1,'#63fff626');
      }
      line(x+scan-9,24,x+scan+9,24,ice);
    }
    line(x-15,y-19,x+15,y-19,ink,4);
    for(const i of [-15,15]){
      const w=round(3+6*abs(sin(t*22+i)));
      circle(x+i,y-22,9,2,'#b4fffa50');r(x+i-w,y-22,w*2,1,white);
      pill(x+i-3,y-21,7,6,ink);r(x+i-2,y-19,5,2,gold);
    }
    pill(x-9,y-23,19,13,ink);pill(x-8,y-22,17,9,v?'#ff8651':'#aecdda');
    r(x-5,y-21,10,1,white);circle(x,y-15,4,4,'#245979',ink);circle(x+round(scan/9),y-15,2,2,ice);
  }
  function screen({r},t,v){
    if(v!==2)r(-19,-46,39,24,'#122945');
    if(!v)for(let i=0;i<9;i++){
      const h=round(11+5*sin(t*2+i)+3*cos(t*4-i));
      r(i*4-17,-23-h,3,h,i%4?'#328db8':'#dd7255');r(i*4-17,-23-h,3,2,i%4?ice:gold);
    }
    if(v===1)for(let i=0;i<37;i++)r(i-18,-34+round(8*sin(.43*i-3*t)*cos(.12*i+t)),1,2,ice);
    if(v===2)r(round(14*cos(t)),-34+round(5*sin(t)),2,2,white);
    if(v===3)for(let i=0;i<7;i++)r(-17,-44+i*3,7+((i+Math.floor(t*2))*7)%26,1,[ice,gold,'#f594bd'][i%3]);
    r(-18+Math.floor(t*14)%36,-45,1,22,'#ccffff59');
  }
  function rack({r},t){
    const row=Math.floor(t*3)%8;
    for(let i=0;i<8;i++){
      r(-8,-55+round(i*6.5),1,1,i===row?white:'#8f638b');
      r(5,-55+round(i*6.5),2,1,sin(t*4+i)>0?ice:'#263c5b');
    }
  }
  function tank({r},t){
    for(let i=0;i<6;i++){
      const p=(t*.22+i/6)%1,x=round(9*sin(i*1.62)+2*cos(p*7)),y=-13-round(p*36);
      r(x,y,2,1,'#b4fbff99');r(x-1,y+1,1,1,'#ecffffde');
    }
  }
  function enqueue(queue,kit,view,t,region){
    const sites=HubWorld.anchors.sites;
    function add(kind,paint){
      for(const [x,y,v] of sites[kind]||[]){
        if(!view.covers({x,y}))continue;
        const time=t+x*.17,dx=kind==='rover'?round(7*sin(time*.86)):0;
        queue.push([y,()=>kit.local(x+dx,y,1,0,()=>kit.grid(0,0,()=>paint(kit,time,v)))]);
      }
    }
    add('clock',clock);
    add('fire',(k,t,v)=>flame(k,t,.67,v,-5));
    add('hearth',(k,t,v)=>flame(k,t,.82,v===2,-7));
    if(region==='guild'||region==='vesper')add('forge',(k,t)=>flame(k,t,1,false,-8));
    if(region!=='lab')add('range',(k,t)=>flame(k,t,.46,false,-4));
    if(region==='lab'){
      add('arm',arm);add('rover',rover);add('drone',drone);add('console',screen);add('rackmount',rack);add('tank',tank);
    }
  }
  return {enqueue};
})();
