/* ===== Zeichnen mit melonJS =====
   Drei Ebenen im Spiel-Container von melonJS:
   Boden (Wiesen, Wasser, Straßen, Funken), Autos, und oben Häuser, Bäume und Lichter.
   Gezeichnet wird mit der Zeichen-API von melonJS (fillRect, fillEllipse, Pfade), die auf WebGPU, WebGL 2 und Canvas gleich aussieht.
   Stil: Bonbonfarben, dicke dunkle Umrisse wie in einem Kinderbuch, alles wackelt und hüpft ein bisschen. */
const INK='#2b1d3a';
const CARZ=1.4; // Autos etwas größer gezeichnet als echt, wie Spielzeugautos
const X=v=>v*S;
let VIEW={x0:0,z0:0,x1:0,z1:0};
function updateView(){ const vp=APP.viewport; const z=vp.zoom||1; VIEW.x0=vp.pos.x/S; VIEW.z0=vp.pos.y/S; VIEW.x1=VIEW.x0+vp.width/z/S; VIEW.z1=VIEW.z0+vp.height/z/S; }
const vis=(x0,z0,x1,z1,p)=>{ p=p||0; return x1>VIEW.x0-p&&x0<VIEW.x1+p&&z1>VIEW.z0-p&&z0<VIEW.z1+p; };
function shade(hex,f){ // Farbe heller (f>0) oder dunkler (f<0)
  const n=parseInt(hex.slice(1),16); let r=n>>16, g=n>>8&255, b=n&255;
  if(f<0){ r*=1+f; g*=1+f; b*=1+f; } else { r+=(255-r)*f; g+=(255-g)*f; b+=(255-b)*f; }
  return '#'+((1<<24)|(Math.round(r)<<16)|(Math.round(g)<<8)|Math.round(b)).toString(16).slice(1); }
function rrect(r,x0,z0,x1,z1,rad,col){ r.setColor(col); const w=X(x1-x0), h=X(z1-z0); const rr=Math.min(X(rad),w/2,h/2); if(rr>1) r.fillRoundRect(X(x0),X(z0),w,h,rr); else r.fillRect(X(x0),X(z0),w,h); }
function outlined(r,x0,z0,x1,z1,rad,col,ow){ ow=ow||.45; rrect(r,x0-ow,z0-ow,x1+ow,z1+ow,rad+ow,INK); rrect(r,x0,z0,x1,z1,rad,col); }
function circ(r,x,z,rad,col){ r.setColor(col); r.fillEllipse(X(x),X(z),X(rad),X(rad)); }
function ocirc(r,x,z,rad,col,ow){ circ(r,x,z,rad+(ow||.4),INK); circ(r,x,z,rad,col); }
function poly(r,pts,col){ r.setColor(col); r.beginPath(); r.moveTo(X(pts[0]),X(pts[1])); for(let i=2;i<pts.length;i+=2) r.lineTo(X(pts[i]),X(pts[i+1])); r.closePath(); r.fill(); }
function line(r,x0,z0,x1,z1,w,col){ r.setColor(col); r.lineWidth=X(w); r.fillLine(X(x0),X(z0),X(x1),X(z1)); }
function star(r,x,z,R,rIn,col,rot){ r.setColor(col); r.beginPath(); for(let k=0;k<8;k++){ const a=(rot||0)+k*Math.PI/4, rad=k%2?rIn:R; const px=X(x+Math.cos(a)*rad), pz=X(z+Math.sin(a)*rad); if(k) r.lineTo(px,pz); else r.moveTo(px,pz); } r.closePath(); r.fill(); }

