/* ===== Die 3D-Ansicht: Kamera hinter dem Auto, Licht, Himmel, bewegte Dinge =====
   Die ganze Spiellogik (Fahren, Funken, Missionen, Gespräche) ist dieselbe wie in der 2D-Fassung.
   Hier wird nur ersetzt, WIE die Welt gezeigt wird: melonJS Camera3d statt Draufsicht,
   Mesh-Modelle statt flacher Zeichnungen, Light3d (Sonne, Mond, Scheinwerfer, Laternen) statt Light2d.
   Umrechnung: Spielwelt (x, Höhe, z) in Metern -> melonJS (x*S, -Höhe*S, -z*S). */
const AX=new me.Vector3d(1,0,0), AY=new me.Vector3d(0,1,0), AZ=new me.Vector3d(0,0,1);
const TOY=1.15;               // Autos ein bisschen größer als echt, wie Spielzeug
const CAM3={x:0,y:6,z:0,yaw:0,lx:0,ly:1,lz:0,fov:60,orbit:0,snap:true};
const P3=[];                  // eigene kleine Partikel (Funkeln, Konfetti, Staub ...)
const _v3=new me.Vector3d(), _s2=new me.Vector2d();
const lerpC=(a,b,t)=>{ const A=parseInt(a.slice(1),16), B=parseInt(b.slice(1),16); return [(A>>16)+((B>>16)-(A>>16))*t,(A>>8&255)+((B>>8&255)-(A>>8&255))*t,(A&255)+((B&255)-(A&255))*t]; };
const mix3=(a,b,c,t)=>t<.5?lerpC(a,b,t*2):lerpC(b,c,t*2-1);
function setRGB(col,rgb){ col.setColor(Math.round(rgb[0]),Math.round(rgb[1]),Math.round(rgb[2])); }
function damp(a,b,k,dt){ return a+(b-a)*(1-Math.exp(-k*dt)); }
function dampAng(a,b,k,dt){ let d=b-a; while(d>Math.PI) d-=2*Math.PI; while(d<-Math.PI) d+=2*Math.PI; return a+d*(1-Math.exp(-k*dt)); }

/* ---------- ein Modell an eine Stelle setzen und drehen ---------- */
function place(m,x,y,z,h,sx,sy,sz,roll,pitch){ m.pos.set(x*S,-y*S); m.depth=-z*S; const t=m.currentTransform; t.identity(); if(h) t.rotate(-h,AY); if(roll) t.rotate(roll,AX); if(pitch) t.rotate(pitch,AZ); if(sx!==undefined) t.scale(sx,sy,sz); }
function addMesh(w,g,opt,center){ const m=toMesh(g,opt,center); if(m) w.addChild(m,m.depth||0); return m; }
function addSet(w,gs,opt){ const out=[]; for(const g of gs.parts.values()){ const m=addMesh(w,g,Object.assign({},opt),true); if(m) out.push(m); } return out; }
function setEm(arr,rgb){ for(const m of arr) m.emissive=rgb; }
const TOON={toonBands:3,outlineWidth:.75,outlineColor:INK};

/* ---------- Himmel: Farbverlauf, Sonne oder Mond, Sterne (bleibt fest auf dem Bildschirm) ---------- */
const SKY={top:[120,190,240],hor:[200,230,255],stars:[]};
for(let k=0;k<140;k++) SKY.stars.push([Math.random(),Math.random()**1.6*.55,Math.random()<.15?2:1,Math.random()*6]);
class SkyLayer extends me.Renderable{
 constructor(){ super(0,0,1,1); this.floating=true; this.anchorPoint.set(0,0); this.alwaysUpdate=true; }
 update(){ return true; }
 draw(r){ const cam=V3.cam, W=cam.width, H=cam.height; const hy=horizonY();
  const N=18; for(let i=0;i<N;i++){ const t=i/(N-1); const y0=hy*i/N, y1=hy*(i+1)/N+1; r.setColor(new me.Color(SKY.top[0]+(SKY.hor[0]-SKY.top[0])*t**1.5|0,SKY.top[1]+(SKY.hor[1]-SKY.top[1])*t**1.5|0,SKY.top[2]+(SKY.hor[2]-SKY.top[2])*t**1.5|0)); r.fillRect(0,y0,W,y1-y0); }
  r.setColor(new me.Color(SKY.hor[0]|0,SKY.hor[1]|0,SKY.hor[2]|0)); r.fillRect(0,hy,W,H-hy+2);
  if(NIGHT>.25){ const sh=(CAM3.yaw/(Math.PI*2))*W*2.5; r.setGlobalAlpha(Math.min(1,(NIGHT-.25)*1.6)); r.setColor('#fffbe6');
   for(const s of SKY.stars){ const x=((s[0]*W*2.5-sh)%W+W)%W, y=s[1]*hy; if(y<hy-6){ const tw=.6+.4*Math.sin(G.time*2+s[3]); r.setGlobalAlpha(Math.min(1,(NIGHT-.25)*1.6)*tw); r.fillRect(x,y,s[2],s[2]); } } r.setGlobalAlpha(1); }
  // Sonne am Abend, Mond in der Nacht: als weit entfernter Punkt in die Kamera projiziert
  const d=V3.sunDir; if(d){ _v3.set(cam.pos.x-d[0]*4000,cam.pos.y-d[1]*4000,cam.depth-d[2]*4000); const p=cam.worldToScreen(_v3,_s2);
   if(p&&p.y<hy+10){ const moon=NIGHT>.6, R=moon?18:28; r.setGlobalAlpha(.25); r.setColor(moon?'#e0e7ff':'#ffd6a5'); r.fillEllipse(p.x,p.y,R*2.2,R*2.2); r.setGlobalAlpha(1);
    r.setColor(moon?'#f8f9fa':'#ffe8a3'); r.fillEllipse(p.x,p.y,R,R); if(moon){ r.setColor('#dee2e6'); r.fillEllipse(p.x-5,p.y+4,4,4); r.fillEllipse(p.x+6,p.y-5,3,3); } } } } }
