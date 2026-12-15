/* ===== Spiellogik der 2D-Fassung =====
   Fahren, Funken, Verkehr, Missionen, Gespräche, Kamera, Tageszeit.
   Die Geschichte selbst (STORY, MISSIONS, BARKS, CHAPTERS) kommt unverändert aus ../src/story.js. */
const G={ state:'title', time:0, hour:18.6, light:0, total:0, boosts:0, hits:0, boostT:0, mission:-1, event:null, eventT:0, eventGot:0, flags:{}, photos:[], paint:0,
  player:null, parked:null, playT:0, route:null, routeT:0, skids:[], boostTrail:[], embers:[], chain:0, chainT:0, driftT:0, barkT:25, lastCh:0, trial:null, hints:{}, spotHint:{}, trialHint:{} };
const envCur={rain:0};
let NIGHT=0, APP=null, STAGE=null;
const rr=(a,b)=>a+(b-a)*Math.random();
const pick=a=>a[Math.floor(Math.random()*a.length)];
const $=id=>document.getElementById(id);
const isTouch=matchMedia('(pointer:coarse)').matches||('ontouchstart' in window&&navigator.maxTouchPoints>0);

/* ---------- Autos ---------- */
function newCar(kind,x,z,h){ return {kind,get car(){ return this.kind; },x,z,h,vx:0,vz:0,v:0,steer:0,sx:1,sy:1,squash:0,brake:0}; }
const NPC_DEFS=[{L:4.2,W:2,col:'#ff8fab'},{L:4.4,W:2,col:'#4cc9f0',hat:'#ffd166'},{L:4,W:1.9,col:'#ffd166'},{L:4.6,W:2.1,col:'#80ed99'},{L:4.2,W:2,col:'#c77dff'},{L:5.6,W:2.3,col:'#f4a261',hat:'#ffffff'},{L:4.3,W:2,col:'#ff595e'}];
const TRAFFIC=[];
function spawnTraffic(){ TRAFFIC.length=0; const roads=EDGES.filter(e=>e.kind!=='bridge'||Math.random()<.5);
  for(let k=0;k<46;k++){ const e=pick(roads); TRAFFIC.push({e,dir:Math.random()<.5?0:1,s:rr(0,len(e)),spd:e.kind==='motorway'?rr(22,30):rr(8,13),cur:0,def:pick(NPC_DEFS),x:0,z:0,h:0}); }
  for(const c of TRAFFIC) placeNpc(c); }
function len(e){ return Math.hypot(e.b.x-e.a.x,e.b.z-e.a.z); }
function placeNpc(c){ const e=c.e, A=c.dir?e.b:e.a, B=c.dir?e.a:e.b, L=len(e)||1; const dx=(B.x-A.x)/L, dz=(B.z-A.z)/L; const lane=e.kind==='motorway'?5.5:3;
  c.x=A.x+dx*c.s-dz*lane; c.z=A.z+dz*c.s+dx*lane; const h=Math.atan2(dz,dx); let d=h-c.h; while(d>Math.PI) d-=2*Math.PI; while(d<-Math.PI) d+=2*Math.PI; c.h+=d*Math.min(1,.25); c.hx=dx; c.hz=dz; }
function updateTraffic(dt){ const pl=G.player;
  for(const c of TRAFFIC){ const L=len(c.e); let want=c.spd;
    if(pl){ const ax=c.x+c.hx*7, az=c.z+c.hz*7; if(Math.hypot(pl.x-ax,pl.z-az)<6) want=0; }
    c.cur+=(want-c.cur)*Math.min(1,dt*2); c.s+=c.cur*dt;
    if(c.s>=L){ const n=c.dir?c.e.a:c.e.b; const opts=n.e.filter(e=>e!==c.e); const ne=opts.length?pick(opts):c.e; c.dir=ne.a===n?0:1; c.e=ne; c.s=c.s-L; if(ne===c.e&&!opts.length) c.s=0; }
    placeNpc(c); } }