/* ---------- Boden ---------- */
class GroundLayer extends me.Renderable{
 constructor(){ super(X(WORLD.x0),X(WORLD.z0),X(WORLD.x1-WORLD.x0),X(WORLD.z1-WORLD.z0)); this.anchorPoint.set(0,0); this.alwaysUpdate=true; }
 update(){ return true; }
 draw(r){ updateView(); const t=G.time;
  r.setColor('#a8dc7a'); r.fillRect(X(VIEW.x0-2),X(VIEW.z0-2),X(VIEW.x1-VIEW.x0+4),X(VIEW.z1-VIEW.z0+4));
  // kleine Grashalme als Muster, fest an der Welt verankert
  r.setColor('#8fcb63'); const g0x=Math.floor(VIEW.x0/9)*9, g0z=Math.floor(VIEW.z0/9)*9;
  for(let x=g0x;x<VIEW.x1;x+=9) for(let z=g0z;z<VIEW.z1;z+=9){ const h=Math.sin(x*12.9898+z*78.233)*43758.5453, f=h-Math.floor(h); if(f<.55) continue; r.fillRect(X(x+f*6),X(z+f*4),X(.25),X(.9)); r.fillRect(X(x+f*6+.45),X(z+f*4+.2),X(.25),X(.7)); }
  for(const zn of ZONES){ if(!vis(zn.x0,zn.z0,zn.x1,zn.z1)) continue;
   if(zn.kind==='field'){ rrect(r,zn.x0,zn.z0,zn.x1,zn.z1,6,zn.col); r.setColor(shade(zn.col,-.08)); for(let z=zn.z0+3;z<zn.z1;z+=5) r.fillRect(X(zn.x0+2),X(z),X(zn.x1-zn.x0-4),X(.8)); continue; }
   if(zn.kind==='glow'){ drawGlowPlaza(r,zn,t); continue; }
   rrect(r,zn.x0,zn.z0,zn.x1,zn.z1,zn.kind==='valley'?0:3,zn.col);
   if(zn.kind==='cobble'){ r.setColor('#e2cfb0'); for(let x=Math.max(zn.x0,VIEW.x0-2);x<Math.min(zn.x1,VIEW.x1);x+=3.2) for(let z=Math.max(zn.z0,VIEW.z0-2);z<Math.min(zn.z1,VIEW.z1);z+=3.2) r.fillRect(X(x+.4),X(z+.4),X(2.2),X(2.2)); } }
  for(const w of WATER){ if(!vis(w.x0,w.z0,w.x1,w.z1)) continue; drawWater(r,w,t); }
  // Straßen: erst der Bordstein, dann der Asphalt, dann die Markierungen
  for(const rd of ROADS){ if(!vis(rd.x0,rd.z0,rd.x1,rd.z1,2)) continue; rrect(r,rd.x0-1,rd.z0-1,rd.x1+1,rd.z1+1,1.5,rd.kind==='bridge'?'#6d4c41':'#f2e9e4'); }
  for(const rd of ROADS){ if(!vis(rd.x0,rd.z0,rd.x1,rd.z1,2)) continue;
   const col=rd.kind==='cobble'?'#b9a89a':rd.kind==='bridge'?'#c08552':rd.kind==='motorway'?'#4a4e69':'#6c6f7f'; rrect(r,rd.x0,rd.z0,rd.x1,rd.z1,1,col); }
  for(const rd of ROADS){ if(!vis(rd.x0,rd.z0,rd.x1,rd.z1,2)) continue; drawMarkings(r,rd,t); }
  for(const d of DECO){ if(d.t==='fountain'||d.t==='border'||d.t==='wall'||d.t==='pipe'||d.t==='boat'||d.t==='bench'||d.t==='crate') drawDecoGround(r,d,t); }
  drawGroundMarkers(r,t);
  drawSparks(r,t);
 } }
function drawWater(r,w,t){ const deep=w.pond?'#48cae4':'#4cc9f0'; rrect(r,w.x0,w.z0,w.x1,w.z1,w.pond?8:1,deep);
  r.setColor('#90e0ef'); const x0=Math.max(w.x0,VIEW.x0), x1=Math.min(w.x1,VIEW.x1), z0=Math.max(w.z0,VIEW.z0), z1=Math.min(w.z1,VIEW.z1);
  for(let z=Math.floor(z0/7)*7;z<z1;z+=7) for(let x=Math.floor(x0/9)*9;x<x1;x+=9){ const o=Math.sin(t*1.6+x*.3+z*.7)*1.2; if(x+o<w.x0+1||x+o+3>w.x1-1||z<w.z0+1||z>w.z1-1) continue; r.fillRect(X(x+o),X(z),X(3),X(.45)); } }
function drawMarkings(r,rd,t){
  if(rd.kind==='bridge'){ r.setColor('#8d5524'); for(let x=rd.x0;x<rd.x1;x+=2.4) r.fillRect(X(x),X(rd.z0),X(.35),X(rd.z1-rd.z0)); line(r,rd.x0,rd.z0+.4,rd.x1,rd.z0+.4,.7,INK); line(r,rd.x0,rd.z1-.4,rd.x1,rd.z1-.4,.7,INK);
    for(let x=rd.x0+4;x<rd.x1;x+=12){ ocirc(r,x,rd.z0+.4,.8,'#ffd166'); ocirc(r,x,rd.z1-.4,.8,'#ffd166'); } return; }
  const dash=rd.kind==='motorway'?'#fefae0':'#fff3b0';
  if(rd.hor){ const z=(rd.z0+rd.z1)/2; r.setColor(dash); for(let x=Math.max(rd.x0+8,Math.floor(VIEW.x0/6)*6);x<Math.min(rd.x1-8,VIEW.x1);x+=6) r.fillRect(X(x),X(z-.15),X(3),X(.3));
    if(rd.kind==='motorway'){ for(const dz of [-5.5,5.5]) for(let x=Math.max(rd.x0,Math.floor(VIEW.x0/8)*8);x<Math.min(rd.x1,VIEW.x1);x+=8) r.fillRect(X(x),X(z+dz-.12),X(4),X(.24)); r.setColor('#f72585'); r.fillRect(X(Math.max(rd.x0,VIEW.x0)),X(rd.z0+.3),X(Math.min(rd.x1,VIEW.x1)-Math.max(rd.x0,VIEW.x0)),X(.35)); r.fillRect(X(Math.max(rd.x0,VIEW.x0)),X(rd.z1-.65),X(Math.min(rd.x1,VIEW.x1)-Math.max(rd.x0,VIEW.x0)),X(.35)); } }
  else { const x=(rd.x0+rd.x1)/2; r.setColor(dash); for(let z=Math.max(rd.z0+8,Math.floor(VIEW.z0/6)*6);z<Math.min(rd.z1-8,VIEW.z1);z+=6) r.fillRect(X(x-.15),X(z),X(.3),X(3)); } }