function horizonY(){ const cam=V3.cam; const fx=Math.cos(CAM3.yaw), fz=Math.sin(CAM3.yaw); _v3.set(cam.pos.x+fx*8000*S/8,cam.pos.y,cam.depth-fz*8000*S/8); const p=cam.worldToScreen(_v3,_s2); return p?Math.max(0,Math.min(cam.height,p.y)):cam.height*.45; }

/* ---------- vordere Ebene: Partikel, Leuchtkreise, Regen, Wegpunkte (über das 3D-Bild gemalt) ---------- */
function proj(x,y,z){ _v3.set(x*S,-y*S,-z*S); const p=V3.cam.worldToScreen(_v3,_s2); if(!p) return null; const dx=x-CAM3.x, dy=y-CAM3.y, dz=z-CAM3.z; const dist=Math.hypot(dx,dy,dz); if(dist<.6) return null; return {x:p.x,y:p.y,k:V3.focal/dist}; }
function groundCircle(r,x,z,R,y,col,alpha){ const n=22, pts=[]; for(let i=0;i<n;i++){ const a=i/n*Math.PI*2; const p=proj(x+Math.cos(a)*R,y,z+Math.sin(a)*R); if(!p) return; pts.push(p.x,p.y); }
 r.setGlobalAlpha(alpha); r.setColor(col); r.beginPath(); r.moveTo(pts[0],pts[1]); for(let i=2;i<pts.length;i+=2) r.lineTo(pts[i],pts[i+1]); r.closePath(); r.fill(); r.setGlobalAlpha(1); }
function starPath(r,x,y,R,rot){ r.beginPath(); for(let k=0;k<10;k++){ const a=rot+k*Math.PI/5, rad=k%2?R*.42:R; const px=x+Math.cos(a)*rad, py=y+Math.sin(a)*rad; if(k) r.lineTo(px,py); else r.moveTo(px,py); } r.closePath(); r.fill(); }
// liegt ein Haus zwischen Kamera und Punkt? (damit Leuchtkreise nicht durch Wände scheinen)
function hidden3(x,y,z){ const dx=x-CAM3.x, dz=z-CAM3.z, L=Math.hypot(dx,dz); const n=Math.floor(L/2.5);
 for(let i=1;i<n;i++){ const f=i/n, px=CAM3.x+dx*f, pz=CAM3.z+dz*f; for(const o of nearSolids(px,pz)) if(px>o.x0&&px<o.x1&&pz>o.z0&&pz<o.z1&&(o.h||10)>CAM3.y+(y-CAM3.y)*f) return true; } return false; }
