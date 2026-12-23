// All sound is made locally after a click. No timer runs independently of the map.
globalThis.GuildSound=class {
  get playing(){return !!this.ctx}
  close(){this.ctx?.close();this.ctx=null;this.layers=null;this.out=null}
  pause(){if(this.ctx?.state==='running')this.ctx.suspend()}
  resume(){if(this.ctx?.state==='suspended')this.ctx.resume()}
  quiet(value){
    this.muted=value;
    if(this.out)this.out.gain.setTargetAtTime(value?0:.25,this.ctx.currentTime,.15);
  }
  async toggle(){
    if(this.ctx)return this.close();
    const c=this.ctx=new (window.AudioContext||window.webkitAudioContext)();
    await c.resume();
    if(c!==this.ctx)return;
    this.out=c.createGain();this.out.gain.value=this.muted?0:.25;this.out.connect(c.destination);
    const buffer=c.createBuffer(1,3*c.sampleRate,c.sampleRate),data=buffer.getChannelData(0);
    for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
    this.layers=[220,2400].map(freq=>{
      const noise=c.createBufferSource(),filter=c.createBiquadFilter(),gain=c.createGain();
      noise.loop=true;noise.buffer=buffer;filter.type='bandpass';filter.frequency.value=freq;
      noise.connect(filter).connect(gain).connect(this.out);gain.gain.value=0;
      noise.start();return gain.gain;
    });
    this.next=0;this.chime=0;this.index=0;
    this.accent('spin');
  }
  note(freq,offset,duration,strength,drop=1){
    const c=this.ctx,s=c.currentTime+offset,o=c.createOscillator(),g=c.createGain();
    o.frequency.setValueAtTime(freq,s);o.frequency.exponentialRampToValueAtTime(freq*drop,s+duration);
    g.gain.setValueAtTime(.0001,s);g.gain.exponentialRampToValueAtTime(strength,s+.013);
    g.gain.exponentialRampToValueAtTime(.0001,s+duration);
    o.connect(g).connect(this.out);o.start(s);o.stop(s+duration+.01);
  }
  accent(key){
    if(!this.playing||!this.layers)return;
    const pair=({tea:[784,987],cat:[440,523],gust:[587,880],spin:[523,784],fire:[196,293],guild:[587,880],vesper:[220,262],cave:[988,1319],lab:[659,1047]})[key]||[392,587];
    pair.forEach((f,i)=>this.note(f,i*.13,.85,.11));
  }
  update(sky,v,t){
    const c=this.ctx;
    if(!c||!this.layers||c.currentTime<this.next)return;
    this.next=c.currentTime+.37;
    const rain=sky.weight('rain',t),night=sky.weight('night',t);
    const hearth=Math.max(0,1-Math.hypot(v.x-211,v.y-504)/520);
    this.layers[0].setTargetAtTime(.19+.09*GuildWeather.wind(v.x,t)+hearth*.21,c.currentTime,.7);
    this.layers[1].setTargetAtTime(.008+.14*rain,c.currentTime,.45);
    if(hearth&&Math.random()<.46)this.note(970+Math.random()*350,0,.048,.038*hearth,.23);
    if(t<this.chime)return;
    this.chime=t+6+Math.random()*9;
    const hz=[392,493.88,587.33,659.26,783.99,659.26,493.88][this.index++%7]*(night>.6?.5:1);
    this.note(hz,0,3,.069);this.note(hz*2,.021,1.8,.021);this.note(hz*1.5,.51,2.5,.038);
  }
};