function drawGlowPlaza(r,zn,t){ rrect(r,zn.x0,zn.z0,zn.x1,zn.z1,4,'#ffb703');
  for(let x=zn.x0;x<zn.x1;x+=6) for(let z=zn.z0;z<zn.z1;z+=6){ const k=((x/6|0)+(z/6|0))&1; r.setColor(k?'#fb8500':'#ffd166'); r.setGlobalAlpha(.55+.25*Math.sin(t*2+x*.1+z*.13)); r.fillRect(X(x+.4),X(z+.4),X(5.2),X(5.2)); }
  r.setGlobalAlpha(1); }
function drawDecoGround(r,d,t){
  if(d.t==='fountain'){ if(!vis(d.x-10,d.z-10,d.x+10,d.z+10)) return; ocirc(r,d.x,d.z,8,'#bde0fe',.6); circ(r,d.x,d.z,6.5,'#4cc9f0'); for(let k=0;k<8;k++){ const a=k/8*Math.PI*2+t; circ(r,d.x+Math.cos(a)*3*(1+.2*Math.sin(t*3+k)),d.z+Math.sin(a)*3,.7,'#e0fbfc'); } ocirc(r,d.x,d.z,1.6,'#ffd166'); return; }
  if(d.t==='border'){ if(!vis(d.x-20,d.z-20,d.x+20,d.z+20)) return; r.setColor('#fefae0'); for(let z=-11;z<11;z+=2) r.fillRect(X(d.x-.3),X(z),X(.6),X(1.2));
    // Fahnen links und rechts: Luxemburg und Niederlande
    for(const [dx,c] of [[-4,['#ef233c','#fefae0','#4cc9f0']],[4,['#d62828','#fefae0','#1d3557']]]){ const fx=d.x+dx, fz=-15; line(r,fx,fz,fx,fz-7,.4,INK); for(let i=0;i<3;i++) rrect(r,fx+.2,fz-7+i*1.1+Math.sin(t*4+i)*.2,fx+4.6,fz-5.9+i*1.1+Math.sin(t*4+i)*.2,.2,c[i]); } return; }
  if(d.t==='wall'){ if(!vis(d.x0-3,d.z0,d.x1+3,d.z1)) return; rrect(r,d.x0-1.6,d.z0,d.x0+.4,d.z1,.6,'#c9ada7'); r.setColor('#9a8c98'); for(let z=d.z0;z<d.z1;z+=3) r.fillRect(X(d.x0-1.6),X(z),X(2),X(.25)); return; }
  if(d.t==='pipe'){ if(!vis(Math.min(d.x0,d.x1)-4,Math.min(d.z0,d.z1)-4,Math.max(d.x0,d.x1)+4,Math.max(d.z0,d.z1)+4)) return; line(r,d.x0,d.z0,d.x1,d.z1,2.6,INK); line(r,d.x0,d.z0,d.x1,d.z1,1.8,'#bc6c25'); return; }
  if(d.t==='boat'){ if(!vis(d.x-14,d.z-6,d.x+14,d.z+6)) return; const bob=Math.sin(t*1.5)*.3; outlined(r,d.x-11,d.z-4+bob,d.x+11,d.z+4+bob,3.5,'#e9edc9'); outlined(r,d.x-6,d.z-3+bob,d.x+5,d.z+3+bob,1,'#ffafcc');
    ocirc(r,d.x+7,d.z+bob,1,LM.lit||G.mission>8?'#ffd166':'#6c757d'); return; }
  if(d.t==='bench'){ if(!vis(d.x-4,d.z-2,d.x+4,d.z+2)) return; outlined(r,d.x-2.5,d.z-.6,d.x+2.5,d.z+.6,.3,'#bc6c25'); return; }
  if(d.t==='crate'){ if(!vis(d.x-3,d.z-3,d.x+3,d.z+3)) return; outlined(r,d.x-2,d.z-2,d.x+2,d.z+2,.4,'#e9c46a'); outlined(r,d.x+1,d.z-4,d.x+4,d.z-1,.4,'#f4a261'); return; } }

/* ---------- Funken: goldene Sterne, die atmen und hüpfen ---------- */
function drawSparks(r,t){ for(const s of SPARKS){ if(!s.alive||s.x<VIEW.x0-3||s.x>VIEW.x1+3||s.z<VIEW.z0-3||s.z>VIEW.z1+3) continue;
   const b=Math.sin(t*3+s.ph), sc=1+.15*b; r.setGlobalAlpha(.25); circ(r,s.x+.3,s.z+.5,.9,INK); r.setGlobalAlpha(.35+.15*b); circ(r,s.x,s.z-.4-.3*b,2.2*sc,'#ffe066'); r.setGlobalAlpha(1);
   star(r,s.x,s.z-.4-.3*b,1.45*sc,.55*sc,INK,t*.8+s.ph); star(r,s.x,s.z-.4-.3*b,1.1*sc,.42*sc,'#ffd166',t*.8+s.ph); circ(r,s.x-.15,s.z-.6-.3*b,.25,'#fffbe6'); } }