class FxLayer extends me.Renderable{
 constructor(){ super(0,0,1,1); this.floating=true; this.anchorPoint.set(0,0); this.alwaysUpdate=true; }
 update(){ return true; }
 draw(r){ const cam=V3.cam, t=G.time; if(!G.player) return;
  // Bremsspuren und der bunte Lichtstoß-Schweif
  for(const s of G.skids){ if(s.a<=0) continue; const p=proj(s.x,Y3.road+.02,s.z); if(!p) continue; r.setGlobalAlpha(Math.max(0,s.a)*.35); r.setColor(INK); r.fillEllipse(p.x,p.y,.45*p.k,.22*p.k); }
  r.setBlendMode('additive'); const bt=G.boostTrail; for(let i=0;i<bt.length;i++){ const s=bt[i]; const p=proj(s.x,.7,s.z); if(!p) continue; r.setGlobalAlpha(Math.max(0,s.a)*.9); r.setColor(i%2?'#ffd166':'#ff70a6'); const R=(.5+s.a*1.2)*p.k; r.fillEllipse(p.x,p.y,R,R); }
  r.setBlendMode('normal'); r.setGlobalAlpha(1);
  // der Weg zum Ziel als hüpfende Pünktchen
  const path=G.route; if(path&&path.length&&G.state==='drive'){ for(let i=2;i<path.length;i+=2){ const q=path[i]; const k=(i/2+Math.floor(t*6))%6; const hop=k===0?.5:0; const p=proj(q.x,.55+hop,q.z); if(!p||p.k<1.2) continue; const R=(k===0?.55:.38)*p.k;
    r.setGlobalAlpha(.35); r.setColor(INK); r.fillEllipse(p.x+R*.15,p.y+R*.25,R*1.15,R*1.15); r.setGlobalAlpha(.95); r.setColor(k===0?'#ffffff':'#ffd166'); r.fillEllipse(p.x,p.y,R,R); } r.setGlobalAlpha(1); }
  const tg=currentTarget(); if(tg&&G.state==='drive'){ const pr=(t*.8)%1; groundCircle(r,tg.x,tg.z,4+pr*14,Y3.mark+.03,'#ffd166',(1-pr)*.8); groundCircle(r,tg.x,tg.z,4,Y3.mark+.03,'#fff3b0',.85); }
  for(const e of G.embers){ const k=1-e.t/e.T; groundCircle(r,e.x,e.z,e.R*(.4+.6*k),Y3.zone+.1,'#ff006e',.5); groundCircle(r,e.x,e.z,e.R*(.4+.6*k)-.5,Y3.zone+.1,'#ff8fab',.35); }
  // Leuchtkreise in der Nacht: Funken, Laternen, Lichtstoß
  if(NIGHT>.1){ r.setBlendMode('additive'); const a=NIGHT;
   for(const m of V3.sparkPool){ if(!m.alpha||!m.sp) continue; const p=proj(m.sp.x,1.4,m.sp.z); if(!p||hidden3(m.sp.x,1.4,m.sp.z)) continue; r.setGlobalAlpha(.16*a); r.setColor('#ffd166'); r.fillEllipse(p.x,p.y,1.8*p.k,1.8*p.k); }
   for(const l of V3.nearLamps){ const p=proj(l.x,4.25,l.z); if(!p||p.k<2||hidden3(l.x,4.25,l.z)) continue; r.setGlobalAlpha(.16*a); r.setColor('#ffd166'); r.fillEllipse(p.x,p.y,1.7*p.k,1.7*p.k); r.setGlobalAlpha(.3*a); r.fillEllipse(p.x,p.y,.7*p.k,.7*p.k); }
   r.setBlendMode('normal'); r.setGlobalAlpha(1); }
  // Partikel
  for(const q of P3){ const p=proj(q.x,q.y,q.z); if(!p) continue; const k=q.life/q.T, cols=q.col; const ci=Math.min(cols.length-1,Math.floor((1-k)*cols.length)); const sz=(q.s0+(q.s1-q.s0)*(1-k))*p.k; if(sz<.4) continue;
   if(q.add) r.setBlendMode('additive'); r.setGlobalAlpha(q.fade?Math.min(1,k*1.6)*q.a:q.a); r.setColor(cols[ci]);
   if(q.sh==='star') starPath(r,p.x,p.y,sz,q.rot); else if(q.sh==='conf'){ r.save(); r.translate(p.x,p.y); r.rotate(q.rot); r.fillRect(-sz,-sz*.5,sz*2,sz); r.restore(); } else r.fillEllipse(p.x,p.y,sz,sz);
   if(q.add) r.setBlendMode('normal'); }
  r.setGlobalAlpha(1);
  // Regen und Tempo-Striche beim Lichtstoß
  const W=cam.width, H=cam.height;
  if(envCur.rain>0){ r.setGlobalAlpha(.4*envCur.rain); r.setColor('#caf0f8'); r.lineWidth=1.5; for(let k=0;k<120;k++){ const x=((k*97.3+t*40)%W+W)%W, y=((k*53.1+t*620)%(H+40)+H+40)%(H+40)-20; r.fillLine(x,y,x-4,y+16); } r.setGlobalAlpha(1); }
  if(G.boostT>0&&G.state==='drive'){ const a=Math.min(1,G.boostT/.5); r.setGlobalAlpha(.35*a); r.setColor('#ffffff'); r.lineWidth=2; for(let k=0;k<22;k++){ const ang=k*2.4+Math.floor(t*14)*1.3; const r0=Math.min(W,H)*(.42+.1*Math.sin(k*7.1)), r1=r0+Math.min(W,H)*.25; const cx=W/2, cy=H*.55;
    r.fillLine(cx+Math.cos(ang)*r0,cy+Math.sin(ang)*r0,cx+Math.cos(ang)*r1,cy+Math.sin(ang)*r1); } r.setGlobalAlpha(1); }
 } }

/* ---------- Partikel-Effekte (ersetzen die 2D-Emitter, gleiche Namen) ---------- */
function burst(n,x,y,z,o){ for(let i=0;i<n;i++){ if(P3.length>600) P3.shift(); const a=Math.random()*Math.PI*2, el=(o.up!==undefined?o.up:Math.random()*2-1), sp=o.sp[0]+Math.random()*(o.sp[1]-o.sp[0]); const ce=Math.sqrt(Math.max(0,1-el*el));
  const T=o.life[0]+Math.random()*(o.life[1]-o.life[0]);
  P3.push({x,y,z,vx:Math.cos(a)*ce*sp,vy:el*sp+(o.vy||0),vz:Math.sin(a)*ce*sp,life:T,T,g:o.g||0,col:o.col,s0:o.s[0],s1:o.s[1],sh:o.sh,add:o.add,a:o.a||1,fade:o.fade!==false,rot:Math.random()*6,vr:(Math.random()-.5)*12,drag:o.drag||0}); } }