/* ---------- Funken ---------- */
const SPARKS=[];
function spawnSparks(){ SPARKS.length=0; for(const e of EDGES){ const L=len(e); const step=e.kind==='motorway'?40:24; for(let s=10;s<L-8;s+=step){ if(Math.random()<.35) continue; const f=s/L; const dx=(e.b.x-e.a.x)/L, dz=(e.b.z-e.a.z)/L, off=rr(-3.5,3.5);
  SPARKS.push({x:e.a.x+(e.b.x-e.a.x)*f-dz*off,z:e.a.z+(e.b.z-e.a.z)*f+dx*off,alive:true,ph:Math.random()*6,back:0}); } }
  for(let k=0;k<14;k++){ SPARKS.push({x:-300-k*9,z:180+Math.sin(k*.9)*3.5,alive:true,ph:k,back:0}); } } // ein Funkenkranz für den Anfang in Belval
const PENTA=[523.25,587.33,659.25,783.99,880,1046.5,1174.7,1318.5,1568,1760];
function collect(s){ s.alive=false; s.back=90; G.light++; G.total++; if(G.event==='glow') G.eventGot++;
  G.chain=G.chainT>0?G.chain+1:1; G.chainT=1.3; Sfx.note(PENTA[Math.min(G.chain-1,PENTA.length-1)]);
  if(G.chain%10===0){ G.light+=3; pop('Funken-Kette! +3',s.x,s.z,'gold'); Sfx.fanfare(); } else if(G.chain>=3) pop('×'+G.chain,s.x,s.z,'small');
  FX.sparkle(s.x,s.z); bumpJar(); }

/* ---------- Eingabe ---------- */
function bindKeys(){ const K=me.input.KEY;
  const b=(k,a,lock)=>me.input.bindKey(k,a,lock);
  b(K.W,'up'); b(K.UP,'up'); b(K.S,'down'); b(K.DOWN,'down'); b(K.A,'left'); b(K.LEFT,'left'); b(K.D,'right'); b(K.RIGHT,'right'); b(K.SHIFT,'hand');
  b(K.SPACE,'boost',true); b(K.C,'swap',true); b(K.K,'map',true); b(K.P,'pause',true); b(K.ESC,'pause',true); b(K.M,'mute',true); b(K.L,'paint',true); b(K.ENTER,'talk',true);
  try{ const GP=me.input.GAMEPAD; me.input.bindGamepad(0,{type:'buttons',code:GP.BUTTONS.FACE_1},K.W); me.input.bindGamepad(0,{type:'buttons',code:GP.BUTTONS.FACE_2},K.S); me.input.bindGamepad(0,{type:'buttons',code:GP.BUTTONS.FACE_3},K.SPACE);
    me.input.bindGamepad(0,{type:'buttons',code:GP.BUTTONS.FACE_4},K.C); me.input.bindGamepad(0,{type:'buttons',code:GP.BUTTONS.START},K.P);
    me.input.bindGamepad(0,{type:'axes',code:GP.AXES.LX,threshold:-.2},K.LEFT); me.input.bindGamepad(0,{type:'axes',code:GP.AXES.LX,threshold:.2},K.RIGHT); }catch(e){} }
const key=a=>me.input.isKeyPressed(a);