/* ---------- Markierungen am Boden: Ziel, Weg, Fotoplätze, Zeitfahrten ---------- */
function drawGroundMarkers(r,t){
  // der Weg zum Ziel als hüpfende Pünktchen
  const path=G.route; if(path&&path.length&&G.state==='drive'){ for(let i=2;i<path.length;i+=2){ const p=path[i]; if(p.x<VIEW.x0-2||p.x>VIEW.x1+2||p.z<VIEW.z0-2||p.z>VIEW.z1+2) continue; const k=(i/2+Math.floor(t*6))%6; r.setGlobalAlpha(.85); circ(r,p.x,p.z,k===0?1.05:.65,k===0?'#ffffff':'#ffd166'); } r.setGlobalAlpha(1); }
  const tg=currentTarget(); if(tg&&G.state==='drive'){ const pr=(t*.8)%1; r.setGlobalAlpha(1-pr); circ(r,tg.x,tg.z,4+pr*14,'#ffd166'); r.setGlobalAlpha(.9); circ(r,tg.x,tg.z,4,'#fff3b0'); r.setGlobalAlpha(1); }
  for(const s of PHOTO_SPOTS){ if((G.photos||[]).includes(s.id)) continue; const p=s.at(); if(!vis(p.x-8,p.z-8,p.x+8,p.z+8)) continue; const b=1+.1*Math.sin(t*4);
    ocirc(r,p.x,p.z,5*b,'#a2d2ff',.5); circ(r,p.x,p.z,3.8*b,'#cdb4db'); outlined(r,p.x-1.8,p.z-1.2,p.x+1.8,p.z+1.4,.4,'#ffffff',.3); ocirc(r,p.x,p.z+.1,.8,'#4361ee',.25); }
  if(trialsOpen()&&!G.trial) for(const T of TRIALS){ const f=T.from(); if(!vis(f.x-8,f.z-8,f.x+8,f.z+8)) continue; const b=.85+.15*Math.sin(t*5);
    ocirc(r,f.x,f.z,6*b,'#80ed99',.5); for(let i=0;i<4;i++) for(let j=0;j<4;j++){ r.setColor((i+j)&1?INK:'#ffffff'); r.fillRect(X(f.x-2+i),X(f.z-2+j),X(1),X(1)); } } }

/* ---------- Autos ---------- */
const CARS={
 fidele:{name:'Fidèle',plate:'EJ 391 YJ',L:5.2,W:2.3,col:'#f8f9fa',max:27,acc:9,grip:6.5,turn:2.1},
 smaragd:{name:'Smaragd',plate:'VH 3107',L:4.7,W:2.1,col:'#2d6a4f',max:44,acc:16,grip:5,turn:2.5}};
function drawCar(r,c,t,opt){ opt=opt||{}; const C=CARS[c.kind]||c.def, L=C.L, W=C.W; const sx=c.sx||1, sy=c.sy||1;
  r.save(); r.translate(X(c.x),X(c.z));
  r.setGlobalAlpha(.22); r.setColor(INK); r.fillEllipse(X(.7),X(.8),X(L*.56*CARZ),X(W*.62*CARZ)); r.setGlobalAlpha(1);
  r.rotate(c.h); r.scale(sx*CARZ,sy*CARZ);
  const body=opt.col||C.col;
  // Räder, die unter dem Wagen hervorschauen und beim Lenken mitdrehen
  for(const [wx,wz] of [[L*.3,-W*.5],[L*.3,W*.5],[-L*.32,-W*.5],[-L*.32,W*.5]]){ r.save(); r.translate(X(wx),X(wz)); if(wx>0) r.rotate((c.steer||0)*.45); r.setColor(INK); r.fillRoundRect(X(-.6),X(-.32),X(1.2),X(.64),X(.25)); if(c.kind==='smaragd'){ r.setColor('#e9c46a'); r.fillRect(X(-.35),X(-.1),X(.7),X(.2)); } r.restore(); }
  r.setColor(INK); r.fillRoundRect(X(-L/2-.35),X(-W/2-.35),X(L+.7),X(W+.7),X(c.kind==='fidele'?.9:1.2));
  r.setColor(body); r.fillRoundRect(X(-L/2),X(-W/2),X(L),X(W),X(c.kind==='fidele'?.7:1.05));
  if(c.kind==='fidele'){ // Lieferwagen: kurze Haube vorn, langer Kasten
    r.setColor(shade(body,-.12)); r.fillRoundRect(X(-L/2+.3),X(-W/2+.3),X(L*.62),X(W-.6),X(.5));
    r.setColor(shade(body,.35)); r.fillRect(X(-L/2+.5),X(-W/2+.45),X(L*.55),X(.35));
    r.setColor('#90e0ef'); r.fillRoundRect(X(L*.14),X(-W/2+.25),X(.75),X(W-.5),X(.3));
    r.setColor('#ffffff'); r.fillRect(X(L*.18),X(-W/2+.35),X(.18),X(W*.3));
    r.setColor('#ff8fab'); r.fillEllipse(X(-L*.1),X(0),X(.5),X(.5)); // ein kleines Herz-Pflaster: Fidèle hat Gefühle
  } else { // Smaragd: flach, breiter Heckflügel, goldene Streifen
    r.setColor(shade(body,-.2)); r.fillRoundRect(X(-L*.18),X(-W/2+.35),X(L*.42),X(W-.7),X(.6));
    r.setColor('#1b263b'); r.fillRoundRect(X(L*.02),X(-W/2+.4),X(L*.2),X(W-.8),X(.4));
    r.setColor('#e9c46a'); r.fillRect(X(-L/2+.2),X(-.18),X(L*.92),X(.36));
    r.setColor(INK); r.fillRoundRect(X(-L/2-.5),X(-W/2-.15),X(.6),X(W+.3),X(.2)); r.setColor('#e9c46a'); r.fillRect(X(-L/2-.4),X(-W/2),X(.35),X(W)); }
  // Scheinwerfer, Rücklichter
  const night=NIGHT>.25; r.setColor(night?'#fff3b0':'#ffffff'); r.fillEllipse(X(L/2-.25),X(-W/2+.45),X(.32),X(.28)); r.fillEllipse(X(L/2-.25),X(W/2-.45),X(.32),X(.28));
  r.setColor((c.brake||0)>.1?'#ff0054':'#c9184a'); r.fillRect(X(-L/2-.05),X(-W/2+.25),X(.22),X(.5)); r.fillRect(X(-L/2-.05),X(W/2-.75),X(.22),X(.5));
  r.restore(); }
