/* ===== Effekte und Klänge =====
   Partikel: ParticleEmitter von melonJS (Funkeln, Konfetti, Staub, Abgas, Flammen, Sternchen beim Aufprall).
   Klänge: audio.tone / audio.noise von melonJS, ganz ohne Sounddateien. Musik: die MP3s aus ../assets/music. */
function dotTexture(size,soft){ const c=document.createElement('canvas'); c.width=c.height=size; const g=c.getContext('2d'); const gr=g.createRadialGradient(size/2,size/2,0,size/2,size/2,size/2);
  gr.addColorStop(0,'rgba(255,255,255,1)'); gr.addColorStop(soft?.35:.8,'rgba(255,255,255,'+(soft?.8:1)+')'); gr.addColorStop(1,'rgba(255,255,255,0)'); g.fillStyle=gr; g.fillRect(0,0,size,size); return c; }
function starTexture(size){ const c=document.createElement('canvas'); c.width=c.height=size; const g=c.getContext('2d'); g.translate(size/2,size/2); g.fillStyle='#fff'; g.beginPath();
  for(let k=0;k<10;k++){ const a=k*Math.PI/5-Math.PI/2, r=k%2?size*.2:size*.48; g.lineTo(Math.cos(a)*r,Math.sin(a)*r); } g.closePath(); g.fill(); return c; }
const FX={em:{},
 init(world){ const dot=dotTexture(32,true), hard=dotTexture(32,false), st=starTexture(32);
  const E=(name,o,z)=>{ const e=new me.ParticleEmitter(0,0,Object.assign({width:X(2),height:X(2),referenceSpace:'world'},o)); world.addChild(e,z); this.em[name]=e; };
  E('sparkle',{image:st,totalParticles:16,tintOverLife:['#fffbe6','#ffd166','#ff9e00'],textureAdditive:true,speed:5,speedVariation:3,angleVariation:Math.PI,minLife:350,maxLife:750,minStartScale:.6,maxStartScale:1.1,minEndScale:.1,maxEndScale:.2,gravity:0,minRotation:-3,maxRotation:3},35);
  E('confetti',{totalParticles:70,textureSize:9,tintOverLife:['#ff70a6','#70d6ff','#ffd670','#e9ff70','#ff9770'],speed:9,speedVariation:5,angle:Math.PI/2,angleVariation:1.2,minLife:900,maxLife:1700,gravity:.18,minRotation:-6,maxRotation:6,minStartScale:.8,maxStartScale:1.4},36);
  E('dust',{image:dot,totalParticles:6,tint:'#e9d8a6',speed:1,speedVariation:1,angleVariation:Math.PI,minLife:400,maxLife:900,minStartScale:.8,maxStartScale:1.5,minEndScale:2,maxEndScale:3,gravity:0},12);
  E('puff',{image:dot,totalParticles:2,tint:'#f8f9fa',speed:.6,speedVariation:.5,angleVariation:Math.PI,minLife:350,maxLife:700,minStartScale:.4,maxStartScale:.7,minEndScale:1.4,maxEndScale:2,gravity:0},12);
  E('flame',{image:hard,totalParticles:3,tintOverLife:['#fff3b0','#ffd166','#ff70a6','#9b5de5'],textureAdditive:true,speed:1,speedVariation:1,angleVariation:Math.PI,minLife:250,maxLife:500,minStartScale:.8,maxStartScale:1.3,minEndScale:.1,maxEndScale:.2,gravity:0},13);
  E('stars',{image:st,totalParticles:8,tintOverLife:['#ffffff','#ffd166','#ff70a6'],speed:6,speedVariation:2,angleVariation:Math.PI,minLife:400,maxLife:700,minStartScale:.6,maxStartScale:.9,gravity:0,minRotation:-5,maxRotation:5},37);
  E('boom',{image:dot,totalParticles:26,tintOverLife:['#fff3b0','#ff9e00','#ff006e','#3a0ca3'],textureAdditive:true,speed:7,speedVariation:4,angleVariation:Math.PI,minLife:300,maxLife:800,minStartScale:.8,maxStartScale:1.6,minEndScale:.2,maxEndScale:.4,gravity:0},37); },
 at(name,x,z,n){ const e=this.em[name]; if(!e) return; e.pos.set(X(x)-e.width/2,X(z)-e.height/2,e.pos.z); e.burstParticles(n); },
 sparkle(x,z){ this.at('sparkle',x,z); }, confetti(x,z){ this.at('confetti',x,z); }, dust(x,z){ this.at('dust',x,z,2); }, puff(x,z){ this.at('puff',x,z,1); },
 flame(x,z){ this.at('flame',x,z,2); }, stars(x,z,k){ this.at('stars',x,z,Math.round(4+8*k)); }, boom(x,z){ this.at('boom',x,z); } };

