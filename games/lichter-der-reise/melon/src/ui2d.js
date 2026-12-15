/* ===== Oberfläche: Gespräche, Sprechblasen, Anzeigen, Karte, Menüs, Touch-Tasten =====
   Die Oberfläche ist HTML über dem melonJS-Bild, damit Text überall scharf bleibt. */
const UI={};
const AV={ leo:'<img src="../assets/leo.jpg" alt="">', mira:'<img src="../assets/mira.jpg" alt="">',
 val:'<svg viewBox="0 0 64 64"><rect width="64" height="64" fill="#b7e4c7"/><path d="M10 64c2-13 11-18 22-18s20 5 22 18z" fill="#2d6a4f"/><path d="M24 46l8 10 8-10z" fill="#ffd166"/><ellipse cx="32" cy="31" rx="13" ry="15" fill="#f1c6a8"/><path d="M18 30c-2-13 6-19 14-19s16 5 14 19c-3-7-8-9-14-9s-11 2-14 9z" fill="#e9ecef"/><circle cx="27" cy="32" r="1.8" fill="#2b1d3a"/><circle cx="37" cy="32" r="1.8" fill="#2b1d3a"/><path d="M27 39q5 4 10 0" stroke="#2b1d3a" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M22 27l8-1M34 26l8 1" stroke="#adb5bd" stroke-width="2" stroke-linecap="round"/></svg>',
 narr:'<svg viewBox="0 0 64 64"><rect width="64" height="64" fill="#3c096c"/><g fill="#ffd166"><path d="M32 14l4 11 11 1-9 7 3 11-9-6-9 6 3-11-9-7 11-1z"/></g><circle cx="14" cy="50" r="2" fill="#ff70a6"/><circle cx="50" cy="16" r="2" fill="#70d6ff"/><circle cx="52" cy="48" r="1.5" fill="#fff"/></svg>' };
function bindUI(){ for(const el of document.querySelectorAll('[id]')) UI[el.id]=el; }
function fixPath(p){ return p&&p.indexOf('assets/')===0?'../'+p:p; }

/* ---------- Gespräche (Format der Zeilen wie in story.js) ---------- */
let dlg={queue:[],cur:null,shown:0,done:null,typing:false,blip:0};
function say(lines,done){ dlg.queue=lines.slice(); dlg.done=done; UI.dialog.hidden=false; UI.dialog.classList.remove('out'); hideBark(); nextLine(); }
function nextLine(){ let l=dlg.queue.shift(); while(l&&l.if&&!l.if()) l=dlg.queue.shift();
  if(l&&typeof l.t==='function'){ l=Object.assign({},l); l.t=l.t(); }
  if(!l){ UI.dialog.hidden=true; UI.photo.classList.remove('show'); const d=dlg.done; dlg.done=null; dlg.cur=null; d&&d(); return; }
  dlg.cur=l; dlg.shown=0; dlg.typing=true; UI.dlgAv.innerHTML=AV[l.w]||AV.narr; UI.dlgAv.className='av '+(l.w||'narr'); UI.dlgName.textContent=NAMES[l.w]||'Erzählerin';
  UI.dlgBox.className='box '+(l.w||'narr'); UI.dlgText.textContent=''; UI.choices.hidden=true; UI.choices.innerHTML=''; UI.dlgHint.hidden=false;
  UI.dlgBox.classList.remove('bounce'); void UI.dlgBox.offsetWidth; UI.dlgBox.classList.add('bounce');
  if(l.img){ const src=fixPath(l.img); if(UI.photoImg.getAttribute('src')!==src){ UI.photoImg.src=src; UI.photo.classList.remove('show'); void UI.photo.offsetWidth; } UI.photoCap.textContent=l.cap||''; UI.photo.classList.add('show'); }
  else UI.photo.classList.remove('show'); }