function drawNpc(r,c){ const L=c.def.L, W=c.def.W; r.save(); r.translate(X(c.x),X(c.z)); r.setGlobalAlpha(.2); r.setColor(INK); r.fillEllipse(X(.6),X(.7),X(L*.55*CARZ),X(W*.6*CARZ)); r.setGlobalAlpha(1); r.rotate(c.h); r.scale(CARZ,CARZ);
  r.setColor(INK); r.fillRoundRect(X(-L/2-.3),X(-W/2-.3),X(L+.6),X(W+.6),X(1.3)); r.setColor(c.def.col); r.fillRoundRect(X(-L/2),X(-W/2),X(L),X(W),X(1.1));
  r.setColor(shade(c.def.col,.4)); r.fillRoundRect(X(-L*.2),X(-W/2+.35),X(L*.45),X(W-.7),X(.7)); r.setColor('#caf0f8'); r.fillRoundRect(X(L*.12),X(-W/2+.4),X(.5),X(W-.8),X(.25));
  if(c.def.hat){ r.setColor(c.def.hat); r.fillEllipse(X(-L*.02),X(0),X(.6),X(.6)); }
  r.restore(); }
class CarLayer extends me.Renderable{
 constructor(){ super(X(WORLD.x0),X(WORLD.z0),X(WORLD.x1-WORLD.x0),X(WORLD.z1-WORLD.z0)); this.anchorPoint.set(0,0); this.alwaysUpdate=true; }
 update(){ return true; }
 draw(r){ const t=G.time; for(const c of TRAFFIC) if(vis(c.x-4,c.z-4,c.x+4,c.z+4)) drawNpc(r,c);
  drawTrail(r); if(G.parked&&vis(G.parked.x-5,G.parked.z-5,G.parked.x+5,G.parked.z+5)) drawCar(r,G.parked,t);
  if(G.player) drawCar(r,G.player,t,{col:G.player.kind==='fidele'?paintColor():null}); } }
function drawTrail(r){ const tr=G.skids; for(const s of tr){ r.setGlobalAlpha(Math.max(0,s.a)*.35); circ(r,s.x,s.z,.42,INK); } r.setGlobalAlpha(1);
  const bt=G.boostTrail; for(let i=0;i<bt.length;i++){ const s=bt[i]; r.setGlobalAlpha(Math.max(0,s.a)); circ(r,s.x,s.z,.6+s.a*1.4,i%2?'#ffd166':'#ff70a6'); } r.setGlobalAlpha(1); }