function updateP3(dt){ for(let i=P3.length-1;i>=0;i--){ const q=P3[i]; q.life-=dt; if(q.life<=0){ P3.splice(i,1); continue; } q.vy-=q.g*dt; if(q.drag){ const f=Math.exp(-q.drag*dt); q.vx*=f; q.vy*=f; q.vz*=f; }
  q.x+=q.vx*dt; q.y+=q.vy*dt; q.z+=q.vz*dt; if(q.y<.2){ q.y=.2; q.vy*=-.3; q.vx*=.7; q.vz*=.7; } q.rot+=q.vr*dt; } }
const FX3={
 sparkle(x,z){ burst(14,x,1.5,z,{sp:[3,7],life:[.35,.75],s:[.55,.1],col:['#fffbe6','#ffd166','#ff9e00'],sh:'star',add:true,drag:2}); },
 confetti(x,z){ burst(70,x,1.4,z,{sp:[2,6],up:.9,vy:7,life:[1,1.9],g:9,s:[.32,.3],col:['#ff70a6','#70d6ff','#ffd670','#e9ff70','#ff9770'],sh:'conf',drag:.8}); },
 dust(x,z){ burst(2,x,.4,z,{sp:[.3,1],life:[.4,.9],s:[.3,1.1],col:['#e9d8a6'],a:.4,drag:1}); },
 puff(x,z){ burst(1,x,.6,z,{sp:[.2,.6],vy:.8,life:[.3,.6],s:[.15,.55],col:['#f8f9fa'],a:.4,drag:1}); },
 flame(x,z){ burst(2,x,.75,z,{sp:[.5,1.5],life:[.25,.5],s:[.5,.1],col:['#fff3b0','#ffd166','#ff70a6','#9b5de5'],add:true,drag:2}); },
 stars(x,z,k){ burst(Math.round(4+8*k),x,1.3,z,{sp:[3,6],vy:2,life:[.4,.7],g:4,s:[.45,.3],col:['#ffffff','#ffd166','#ff70a6'],sh:'star',drag:1.5}); },
 boom(x,z){ burst(26,x,.8,z,{sp:[4,9],up:.4,life:[.3,.8],s:[.9,.3],col:['#fff3b0','#ff9e00','#ff006e','#3a0ca3'],add:true,drag:2.5}); } };