/* ---------- Kollision: Kreis gegen Rechtecke (über ein grobes Raster schnell gefunden) ---------- */
const SH={c:40,m:new Map()};
function buildHash(){ SH.m.clear(); for(const o of SOLID){ for(let i=Math.floor(o.x0/SH.c);i<=Math.floor(o.x1/SH.c);i++) for(let j=Math.floor(o.z0/SH.c);j<=Math.floor(o.z1/SH.c);j++){ const k=i*10007+j; let a=SH.m.get(k); if(!a) SH.m.set(k,a=[]); a.push(o); } } }
function nearSolids(x,z){ const a=SH.m.get(Math.floor(x/SH.c)*10007+Math.floor(z/SH.c)); return a||[]; }
function collide(c,R){ let hit=0, nx=0, nz=0;
  for(let it=0;it<2;it++) for(const o of nearSolids(c.x,c.z)){ if(o.x1-o.x0>3000) continue; const px=clamp(c.x,o.x0,o.x1), pz=clamp(c.z,o.z0,o.z1); let dx=c.x-px, dz=c.z-pz; const d=Math.hypot(dx,dz);
    if(d<R){ if(d<1e-4){ // Mittelpunkt im Rechteck: zur nächsten Kante schieben
        const l=c.x-o.x0, r2=o.x1-c.x, t=c.z-o.z0, b2=o.z1-c.z, m=Math.min(l,r2,t,b2); if(m===l){dx=-1;dz=0;} else if(m===r2){dx=1;dz=0;} else if(m===t){dx=0;dz=-1;} else {dx=0;dz=1;} c.x+=dx*(m+R); c.z+=dz*(m+R); }
      else { dx/=d; dz/=d; c.x+=dx*(R-d); c.z+=dz*(R-d); }
      const vn=c.vx*dx+c.vz*dz; if(vn<0){ hit=Math.max(hit,-vn); c.vx-=1.35*vn*dx; c.vz-=1.35*vn*dz; nx=dx; nz=dz; } } }
  // Weltrand
  c.x=clamp(c.x,WORLD.x0+2,WORLD.x1-2); c.z=clamp(c.z,WORLD.z0+2,WORLD.z1-2);
  return hit; }