/* ---------- Oben: Häuser, Bäume, Laternen, Windräder, Vögel ---------- */
const LIFT=.3; // wie stark Häuser nach oben "aufklappen" (2,5D)
class TopLayer extends me.Renderable{
 constructor(){ super(X(WORLD.x0),X(WORLD.z0),X(WORLD.x1-WORLD.x0),X(WORLD.z1-WORLD.z0)); this.anchorPoint.set(0,0); this.alwaysUpdate=true; }
 update(){ return true; }
 draw(r){ const t=G.time, pl=G.player;
  for(const b of BLDG){ const lift=b.h*LIFT; if(!vis(b.x0-2,b.z0-lift-4,b.x1+3,b.z1+3)) continue;
   const hide=pl&&pl.x>b.x0-2&&pl.x<b.x1+2&&pl.z>b.z0-lift-2&&pl.z<b.z0+2; // Auto hinter dem Haus: Haus durchsichtig
   if(hide) r.setGlobalAlpha(.45); drawBuilding(r,b,t); if(hide) r.setGlobalAlpha(1); }
  for(const tr of TREES){ if(!vis(tr.x-5,tr.z-8,tr.x+5,tr.z+5)) continue; drawTree(r,tr,t); }
  for(const d of DECO){ if(d.t==='umbrella'&&vis(d.x-4,d.z-4,d.x+4,d.z+4)) drawUmbrella(r,d,t); else if(d.t==='market'&&vis(d.x-14,d.z-6,d.x+14,d.z+6)) drawMarket(r,d,t); else if(d.t==='mill'&&vis(d.x-14,d.z-30,d.x+14,d.z+6)) drawMill(r,d,t); else if(d.t==='cow'&&vis(d.x-4,d.z-4,d.x+4,d.z+4)) drawCow(r,d,t); }
  for(const l of LAMPS){ if(!vis(l.x-2,l.z-6,l.x+2,l.z+2)) continue; line(r,l.x,l.z,l.x,l.z-4,.35,INK); ocirc(r,l.x,l.z-4.2,.75,NIGHT>.2?'#fff3b0':'#adb5bd',.3); }
  for(const b of BIRDS) if(vis(b.x-3,b.z-3,b.x+3,b.z+3)) drawBird(r,b,t);
  drawBeacon(r,t);
  drawEmbers(r,t);
  if(envCur.rain>0){ r.setGlobalAlpha(.45*envCur.rain); r.setColor('#caf0f8'); const w=VIEW.x1-VIEW.x0, h=VIEW.z1-VIEW.z0; for(let k=0;k<90;k++){ const fx=((k*97.3+t*31)%w+w)%w, fz=((k*53.1+t*70)%h+h)%h; r.fillRect(X(VIEW.x0+fx),X(VIEW.z0+fz),X(.18),X(2.2)); } r.setGlobalAlpha(1); }
 } }
function windows(r,b,x0,x1,zTop,zBot,col){ const lit=NIGHT>.3; const cw=2.6, ch=2.6;
  for(let z=zTop+1.2;z<zBot-1.8;z+=ch+.9) for(let x=x0+1.1;x<x1-1.8;x+=cw+.8){ const k=Math.sin(x*3.1+z*7.7+b.seed*99); const on=lit&&k>-.2;
    r.setColor(on?(k>.6?'#ffd166':'#ffe8a3'):col); r.fillRect(X(x),X(z),X(cw*.7),X(ch*.8)); } }