/* ---------- die Szene ---------- */
class PlayStage3D extends me.Stage{
 onResetEvent(app){ STAGE=this; const w=app.world, cam=app.viewport; V3.cam=cam; V3.world=w;
  cam.fov=60*Math.PI/180; cam.setClipPlanes(.4*S,1500*S);
  V3.fogCol=new me.Color(200,225,255); cam.setFog({near:170*S,far:820*S,color:V3.fogCol});
  w.addChild(new SkyLayer(),-10000);
  const Wd=buildWorld3d();
  addMesh(w,Wd.meadow,{toonBands:0}); addMesh(w,Wd.hills,{toonBands:2},true);
  addSet(w,Wd.ground,{toonBands:0});
  addSet(w,Wd.houses,TOON);
  V3.winOn=addSet(w,Wd.winOn,{emissive:[0,0,0]}); addSet(w,Wd.winOff,{});
  V3.glowN=addSet(w,Wd.glowN,{emissive:[0,0,0],toonBands:2});
  V3.neon=addMesh(w,Wd.neon,{lit:false},true);
  V3.plaza=addMesh(w,Wd.plaza,{emissive:[0,0,0]},true);
  V3.furnace=addMesh(w,Wd.furnaceTop,{lit:false},true);
  addSet(w,Wd.clouds,{toonBands:2});
  // Licht: Sonne/Mond, Himmelslicht, Scheinwerfer, die nächsten Laternen, der Leuchtturm
  V3.sunCol=new me.Color(255,244,214); V3.ambCol=new me.Color(207,227,255);
  V3.sun=new me.Light3d({type:'directional',direction:[.5,.8,.3],color:V3.sunCol,intensity:1}); w.addChild(V3.sun,0);
  V3.amb=new me.Light3d({type:'ambient',color:V3.ambCol,intensity:.62}); w.addChild(V3.amb,0);
  V3.head=new me.Light3d({type:'spot',color:'#fff3b0',intensity:0,range:46*S,innerConeAngle:.25,outerConeAngle:.62}); w.addChild(V3.head,0);
  V3.lamps=[]; for(let k=0;k<7;k++){ const l=new me.Light3d({type:'point',color:'#ffd166',intensity:0,range:17*S}); l.position.set(0,-9999,0); w.addChild(l,0); V3.lamps.push(l); }
  V3.towerL=new me.Light3d({type:'point',color:'#ffe8a3',intensity:0,range:150*S}); w.addChild(V3.towerL,0);
  V3.nearLamps=[];
  // Autos
  V3.rig={}; for(const k of ['fidele','smaragd']){ const g=carGeo(k); V3.rig[k]=rig(w,g,true); }
  const ng=carGeo('npc'); const hat=new Geo(); hat.box(-.35,1.75,-.3,.35,2.05,.3,'#ffffff');
  V3.npc=TRAFFIC.map(c=>{ const r=rig(w,ng,false); r.body.tint.parseCSS(c.def.col); r.hat=addMesh(w,hat,{castGroundShadow:false}); if(c.def.hat) r.hat.tint.parseCSS(c.def.hat); else r.hat.alpha=0; return r; });
  // Funken, Ziel-Leuchtturm, Fotoplätze, Zeitfahrten, Vögel, Glutkugeln, Windräder
  const sg=starGeo(); V3.sparkPool=[]; for(let k=0;k<44;k++){ const m=small(w,sg,{lit:false}); m.alpha=0; V3.sparkPool.push(m); }
  const beam=new Geo(); beam.cyl(0,0,0,'y',0,70,2.2,2.2,12,'#ffd166'); const core=new Geo(); core.cyl(0,0,0,'y',0,70,.8,.8,8,'#fff3b0');
  V3.beam=small(w,beam,{lit:false,transparent:true,blendMode:'additive',fog:false}); V3.beam.alpha=0; V3.core=small(w,core,{lit:false,transparent:true,blendMode:'additive',fog:false}); V3.core.alpha=0;
  const bigStar=new Geo(); bigStar.star(2.6,1.05,.35,'#ffd166','#ff9e00'); V3.tStar=small(w,bigStar,{lit:false,fog:false}); V3.tStar.alpha=0;
  const ph=new Geo(); ph.cyl(0,0,0,'y',0,.06,5,5,20,'#cdb4db','#cdb4db'); ph.cyl(0,0,0,'y',0,2,.12,.12,5,'#ffffff'); ph.box(-1.1,2,-.7,1.1,3.4,.7,'#ffffff'); ph.cyl(0,2.7,.7,'z',0,.4,.5,.45,10,'#4361ee','#4361ee'); ph.box(.4,3.4,-.3,.9,3.7,.2,'#4361ee');
  V3.photo=PHOTO_SPOTS.map(()=>small(w,ph,Object.assign({},TOON)));
  const tr=new Geo(); tr.cyl(0,0,0,'y',0,.06,6,6,20,'#80ed99','#80ed99'); tr.cyl(-2.2,0,0,'y',0,5,.12,.12,5,'#2b1d3a'); for(let i=0;i<4;i++) for(let j=0;j<3;j++) tr.box(-2.1+i*.8,3.6+j*.5,-.05,-1.3+i*.8,4.1+j*.5,.05,(i+j)&1?'#2b1d3a':'#ffffff');
  V3.trial=TRIALS.map(()=>small(w,tr,{toonBands:3}));
  const bg=birdGeo(); V3.birds=BIRDS.map(()=>small(w,bg,{toonBands:2,castGroundShadow:true}));
  const eg=new Geo(); eg.ball(0,0,0,1.6,1.6,1.6,'#ff7b00',8,5,'#ffe066'); V3.emb=[]; for(let k=0;k<14;k++){ const m=small(w,eg,{lit:false}); m.alpha=0; V3.emb.push(m); }
  V3.rotors=(V3.mills||[]).map(d=>{ const g=new Geo(); for(let k=0;k<4;k++){ const a=k*Math.PI/2, ca=Math.cos(a), sa=Math.sin(a), px=-sa, py=ca;
    g.hexa([[ca*1.2-px*.25,sa*1.2-py*.25,-.15],[ca*11-px*1.2,sa*11-py*1.2,-.15],[ca*11+px*1.2,sa*11+py*1.2,-.15],[ca*1.2+px*.25,sa*1.2+py*.25,-.15],[ca*1.2-px*.25,sa*1.2-py*.25,.15],[ca*11-px*1.2,sa*11-py*1.2,.15],[ca*11+px*1.2,sa*11+py*1.2,.15],[ca*1.2+px*.25,sa*1.2+py*.25,.15]],k%2?'#ffffff':'#ff8fab'); }
   g.ball(0,0,.3,1,1,.6,'#ffd166',8,4); return {d,m:small(w,g,Object.assign({},TOON))}; });
  if(V3.towerHead){ const h=V3.towerHead; const hg=new Geo(); hg.ball(0,0,0,h.r,2.4,h.r,'#fff3b0',12,5); V3.tHead=small(w,hg,{emissive:[0,0,0]}); place(V3.tHead,LM.licht.x,h.y,LM.licht.z);
   const bm=new Geo(); bm.cyl(0,0,0,'x',0,110,1.2,16,14,'#fff3b0'); V3.tBeam=small(w,bm,{lit:false,transparent:true,blendMode:'additive',fog:false}); V3.tBeam.alpha=0; }
  if(V3.fountain){ const jg=new Geo(); jg.cyl(0,0,0,'y',0,1,.5,.15,8,'#e0fbfc','#ffffff'); for(let k=0;k<6;k++){ const a=k/6*Math.PI*2; jg.ball(Math.cos(a)*2.6,.35,Math.sin(a)*2.6,.35,.6,.35,'#caf0f8',5,3); } V3.jet=small(w,jg,{toonBands:2}); }
  if(V3.clock){ const cg=new Geo(); cg.box(-.12,0,-.05,.12,1.9,.05,'#2b1d3a'); V3.hand=small(w,cg,{}); }
  w.addChild(new FxLayer(),-2);
  const ticker=new me.Renderable(0,0,1,1); ticker.alwaysUpdate=true; ticker.update=dt=>{ tick(dt); update3d(Math.min(.05,dt/1000)); return true; }; ticker.draw=()=>{}; w.addChild(ticker,0);
 } }