/* ---------- Klänge ---------- */
let muted=false; try{ muted=localStorage.getItem('ldr2d_mute')==='1'; }catch(e){}
const Sfx={eng:null,
 ok(){ return !muted&&me.audio.getAudioContext&&me.audio.getAudioContext(); },
 note(f){ if(!this.ok()) return; me.audio.tone({freq:[f,f*2],duration:.22,gain:.07,wave:'triangle'}); },
 chime(){ if(!this.ok()) return; me.audio.tone({freq:659,duration:.14,gain:.08,wave:'triangle'}); me.audio.tone({freq:880,duration:.16,gain:.08,wave:'triangle',delay:.1}); me.audio.tone({freq:[1318,1760],duration:.5,gain:.06,wave:'sine',delay:.2}); },
 fanfare(){ if(!this.ok()) return; [523,659,784,1046].forEach((f,i)=>me.audio.tone({freq:[f,f*1.5],duration:.2,gain:.06,wave:'square',delay:i*.09})); },
 bump(k){ if(!this.ok()) return; me.audio.tone({freq:140,duration:.18,gain:.12*k+.04,wave:'sine',pitchSlide:.4}); me.audio.noise({duration:.12,gain:.05*k+.02,type:'brown',filter:{type:'lowpass',frequency:700}}); },
 whoosh(){ if(!this.ok()) return; me.audio.noise({duration:.7,gain:.09,type:'pink',filter:{type:'bandpass',frequency:400},filterSweep:6}); me.audio.tone({freq:300,duration:.5,gain:.05,wave:'sawtooth',pitchSlide:3}); },
 click(){ if(!this.ok()) return; me.audio.noise({duration:.05,gain:.12,type:'white',filter:{type:'highpass',frequency:3000}}); me.audio.tone({freq:1800,duration:.06,gain:.05,delay:.06}); },
 tweet(){ if(!this.ok()) return; const f=rr(2200,3200); me.audio.tone({freq:f,duration:.07,gain:.03,pitchSlide:1.3}); me.audio.tone({freq:f*1.1,duration:.06,gain:.03,pitchSlide:1.3,delay:.09}); },
 blip(){ if(!this.ok()) return; me.audio.tone({freq:rr(380,520),duration:.035,gain:.025,wave:'square'}); },
 engine(k,th){ const ctx=me.audio.getAudioContext&&me.audio.getAudioContext(); if(!ctx||ctx.state!=='running') return;
  if(!this.eng){ try{ const o=ctx.createOscillator(), o2=ctx.createOscillator(), f=ctx.createBiquadFilter(), g=ctx.createGain(); o.type='sawtooth'; o2.type='square'; f.type='lowpass'; f.frequency.value=420; g.gain.value=0;
    o.connect(f); o2.connect(f); f.connect(g); g.connect(me.audio.getMasterGain()||ctx.destination); o.start(); o2.start(); this.eng={o,o2,f,g}; }catch(e){ this.eng={dead:1}; } }
  if(this.eng.dead) return; const e=this.eng, t=ctx.currentTime; const kind=G.player&&G.player.kind; const base=kind==='smaragd'?52:38;
  e.o.frequency.setTargetAtTime(base+k*(kind==='smaragd'?150:90),t,.08); e.o2.frequency.setTargetAtTime((base+k*90)*.5,t,.08); e.g.gain.setTargetAtTime(muted||G.state!=='drive'?0:.018+.03*k+(th?.012:0),t,.1); } };
function toggleMute(){ muted=!muted; try{ localStorage.setItem('ldr2d_mute',muted?'1':'0'); }catch(e){} Music.vol(); toast(muted?'Ton aus':'Ton an'); }
const Music={el:null,list:['sky-blue','june-2023','july-2018','october-2019','winter'],i:0,
 start(){ if(this.el) return; try{ this.el=new Audio(); this.el.volume=.32; this.el.addEventListener('ended',()=>{ this.i=(this.i+1)%this.list.length; this.play(); }); this.el.addEventListener('error',()=>{}); this.vol(); this.play(); }catch(e){} },
 play(){ if(!this.el) return; this.el.src='../assets/music/'+this.list[this.i]+'.mp3'; const p=this.el.play(); if(p&&p.catch) p.catch(()=>{}); },
 vol(){ if(this.el) this.el.muted=muted; } };