/* ---------- Fahren ---------- */
function drive(dt){ const pl=G.player, C=CARS[pl.kind];
  let th=key('up')?1:0, br=key('down')?1:0, st=(key('right')?1:0)-(key('left')?1:0); const hb=key('hand');
  if(G.trial&&G.trial.t<0){ th=0; }
  const fx=Math.cos(pl.h), fz=Math.sin(pl.h); let v=pl.vx*fx+pl.vz*fz, lat=-pl.vx*fz+pl.vz*fx;
  const off=!onRoad(pl.x,pl.z,.5)&&!(LM.glow&&pl.x>LM.glow.x0&&pl.x<LM.glow.x1&&pl.z>LM.glow.z0&&pl.z<LM.glow.z1);
  const bst=G.boostT>0?1:0; const max=C.max*(off?.55:1)*(bst?1.35:1)*(pl.kind==='smaragd'&&G.mission<1?.8:1);
  if(th){ if(v<-.5) v+=28*dt; else v+=C.acc*(bst?1.8:1)*dt*(1-Math.max(0,v)/max*.85); }
  if(br){ if(v>.5) v-=26*dt; else v=Math.max(-9,v-C.acc*.6*dt); }
  if(!th&&!br) v*=1-Math.min(1,(off?1.4:.45)*dt);
  if(v>max) v+=(max-v)*Math.min(1,dt*2);
  pl.steer+=(st-pl.steer)*Math.min(1,dt*10);
  const sp=Math.abs(v), steerK=Math.min(1,sp/7)*(1-.38*Math.min(1,sp/C.max))*(hb?1.5:1);
  pl.h+=pl.steer*C.turn*steerK*Math.sign(v||1)*dt;
  lat*=Math.exp(-C.grip*dt*(hb?.12:1)*(off?.7:1));
  const nfx=Math.cos(pl.h), nfz=Math.sin(pl.h); pl.vx=nfx*v-nfz*lat; pl.vz=nfz*v+nfx*lat;
  const ox=pl.x, oz=pl.z; pl.x+=pl.vx*dt; pl.z+=pl.vz*dt; pl.v=v; pl.brake=br;
  // gegen Häuser, Wasser und Verkehr
  let hit=collide(pl,2.3);
  for(const c of TRAFFIC){ const d=Math.hypot(c.x-pl.x,c.z-pl.z); if(d<4.4&&d>.01){ const nx=(pl.x-c.x)/d, nz=(pl.z-c.z)/d; pl.x+=nx*(4.4-d); pl.z+=nz*(4.4-d); const vn=pl.vx*nx+pl.vz*nz; if(vn<0){ hit=Math.max(hit,-vn); pl.vx-=1.3*vn*nx; pl.vz-=1.3*vn*nz; } c.cur=0; } }
  if(G.parked){ const c=G.parked, d=Math.hypot(c.x-pl.x,c.z-pl.z); if(d<4.8&&d>.01){ const nx=(pl.x-c.x)/d, nz=(pl.z-c.z)/d; pl.x+=nx*(4.8-d); pl.z+=nz*(4.8-d); const vn=pl.vx*nx+pl.vz*nz; if(vn<0){ hit=Math.max(hit,-vn); pl.vx-=1.3*vn*nx; pl.vz-=1.3*vn*nz; } } }
  if(hit>5){ G.hits++; const k=Math.min(1,hit/25); APP.viewport.shake(4+10*k,180,undefined,undefined,true); pl.squash=.35*k+.1; Sfx.bump(k); FX.stars(pl.x+Math.cos(pl.h)*2.4,pl.z+Math.sin(pl.h)*2.4,k);
    if(hit>9) pop(pick(['BONK!','PLONK!','AUA!','HUCH!','DONG!']),pl.x,pl.z-3,'bonk'); }
  // Quetschen und Strecken: beim Anfahren lang, beim Bremsen und Aufprall kurz
  const acc=(v-(pl.lastV||0))/Math.max(dt,1e-3); pl.lastV=v; pl.squash=Math.max(0,pl.squash-dt*1.6);
  const wob=Math.sin(G.time*38)*pl.squash; const stretch=clamp(acc/60,-.1,.1);
  pl.sx=1+stretch-wob*.5; pl.sy=1-stretch*.6+wob*.5;
  // Driften: Reifenspuren, und eine kleine Belohnung für lange Drifts
  if(Math.abs(lat)>3.2&&sp>8){ G.driftT+=dt; for(const s of [-1,1]) G.skids.push({x:pl.x-nfx*1.6-nfz*s*1,z:pl.z-nfz*1.6+nfx*s*1,a:1}); if(Math.random()<dt*20) FX.dust(pl.x-nfx*2,pl.z-nfz*2); }
  else { if(G.driftT>1.1){ const n=Math.min(5,Math.floor(G.driftT)); G.light+=n; pop('Drift! +'+n,pl.x,pl.z-3,'gold'); Sfx.fanfare(); bumpJar(); } G.driftT=0; }
  if(G.skids.length>260) G.skids.splice(0,G.skids.length-260); for(const s of G.skids) s.a-=dt*.12;
  // Lichtstoß
  if(key('boost')) tryBoost();
  if(G.boostT>0){ G.boostT-=dt; G.boostTrail.push({x:pl.x-nfx*2.6,z:pl.z-nfz*2.6,a:1}); if(Math.random()<dt*30) FX.flame(pl.x-nfx*2.8,pl.z-nfz*2.8); }
  for(const s of G.boostTrail) s.a-=dt*2.2; while(G.boostTrail.length&&G.boostTrail[0].a<=0) G.boostTrail.shift();
  if(sp>3&&Math.random()<dt*(4+sp*.2)) FX.puff(pl.x-nfx*2.8,pl.z-nfz*2.8);
  // Funken einsammeln, mit Magnet in der Nähe
  const mag=G.boostT>0?9:5;
  for(const s of SPARKS){ if(!s.alive){ if(s.back>0&&G.event!=='glow'){ s.back-=dt; if(s.back<=0&&Math.hypot(s.x-pl.x,s.z-pl.z)>60) s.alive=true; } continue; }
    const dx=pl.x-s.x, dz=pl.z-s.z; if(Math.abs(dx)>mag+2||Math.abs(dz)>mag+2) continue; const d=Math.hypot(dx,dz); if(d<3.2) collect(s); else if(d<mag){ s.x+=dx/d*dt*24; s.z+=dz/d*dt*24; } }
  if(G.chainT>0){ G.chainT-=dt; if(G.chainT<=0) G.chain=0; }
  Sfx.engine(sp/C.max,th);
  return {th,br,st}; }