function small(w,g,opt){ return addMesh(w,g,Object.assign({},opt)); }
function rig(w,g,player){ const o={};
 const body=addMesh(w,g.body,Object.assign({},o,TOON,{castGroundShadow:true,shadowScale:1.15}));
 const det=addMesh(w,g.det,Object.assign({},o,{toonBands:3}));
 const lamp=addMesh(w,g.lamp,Object.assign({},o,{lit:false}));
 return {body,det,lamp}; }
function placeRig(r,c,y,sx,sy,roll,pitch){ const ys=1/Math.sqrt(Math.max(.4,sx*sy));
 for(const m of [r.body,r.det,r.lamp,r.hat]) if(m) place(m,c.x,y,c.z,c.h,sx*TOY,ys*TOY,sy*TOY,roll,pitch); }

/* ---------- jedes Bild: alles Bewegliche an seinen Platz ---------- */
function update3d(dt){ const t=G.time, pl=G.player; if(!pl) return; updateP3(dt);
 // Spieler und zweites Auto
 const act=V3.rig[pl.kind], other=V3.rig[pl.kind==='fidele'?'smaragd':'fidele'];
 const sp=Math.hypot(pl.vx,pl.vz); const roll=-(pl.steer||0)*Math.min(1,sp/25)*.12*Math.sign(pl.v||1); const pitch=clamp(-(pl.brake?.06:0)+(G.boostT>0?.05:0),-.1,.1);
 const bounce=Math.abs(Math.sin(t*14))*Math.min(.08,sp*.003);
 placeRig(act,pl,Y3.road-.02+bounce,pl.sx||1,pl.sy||1,roll,pitch);
 if(pl.kind==='fidele') act.body.tint.parseCSS(paintColor()); else act.body.tint.parseCSS(CARS.smaragd.col);
 const pk=G.parked; if(pk){ placeRig(other,pk,Y3.road-.02,1,1,0,0); other.body.alpha=other.det.alpha=other.lamp.alpha=1; other.body.tint.parseCSS(pk.kind==='fidele'?paintColor():CARS.smaragd.col); }
 else other.body.alpha=other.det.alpha=other.lamp.alpha=0;
 act.lamp.tint.setColor(255,255,255); // Lichter immer an
 // Verkehr
 TRAFFIC.forEach((c,i)=>{ const r=V3.npc[i]; if(!r) return; placeRig(r,c,Y3.road-.02,c.def.L/4.2,c.def.W/2,0,0); });
 // Funken: die nächsten bekommen einen Stern
 const cand=[]; for(const s of SPARKS){ if(!s.alive) continue; const d=(s.x-pl.x)**2+(s.z-pl.z)**2; if(d<200*200) cand.push([d,s]); } cand.sort((a,b)=>a[0]-b[0]);
 V3.sparkPool.forEach((m,i)=>{ const e=cand[i]; if(!e){ m.alpha=0; m.sp=null; return; } const s=e[1], b=Math.sin(t*3+s.ph); m.sp=s; m.alpha=1; const k=1+.15*b; place(m,s.x,1.35+.3*b,s.z,t*1.6+s.ph,k,k,k); });
 // Ziel: Lichtsäule und großer Stern
 const tg=currentTarget(); const showT=tg&&G.state==='drive'; const pu=.5+.5*Math.sin(t*3);
 for(const m of [V3.beam,V3.core,V3.tStar]) m.alpha=showT?1:0;
 if(showT){ place(V3.beam,tg.x,0,tg.z); V3.beam.alpha=.16+.08*pu; place(V3.core,tg.x,0,tg.z); V3.core.alpha=.3+.1*pu; place(V3.tStar,tg.x,8+2*pu,tg.z,t*1.3); }
 PHOTO_SPOTS.forEach((s,i)=>{ const m=V3.photo[i]; const done=(G.photos||[]).includes(s.id); m.alpha=done?0:1; if(!done){ const p=s.at(); const b=1+.08*Math.sin(t*4); place(m,p.x,Y3.mark+.02,p.z,t*.8,b,b,b); } });
 const tOpen=trialsOpen()&&!G.trial; TRIALS.forEach((T,i)=>{ const m=V3.trial[i]; m.alpha=tOpen?1:0; if(tOpen){ const f=T.from(); place(m,f.x,Y3.mark+.02,f.z,Math.sin(t*2)*.3); } });
 BIRDS.forEach((b,i)=>{ const m=V3.birds[i]; const fl=b.fly>0; const flap=fl?.35+.65*Math.abs(Math.sin(t*16+i)):1; place(m,b.x,fl?.6+b.fly*5:.55,b.z,fl?Math.atan2(b.hz,b.hx):i*1.3+Math.sin(t*.5+i)*.4,1,1,flap); });
 V3.emb.forEach((m,i)=>{ const e=G.embers[i]; if(!e){ m.alpha=0; return; } const k=1-e.t/e.T; m.alpha=1; place(m,e.x,.8+k*40,e.z,t*3); });
 for(const r of V3.rotors) place(r.m,r.d.x,22.2,r.d.z+1.3,0,1,1,1,0,t*1.4+(r.d.ph||0));
 if(V3.jet){ const f=V3.fountain; const k=1+.25*Math.sin(t*5); place(V3.jet,f.x,2.6,f.z,t*.5,1,k*1.4,1); }
 if(V3.hand){ const c=V3.clock; place(V3.hand,c.x,c.y,c.z,0,1,1,1,0,-(G.hour/12)*Math.PI*2); }
 if(V3.tBeam){ const h=V3.towerHead; V3.tBeam.alpha=LM.lit?.42+.1*Math.sin(t*3):0; if(LM.lit) place(V3.tBeam,LM.licht.x,h.y,LM.licht.z,t*.8); }
 // Leuchtende Dinge
 const glowOn=NIGHT>.15; V3.neon.tint.setColor(255,255,255); if(V3.barSign&&Math.sin(t*5)<-.6) V3.neon.tint.setColor(150,120,170);
 V3.furnace.tint.parseCSS(NIGHT>.2||G.mission<=1?'#ffffff':'#4a3020');
 V3.plaza.emissive=[.55+.25*Math.sin(t*2),.28+.12*Math.sin(t*2),.02];
 if(V3.tHead){ const k=LM.lit?1:NIGHT*.4; V3.tHead.emissive=[k,k*.85,k*.45]; }
 void glowOn; }