function advance(){ if(!dlg.cur) return; if(dlg.cur.choices&&!dlg.typing) return; if(dlg.typing){ dlg.shown=dlg.cur.t.length; return; } nextLine(); }
function tickDialog(dt){ if(!dlg.cur||!dlg.typing) return; const before=Math.floor(dlg.shown); dlg.shown=Math.min(dlg.cur.t.length,dlg.shown+dt*48); const now=Math.floor(dlg.shown);
  if(now>before){ UI.dlgText.textContent=dlg.cur.t.slice(0,now); dlg.blip+=now-before; if(dlg.blip>3){ dlg.blip=0; Sfx.blip(); } }
  if(dlg.shown>=dlg.cur.t.length){ dlg.typing=false; UI.dlgText.textContent=dlg.cur.t;
    if(dlg.cur.choices){ UI.dlgHint.hidden=true; UI.choices.hidden=false; UI.choices.innerHTML='';
      dlg.cur.choices.forEach((c,i)=>{ const b=document.createElement('button'); b.className='btn choice'; b.style.setProperty('--r',(i%2?1.2:-1.2)+'deg'); b.textContent=c.label; b.id='choice'+i;
        b.onclick=e=>{ e&&e.stopPropagation&&e.stopPropagation(); Sfx.chime();
          if(c.fn){ UI.dialog.hidden=true; UI.photo.classList.remove('show'); dlg.cur=null; dlg.queue=[]; c.fn(); return; }
          const fl=F(); for(const k in (c.set||{})) fl[k]=(fl[k]||0)+c.set[k]; if(c.set&&c.set.bond>0) heartBurst();
          dlg.queue=(c.reply||[]).concat(dlg.queue); dlg.cur=null; nextLine(); }; UI.choices.appendChild(b); });
      setTimeout(()=>{ const f=$('choice0'); f&&f.focus&&f.focus(); },30); } } }
function heartBurst(){ for(let k=0;k<9;k++){ const h=document.createElement('div'); h.className='heart'; h.textContent=k%3?'♥':'✦'; h.style.left=(40+Math.random()*20)+'%'; h.style.animationDelay=(k*.06)+'s'; document.body.appendChild(h); setTimeout(()=>h.remove(),1800); } }