function drawBuilding(r,b,t){ const lift=b.h*LIFT; const w=b.x1-b.x0;
  // Schatten nach rechts unten
  r.setGlobalAlpha(r.getGlobalAlpha()*.22); rrect(r,b.x0+1.2,b.z0+1.4,b.x1+1.6,b.z1+1.6,1.4,INK); r.setGlobalAlpha(r.getGlobalAlpha()/.22);
  if(b.style==='furnace'){ const cx=(b.x0+b.x1)/2, cz=(b.z0+b.z1)/2, R=w/2;
    rrect(r,cx-R-.4,cz-lift,cx+R+.4,cz+.4,1,INK); rrect(r,cx-R,cz-lift,cx+R,cz,0,'#9c6644'); r.setColor('#7f5539'); for(let z=cz-lift+3;z<cz;z+=5) r.fillRect(X(cx-R),X(z),X(2*R),X(.6));
    r.setColor(INK); r.fillEllipse(X(cx),X(cz-lift),X(R+.4),X(R*.5+.4)); r.setColor('#5c3d2e'); r.fillEllipse(X(cx),X(cz-lift),X(R),X(R*.5)); const glow=.5+.5*Math.sin(t*2+b.seed*9);
    r.setColor(NIGHT>.2||G.mission<=1?'#ff7b00':'#3a2618'); r.fillEllipse(X(cx),X(cz-lift),X(R*.6),X(R*.3)); if(NIGHT>.2){ r.setGlobalAlpha(.3*glow); circ(r,cx,cz-lift,R*1.2,'#ffb703'); r.setGlobalAlpha(1); }
    rrect(r,cx+R*.4,cz-lift-14,cx+R*.4+3,cz-lift,0.5,'#6d4c41'); return; }
  if(b.style==='tower'){ const cx=(b.x0+b.x1)/2, cz=(b.z0+b.z1)/2, R=w/2; rrect(r,cx-R-.4,cz-lift,cx+R+.4,cz+.4,R*.3,INK); rrect(r,cx-R,cz-lift,cx+R,cz,R*.25,'#f8f9fa');
    r.setColor('#e63946'); for(let z=cz-lift+4;z<cz-2;z+=8) r.fillRect(X(cx-R),X(z),X(2*R),X(3));
    const lit=LM.lit; ocirc(r,cx,cz-lift-2,R*.8,lit?'#fff3b0':'#adb5bd',.5); if(lit||NIGHT>.1){ r.setGlobalAlpha(lit?.3+.12*Math.sin(t*3):.15); circ(r,cx,cz-lift-2,R*(lit?2.2:1.4),'#ffd166'); r.setGlobalAlpha(1); }
    if(lit){ r.setGlobalAlpha(.25); const a=t*.8; poly(r,[cx,cz-lift-2,cx+Math.cos(a)*90-Math.sin(a)*12,cz-lift-2+Math.sin(a)*90+Math.cos(a)*12,cx+Math.cos(a)*90+Math.sin(a)*12,cz-lift-2+Math.sin(a)*90-Math.cos(a)*12],'#fff3b0'); r.setGlobalAlpha(1); } return; }
  if(b.style==='ufo'){ const cx=(b.x0+b.x1)/2, cz=(b.z0+b.z1)/2-lift*.5, R=w/2; ocirc(r,cx,cz,R,'#e5e5e5',.6); circ(r,cx,cz-1,R*.55,'#bde0fe'); circ(r,cx-2,cz-3,R*.18,'#ffffff');
    for(let k=0;k<10;k++){ const a=k/10*Math.PI*2+t*.6; circ(r,cx+Math.cos(a)*R*.82,cz+Math.sin(a)*R*.82,.8,k%2?'#4cc9f0':'#f72585'); } return; }
  // Kasten: Vorderwand (aufgeklappt) und Dach
  rrect(r,b.x0-.45,b.z0-lift-.45,b.x1+.45,b.z1+.45,1.1,INK);
  rrect(r,b.x0,b.z1-lift,b.x1,b.z1,.6,shade(b.wall,-.12));
  if(b.win&&b.style!=='saw') windows(r,b,b.x0,b.x1,b.z1-lift,b.z1,shade(b.wall,-.3));
  if(b.style==='glass'){ rrect(r,b.x0,b.z0-lift,b.x1,b.z1-lift,.8,b.roof); r.setGlobalAlpha(.35); poly(r,[b.x0+2,b.z1-lift,b.x0+6,b.z1-lift,b.x1-2,b.z0-lift,b.x1-6,b.z0-lift],'#ffffff'); r.setGlobalAlpha(1);
    rrect(r,b.x0+w*.3,b.z0-lift+2,b.x1-w*.3,b.z0-lift+4,.5,shade(b.roof,-.25)); if(NIGHT>.3){ circ(r,(b.x0+b.x1)/2,b.z0-lift+1,.6,Math.sin(t*4)>0?'#ff006e':'#3a0ca3'); } return; }
  if(b.style==='cathedral'){ rrect(r,b.x0,b.z0-lift,b.x1,b.z1-lift,.6,'#adb5bd'); r.setColor('#868e96'); r.fillRect(X(b.x0+w/2-.4),X(b.z0-lift),X(.8),X(b.z1-b.z0));
    for(const tx of [b.x0+6,b.x1-6]){ poly(r,[tx-5,b.z1-lift,tx+5,b.z1-lift,tx,b.z1-lift-22],INK); poly(r,[tx-4,b.z1-lift-.5,tx+4,b.z1-lift-.5,tx,b.z1-lift-20.5],'#6c757d'); ocirc(r,tx,b.z1-lift-21,.8,NIGHT>.2?'#ffd166':'#e9c46a',.3); }
    ocirc(r,(b.x0+b.x1)/2,b.z1-lift*.5,3,'#f72585',.4); circ(r,(b.x0+b.x1)/2,b.z1-lift*.5,1.6,'#4cc9f0'); return; }
  rrect(r,b.x0,b.z0-lift,b.x1,b.z1-lift,.9,b.roof);
  if(b.style==='saw'||b.style==='hall'){ r.setColor(shade(b.roof,-.22)); for(let x=b.x0+3;x<b.x1-1;x+=5) r.fillRect(X(x),X(b.z0-lift),X(1.3),X(b.z1-b.z0)); }
  else if(b.style==='brick'){ r.setColor(shade(b.roof,.15)); for(let x=b.x0+1.5;x<b.x1-1;x+=3.5) poly(r,[x,b.z0-lift+1,x+1.6,b.z0-lift+3.2,x-1.6+3.2,b.z0-lift+1],shade(b.roof,.2)); }
  else if(b.style==='station'){ ocirc(r,(b.x0+b.x1)/2,b.z1-lift*.5,2.4,'#fefae0',.4); const a=G.hour/12*Math.PI*2-Math.PI/2; line(r,(b.x0+b.x1)/2,b.z1-lift*.5,(b.x0+b.x1)/2+Math.cos(a)*1.6,b.z1-lift*.5+Math.sin(a)*1.6,.3,INK); }
  else if(b.style==='bar'){ const on=Math.sin(t*5)>-.6; rrect(r,b.x0+3,b.z1-lift+1,b.x1-3,b.z1-lift+3.5,1,on?'#ff70a6':'#7b2cbf'); if(NIGHT>.2&&on){ r.setGlobalAlpha(.35); rrect(r,b.x0,b.z1-lift-1,b.x1,b.z1-lift+6,2,'#c77dff'); r.setGlobalAlpha(1); } }
  else { r.setColor(shade(b.roof,.18)); r.fillRect(X(b.x0+.8),X((b.z0+b.z1)/2-lift-.25),X(w-1.6),X(.5)); if(b.seed>.6&&w>6){ rrect(r,b.x1-3,b.z0-lift+1,b.x1-1.6,b.z0-lift+3.4,.3,'#9a8c98'); } } }