/* ---------- Kamera: fährt hinter dem Auto her, schaut beim Erzählen von der Seite ---------- */
function blockedAt(x,z){ for(const o of nearSolids(x,z)) if(x>o.x0-.6&&x<o.x1+.6&&z>o.z0-.6&&z<o.z1+.6) return o.h||10; return 0; }
function updateCamera3d(dt){ const pl=G.player; if(!pl) return; const cam=V3.cam; const sp=Math.hypot(pl.vx,pl.vz);
 let yawT, dist, hgt, ahead, rate, look=null; const M=MISSIONS[G.mission];
 if((M&&M.finale&&G.state!=='drive')||G.state==='ending'){ const L=LM.licht; yawT=Math.atan2(L.z-pl.z,L.x-pl.x); dist=32; hgt=5; ahead=0; rate=1.2; look=[L.x,LM.lit?24:20,L.z]; }
 else if(G.state==='drive'){ yawT=pl.v<-2?CAM3.yaw:pl.h; dist=12.5+Math.min(sp,44)*.09; hgt=5.4+Math.min(sp,44)*.03; ahead=9; rate=3.2; }
 else if(G.state==='title'){ CAM3.orbit+=dt*.12; yawT=pl.h+2.4+CAM3.orbit; dist=15; hgt=5.2; ahead=0; rate=2; }
 else { yawT=pl.h+1.05; dist=12.5; hgt=4.8; ahead=0; rate=1.3; }
 CAM3.yaw=CAM3.snap?yawT:dampAng(CAM3.yaw,yawT,rate,dt);
 // nicht durch Häuser schauen: Kamera rückt näher und höher
 const fx=Math.cos(CAM3.yaw), fz=Math.sin(CAM3.yaw); let d=dist, lift=0;
 for(let s=2.5;s<=dist;s+=1){ const hh=blockedAt(pl.x-fx*s,pl.z-fz*s); if(hh&&hh>hgt-1.5){ d=Math.max(7,s-1.2); lift=Math.min(6,(dist-d)*.6); break; } }
 const ex=pl.x-fx*d, ez=pl.z-fz*d, ey=hgt+lift;
 let lx=pl.x+Math.cos(pl.h)*ahead+pl.vx*.15, lz=pl.z+Math.sin(pl.h)*ahead+pl.vz*.15, ly=ahead?2.4:1.6; if(look){ [lx,ly,lz]=look; }
 if(CAM3.snap){ Object.assign(CAM3,{x:ex,y:ey,z:ez,lx,ly,lz}); CAM3.snap=false; }
 else { const k=G.state==='drive'?9:2.5; CAM3.x=damp(CAM3.x,ex,k,dt); CAM3.y=damp(CAM3.y,ey,k*.6,dt); CAM3.z=damp(CAM3.z,ez,k,dt); CAM3.lx=damp(CAM3.lx,lx,12,dt); CAM3.ly=damp(CAM3.ly,ly,12,dt); CAM3.lz=damp(CAM3.lz,lz,12,dt); }
 const fovT=(isTouch?64:58)+(G.state==='drive'?Math.min(sp,44)*.2:0)+(G.boostT>0?9:0); CAM3.fov=damp(CAM3.fov,fovT,3,dt);
 cam.fov=CAM3.fov*Math.PI/180; V3.focal=cam.height/2/Math.tan(cam.fov/2);
 cam.setPosition(CAM3.x*S,-CAM3.y*S,-CAM3.z*S); cam.lookAt(CAM3.lx*S,-CAM3.ly*S,-CAM3.lz*S); }