/* ---------- Sprechblase über dem Auto ---------- */
let barkTimer=0;
function bark(w,t){ UI.bark.innerHTML='<span class="bav">'+(AV[w]||AV.narr)+'</span><b>'+NAMES[w]+'</b>'; UI.bark.appendChild(document.createTextNode(t)); UI.bark.className='bark show '+w; barkTimer=5; }
function hideBark(){ UI.bark.classList.remove('show'); barkTimer=0; }
function worldToCss(x,z){ const v=APP.viewport.worldToLocal(X(x),X(z)); const rc=APP.renderer.getCanvas().getBoundingClientRect(); const k=rc.width/APP.viewport.width; return [rc.left+v.x*k,rc.top+v.y*k]; }
/* ---------- Comic-Wörter, Hinweise, Blitz ---------- */
function pop(text,x,z,kind){ if(!APP) return; const [sx,sy]=worldToCss(x,z); const el=document.createElement('div'); el.className='pop '+(kind||''); el.textContent=text; el.style.left=sx+'px'; el.style.top=sy+'px'; el.style.setProperty('--r',(Math.random()*16-8)+'deg'); UI.pops.appendChild(el); setTimeout(()=>el.remove(),1200); }
let toastT=0; function toast(t){ UI.toast.textContent=t; UI.toast.classList.remove('show'); void UI.toast.offsetWidth; UI.toast.classList.add('show'); toastT=3.2; }
function flash(){ UI.flash.classList.remove('go'); void UI.flash.offsetWidth; UI.flash.classList.add('go'); }
function showChapter(n){ const el=UI.chapterO; el.innerHTML='<small>Kapitel '+n+'</small><b>'+CHAPTERS[n]+'</b><i>'+['','🏭','🌉','🛣️','🔥'][n]+'</i>'; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show'); Sfx.fanfare(); setTimeout(()=>el.classList.remove('show'),3800); }
function bumpJar(){ UI.lightN.textContent=G.light; UI.jar.classList.remove('wig'); void UI.jar.offsetWidth; UI.jar.classList.add('wig'); }
function updateCarName(){ const c=CARS[G.player.kind]; UI.carName.textContent=c.name+' · '+c.plate; }
function showHud(on){ UI.hud.hidden=!on; UI.touch.classList.toggle('on',on&&isTouch); if(!on) UI.tutBox.classList.remove('show'); else if(G.tut>=0&&G.tut<TUT.length) UI.tutBox.classList.add('show'); }

/* ---------- Anzeigen jedes Bild ---------- */
let MAPIMG=null; const MAPK=.42;
function bakeMap(){ const W=Math.ceil((WORLD.x1-WORLD.x0)*MAPK), H=Math.ceil((WORLD.z1-WORLD.z0)*MAPK); const c=document.createElement('canvas'); c.width=W; c.height=H; const g=c.getContext('2d');
  const P=(x,z)=>[(x-WORLD.x0)*MAPK,(z-WORLD.z0)*MAPK]; g.fillStyle='#b7e4a0'; g.fillRect(0,0,W,H);
  for(const zn of ZONES){ const [a,b]=P(zn.x0,zn.z0); g.fillStyle=zn.kind==='glow'?'#ffb703':zn.col; g.fillRect(a,b,(zn.x1-zn.x0)*MAPK,(zn.z1-zn.z0)*MAPK); }
  for(const w of WATER){ const [a,b]=P(w.x0,w.z0); g.fillStyle='#4cc9f0'; g.fillRect(a,b,(w.x1-w.x0)*MAPK,(w.z1-w.z0)*MAPK); }
  for(const r of ROADS){ const [a,b]=P(r.x0,r.z0); g.fillStyle=r.kind==='motorway'?'#7b6d8d':r.kind==='bridge'?'#c08552':'#ffffff'; g.fillRect(a,b,(r.x1-r.x0)*MAPK,(r.z1-r.z0)*MAPK); }
  for(const bd of BLDG){ const [a,b]=P(bd.x0,bd.z0); g.fillStyle=bd.roof; g.fillRect(a,b,(bd.x1-bd.x0)*MAPK,(bd.z1-bd.z0)*MAPK); }
  MAPIMG=c; }
function mapLabels(g){ const P=(x,z)=>[(x-WORLD.x0)*MAPK,(z-WORLD.z0)*MAPK]; g.font='bold 17px Fredoka, sans-serif'; g.textAlign='center'; g.lineWidth=4; g.strokeStyle='#fff8e7'; g.fillStyle='#2b1d3a';
  for(const [t,x,z] of [['Belval',-330,400],['Altstadt',40,-395],['Kirchberg',330,-395],['A-Route der Lichter',990,-30],['Eindhoven',1930,-395],['Grenze',990,40]]){ const [a,b]=P(x,z); g.strokeText(t,a,b); g.fillText(t,a,b); } }
function drawMarkers(g,P,s){ const pl=G.player;
  for(const sp of PHOTO_SPOTS){ if((G.photos||[]).includes(sp.id)) continue; const [a,b]=P(sp.at().x,sp.at().z); g.fillStyle='#9b5de5'; g.beginPath(); g.arc(a,b,4*s,0,7); g.fill(); }
  if(trialsOpen()) for(const T of TRIALS){ const [a,b]=P(T.from().x,T.from().z); g.fillStyle='#38b000'; g.fillRect(a-3*s,b-3*s,6*s,6*s); }
  if(G.route&&G.route.length){ g.strokeStyle='#ff9e00'; g.lineWidth=3*s; g.setLineDash([4*s,3*s]); g.beginPath(); G.route.forEach((p,i)=>{ const [a,b]=P(p.x,p.z); i?g.lineTo(a,b):g.moveTo(a,b); }); g.stroke(); g.setLineDash([]); }
  const tg=currentTarget(); if(tg){ const [a,b]=P(tg.x,tg.z); g.fillStyle='#ffd166'; g.strokeStyle='#2b1d3a'; g.lineWidth=2*s; g.beginPath(); for(let k=0;k<10;k++){ const an=k*Math.PI/5-Math.PI/2, r=(k%2?3:7)*s; g.lineTo(a+Math.cos(an)*r,b+Math.sin(an)*r); } g.closePath(); g.fill(); g.stroke(); }
  if(G.parked){ const [a,b]=P(G.parked.x,G.parked.z); g.fillStyle=G.parked.kind==='smaragd'?'#2d6a4f':'#f8f9fa'; g.strokeStyle='#2b1d3a'; g.lineWidth=1.5*s; g.beginPath(); g.arc(a,b,4*s,0,7); g.fill(); g.stroke(); }
  const [a,b]=P(pl.x,pl.z); g.save(); g.translate(a,b); g.rotate(pl.h); g.fillStyle='#ff006e'; g.strokeStyle='#fff'; g.lineWidth=2*s; g.beginPath(); g.moveTo(8*s,0); g.lineTo(-5*s,-5*s); g.lineTo(-2*s,0); g.lineTo(-5*s,5*s); g.closePath(); g.fill(); g.stroke(); g.restore(); }
// in 3D zeigt die Minikarte immer in Fahrtrichtung nach oben
function hudRot(){ return MODE3D?CAM3.yaw+Math.PI/2:0; }
function drawMini(){ const c=UI.mini, g=c.getContext('2d'), W=c.width, H=c.height, pl=G.player; if(!MAPIMG) return; const zoom=1.6;
  g.save(); g.clearRect(0,0,W,H); g.beginPath(); g.arc(W/2,H/2,W/2-3,0,7); g.clip(); g.fillStyle='#b7e4a0'; g.fillRect(0,0,W,H);
  const cx=(pl.x-WORLD.x0)*MAPK, cz=(pl.z-WORLD.z0)*MAPK; g.translate(W/2,H/2); g.rotate(-hudRot()); g.scale(zoom,zoom); g.translate(-cx,-cz); g.drawImage(MAPIMG,0,0);
  drawMarkers(g,(x,z)=>[(x-WORLD.x0)*MAPK,(z-WORLD.z0)*MAPK],1/zoom*1.3); g.restore(); }
function updateHud(dt){ if(toastT>0){ toastT-=dt; if(toastT<=0) UI.toast.classList.remove('show'); }
  if(barkTimer>0&&G.player){ barkTimer-=dt; const [sx,sy]=worldToCss(G.player.x,G.player.z-5); UI.bark.style.left=sx+'px'; UI.bark.style.top=sy+'px'; if(barkTimer<=0) hideBark(); }
  if(UI.hud.hidden||!G.player) return; const pl=G.player;
  UI.lightN.textContent=G.light; UI.speedN.textContent=Math.round(Math.abs(pl.v)*3.6); UI.boostBar.style.transform='scaleX('+(G.boostT>0?G.boostT/2.6:Math.min(1,G.light/5))+')'; UI.boostWrap.classList.toggle('ready',G.light>=5&&G.boostT<=0);
  const hh=Math.floor(G.hour), mm=Math.floor((G.hour-hh)*60); UI.clock.textContent=(NIGHT>.5?'🌙 ':NIGHT>0?'🌇 ':'☀️ ')+String(hh).padStart(2,'0')+':'+String(mm).padStart(2,'0');
  const tg=currentTarget(); if(tg){ const a=Math.atan2(tg.z-pl.z,tg.x-pl.x); UI.objArrow.style.transform='rotate('+(a-hudRot())+'rad)'; UI.objArrow.hidden=false; if(!G.trial&&!G.event) UI.objDist.textContent=Math.round(Math.hypot(tg.x-pl.x,tg.z-pl.z))+' m'; }
  else { UI.objArrow.hidden=true; UI.objDist.textContent=''; }
  drawMini(); }

/* ---------- Große Karte, Pause, Ende ---------- */
function openMap(){ if(G.state!=='drive') return; G.state='map'; UI.mapO.hidden=false; const c=UI.mapC, g=c.getContext('2d'); c.width=MAPIMG.width; c.height=MAPIMG.height; g.drawImage(MAPIMG,0,0); mapLabels(g); drawMarkers(g,(x,z)=>[(x-WORLD.x0)*MAPK,(z-WORLD.z0)*MAPK],1.4); Sfx.chime(); }
function closeMap(){ if(G.state!=='map') return; UI.mapO.hidden=true; G.state='drive'; }
function openPause(){ if(G.state!=='drive') return; G.state='pause'; UI.pauseO.hidden=false; updatePaintBtn(); renderAlbum(UI.pauseAlbum); UI.btnMute.textContent=muted?'🔇 Ton ist aus':'🔊 Ton ist an'; }
function closePause(){ UI.pauseO.hidden=true; G.state='drive'; }
function showEnd(good){ UI.endO.hidden=false; UI.btnRethink.hidden=good; UI.btnFree.hidden=!good; const stars=G.light>=250?3:G.light>=140?2:1;
  if(good){ UI.endEyebrow.textContent='Epilog'; UI.endTitle.textContent='Beide Städte leuchten.';
    UI.endText.textContent='Es ist nicht der Wagen, der dich ans Ziel bringt. Es ist der Mensch, der neben dir sitzt. Die Welt bleibt offen: Fahrt weiter, sammelt Funken, macht Fotos und fahrt Zeitfahrten.';
    UI.endStats.innerHTML='<div><b>'+G.light+'</b><small>Funken entzündet</small></div><div><b>'+G.total+'</b><small>gesammelt</small></div><div><b>'+G.boosts+'</b><small>Lichtstöße</small></div><div><span class="stars">'+'★'.repeat(stars)+'<span class="dim">'+'★'.repeat(3-stars)+'</span></span><small>Leuchtkraft</small></div>'; }
  else { UI.endEyebrow.textContent='Ein anderes Ende'; UI.endTitle.textContent='Manche Dinge kann man nicht kaufen.'; UI.endText.textContent='Der Lichtturm bleibt dunkel, und der schnellste Wagen der Welt bringt euch nirgendwohin, wo ihr hinwollt. Vielleicht verdient diese Geschichte ein anderes Ende.'; UI.endStats.innerHTML=''; } }
function freeRoam(){ UI.endO.hidden=true; G.mission=MISSIONS.length-1; G.hour=9; nextMission(); }

/* ---------- Touch-Tasten: drücken melonJS-Tasten per input.triggerKeyEvent ---------- */
function bindTouch(){ const K=me.input.KEY; const map={tLeft:K.LEFT,tRight:K.RIGHT,tGas:K.UP,tBrake:K.DOWN,tBoost:K.SPACE,tSwap:K.C,tMap:K.K,tPause:K.P};
  const active=new Map(); // Finger-ID -> Taste; der Daumen darf zwischen Tasten rutschen
  const keyAt=(x,y)=>{ const el=document.elementFromPoint(x,y); const b=el&&el.closest&&el.closest('[data-k]'); return b?b.id:null; };
  const set=(id,on)=>{ if(!id||!map[id]) return; me.input.triggerKeyEvent(map[id],on); const b=$(id); b&&b.classList.toggle('down',on); };
  const upd=e=>{ for(const t of e.changedTouches){ const id=e.type==='touchend'||e.type==='touchcancel'?null:keyAt(t.clientX,t.clientY); const old=active.get(t.identifier);
    if(old!==id){ set(old,false); set(id,true); if(id) active.set(t.identifier,id); else active.delete(t.identifier); } } if(e.cancelable) e.preventDefault(); };
  for(const ev of ['touchstart','touchmove','touchend','touchcancel']) UI.touch.addEventListener(ev,upd,{passive:false});
  for(const id in map){ const b=$(id); b.addEventListener('mousedown',()=>set(id,true)); b.addEventListener('mouseup',()=>set(id,false)); b.addEventListener('mouseleave',()=>set(id,false)); } }