function drawTree(r,tr,t){ const sw=Math.sin(t*1.3+tr.ph)*.25; r.setGlobalAlpha(r.getGlobalAlpha()*.22); circ(r,tr.x+1,tr.z+1,tr.s,INK); r.setGlobalAlpha(1);
  if(tr.kind==='pine'){ poly(r,[tr.x-tr.s-.4,tr.z+.4,tr.x+tr.s+.4,tr.z+.4,tr.x+sw,tr.z-tr.s*2.2-.6],INK); poly(r,[tr.x-tr.s,tr.z,tr.x+tr.s,tr.z,tr.x+sw,tr.z-tr.s*2.1],'#2d6a4f'); return; }
  ocirc(r,tr.x+sw,tr.z-1,tr.s,tr.col,.45); circ(r,tr.x+sw-tr.s*.3,tr.z-1-tr.s*.3,tr.s*.45,shade(tr.col,.25));
  if(tr.ph>4.6) circ(r,tr.x+sw+tr.s*.35,tr.z-1+tr.s*.1,.45,'#ff595e'); } // manche Bäume tragen Äpfel
function drawUmbrella(r,d,t){ ocirc(r,d.x,d.z,3,d.col,.45); for(let k=0;k<4;k++){ const a=k*Math.PI/4+.3; line(r,d.x-Math.cos(a)*3,d.z-Math.sin(a)*3,d.x+Math.cos(a)*3,d.z+Math.sin(a)*3,.35,'#ffffff'); } circ(r,d.x,d.z,.5,INK); }
function drawMarket(r,d,t){ const cols=['#ff70a6','#ffd670','#70d6ff','#80ed99']; for(let k=0;k<4;k++){ const x=d.x-12+k*6.2; outlined(r,x,d.z-2.5,x+5,d.z+2.5,.8,'#ffffff',.4); for(let j=0;j<5;j+=2) r.setColor(cols[k]),r.fillRect(X(x+j),X(d.z-2.5),X(1),X(5)); } }
function drawMill(r,d,t){ line(r,d.x,d.z,d.x,d.z-22,1.6,INK); line(r,d.x,d.z,d.x,d.z-22,1,'#fefae0'); const a=t*1.4+d.ph;
  for(let k=0;k<4;k++){ const b=a+k*Math.PI/2; poly(r,[d.x,d.z-22,d.x+Math.cos(b)*11-Math.sin(b)*1.2,d.z-22+Math.sin(b)*11+Math.cos(b)*1.2,d.x+Math.cos(b)*11+Math.sin(b)*1.2,d.z-22+Math.sin(b)*11-Math.cos(b)*1.2],k%2?'#ffffff':'#ff8fab'); }
  ocirc(r,d.x,d.z-22,1,'#ffd166',.3); }
function drawCow(r,d,t){ const h=Math.sin(t*.7+d.ph)*.3; r.save(); r.translate(X(d.x),X(d.z)); r.rotate(h);
  r.setColor(INK); r.fillRoundRect(X(-2.3),X(-1.3),X(4.6),X(2.6),X(1)); r.setColor('#ffffff'); r.fillRoundRect(X(-2),X(-1),X(4),X(2),X(.8)); r.setColor(INK); r.fillEllipse(X(-.6),X(-.2),X(.6),X(.5)); r.fillEllipse(X(1),X(.4),X(.4),X(.35));
  r.setColor('#ffafcc'); r.fillEllipse(X(2.4),X(0),X(.7),X(.6)); r.restore(); }
function drawBird(r,b,t){ const flap=b.fly>0?Math.sin(t*20+b.x)*.8:0; const z=b.z-(b.fly>0?b.fly*4:0);
  if(b.fly>0){ r.setGlobalAlpha(.18); circ(r,b.x,b.z,.6,INK); r.setGlobalAlpha(1); }
  ocirc(r,b.x,z,.75,'#adb5bd',.25); poly(r,[b.x-.3,z,b.x-1.4,z-.6-flap,b.x-.6,z+.3],'#8d99ae'); poly(r,[b.x+.3,z,b.x+1.4,z-.6-flap,b.x+.6,z+.3],'#8d99ae'); circ(r,b.x+.55,z-.1,.2,'#ffb703'); }
function drawBeacon(r,t){ const tg=currentTarget(); if(!tg||G.state!=='drive'||!vis(tg.x-6,tg.z-80,tg.x+6,tg.z+6)) return; const p=.5+.5*Math.sin(t*3);
  r.setGlobalAlpha(.18+.1*p); rrect(r,tg.x-2.2,tg.z-70,tg.x+2.2,tg.z,2,'#ffd166'); r.setGlobalAlpha(.35+.1*p); rrect(r,tg.x-.8,tg.z-70,tg.x+.8,tg.z,.8,'#fff3b0'); r.setGlobalAlpha(1);
  star(r,tg.x,tg.z-6-3*p,2.6,1,INK,t); star(r,tg.x,tg.z-6-3*p,2.1,.8,'#ffd166',t); }
function drawEmbers(r,t){ for(const e of G.embers){ const k=1-e.t/e.T; r.setGlobalAlpha(.5); circ(r,e.x,e.z,e.R*(.4+.6*k),'#ff006e'); r.setGlobalAlpha(.9); circ(r,e.x,e.z,e.R*(.4+.6*k)-.4,'#ffccd5');
  r.setGlobalAlpha(1); const hgt=k*40; ocirc(r,e.x,e.z-hgt,1.6,'#ff7b00',.4); circ(r,e.x-.4,e.z-hgt-.4,.6,'#ffe066'); } }