function tryBoost(){ if(G.boostT>0) return; if(G.light<5){ toast('Für einen Lichtstoß braucht ihr 5 Funken.'); return; } G.light-=5; G.boostT=2.6; G.boosts++; Sfx.whoosh(); pop(pick(['WUSCH!','ZISCH!','HUII!']),G.player.x,G.player.z-3,'boost'); APP.viewport.shake(3,250); bumpJar(); }
function trySwap(){ const pl=G.player, pk=G.parked; if(!pk) return; if(Math.abs(pl.v)>1.5){ toast('Erst anhalten, dann wechseln.'); return; }
  if(Math.hypot(pk.x-pl.x,pk.z-pl.z)>14){ toast((CARS[pk.kind].name)+' steht zu weit weg. Fahrt näher heran.'); return; }
  const a=pl.kind; pl.kind=pk.kind; pk.kind=a; const tx=pl.x,tz=pl.z,th=pl.h; pl.x=pk.x; pl.z=pk.z; pl.h=pk.h; pk.x=tx; pk.z=tz; pk.h=th; pl.vx=pl.vz=0; pl.squash=.4;
  pop(pl.kind==='smaragd'?'Smaragd!':'Fidèle!',pl.x,pl.z-3,'gold'); Sfx.chime(); updateCarName(); }
function bringParked(){ // das zweite Auto fährt auf magische Weise mit, wenn ihr weit weg seid
  const pl=G.player, pk=G.parked; if(!pk||G.state!=='drive') return; if(Math.hypot(pk.x-pl.x,pk.z-pl.z)<220) return; if(Math.abs(pl.v)>1) return;
  const ox=-Math.sin(pl.h)*5, oz=Math.cos(pl.h)*5; const nx=pl.x+ox, nz=pl.z+oz; const tmp={x:nx,z:nz,vx:0,vz:0}; collide(tmp,2); pk.x=tmp.x; pk.z=tmp.z; pk.h=pl.h; FX.sparkle(pk.x,pk.z); }

/* ---------- Kamera und Tageszeit ---------- */
const CAMT=new me.Vector2d(0,0); let camZoom=1;
function baseZoom(){ const vp=APP.viewport; const short=Math.min(vp.width,vp.height); const meters=isTouch?90:Math.min(140,Math.max(105,short/6)); return short/(meters*S); }
function updateCamera(dt){ const pl=G.player; if(!pl) return; const sp=Math.hypot(pl.vx,pl.vz);
  const look=G.state==='drive'?.75:0; CAMT.set(X(pl.x+pl.vx*look),X(pl.z+pl.vz*look));
  const want=baseZoom()*(G.state==='drive'?1-.22*Math.min(1,sp/40):1.25)*(G.boostT>0?.92:1); camZoom+=(want-camZoom)*Math.min(1,dt*(G.state==='drive'?1.8:1.2)); APP.viewport.zoom=camZoom; }
function updateNight(dt){ const h=G.hour; NIGHT=h>=20||h<5?1:h>=17.5?(h-17.5)/2.5:h<7.5?(7.5-h)/2.5:0; NIGHT=clamp(NIGHT,0,1);
  const rain=envCur.rain||0; STAGE.ambientLight.setColor(30,18,72,.52*NIGHT+.12*rain);
  LIGHTS.head.intensity=.55*NIGHT; const pl=G.player; if(pl){ LIGHTS.head.pos.set(X(pl.x+Math.cos(pl.h)*9),X(pl.z+Math.sin(pl.h)*9)); LIGHTS.car.pos.set(X(pl.x),X(pl.z)); LIGHTS.car.intensity=.22*NIGHT+(G.boostT>0?.35:0); }
  // die nächsten Laternen bekommen ein echtes Licht von melonJS
  const near=LAMPS.filter(l=>vis(l.x-30,l.z-30,l.x+30,l.z+30)).slice(0,LIGHTS.lamps.length);
  LIGHTS.lamps.forEach((L,i)=>{ const l=near[i]; if(l&&NIGHT>.05){ L.pos.set(X(l.x),X(l.z-3)); L.intensity=.55*NIGHT; } else { L.intensity=0; L.pos.set(-99999,-99999); } });
  // die nächsten Funken leuchten im Dunkeln selbst
  let si=0; if(NIGHT>.05) for(const sp of SPARKS){ if(si>=LIGHTS.sparks.length) break; if(sp.alive&&vis(sp.x-4,sp.z-4,sp.x+4,sp.z+4)){ const L=LIGHTS.sparks[si++]; L.pos.set(X(sp.x),X(sp.z-.4)); L.intensity=.6*NIGHT; } }
  for(;si<LIGHTS.sparks.length;si++){ LIGHTS.sparks[si].intensity=0; LIGHTS.sparks[si].pos.set(-99999,-99999); }
  if(LM.lit){ LIGHTS.tower.intensity=.45; } else LIGHTS.tower.intensity=.0;
  // Uhrzeit läuft langsam weiter, nur in freier Fahrt
  if(G.mission>=MISSIONS.length&&G.state==='drive'){ G.hour=(G.hour+dt/90)%24; } }