/* ---------- Tageszeit: Sonne, Mond, Himmel, Nebel, Fenster und Laternen ---------- */
function updateNight3d(dt){ const h=G.hour; NIGHT=h>=20||h<5?1:h>=17.5?(h-17.5)/2.5:h<7.5?(7.5-h)/2.5:0; NIGHT=clamp(NIGHT,0,1); const N=NIGHT, rain=envCur.rain||0;
 const top=mix3('#6fb7f0','#6a5acd','#120d33',N), hor=mix3('#cfe9ff','#ffb38a','#3a2a6e',N);
 const gr=v=>v.map((c,i)=>c+([150,155,170][i]-c)*rain*.55);
 SKY.top=gr(top); SKY.hor=gr(hor); setRGB(V3.fogCol,SKY.hor);
 // Sonne geht im Westen unter, der Mond steht hoch im Süden
 const sun=N<.75?[.82,.32+.5*(1-N),-.2]:[-.25,.9,.45]; const l=Math.hypot(...sun); V3.sunDir=sun.map(v=>v/l); V3.sun.direction.set(...V3.sunDir);
 setRGB(V3.sunCol,mix3('#fff4d6','#ffad6b','#9fb4ff',N)); V3.sun.intensity=(N<.75?1.05-.35*N:.5)*(1-.4*rain);
 setRGB(V3.ambCol,mix3('#d6e8ff','#e0b8d8','#5a5fb0',N)); V3.amb.intensity=.62-.12*N;
 const pl=G.player; if(pl){ const fx=Math.cos(pl.h), fz=Math.sin(pl.h);
  V3.head.position.set((pl.x+fx*2.6)*S,-1.1*S,-(pl.z+fz*2.6)*S); const dl=Math.hypot(fx,.22,fz); V3.head.direction.set(fx/dl,.22/dl,-fz/dl); V3.head.intensity=N*1.3+(G.boostT>0?.6:0);
  // die nächsten Laternen werden echte Lichter
  const near=[]; if(N>.05) for(const lp of LAMPS){ const d=(lp.x-pl.x)**2+(lp.z-pl.z)**2; if(d<110*110) near.push([d,lp]); } near.sort((a,b)=>a[0]-b[0]);
  V3.nearLamps=near.slice(0,24).map(e=>e[1]);
  V3.lamps.forEach((L,i)=>{ const e=near[i]; if(e){ L.position.set(e[1].x*S,-4*S,-e[1].z*S); L.intensity=1.6*N; } else { L.intensity=0; L.position.set(0,-9999,0); } }); }
 if(LM.lit){ V3.towerL.position.set(LM.licht.x*S,-(V3.towerHead?V3.towerHead.y:60)*S,-LM.licht.z*S); V3.towerL.intensity=1.4; } else V3.towerL.intensity=0;
 const wk=N*1.15; setEm(V3.winOn,[wk,wk*.78,wk*.4]); const gk=N; setEm(V3.glowN,[gk,gk*.82,gk*.35]);
 APP.renderer.setBackgroundColor&&APP.renderer.setBackgroundColor(V3.fogCol);
 if(G.mission>=MISSIONS.length&&G.state==='drive'){ G.hour=(G.hour+dt/90)%24; } }

/* ---------- 3D an die Spiellogik anschließen (gleiche Funktionsnamen wie in 2D) ---------- */
function use3d(){
 updateCamera=updateCamera3d; updateNight=updateNight3d; makeLights=function(){};
 Object.assign(FX,{init(){},sparkle:FX3.sparkle,confetti:FX3.confetti,dust:FX3.dust,puff:FX3.puff,flame:FX3.flame,stars:FX3.stars,boom:FX3.boom});
 worldToCss=function(x,z){ const pl=G.player; let y=3; if(pl&&Math.hypot(x-pl.x,z-pl.z)<5.5){ x=pl.x; z=pl.z; y=3.4; }
  _v3.set(x*S,-y*S,-z*S); const p=V3.cam.worldToScreen(_v3,_s2); const rc=APP.renderer.getCanvas().getBoundingClientRect(); const k=rc.width/V3.cam.width; if(!p) return [-999,-999]; return [rc.left+p.x*k,rc.top+p.y*k]; };
 const st=startGame, cg=continueGame; startGame=function(){ CAM3.snap=true; st(); }; continueGame=function(s){ CAM3.snap=true; cg(s); };
 const fin=finale; finale=function(){ fin(); CAM3.snap=true; };
}