const LIGHTS={};
function makeLights(world){ const L=(x,y,rx,ry,c,i,soft)=>{ const l=new me.Light2d(x,y,rx,ry,c,i); l.softness=soft; world.addChild(l,40); return l; };
  LIGHTS.head=L(0,0,X(14),X(14),'#fff3b0',0,.9); LIGHTS.car=L(0,0,X(8),X(8),'#ffd6a5',0,1);
  LIGHTS.lamps=[]; for(let k=0;k<12;k++) LIGHTS.lamps.push(L(-99999,-99999,X(13),X(13),'#ffd166',0,1));
  LIGHTS.sparks=[]; for(let k=0;k<14;k++) LIGHTS.sparks.push(L(-99999,-99999,X(4.5),X(4.5),'#ffd166',0,1));
  LIGHTS.tower=L(X(LM.licht.x),X(LM.licht.z-20),X(70),X(70),'#ffe8a3',0,1); }

/* ---------- Glutplatz: Funken sammeln, während Glutkugeln fallen ---------- */
function startGlow(){ G.state='drive'; G.event='glow'; G.eventT=70; G.eventGot=0; envCur.rain=1; G.embers=[];
  const g=LM.glow; for(let k=0;k<45;k++) SPARKS.push({x:rr(g.x0+4,g.x1-4),z:rr(g.z0+4,g.z1-4),alive:true,ph:Math.random()*6,back:0,glow:1});
  UI.objTitle.textContent='GLOW: Der Glutplatz'; showHud(true); }
function updateGlow(dt){ if(G.event!=='glow') return; const pl=G.player, g=LM.glow; G.eventT-=dt;
  UI.objText.textContent='Sammelt Funken auf dem Platz: '+G.eventGot+' / 25 · noch '+Math.ceil(G.eventT)+' s';
  if(Math.random()<dt*1.4){ const lead=clamp(pl.v,4,20)*1.4; G.embers.push({x:clamp(pl.x+Math.cos(pl.h)*lead+rr(-7,7),g.x0,g.x1),z:clamp(pl.z+Math.sin(pl.h)*lead+rr(-7,7),g.z0,g.z1),t:0,T:1.6,R:5}); }
  for(let i=G.embers.length-1;i>=0;i--){ const e=G.embers[i]; e.t+=dt; if(e.t>=e.T){ G.embers.splice(i,1); FX.boom(e.x,e.z); Sfx.bump(.4);
      if(Math.hypot(e.x-pl.x,e.z-pl.z)<e.R+1.5){ if(G.boostT>0) pop('Geschützt!',pl.x,pl.z-3,'boost'); else { const n=Math.min(3,G.light); G.light-=n; pl.squash=.5; APP.viewport.shake(10,300,undefined,undefined,true); pop('AUTSCH! −'+n,pl.x,pl.z-3,'bonk'); bumpJar(); } } } }
  if(G.eventGot>=25||G.eventT<=0){ endGlow(); } }
function endGlow(){ G.event=null; G.embers=[]; envCur.rain=0; for(let i=SPARKS.length-1;i>=0;i--) if(SPARKS[i].glow) SPARKS.splice(i,1);
  G.state='talk'; showHud(false); say(STORY.glowEnd,()=>{ G.hour=5.6; nextMission(); }); }

/* ---------- Missionen und Ablauf ---------- */
function currentTarget(){ if(G.event==='glow') return LM.glow; if(G.trial) return G.trial.def.to(); const M=MISSIONS[G.mission]; if(!M) return null;
  if(M.collect) return null; return M.target(); }
function nextMission(){ G.mission++; G.state='drive'; showHud(true); G.route=null; G.routeT=0; G.roadSaid={}; const M=MISSIONS[G.mission];
  if(M){ if(M.collect) G.collectFrom=G.light; UI.objTitle.textContent=M.title; UI.objText.textContent=M.text; UI.objEye.textContent='Kapitel '+M.ch+' · '+CHAPTERS[M.ch];
    if(M.ch!==G.lastCh){ G.lastCh=M.ch; showChapter(M.ch); } if(M.target) G.startDist=Math.hypot(M.target().x-G.player.x,M.target().z-G.player.z); }
  else { UI.objEye.textContent='Freie Fahrt'; UI.objTitle.textContent='Freie Fahrt'; UI.objText.textContent='Erkundet beide Städte, sammelt Funken, macht Fotos und fahrt Zeitfahrten.'; }
  autosave(); }
function reachMission(){ const M=MISSIONS[G.mission]; G.state='talk'; showHud(false); Sfx.chime(); FX.confetti(G.player.x,G.player.z); pop(pick(['Angekommen!','Juhu!','Da sind wir!']),G.player.x,G.player.z-4,'gold');
  if(M.time!==undefined) G.hour=M.time;
  if(M.event==='glow'){ say(STORY.glowStart,()=>startGlow()); return; }
  if(M.finale){ finale(); return; }
  say(STORY[M.lines],()=>nextMission()); }
function updateMission(dt){ const M=MISSIONS[G.mission]; if(!M||G.event||G.trial) return; const pl=G.player;
  if(M.collect){ const got=G.light-(G.collectFrom||0); UI.objText.textContent=M.text+' ('+Math.max(0,Math.min(M.collect,got))+' / '+M.collect+')'; if(got>=M.collect) reachMission(); return; }
  const tg=M.target(); const d=Math.hypot(tg.x-pl.x,tg.z-pl.z); UI.objDist.textContent=Math.round(d)+' m';
  if(M.road&&G.startDist){ for(const [f,w,t] of M.road){ const k=f+w; if(!G.roadSaid[k]&&d<G.startDist*f){ G.roadSaid[k]=1; bark(w,t); G.barkT=Math.max(G.barkT,10); break; } } }
  if(d<(M.r||14)+2) reachMission(); }
function finale(){ G.state='talk'; showHud(false); const L=LM.licht; const pl=G.player; pl.x=L.x; pl.z=L.z-40; pl.h=Math.PI/2; pl.vx=pl.vz=0;
  if(G.parked){ G.parked.x=L.x-8; G.parked.z=L.z-41; G.parked.h=Math.PI/2; } say(STORY.finale); }
function ending(good){ G.choiceGood=good; G.state='ending';
  if(good){ LM.lit=true; Sfx.fanfare(); for(let k=0;k<6;k++) setTimeout(()=>FX.confetti(LM.licht.x+rr(-20,20),LM.licht.z-20+rr(-10,10)),k*400); saveBest(G.light); say(STORY.goodEnd(G.light),()=>setTimeout(()=>showEnd(true),300)); }
  else { say(STORY.badEnd,()=>showEnd(false)); } }
function loadBest(){ try{ return +localStorage.getItem('ldr2d_best')||0 }catch(e){ return 0 } }
function saveBest(v){ try{ if(v>loadBest()) localStorage.setItem('ldr2d_best',String(v)) }catch(e){} }

/* ---------- Spielstand ---------- */
function autosave(){ if(G.state==='title') return; try{ const pl=G.player; localStorage.setItem('ldr2d_save',JSON.stringify({v:1,mission:G.mission,light:G.light,total:G.total,boosts:G.boosts,flags:G.flags,photos:G.photos,paint:G.paint,hour:G.hour,
  car:pl.kind,x:pl.x,z:pl.z,h:pl.h,lit:!!LM.lit})); }catch(e){} }
function loadSave(){ try{ return JSON.parse(localStorage.getItem('ldr2d_save')||'null'); }catch(e){ return null; } }

/* ---------- Hauptschleife (wird von der melonJS-Stage jedes Bild aufgerufen) ---------- */
function tick(dtMs){ const dt=Math.min(.05,dtMs/1000); G.time+=dt; if(!G.player) return;
  if(G.state==='map'){ if(key('map')||key('pause')) closeMap(); updateHud(0); return; }
  if(G.state==='pause'){ if(key('pause')) closePause(); return; }
  if(key('mute')) toggleMute();
  if(G.state==='drive'){ G.playT+=dt; const inp=drive(dt);
    if(key('swap')) trySwap(); if(key('map')) openMap(); if(key('pause')) openPause(); if(key('paint')) cyclePaint();
    updateMission(dt); updateGlow(dt); updatePhotos(dt,G.player); updateTrials(dt,G.player); updateTut(dt,G.player,inp.th,inp.br,inp.st); updateHints();
    G.barkT-=dt; if(G.barkT<=0&&!G.event){ const b=pickBark(); if(b) bark(b.w,typeof b.t==='function'?b.t():b.t); G.barkT=rr(28,48); }
    G.routeT-=dt; if(G.routeT<=0){ G.routeT=.8; const tg=currentTarget(); G.route=tg?findPath(G.player.x,G.player.z,tg.x,tg.z):(MISSIONS[G.mission]&&MISSIONS[G.mission].collect?nearestSparkPath():null); }
    bringParked(); }
  else { const pl=G.player; pl.vx*=.9; pl.vz*=.9; pl.v*=.9; Sfx.engine(0,0); if(key('talk')||key('boost')) advance(); }
  updateTraffic(dt); updateBirds(dt); tickDialog(dt); updateCamera(dt); updateNight(dt); updateHud(dt); }
function nearestSparkPath(){ const pl=G.player; let b=null, bd=1e9; for(const s of SPARKS){ if(!s.alive) continue; const d=(s.x-pl.x)**2+(s.z-pl.z)**2; if(d<bd){ bd=d; b=s; } } return b&&bd>36*36?findPath(pl.x,pl.z,b.x,b.z):null; }
function updateBirds(dt){ const pl=G.player; for(const b of BIRDS){ if(b.fly>0){ b.fly+=dt; b.x+=b.hx*dt*14; b.z+=b.hz*dt*14; if(b.fly>6){ b.fly=0; b.x=b.ox; b.z=b.oz; } continue; }
  if(b.ox===undefined){ b.ox=b.x; b.oz=b.z; } if(pl&&Math.hypot(pl.x-b.x,pl.z-b.z)<11&&Math.hypot(pl.vx,pl.vz)>2){ b.fly=.01; const a=Math.atan2(b.z-pl.z,b.x-pl.x)+rr(-.6,.6); b.hx=Math.cos(a); b.hz=Math.sin(a); if(Math.random()<.3) Sfx.tweet(); }
  else if(Math.random()<dt*.5){ b.x+=rr(-.6,.6); b.z+=rr(-.6,.6); } } }
function pickBark(){ const recent=G.barkRecent||(G.barkRecent=[]); const ok=BARKS.filter(b=>!recent.includes(b)&&(!b.if||b.if())); const fit=ok.filter(b=>b.if); const pool=fit.length&&Math.random()<.75?fit:ok; if(!pool.length) return null;
  const b=pick(pool); recent.push(b); if(recent.length>8) recent.shift(); return b; }
