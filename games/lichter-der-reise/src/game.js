/* ===== Open-world game: time of day, player, missions, events, camera, HUD ===== */
const $=id=>document.getElementById(id);
// ---------- time of day (natural light keyframes, linear HDR) ----------
const ENV_K={
 night:{sunCol:[.16,.2,.32],shadow:.55,skyTop:[.006,.009,.03],skyHor:[.045,.042,.09],skyGround:[.01,.01,.015],ambTop:[.028,.032,.06],ambBot:[.012,.01,.016],fog:.0016,stars:1,clouds:.35,sunSize:.0008,windows:1.0,wet:.45,exposure:1.35,sat:1.08,tint:[.97,.98,1.04],lamps:1,gS:[0.93,0.97,1.08],gH:[1.07,1.0,0.89],gC:0.12},
 blue:{sunCol:[.5,.3,.35],shadow:.3,skyTop:[.02,.04,.12],skyHor:[.3,.18,.25],skyGround:[.03,.03,.05],ambTop:[.06,.07,.13],ambBot:[.03,.025,.035],fog:.0017,stars:.6,clouds:.4,sunSize:0,windows:1.0,wet:.3,exposure:1.35,sat:1.1,tint:[1,.98,1.02],lamps:1,gS:[0.94,0.96,1.09],gH:[1.05,0.98,0.95],gC:0.1},
 dawn:{sunCol:[2.6,1.3,.7],shadow:.8,skyTop:[.08,.14,.32],skyHor:[.95,.55,.42],skyGround:[.06,.05,.05],ambTop:[.15,.17,.26],ambBot:[.08,.06,.06],fog:.0018,stars:.15,clouds:.5,sunSize:.004,windows:.6,wet:.3,exposure:1.0,sat:1.06,tint:[1.02,.99,.97],lamps:.7,gS:[0.97,0.95,1.05],gH:[1.07,1.0,0.91],gC:0.07},
 morning:{sunCol:[4.8,4.1,3.3],shadow:.85,skyTop:[.035,.16,.62],skyHor:[.5,.66,.9],skyGround:[.1,.1,.1],ambTop:[.42,.52,.76],ambBot:[.28,.24,.19],fog:.0009,stars:0,clouds:.3,sunSize:.003,windows:.05,wet:.05,exposure:.95,sat:1.04,tint:[1,1,1],lamps:0,gS:[0.98,1.0,1.03],gH:[1.03,1.01,0.97],gC:0.08},
 noon:{sunCol:[5.4,5.0,4.4],shadow:.8,skyTop:[.03,.15,.66],skyHor:[.46,.66,.94],skyGround:[.1,.1,.1],ambTop:[.45,.56,.8],ambBot:[.3,.26,.2],fog:.0008,stars:0,clouds:.3,sunSize:.003,windows:.03,wet:.03,exposure:1.0,sat:1.04,tint:[1,1,1],lamps:0,gS:[0.99,1.0,1.02],gH:[1.01,1.0,0.99],gC:0.1},
 afternoon:{sunCol:[4.8,3.7,2.6],shadow:.85,skyTop:[.06,.18,.52],skyHor:[.7,.64,.62],skyGround:[.1,.09,.09],ambTop:[.46,.52,.74],ambBot:[.3,.23,.16],fog:.001,stars:0,clouds:.36,sunSize:.0035,windows:.1,wet:.05,exposure:.95,sat:1.05,tint:[1.02,1,.97],lamps:0,gS:[0.97,0.99,1.04],gH:[1.05,1.01,0.94],gC:0.1},
 dusk:{sunCol:[3.4,1.65,.8],shadow:.9,skyTop:[.07,.13,.32],skyHor:[1.0,.5,.28],skyGround:[.06,.05,.05],ambTop:[.2,.22,.32],ambBot:[.09,.065,.05],fog:.0018,stars:.15,clouds:.55,sunSize:.004,windows:.75,wet:.1,exposure:.95,sat:1.05,tint:[1.02,.99,.96],lamps:.8,gS:[0.94,0.96,1.07],gH:[1.08,0.99,0.87],gC:0.12}
};
const KEYS=[[0,'night'],[5.0,'night'],[6.1,'dawn'],[8,'morning'],[12.5,'noon'],[16.5,'afternoon'],[18.7,'dusk'],[19.9,'blue'],[21,'night'],[24,'night']];
const envCur=JSON.parse(JSON.stringify(ENV_K.dusk)); envCur.sunDir=[-1,.1,.3]; envCur.rain=0;
function envAt(hour,out){ hour=((hour%24)+24)%24; let a=KEYS[0],b=KEYS[1]; for(let i=0;i<KEYS.length-1;i++) if(hour>=KEYS[i][0]&&hour<=KEYS[i+1][0]){ a=KEYS[i]; b=KEYS[i+1]; break; }
  const t=smooth((hour-a[0])/Math.max(1e-3,b[0]-a[0])); const A=ENV_K[a[1]], B=ENV_K[b[1]];
  for(const k in A){ if(Array.isArray(A[k])) out[k]=A[k].map((v,j)=>lerp(v,B[k][j],t)); else out[k]=lerp(A[k],B[k],t); }
  const th=(hour-6)/12*Math.PI; let sd=[Math.cos(th),Math.sin(th)*.82,.35];
  if(sd[1]<.03){ const m=(hour+6)/12*Math.PI; sd=[Math.cos(m)*.6,Math.max(.25,Math.abs(Math.sin(m))*.6),.45]; }
  const l=Math.hypot(...sd); out.sunDir=sd.map(v=>v/l); return out; }

// ---------- models ----------
let VAN_P, SUP_P, PEOPLE_SUP, PEOPLE_VAN=null, VAL_SUP, LEO_STAND, MIRA_STAND;
function standing(who){ const p=[]; const dark=[.03,.03,.04];
  if(who==='leo'){ for(const s of [-1,1]){ p.push(['rbox',s*.11,.06,.03,.13,.12,.3,MAT.STD+.6,[.85,.85,.82],0]); p.push(['rbox',s*.11,.1,.05,.135,.05,.31,MAT.STD+.6,[.05,.05,.05],0]);
      p.push(['rbox',s*.11,.5,0,.16,.75,.17,MAT.STD+.95,[.5,.5,.52],0]); p.push(['rbox',s*.24,1.2,-.02,.13,.55,.15,MAT.STD+.8,[.08,.09,.12],0]); }
    p.push(['rbox',0,.95,0,.36,.25,.22,MAT.STD+.95,[.48,.48,.5],0]); p.push(['rbox',0,1.27,0,.46,.62,.27,MAT.STD+.8,[.08,.09,.12],0]);
    p.push(['cylY',0,1.6,0,.3,.14,.27,MAT.STD+.98,[.42,.36,.28],0]); p.push(['head',0,1.8,0,.2,.25,.22,MAT.SKIN,COL.skin,0]);
    p.push(['head',0,1.71,-.04,.19,.13,.17,MAT.STD+.95,dark,0]); p.push(['head',0,1.93,.01,.22,.17,.23,MAT.STD+.95,[.06,.06,.07],0]);
  } else { for(const s of [-1,1]){ p.push(['rbox',s*.1,.05,.03,.11,.1,.26,MAT.STD+.6,[.9,.9,.88],0]); p.push(['rbox',s*.1,.48,0,.14,.74,.15,MAT.STD+.85,[.12,.16,.26],0]); p.push(['rbox',s*.23,1.15,-.02,.12,.5,.14,MAT.STD+.98,[.28,.18,.11],0]); }
    p.push(['rbox',0,1.2,0,.42,.62,.25,MAT.STD+.98,[.28,.18,.11],0]); p.push(['head',0,1.7,0,.19,.24,.21,MAT.SKIN,COL.skin2,0]);
    p.push(['head',0,1.78,.03,.215,.18,.23,MAT.STD+.9,[.22,.12,.06],0]); p.push(['head',0,1.92,.08,.13,.12,.13,MAT.STD+.9,[.22,.12,.06],0]); p.push(['box',0,1.71,-.1,.19,.07,.02,MAT.STD+.3,[.85,.5,.6],0]); }
  return compileParts(p,MESHIDX); }
function valPerson(x,y,z){ return [['rbox',x,y-.25,z,.5,.45,.32,MAT.STD+.8,[.85,.84,.8],0],['head',x,y+.08,z,.2,.25,.22,MAT.SKIN,[.72,.5,.38],0],['head',x,y+.17,z+.02,.22,.14,.24,MAT.STD+.6,[.75,.75,.74],0],['box',x,y+.1,z-.1,.19,.06,.02,MAT.STD+.2,[.02,.02,.02],0]]; }
function initModels(){ VAN_P=compileParts(vanPartsB(),MESHIDX); SUP_P=compileParts(supPartsB(),MESHIDX);
  const seatL=blenderParts('leo_seat'), seatM=blenderParts('mira_seat');
  if(seatL&&seatM){ const pp=(x,y,z)=>[...blenderParts('leo_seat',-.33,y,z,Math.PI),...blenderParts('mira_seat',.33,y,z,Math.PI)];
    PEOPLE_SUP=compileParts(pp(0,-.37,.3),MESHIDX); PEOPLE_VAN=compileParts(pp(0,.2,-.4),MESHIDX); VAL_SUP=compileParts(valPerson(-.32,.76,.3),MESHIDX);
    const sl=blenderParts('leo_stand',0,0,0,Math.PI), sm=blenderParts('mira_stand',0,0,0,Math.PI); LEO_STAND=compileParts(sl,MESHIDX); MIRA_STAND=compileParts(sm,MESHIDX); return; }
  PEOPLE_SUP=compileParts([...personParts('leo',-.32,.76,.3),...personParts('mira',.32,.76,.3)],MESHIDX); VAL_SUP=compileParts(valPerson(-.32,.76,.3),MESHIDX);
  LEO_STAND=standing('leo'); MIRA_STAND=standing('mira'); }
function drawParts(parts,X,Y,Z,yaw,o={}){ const c=Math.cos(yaw), s=Math.sin(yaw), pitch=o.pitch||0, roll=o.roll||0, spin=o.spin||0, steer=o.steer||0;
  for(const q of parts){ let [m,x,y,z,sx,sy,sz,mat,r,g,b,p,rx,ry,rz,slot,tag]=q;
    if(tag==='spin'){ rx+=spin; if(z<0) ry+=steer; }
    else { y+=-z*pitch+x*roll; rz+=-roll; rx-=pitch; if(tag==='tail') p*=o.brake?2.6:1; if(tag==='head') p*=o.headOn===false?0.05:1; }
    P(m,X+x*c+z*s,Y+y,Z-x*s+z*c,yaw+ry,sx,sy,sz,mat,r,g,b,p,rx,rz,slot); } }
function carParts(c,lod){ return CCAR[c.car]?cityParts(c.car,c.col|0,!!lod):c.car==='fidele'?vanPaintParts():SUP_P; }
function drawCar(c,people,lightsOn){ drawParts(carParts(c),c.x,0,c.z,c.h,{pitch:c.pitch,roll:c.roll,spin:-c.spin,steer:c.steer,brake:c.brake,headOn:lightsOn});
  if(people&&!CCAR[c.car]){ const pp=c.car==='smaragd'?people:(people===PEOPLE_SUP?PEOPLE_VAN:null); if(pp) drawParts(pp,c.x,0,c.z,c.h,{pitch:c.pitch,roll:c.roll}); }
  const fx=-Math.sin(c.h), fz=-Math.cos(c.h); const L=VEH[c.car].half[1]; const k=envCur.lamps;
  if(lightsOn) Lt(c.x+fx*(L+5),.9,c.z+fz*(L+5),26*k+2,22*k+2,16*k+1.5,22);
  Lt(c.x-fx*L,.6,c.z-fz*L,c.brake?6:1.2,.05,.02,5); }

// ---------- state ----------
const G={ state:'title', time:0, hour:18.6, timeScale:1/90, light:0, total:0, boosts:0, hits:0, boostT:0, flash:0, shake:0, mission:-1, event:null, eventT:0, eventGot:0, dyn:[], parts:[],
  camMode:'orbit', endT:0, player:null, parked:null, camYaw:0, choiceGood:null, regionMood:-1, barkT:30, standAt:null, finalePos:null };
function burst(x,y,z,n,col,speed,life,size,grav=-6,em=6){ for(let i=0;i<n;i++){ if(G.parts.length>700) G.parts.shift(); const a=Math.random()*Math.PI*2, b=rr(-.2,1);
  G.parts.push({x,y,z,vx:Math.cos(a)*speed*rr(.3,1),vy:b*speed*rr(.4,1.1),vz:Math.sin(a)*speed*rr(.3,1),life:life*rr(.6,1),max:life,s:size*rr(.6,1.2),col,em,g:grav}); } }

// ---------- dialog ----------
const UI={};
function bindUI(){ for(const id of ['hud','lightN','boostHint','bark','barkText','barkAv','dialog','dlgAv','dlgName','dlgText','choices','dlgHint','touch','fade','photo','photoImg','photoCap','speedN','clock','objTitle','objText','objDist','objArrow','obj','mini','mapO','mapC','toast','carName']) UI[id]=$(id); }
const AV={ leo:'<img src="assets/leo.jpg" alt="">', mira:'<img src="assets/mira.jpg" alt="">',
 val:`<svg viewBox="0 0 64 64"><rect width="64" height="64" fill="#0f2a22"/><path d="M12 64c2-12 10-17 20-17s18 5 20 17z" fill="#e9e4da"/><path d="M28 47l4 8 4-8z" fill="#0d5c44"/><ellipse cx="32" cy="30" rx="12.5" ry="15" fill="#c99574"/><path d="M19 27c0-12 6-17 13-17s14 5 13 17c-3-6-7-8-13-8s-10 2-13 8z" fill="#c8c4bd"/><rect x="21" y="27" width="9" height="5" rx="2" fill="#101418"/><rect x="34" y="27" width="9" height="5" rx="2" fill="#101418"/><path d="M30 29h4" stroke="#101418" stroke-width="1.5"/><path d="M27 41q5 2 10-1" stroke="#7a4a3a" stroke-width="1.6" fill="none"/></svg>`,
 narr:`<svg viewBox="0 0 64 64"><rect width="64" height="64" fill="#1a1420"/><circle cx="32" cy="32" r="10" fill="#ffd27a"/><circle cx="32" cy="32" r="18" fill="none" stroke="#ff8a3d" stroke-width="1.5" opacity=".6"/><circle cx="32" cy="32" r="25" fill="none" stroke="#ff8a3d" stroke-width="1" opacity=".3"/></svg>` };
let dlg={queue:[],cur:null,shown:0,done:null,typing:false};
function say(lines,done){ dlg.queue=lines.slice(); dlg.done=done; UI.dialog.hidden=false; nextLine(); }
function nextLine(){ let l=dlg.queue.shift(); while(l&&l.if&&!l.if()) l=dlg.queue.shift(); /* conditional lines depend on earlier choices */
  if(l&&(typeof l.t==='function'||(l.sv&&SV_OK[l.sv]))){ l=Object.assign({},l); if(typeof l.t==='function') l.t=l.t(); if(l.sv&&SV_OK[l.sv]){ l.img=SV_OK[l.sv]; const cr=window.SV_CREDITS&&SV_CREDITS[l.sv]; if(cr) l.cap=(l.cap?l.cap+' · ':'')+'Foto: '+cr.by+' / Mapillary, CC BY-SA'; } }
  if(!l){ UI.dialog.hidden=true; UI.photo.classList.remove('show'); const d=dlg.done; dlg.done=null; dlg.cur=null; d&&d(); return; }
  dlg.cur=l; dlg.shown=0; dlg.typing=true; UI.dlgAv.innerHTML=AV[l.w]||AV.narr; UI.dlgName.textContent=NAMES[l.w]||''; UI.dlgText.className=l.w==='narr'?'narr':''; UI.dlgText.textContent='';
  UI.choices.hidden=true; UI.choices.innerHTML=''; UI.dlgHint.hidden=false;
  if(l.img){ if(UI.photoImg.getAttribute('src')!==l.img){ UI.photoImg.src=l.img; UI.photo.classList.remove('show'); void UI.photo.offsetWidth; } UI.photoCap.textContent=l.cap||''; UI.photo.classList.add('show'); }
  else UI.photo.classList.remove('show'); }
function advance(){ if(!dlg.cur) return; if(dlg.cur.choices&&!dlg.typing) return; if(dlg.typing){ dlg.shown=dlg.cur.t.length; return; } nextLine(); }
function tickDialog(dt){ if(!dlg.cur||!dlg.typing) return; dlg.shown=Math.min(dlg.cur.t.length,dlg.shown+dt*SET.game.textSpeed); UI.dlgText.textContent=dlg.cur.t.slice(0,Math.floor(dlg.shown));
  if(dlg.shown>=dlg.cur.t.length){ dlg.typing=false; UI.dlgText.textContent=dlg.cur.t;
    if(dlg.cur.choices){ UI.dlgHint.hidden=true; UI.choices.hidden=false; UI.choices.innerHTML='';
      dlg.cur.choices.forEach((c,i)=>{ const b=document.createElement('button'); b.className=i===0?'btn':'btn ghost'; b.textContent=c.label; b.id='choice'+i;
        b.onclick=e=>{ e&&e.stopPropagation&&e.stopPropagation();
          if(c.fn){ UI.dialog.hidden=true; UI.photo.classList.remove('show'); dlg.cur=null; dlg.queue=[]; c.fn(); return; }
          /* a choice inside a conversation: remember it, play the answer, then the conversation goes on */
          const fl=G.flags||(G.flags={}); for(const k in (c.set||{})) fl[k]=(fl[k]||0)+c.set[k];
          dlg.queue=(c.reply||[]).concat(dlg.queue); dlg.cur=null; nextLine(); }; UI.choices.appendChild(b); });
      setTimeout(()=>{ const f=$('choice0'); f&&f.focus&&f.focus(); },30); } } }
let barkTimer=0;
function bark(w,t){ UI.barkAv.innerHTML=AV[w]||AV.narr; UI.barkText.innerHTML=''; const b=document.createElement('b'); b.textContent=NAMES[w]; UI.barkText.appendChild(b); UI.barkText.appendChild(document.createTextNode(t)); UI.bark.classList.add('show'); barkTimer=4.5; }
let toastT=0; function toast(t){ UI.toast.textContent=t; UI.toast.classList.add('show'); toastT=2.6; }

// ---------- flow ----------
function fadeTo(v,ms=600){ UI.fade.style.transitionDuration=ms+'ms'; UI.fade.style.opacity=v; return new Promise(r=>setTimeout(r,ms)); }
function placeAtStart(){ const b=LM.belval; G.player=newCar('fidele',b.x-8,b.z,Math.PI/2); G.parked=newCar('smaragd',b.x+4,b.z-.5,Math.PI/2); G.camYaw=G.player.h; }
function startGame(){ G.playT=0; G.light=0; G.total=0; G.boosts=0; G.hits=0; for(const s of sparksAll) s.alive=true; LM.lit=false; G.dyn=[]; TRAFFIC.length=0;
  placeAtStart(); G.hour=18.6; G.mission=-1; G.event=null; G.flags={}; G.lastCh=0; G.photos=[]; G.quietDone=[]; G.quietHint={}; G.quiet=null; G.litSeen=undefined; G.paint=0; G.hints={}; G.spotHint={}; G.state='talk'; G.camMode='orbit'; UI.hud.hidden=true;
  say(STORY.prologue,()=>{ nextMission(); tutStart(); }); }
function nextMission(){ G.mission++; setTimeout(autosave,500); G.state='drive'; G.camMode='chase'; UI.hud.hidden=false; UI.touch.classList.toggle('on',isTouch);
  const M=MISSIONS[G.mission];
  if(M){ UI.objTitle.textContent=M.title; UI.objText.textContent=M.text; toast('Neues Ziel: '+M.title);
    G.collectBase=G.total; G.collectTgt=null; G.roadDone=0; G.roadD0=0; G.lostT=0; G.lostBest=1e9;
    { const e=objEye; if(e) e.textContent=M.ch?'Kapitel '+M.ch+' · '+CHAPTERS[M.ch]:'Ziel'; }
    if(M.ch&&M.ch!==G.lastCh){ G.lastCh=M.ch; showChapter(M.ch); } }
  else { UI.objTitle.textContent='Freie Fahrt'; UI.objText.textContent='Erkundet beide Städte, sammelt Funken und fahrt Zeitfahrten.'; const e=$('objEye'); if(e) e.textContent='Freie Fahrt'; }
  if(G.mission===0&&!G.tipDone){ G.tipDone=true; setTimeout(()=>{ if(G.state==='drive') toast(isTouch?'Tipp: Bremsen und Lenken zugleich = Driften':'Tipp: Umschalt-Taste = Handbremse zum Driften'); },9000); setTimeout(()=>{ if(G.state==='drive') toast(isTouch?'Tipp: Neben einem geparkten Auto anhalten und ⇄ antippen':'Tipp: Neben einem geparkten Auto anhalten, dann C'); },22000); } }
/* big chapter title that fades in and out over the picture */
function showChapter(n){ let el=$('chapterO'); if(!el){ el=document.createElement('div'); el.id='chapterO'; document.body.appendChild(el); }
  el.innerHTML='<small>Kapitel '+n+'</small><b>'+CHAPTERS[n]+'</b>'; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show'); setTimeout(()=>el.classList.remove('show'),3600); }
/* pick a remark that fits the moment, not one of the last few */
function pickBark(){ const recent=G.barkRecent||(G.barkRecent=[]); const ok=BARKS.filter(b=>!recent.includes(b)&&(!b.if||b.if())); const fit=ok.filter(b=>b.if); const pool=fit.length&&Math.random()<.75?fit:ok; if(!pool.length) return null;
  const b=pick(pool); recent.push(b); if(recent.length>8) recent.shift(); return b; }
/* nearest spark still lying around, for collect missions (the arrow points there) */
function nearestSpark(pl){ let b=null, bd=1e9; for(const s of sparksAll){ if(!s.alive) continue; const d=(s.x-pl.x)*(s.x-pl.x)+(s.z-pl.z)*(s.z-pl.z); if(d<bd){ bd=d; b=s; } } return b; }
function reachMission(){ const M=MISSIONS[G.mission]; G.state='talk'; G.camMode='orbit'; Audio_.chime();
  { const pl=G.player; burst(pl.x,1.2,pl.z,40,[1,.82,.45],6,1.4,.11,-1.5,11); G.flash=Math.max(G.flash,.25); } /* arriving is a small celebration: a ring of light, then the camera glides into the scene */
  if(M.time!==undefined) G.hour=M.time;
  if(M.event==='glow'){ say(STORY.glowStart,()=>startGlow()); return; }
  if(M.finale){ finale(); return; }
  say(STORY[M.lines],()=>nextMission()); }
function startGlow(){ G.state='drive'; G.camMode='chase'; G.event='glow'; G.eventT=70; G.eventGot=0; envCur.rain=1;
  const g=LM.glow; for(let k=0;k<45;k++) G.dyn.push({type:'spark',x:rr(g.x0+4,g.x1-4),y:1.1,z:rr(g.z0+4,g.z1-4),ph:Math.random()*6,alive:true});
  UI.objTitle.textContent='GLOW: Der Glutplatz'; }
function endGlow(){ G.event=null; G.dyn=[]; envCur.rain=0; G.state='talk'; G.camMode='standing'; G.standAt={x:LM.glow.x,z:LM.glow.z};
  say(STORY.glowEnd,()=>{ G.hour=5.6; nextMission(); }); }
function finale(){ G.camMode='finale'; G.state='talk'; UI.hud.hidden=true; UI.touch.classList.remove('on'); const L=LM.licht;
  G.finalePos={x:L.x,z:L.z+20}; const pl=G.player; pl.x=L.x+5; pl.z=L.z+22; pl.h=Math.PI/2; pl.v=0; G.parked=newCar(pl.car==='fidele'?'smaragd':'fidele',L.x-4,L.z+21,Math.PI/2+.1);
  say(STORY.finale); }
function ending(good){ G.choiceGood=good; G.state='ending';
  if(good){ G.camMode='ignite'; G.endT=0; LM.lit=true; Audio_.chime(); saveBest(G.light); say(STORY.goodEnd(G.light),()=>setTimeout(()=>showEnd(true),300)); }
  else { G.camMode='dark'; say(STORY.badEnd,()=>showEnd(false)); } }
function showEnd(good){ $('endO').hidden=false; $('btnRethink').hidden=good; $('albumWrap').hidden=!good; $('btnFree').hidden=!good;
  const stars=G.light>=250?3:G.light>=140?2:1;
  if(good){ $('endEyebrow').textContent='Epilog'; $('endTitle').textContent='Beide Städte leuchten.';
    $('endText').textContent='Es ist nicht der Wagen, der dich ans Ziel bringt. Es ist der Mensch, der neben dir sitzt. Die Welt bleibt offen: Fahrt weiter, sammelt die restlichen Funken und entdeckt Luxemburg und Eindhoven bei Tag.';
    $('endStats').innerHTML=`<div><b>${G.light}</b><small>Funken entzündet</small></div><div><b>${G.total}</b><small>gesammelt</small></div><div><b>${G.boosts}</b><small>Lichtstöße</small></div><div><span class="stars">${'★'.repeat(stars)}<span class="dim">${'★'.repeat(3-stars)}</span></span><small>Leuchtkraft</small></div>`;
  } else { $('endEyebrow').textContent='Ein anderes Ende'; $('endTitle').textContent='Manche Dinge kann man nicht kaufen.';
    $('endText').textContent='Der Lichtturm bleibt dunkel, und der schnellste Wagen der Welt bringt euch nirgendwohin, wo ihr hinwollt. Vielleicht verdient diese Geschichte ein anderes Ende.'; $('endStats').innerHTML=''; }
  lbShow(good);
  setTimeout(()=>{ const b=$(good?'btnFree':'btnRethink'); b&&b.focus&&b.focus(); },50); }
function freeRoam(){ $('endO').hidden=true; G.mission=MISSIONS.length-1; G.hour=9; G.camMode='chase'; nextMission(); }
function loadBest(){ try{ return +localStorage.getItem('ldr_best3')||0 }catch(e){ return 0 } }
function saveBest(v){ try{ if(v>loadBest()) localStorage.setItem('ldr_best3',String(v)) }catch(e){} }
/* Change cars. Standing next to a parked car you take that one and leave yours at the kerb; otherwise the two story cars swap as before. */
function nearestParked(pl,r){ let b=null, bd=r; for(const k of PARKCARS){ const d=Math.hypot(k.x-pl.x,k.z-pl.z); if(d<bd){ bd=d; b=k; } } return b; }
function swapCar(){ const pl=G.player; if(G.state!=='drive') return; if(Math.abs(pl.v)>3){ toast('Zum Wechseln erst anhalten'); return; }
  const t=nearestParked(pl,6.5);
  if(t){ PARKCARS.splice(PARKCARS.indexOf(t),1); removeCol(t.c); parkCar(pl.car,pl.col|0,pl.x,pl.z,pl.h);
    G.player=newCar(t.car,t.x,t.z,t.h,t.col); G.camYaw=G.player.h; toast('Ihr fahrt jetzt: '+(CAR_NAMES[t.car]||t.car)); Audio_.chime(); return; }
  const story=pl.car==='fidele'||pl.car==='smaragd';
  const other=G.parked&&Math.hypot(G.parked.x-pl.x,G.parked.z-pl.z)<40?G.parked:null;
  if(!story){ if(!other){ toast('Kein Auto in der Nähe. Stellt euch neben ein geparktes Auto.'); return; } parkCar(pl.car,pl.col|0,pl.x,pl.z,pl.h); G.player=newCar(other.car,other.x,other.z,other.h); G.parked=null; G.camYaw=G.player.h; toast('Ihr fahrt jetzt: '+CAR_NAMES[other.car]); Audio_.chime(); return; }
  const name=pl.car==='fidele'?'smaragd':'fidele';
  const left=newCar(pl.car,pl.x,pl.z,pl.h); const rx=Math.cos(pl.h), rz=-Math.sin(pl.h);
  G.player=newCar(name,other?other.x:pl.x+rx*3.4,other?other.z:pl.z+rz*3.4,other?other.h:pl.h); G.parked=left; G.camYaw=G.player.h;
  toast(name==='smaragd'?'Ihr fahrt jetzt den Smaragd':'Ihr fahrt jetzt Fidèle'); Audio_.chime(); }
function tryBoost(){ if(G.boostT>0||G.light<5||G.state!=='drive') return; G.light-=5; G.boosts++; G.boostT=2.5; Audio_.boost(); burst(G.player.x,1,G.player.z,30,[1,.85,.4],9,.8,.14,0,8); G.shake=Math.max(G.shake,.25); hudPop('light'); rumble(.35,220); }

// ---------- input ----------
const keys={}; let touchL=false,touchR=false,touchUp=false,touchDn=false,gpA=false;
const isTouch=(typeof matchMedia!=='undefined'&&matchMedia('(pointer:coarse)').matches)||(typeof window!=='undefined'&&'ontouchstart' in window);
function readInput(dt=1/60){ const K=SET.ctl.keys; let s=0,th=0,br=0; G.padSteer=false; if(keys['arrowleft']||keys[K.left]||touchL) s-=1; if(keys['arrowright']||keys[K.right]||touchR) s+=1;
  if(keys['arrowup']||keys[K.up]||touchUp) th=1; if(keys['arrowdown']||keys[K.down]||touchDn) br=1;
  const gps=navigator.getGamepads?navigator.getGamepads():[]; for(const gp of gps){ if(gp&&gp.connected){ G.padSteer=Math.abs(gp.axes[0])>SET.ctl.deadzone; if(G.padSteer) s=gp.axes[0]; const rt=gp.buttons[7]?gp.buttons[7].value:0, lt=gp.buttons[6]?gp.buttons[6].value:0; if(rt>.05) th=rt; if(lt>.05) br=lt;
    const a=gp.buttons[0]&&gp.buttons[0].pressed; if(a&&!gpA) tryBoost(); gpA=a; G.gpHB=!!(gp.buttons[1]&&gp.buttons[1].pressed)||!!(gp.buttons[5]&&gp.buttons[5].pressed); } }
  /* keys and touch buttons are on/off: instead of jumping to full lock, the steering builds up over about a third of a second
     and comes back to centre quickly, so small corrections are possible (gamepad sticks stay direct) */
  if(!G.padSteer){ const want=s, cur=G.steerSm||0, back=want===0||Math.sign(want)!==Math.sign(cur), rate=back?7:(isTouch?2.6:3.4);
    G.steerSm=cur+clamp(want-cur,-rate*dt,rate*dt); s=G.steerSm; }
  return [clamp(s*SET.ctl.steer,-1,1),th,br]; }

// ---------- update ----------
function update(dt){
  G.time+=dt; if(G.state==='drive'||G.state==='talk') G.playT=(G.playT||0)+dt; if(G.state==='drive'&&!G.event) G.hour+=dt*G.timeScale; if(G.hour>=24) G.hour-=24;
  const rain=envCur.rain||0; envAt(G.hour,envCur); envCur.rain=rain; if(!SET.gfx.shadows) envCur.shadow=0; if(G.event==='glow'){ envCur.wet=1; envCur.fog=Math.max(envCur.fog,.004); }
  if(LM.lit) envCur.windows*=1.3;
  if(barkTimer>0){ barkTimer-=dt; if(barkTimer<=0) UI.bark.classList.remove('show'); }
  if(toastT>0){ toastT-=dt; if(toastT<=0) UI.toast.classList.remove('show'); }
  tickDialog(dt);
  for(let i=G.parts.length-1;i>=0;i--){ const p=G.parts[i]; p.life-=dt; if(p.life<=0){ G.parts.splice(i,1); continue; } p.vy+=p.g*dt; p.x+=p.vx*dt; p.y+=p.vy*dt; p.z+=p.vz*dt; if(p.y<.05){ p.y=.05; p.vy*=-.3; p.vx*=.7; p.vz*=.7; } }
  G.flash=Math.max(0,G.flash-dt*2.5); G.shake=Math.max(0,G.shake-dt*2.2);
  const pl=G.player; if(!pl) return;
  if(G.state==='drive'){
    const [s,th,br]=readInput(dt); G.boostT=Math.max(0,G.boostT-dt);
    pl.hb=!!(keys['shift']||G.gpHB||(br>0&&Math.abs(s)>.5&&pl.v>13)); pl.wet=Math.max(envCur.rain||0,(envCur.wet||0)*.5);
    const px0=pl.x, pz0=pl.z; const hit=stepCar(pl,th,br,s,dt,G.boostT>0); updateTut(dt,pl,th,br,s); updatePhotos(dt,pl); updateQuiet(dt,pl,th,br); updateTrials(dt,pl); updateHints(pl); Audio_.slide=pl.slide||0;
    // exhaust flames follow the engine: a shift pop throws a short flame tongue whose size grows with the pop and the revs, the overrun crackle only flickers small and blue.
    // The pops are short (5-30 ms) and sit inside the engine sound, so the flame is short too: 50-100 ms of fire and light, never a long torch.
    // pw is the pop's sound level (1.05-1.35 on a full-throttle upshift, .7 on a downshift); dividing by 1.35 makes the strongest pop 1.
    // The flame keeps 90 % of the car's speed so it stays on the tailpipe as a short tongue; before, it kept only 15 % and flew off backwards as a ball at speed.
    if(Audio_.spitFlag||Audio_.crackFlag){ const pw=Audio_.spitFlag||0, ck=Audio_.crackFlag||0; Audio_.spitFlag=0; Audio_.crackFlag=0;
      if(pl.car==='smaragd'){ const rv=clamp((Audio_.rpm-2000)/5000,0,1), big=pw>0, k0=big?clamp(pw/1.35*(.55+.6*rv),.3,1.15):.3*Math.min(1,ck), c2=Math.cos(pl.h), s2=Math.sin(pl.h), n=big?Math.round(2+4*k0):2, lz=1.74;
        if(big){ G.spitT=.03+.04*k0; G.spitP=k0; } else if(!(G.spitT>0)){ G.spitT=.05; G.spitP=.25; }
        for(const sd of [-.2,.2]) for(let k=0;k<n;k++){ const hot=big&&k>=n*.35, sp=big?k0:.5, lf=big?.04+.05*k0:.06; G.parts.push({x:pl.x+sd*c2+lz*s2,y:.93,z:pl.z-sd*s2+lz*c2,vx:s2*rr(1,4)*sp+rr(-.5,.5)-pl.v*s2*.9,vy:rr(1.5,4)*sp,vz:c2*rr(1,4)*sp+rr(-.5,.5)-pl.v*c2*.9,life:lf,max:lf,s:rr(.06,.13)*(big?.6+.4*k0:.6),col:hot?[1,.5+.2*Math.random(),.12]:[.45,.65,1],em:big?10+5*k0:9,g:2}); } } }
    // wedged between obstacles? After four seconds of throttle or brake without moving, the car is set back on the street.
    if((th>0||br>0)&&Math.abs(pl.v)<.35){ G.stuckT=(G.stuckT||0)+dt; if(G.stuckT>4){ G.stuckT=0; backOnRoad(pl); toast('Festgefahren: zurück auf die Straße gesetzt'); } } else G.stuckT=0;
    feelTick(dt,pl);
    if(pl.slide>5&&Math.random()<dt*30){ const c2=Math.cos(pl.h), s2=Math.sin(pl.h), L2=VEH[pl.car].half[1]*.75; for(const sd of [-1,1]) G.parts.push({x:pl.x+s2*L2+c2*sd*.75,y:.12,z:pl.z+c2*L2-s2*sd*.75,vx:rr(-.4,.4),vy:rr(.3,.9),vz:rr(-.4,.4),life:.7,max:.7,s:.2,col:[.5,.5,.52],em:.06,g:-.4}); }
    { let dw=yawW(pl.x,pl.z,pl.h)-yawW(px0,pz0,pl.h); while(dw>Math.PI)dw-=2*Math.PI; while(dw<-Math.PI)dw+=2*Math.PI; pl.h-=dw; } // the road bends, the car does not: you have to steer through curves
    if(hit>3) bumpFeel(pl,hit);
    if(Math.random()<dt*2) spawnTraffic(pl.x,pl.z); updateTraffic(dt,pl); updateHumans(dt,pl);
    const cx=Math.floor(pl.x/CELL), cz=Math.floor(pl.z/CELL), mag=pl.car==='fidele'?2.6:1.8;
    for(let i=-1;i<=1;i++) for(let j=-1;j<=1;j++){ const c=cells.get((cx+i)+','+(cz+j)); if(!c||!c.sparks) continue; for(const sp of c.sparks){ if(!sp.alive) continue; const d=Math.hypot(sp.x-pl.x,sp.z-pl.z); if(d<mag+1){ sp.alive=false; collect(sp.x,sp.z); } else if(d<mag+6) pullSpark(sp,pl,d,dt); } }
    for(const o of G.dyn){ if(o.alive===false) continue;
      if(o.type==='spark'){ const d=Math.hypot(o.x-pl.x,o.z-pl.z); if(d<mag+1){ o.alive=false; collect(o.x,o.z); if(G.event==='glow') G.eventGot++; } else if(d<mag+6) pullSpark(o,pl,d,dt); }
      else if(o.type==='orb'){ if(!o.landed){ o.vy-=22*dt; o.y+=o.vy*dt; if(o.y<=o.r*.8){ o.y=o.r*.8; o.landed=true; o.life=6; burst(o.x,.5,o.z,45,[1,.45,.1],9,1,.15,-9,10); const d=Math.hypot(o.x-pl.x,o.z-pl.z); if(d<35){ Audio_.boom(clamp(1-d/35,.2,1)); G.shake=Math.max(G.shake,.4*(1-d/35)); } } }
        else { o.life-=dt; if(o.life<=0) o.alive=false; }
        if(o.y<2.8&&Math.hypot(o.x-pl.x,o.z-pl.z)<o.r+1.4&&!o.hitDone){ o.hitDone=true; if(G.boostT>0){ o.alive=false; burst(o.x,o.y,o.z,40,[1,.6,.2],10,.9,.15); } else { G.light=Math.max(0,G.light-3); G.hits++; G.flash=1; G.shake=1; pl.v*=.4; Audio_.hit(); toast('Glut! −3 Funken'); } } } }
    G.dyn=G.dyn.filter(o=>o.alive!==false);
    if(G.event==='glow'){ G.eventT-=dt; UI.objText.textContent='Sammelt Funken auf dem Platz: '+G.eventGot+' / 25 · noch '+Math.ceil(G.eventT)+' s';
      if(Math.random()<dt*1.2){ const fx=-Math.sin(pl.h), fz=-Math.cos(pl.h); const g=LM.glow; const lead=clamp(pl.v,4,20)*1.6; const tx=clamp(pl.x+fx*lead+rr(-6,6),g.x0-10,g.x1+10), tz=clamp(pl.z+fz*lead+rr(-6,6),g.z0-10,g.z1+10);
        G.dyn.push({type:'orb',x:tx,z:tz,y:28,vy:-6,r:rr(.9,1.4),alive:true,landed:false,ph:Math.random()*6}); }
      if(G.eventGot>=25||G.eventT<=0) endGlow(); }
    else { const M=MISSIONS[G.mission]; if(M){
      if(M.collect){ const got=G.total-(G.collectBase|0); setT(UI.objText,'Funken gesammelt: '+Math.min(got,M.collect)+' / '+M.collect+' · der Pfeil zeigt zum nächsten Funken'); if(got>=M.collect) reachMission(); }
      else { const t=M.target(); const d=t?Math.hypot(t.x-pl.x,t.z-pl.z):1e9;
        if(t&&d<M.r&&!G.trial) reachMission();
        else if(t){ if(!G.roadD0) G.roadD0=d; /* remarks on the way, at fixed shares of the distance */
          const R2=M.road||[]; while(G.roadDone<R2.length&&d<G.roadD0*R2[G.roadDone][0]){ const r=R2[G.roadDone++]; bark(r[1],r[2]); G.barkT=Math.max(G.barkT,20); }
          /* lost? no progress for 45 s: Mira helps */
          if(d<G.lostBest-15){ G.lostBest=d; G.lostT=0; } else { G.lostT+=dt; if(G.lostT>45){ G.lostT=0; G.lostBest=d; bark('mira',pick(['Ich glaube, wir haben uns verfahren. Folg dem goldenen Pfeil oben.','Drück mal K, dann sehen wir auf der Karte, wo wir hinmüssen.','Der goldene Lichtstrahl da hinten, das ist unser Ziel.'])); G.barkT=Math.max(G.barkT,20); } } } } } }
    G.routeT=(G.routeT||0)-dt; if(G.routeT<=0){ G.routeT=.7; const t=currentTarget(); G.route=t?findRoute(pl.x,pl.z,t.x,t.z):[]; }
    G.barkT-=dt; if(G.barkT<=0){ G.barkT=rr(30,50); const b=pickBark(); if(b) bark(b.w,typeof b.t==='function'?b.t():b.t); }
    const mood=pl.x>MOTORWAY.x1?2:pl.x>MOTORWAY.x0?3:pl.z>200?0:1; if(mood!==G.regionMood){ G.regionMood=mood; Audio_.setMood(mood); }
    Audio_.updateCar(pl.car,pl.v,th,br,true,dt); Audio_.ambience(G.hour,envCur.rain||0,(pl.x>MOTORWAY.x0&&pl.x<MOTORWAY.x1)?'motorway':'city');
    G.saveT=(G.saveT||0)+dt; if(G.saveT>60){ G.saveT=0; autosave(); }
  } else { Audio_.updateCar(pl.car,0,0,0,G.state==='talk'||G.state==='map',dt); G.endT+=dt; pl.v*=Math.max(0,1-dt*3); }
  if(G.camMode==='ignite'&&G.endT>3&&Math.random()<dt*1.6){ const L=LM.licht; burst(L.x+rr(-60,60),rr(35,60),L.z+rr(-60,60),80,pick([[1,.75,.3],[1,.4,.6],[.5,.7,1],[1,.9,.6]]),10,1.9,.3,-3,14); Audio_.boom(.2); }
  updateHUD();
}
/* ---------- game feel ----------
   Sparks in a row play a rising melody (a pentatonic ladder that never sounds wrong). After 2 s without a spark the chain starts again from the bottom.
   Every tenth spark in one chain gives a small gift: +3 sparks and a little fanfare. Nothing is ever taken away. */
function collect(x,z){ G.light++; G.total++;
  G.chain=(G.chainT>0?(G.chain|0):0)+1; G.chainT=2.0; const n=G.chain;
  Audio_.pickup(n-1); burst(x,1.1,z,8+Math.min(10,n),n>=10?[1,.95,.7]:[1,.85,.4],4+Math.min(3,n*.3),.5,.07,2,9+Math.min(6,n*.5));
  hudPop('light');
  if(n%10===0){ G.light+=3; G.total+=3; Audio_.chainGift&&Audio_.chainGift(n/10); burst(x,1.4,z,36,[1,.9,.55],7,.9,.1,1,12); toast('Funkenkette ×'+n+'  · +3 Funken'); } }
/* the HUD number grows for a moment when it changes, so the eye catches the gain */
function hudPop(id){ const el=$(id); if(!el) return; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
/* sparks close to the car glide towards it, so a near miss still counts and collecting feels generous */
function pullSpark(s,pl,d,dt){ const k=Math.min(1,dt*(3+6*(1-d/9))); s.x+=(pl.x-s.x)*k; s.z+=(pl.z-s.z)*k; }
/* a knock against a wall or a car: a short shake, a dull thud and a puff of dust. Gentle on purpose, nothing breaks. */
function bumpFeel(pl,hit){ G.shake=Math.max(G.shake,Math.min(.55,hit/16)); Audio_.noiseHit(.25,900,clamp(hit/20,.1,.5));
  const fx=-Math.sin(pl.h), fz=-Math.cos(pl.h), L=VEH[pl.car].half[1]; burst(pl.x+fx*L*.8,.4,pl.z+fz*L*.8,Math.min(14,4+hit|0),[.55,.52,.48],2.5,.6,.16,-2,.15);
  rumble(Math.min(1,hit/18),120); }
function rumble(s,ms){ try{ for(const gp of (navigator.getGamepads?navigator.getGamepads():[])){ const a=gp&&gp.vibrationActuator; if(a&&a.playEffect) a.playEffect('dual-rumble',{duration:ms,strongMagnitude:s,weakMagnitude:s*.6}); } }catch(e){} }
/* drifting builds up a little light: the longer and faster the slide, the warmer the sparks behind the wheels.
   Catch the car cleanly and it gets a small push forward with a bright "ting". */
function feelTick(dt,pl){ if(G.chainT>0) G.chainT-=dt;
  const sliding=(pl.slide||0)>5&&Math.abs(pl.v)>8;
  if(sliding){ G.driftT=(G.driftT||0)+dt; G.driftGap=0; const k=Math.min(1,G.driftT/1.6);
    if(G.driftT>.4&&Math.random()<dt*(10+30*k)){ const c2=Math.cos(pl.h), s2=Math.sin(pl.h), L2=VEH[pl.car].half[1]*.8, sd=Math.random()<.5?-1:1;
      G.parts.push({x:pl.x+s2*L2+c2*sd*.8,y:.15,z:pl.z+c2*L2-s2*sd*.8,vx:rr(-1,1)+s2*pl.v*.15,vy:rr(1,3),vz:rr(-1,1)+c2*pl.v*.15,life:.45,max:.45,s:.06,col:[1,.55+.35*k,.2+.3*k],em:6+8*k,g:-7}); } }
  else if(G.driftT>0){ G.driftGap=(G.driftGap||0)+dt; /* a short wobble does not end the drift */
    if(G.driftGap>.25){ const t=G.driftT; G.driftT=0; G.driftGap=0;
      if(t>.8&&Math.abs(pl.v)>8&&G.boostT<=0){ const k=Math.min(1,(t-.8)/1.8); pl.v+=Math.sign(pl.v)*(1.5+3.5*k); G.driftKick=.35+.4*k;
        Audio_.driftTing&&Audio_.driftTing(k); const c2=Math.cos(pl.h), s2=Math.sin(pl.h); burst(pl.x+s2*2,.6,pl.z+c2*2,10+(14*k|0),[1,.8,.4],5,.5,.08,-3,10);
        if(t>2.2){ G.driftCount=(G.driftCount|0)+1; if(G.driftCount===1||G.driftCount%5===0) toast(pick(['Schön gedriftet','Sauber abgefangen','Was für ein Bogen'])); } } } }
  G.driftKick=Math.max(0,(G.driftKick||0)-dt*1.2);
  /* boost envelope: quick swell, slow release, so speed is felt as a breath instead of a switch */
  const want=G.boostT>0?1:0; G.boostK=(G.boostK||0)+(want-(G.boostK||0))*Math.min(1,dt*(want>(G.boostK||0)?5:1.4)); }
function setT(el,v){ if(el&&el._v!==v){ el._v=v; el.textContent=v; } } /* write the DOM only when the text really changed */
function updateHUD(){ const pl=G.player; setT(UI.lightN,G.light); setT(UI.speedN,Math.round(Math.abs(pl.v)*(SET.ctl.unit==='mph'?2.237:3.6))); setT($('speedU'),SET.ctl.unit==='mph'?'mph':'km/h'); const hh=Math.floor(G.hour), mm=Math.floor((G.hour-hh)*60);
  setT(UI.clock,String(hh).padStart(2,'0')+':'+String(mm).padStart(2,'0')); setT(UI.carName,CAR_NAMES[pl.car]||pl.car);
  setT(UI.boostHint,G.boostT>0?'Lichtstoß aktiv':(G.light>=5?'Lichtstoß bereit':'Lichtstoß ab 5'));
  const t=currentTarget();
  if(t){ const dx=t.x-pl.x, dz=t.z-pl.z; setT(UI.objDist,Math.round(Math.hypot(dx,dz))+' m'); const ang=Math.atan2(dx,-dz)+pl.h; UI.objArrow.style.transform='rotate('+ang+'rad)'; UI.objArrow.hidden=false; }
  else { setT(UI.objDist,G.total+' / '+sparksAll.length+' Funken'); UI.objArrow.hidden=true; }
  if(((updateHUD.n=(updateHUD.n|0)+1)&1)||!isTouch) drawMinimap(); }
function currentTarget(){ if(G.event==='glow') return LM.glow; if(G.trial) return G.trial.def.to(); const M=MISSIONS[G.mission]; if(!M) return null;
  if(M.collect){ const pl=G.player; if(pl&&(!G.collectTgt||!G.collectTgt.alive||(G.collectT=(G.collectT|0)+1)%60===0)) G.collectTgt=nearestSpark(pl); return G.collectTgt; }
  return M.target(); }

// ---------- minimap ----------
let mapImg=null; const MAPS=.42, MAPB={x0:-540,z0:-540,x1:2360,z1:540};
function buildMapImage(){ try{ const w=Math.ceil((MAPB.x1-MAPB.x0)*MAPS), h=Math.ceil((MAPB.z1-MAPB.z0)*MAPS); const cv=(typeof OffscreenCanvas!=='undefined')?new OffscreenCanvas(w,h):Object.assign(document.createElement('canvas'),{width:w,height:h});
  const g=cv.getContext('2d'); if(!g) return; g.fillStyle='#1b2418'; g.fillRect(0,0,w,h);
  const col={plaza2:'#2c2a27',block:'#3a3530',park:'#24402a',industry:'#4a3326',valley:'#14301c',water:'#1d4a66',plaza:'#7a3a18',path:'#6a665e',road:'#9a968e'};
  for(const k of ['plaza2','block','park','industry','valley','water','plaza','path','road']) for(const r of mapItems) if(r.kind===k){ g.fillStyle=col[k]; mapPoly(g,r); }
  g.fillStyle='rgba(255,255,255,.75)'; g.font='bold 22px Arial'; g.fillText('LUXEMBURG',(-120-MAPB.x0)*MAPS,(-440-MAPB.z0)*MAPS+18); g.fillText('EINDHOVEN',(1820-MAPB.x0)*MAPS,(-360-MAPB.z0)*MAPS); mapImg=cv; }catch(e){ mapImg=null; } }
// maps show the bent world: outlines are warped point by point
function wpt(x,z){ WARP(x,z); return [WP.x,WP.z]; }
function mapPoly(g,r){ const W=(x,z)=>{ const q=wpt(x,z); return [(q[0]-MAPB.x0)*MAPS,(q[1]-MAPB.z0)*MAPS]; };
  if(r.line){ g.beginPath(); r.line.forEach((p,k)=>{ const q=W(p[0],p[1]); if(k) g.lineTo(q[0],q[1]); else g.moveTo(q[0],q[1]); }); g.strokeStyle=g.fillStyle; g.lineWidth=Math.max(1,r.w*MAPS); g.lineCap='round'; g.lineJoin='round'; g.stroke(); return; }
  if(r.pts){ g.beginPath(); r.pts.forEach((p,k)=>{ const q=W(p[0],p[1]); if(k) g.lineTo(q[0],q[1]); else g.moveTo(q[0],q[1]); }); g.closePath(); g.fill(); return; }
  const pts=[]; const nx=Math.max(1,Math.ceil((r.x1-r.x0)/20)), nz=Math.max(1,Math.ceil((r.z1-r.z0)/20));
  for(let i=0;i<nx;i++) pts.push([r.x0+(r.x1-r.x0)*i/nx,r.z0]); for(let j=0;j<nz;j++) pts.push([r.x1,r.z0+(r.z1-r.z0)*j/nz]);
  for(let i=nx;i>0;i--) pts.push([r.x0+(r.x1-r.x0)*i/nx,r.z1]); for(let j=nz;j>0;j--) pts.push([r.x0,r.z0+(r.z1-r.z0)*j/nz]);
  g.beginPath(); pts.forEach(([x,z],k)=>{ const q=wpt(x,z); const X=(q[0]-MAPB.x0)*MAPS, Z=(q[1]-MAPB.z0)*MAPS; if(k) g.lineTo(X,Z); else g.moveTo(X,Z); }); g.closePath(); g.fill(); g.strokeStyle=g.fillStyle; g.lineWidth=1; g.stroke(); }
function drawMinimap(){ const c=UI.mini; if(!c||!c.getContext||!mapImg) return; const g=c.getContext('2d'); if(!g) return; const W=c.width, H=c.height, pl=G.player, z=1.6;
  const [px,pz]=wpt(pl.x,pl.z), ph=yawW(pl.x,pl.z,pl.h), rel=(x,zz)=>{ const q=wpt(x,zz); return [(q[0]-px)*MAPS,(q[1]-pz)*MAPS]; };
  g.save(); g.clearRect(0,0,W,H); g.beginPath(); g.arc(W/2,H/2,W/2,0,7); g.clip(); g.fillStyle='#1b2418'; g.fillRect(0,0,W,H);
  g.translate(W/2,H/2); g.rotate(ph); g.scale(z,z); g.drawImage(mapImg,-(px-MAPB.x0)*MAPS,-(pz-MAPB.z0)*MAPS);
  const t=currentTarget(); if(t){ const tq=rel(t.x,t.z); if(G.route&&G.route.length){ g.strokeStyle='rgba(255,210,122,.9)'; g.lineWidth=3/z; g.beginPath(); g.moveTo(0,0); for(const n of G.route){ const q=rel(n.x,n.z); g.lineTo(q[0],q[1]); } g.lineTo(tq[0],tq[1]); g.stroke(); }
    g.fillStyle='#ffd27a'; g.beginPath(); g.arc(tq[0],tq[1],6/z,0,7); g.fill(); }
  drawPhotoSpots(g,rel,z); drawQuietSpots(g,rel,z); drawTrialSpots(g,rel,z); if(G.parked){ const q=rel(G.parked.x,G.parked.z); g.fillStyle=G.parked.car==='smaragd'?'#35c48a':'#ffffff'; g.fillRect(q[0]-2,q[1]-2,4,4); }
  g.restore(); g.fillStyle='#ffd27a'; g.beginPath(); g.moveTo(W/2,H/2-8); g.lineTo(W/2-5,H/2+6); g.lineTo(W/2+5,H/2+6); g.closePath(); g.fill(); }
function drawBigMap(){ const c=UI.mapC; if(!c||!mapImg) return; const g=c.getContext('2d'); const W=c.width=Math.min(1100,innerWidth-32), H=c.height=Math.round(W*(MAPB.z1-MAPB.z0)/(MAPB.x1-MAPB.x0));
  g.drawImage(mapImg,0,0,W,H); const s=W/(MAPB.x1-MAPB.x0), pl=G.player, XZ=(x,z)=>{ const q=wpt(x,z); return [(q[0]-MAPB.x0)*s,(q[1]-MAPB.z0)*s]; }; const pq=XZ(pl.x,pl.z);
  const t=currentTarget(); if(t){ const tq=XZ(t.x,t.z); if(G.route&&G.route.length){ g.strokeStyle='#ffd27a'; g.lineWidth=3; g.beginPath(); g.moveTo(pq[0],pq[1]); for(const n of G.route){ const q=XZ(n.x,n.z); g.lineTo(q[0],q[1]); } g.lineTo(tq[0],tq[1]); g.stroke(); } g.fillStyle='#ffd27a'; g.beginPath(); g.arc(tq[0],tq[1],7,0,7); g.fill(); }
  g.save(); g.translate(pq[0],pq[1]); g.rotate(-yawW(pl.x,pl.z,pl.h)); g.fillStyle='#ff6f91'; g.beginPath(); g.moveTo(0,-9); g.lineTo(-6,7); g.lineTo(6,7); g.closePath(); g.fill(); g.restore(); }

// ---------- frame ----------
const cam={pos:[0,3,8],tgt:[0,1,-10],fov:58}; const _camCols=[]; const contactCars=[];
function drawStatic(o,t,lampK,lights,lod){ let y=o.y; if(o.bob!==undefined) y+=Math.sin(t*.8+o.bob)*.4; let p=o.p;
  if(o.mat===MAT.EMI&&o.L&&o.bob===undefined) p*=Math.max(.06,lampK);
  if(o===LM.lichtTop) p=LM.lit?18:.25;
  if(o.blink) p=(t%1.5)<.15?8:.2;
  if(o.turbine){ const a=t*1.2+o.turbine.ph; for(let k=0;k<3;k++) P(MESHIDX.box,o.turbine.x,o.turbine.y,o.turbine.z,0,.9,22,.25,MAT.STD+.4,.92,.92,.94,.3,0,a+k*2.094); }
  Praw(lod&&o.m===MESHIDX.sph&&o.sx<14?MESHIDX.sphMd:o.m,o.x,y,o.z,o.ry,o.sx,o.sy,o.sz,o.mat,o.r,o.g,o.b,p,o.rx,o.rz,o.slot,o.bend|0,o.bend?o.cx:o.x,o.bend?o.cz:o.z);
  if(lights&&o.L){ const k=(o.mat===MAT.EMI&&o.bob===undefined)?lampK:1; if(k>.05) LtRaw(o.L.x,o.L.y+(y-o.y),o.L.z,o.L.r*k,o.L.g*k,o.L.b*k,o.L.rad); } }
/* instance blocks of one cell for a level of detail: 0 near, 1 near with simpler tree crowns, 2 far (large pieces only). Built on first use. */
function cellBlocks(c,mode){ const all=c.blk||(c.blk=[]), dl=detailLevel(), slot=mode+3*dl; if(all[slot]) return all[slot]; const near=mode<2, lod=mode>0, groups=new Map(), dyn=[];
  for(const o of c){ if(near?o.farOnly:o.small) continue; if(o.det&&(o.det>dl||!near||(mode>0&&o.det>1))) continue; /* flowers, grass and posts: only close by, and only as many as the detail level allows */
    if(o.L||o.bob!==undefined||o.blink||o.turbine||o===LM.lichtTop||(o.mat>=6&&o.mat<7)){ dyn.push(o); continue; }
    const m=lod&&o.m===MESHIDX.sph&&o.sx<14?MESHIDX.sphMd:o.m, dec=o.mat>=9&&o.mat<10, cast=!dec&&!o.det&&!(o.bend&&o.sy<=.3)&&m!==MESHIDX.quad&&m!==MESHIDX.sphLo;
    const key=m*4+(dec?2:cast?1:0); let g=groups.get(key); if(!g){ g=[]; groups.set(key,g); } g.push(o); }
  const blocks=[]; for(const [key,g] of groups){ const d=new Float32Array(g.length*16); g.forEach((o,i)=>{ const q=i*16; d[q]=o.x;d[q+1]=o.y;d[q+2]=o.z;d[q+3]=o.ry;d[q+4]=o.sx;d[q+5]=o.sy;d[q+6]=o.sz;d[q+7]=o.mat;d[q+8]=o.r;d[q+9]=o.g;d[q+10]=o.b;d[q+11]=o.p;d[q+12]=o.rx;d[q+13]=o.rz;d[q+14]=o.slot;d[q+15]=o.bend|0; });
    blocks.push({m:key>>2,kind:key&3,data:d,n:g.length}); }
  return all[slot]={blocks,dyn,d:0,c:null,sh:false}; }
function bulkAdd(k,asShadow){ const L=lists[k.m]; if(k.kind===2){ const c=L.ct||(L.ct=new Float32Array(1500*16)), n0=L.nct|0, n=Math.min(k.n,1500-n0); if(n>0){ c.set(n===k.n?k.data:k.data.subarray(0,n*16),n0*16); L.nct=n0+n; } return; }
  const n=Math.min(k.n,L.cap-L.nop); if(n<=0) return; L.op.set(n===k.n?k.data:k.data.subarray(0,n*16),L.nop*16); if(asShadow&&L.nsh===L.nop) L.nsh+=n; L.nop+=n; }
function buildFrame(){
  const t=G.time, E=envCur, pl=G.player; if(!pl) return;
  // camera first, so culling uses this frame's camera
  const V=VEH[pl.car], sh=G.shake*.35;
  let dy=pl.h-G.camYaw; while(dy>Math.PI) dy-=2*Math.PI; while(dy<-Math.PI) dy+=2*Math.PI; G.camYaw+=dy*Math.min(1,(1/60)*(pl.v<-1?1:4.5));
  if(G.camMode==='chase'){ const ch=V.cam[0]*SET.ctl.camHeight, cd=V.cam[1]*SET.ctl.camDist; const bk0=G.boostK||0, back=cd+Math.abs(pl.v)*.05+1.4*bk0; const sx=Math.sin(G.camYaw), sz=Math.cos(G.camYaw);
    // keep the camera out of buildings: march from the car towards the wanted position
    let tHit=1; for(let k=1;k<=14;k++){ const tt=k/14; const px=pl.x+sx*back*tt, pz=pl.z+sz*back*tt; colsNear(px,pz,_camCols);
      let inside=false; for(const b of _camCols){ if((Math.min(b.x1-b.x0,b.z1-b.z0)>3||b.tag==='bld')&&px>b.x0-.5&&px<b.x1+.5&&pz>b.z0-.5&&pz<b.z1+.5){ inside=true; break; } } if(inside){ tHit=Math.max(.22,tt-.1); break; } }
    G.camK=tHit<(G.camK||1)?tHit:lerp(G.camK||1,tHit,.04);
    const bk=back*G.camK; cam.pos=[pl.x+sx*bk+rr(-sh,sh),ch*lerp(1.25,1,G.camK)+Math.abs(pl.v)*.012+rr(-sh,sh),pl.z+sz*bk]; G.look=lerp(G.look||0,(pl.steer||0)*Math.min(1,Math.abs(pl.v)/15)*5,.05); const lc=Math.cos(G.camYaw); /* the view leans a little into the bend you are steering through */
    cam.tgt=[pl.x-sx*14+lc*G.look,1.2,pl.z-sz*14-sx*G.look]; cam.fov=lerp(cam.fov,56+SET.gfx.fov+12*bk0+6*(G.driftKick||0)+Math.abs(pl.v)*.16,.1);
    if(G.view){ // 1 = from the dashboard, 2 = from the front bumper: you sit in the car instead of watching it
      const CC2=CCAR[pl.car]; const E=window.__eye||(G.view===1?(CC2?[0,CC2.belt+.2,CC2.zf+.3]:pl.car==='fidele'?[0,1.62,-.9]:[0,1.05,-.6]):[0,CC2?.62:pl.car==='fidele'?.85:.55,-(V.half[1]+.25)]); const c=Math.cos(pl.h), s=Math.sin(pl.h);
      const hb=Math.sin(G.time*11)*.0035*Math.min(1,Math.abs(pl.v)/12)+rr(-sh,sh)*.5; const look=(pl.steer||0)*7;
      cam.pos=[pl.x+E[0]*c+E[2]*s,E[1]+hb,pl.z-E[0]*s+E[2]*c]; cam.tgt=[cam.pos[0]-s*30+c*look,E[1]-.9-(pl.pitch||0)*20,cam.pos[2]-c*30-s*look]; cam.fov=lerp(cam.fov,(G.view===1?70:74)+SET.gfx.fov+(G.boostT>0?9:0)+Math.abs(pl.v)*.12,.1); } }
  else if(G.camMode==='quiet'&&G.quiet) quietCam(cam,pl);
  else if(G.camMode==='photo'&&G.photo) photoCam(cam,pl);
  else if(G.camMode==='orbit'){ const a=G.time*.1; cam.pos=[pl.x+Math.sin(a)*10,2.6,pl.z+Math.cos(a)*10]; cam.tgt=[pl.x,1.1,pl.z]; cam.fov=50; }
  else if(G.camMode==='standing'){ const s=G.standAt, a=Math.sin(G.time*.15)*.35; cam.pos=[s.x+Math.sin(a)*6.5,1.4,s.z-Math.cos(a)*6.5]; cam.tgt=[s.x,3.0,s.z]; cam.fov=58; }
  else { const f=G.finalePos||{x:pl.x,z:pl.z}; const L=LM.licht;
    if(G.camMode==='ignite'){ const k=smooth(clamp(G.endT/6,0,1)); cam.pos=[f.x+lerp(4,10,k),lerp(1.8,9,k),f.z+lerp(11,32,k)]; cam.tgt=[lerp(f.x-1,L.x,k),lerp(1.4,40,k),lerp(f.z+2,L.z,k)]; cam.fov=lerp(48,62,k); }
    else { const b=G.endT*.03; cam.pos=[f.x+4+Math.sin(b),1.8,f.z+11]; cam.tgt=[f.x-1,1.4,f.z+2]; cam.fov=48; } }
  /* switching between driving and a conversation glides instead of cutting: the camera eases from where it was for about a second */
  if(G.camModeLast!==G.camMode){ const r=G.camRaw; if(G.camModeLast&&r&&Math.hypot(r.pos[0]-cam.pos[0],r.pos[2]-cam.pos[2])<60) G.camFrom={pos:r.pos.slice(),tgt:r.tgt.slice(),fov:r.fov,t:0}; else G.camFrom=null; G.camModeLast=G.camMode; }
  if(G.camFrom){ const F=G.camFrom; F.t+=1/60; const k=smooth(clamp(F.t/1.1,0,1)); for(let i=0;i<3;i++){ cam.pos[i]=lerp(F.pos[i],cam.pos[i],k); cam.tgt[i]=lerp(F.tgt[i],cam.tgt[i],k); } cam.fov=lerp(F.fov,cam.fov,k); if(k>=1) G.camFrom=null; }
  /* film moments (conversation, quiet viewpoint, standing, finale) get a shallow depth of field on what the camera looks at; it eases in with the camera glide */
  { const cine=G.camMode!=='chase'&&G.camMode!=='dark', D=G.dof||(G.dof={focus:10,k:0}); D.k=lerp(D.k,cine?1:0,cine?.04:.12); if(D.k<.005) D.k=0;
    D.focus=lerp(D.focus,Math.hypot(cam.tgt[0]-cam.pos[0],cam.tgt[1]-cam.pos[1],cam.tgt[2]-cam.pos[2]),D.k>0?.2:1); }
  G.camRaw={pos:cam.pos.slice(),tgt:cam.tgt.slice(),fov:cam.fov};
  WARP(cam.pos[0],cam.pos[2]); const ccx=WP.x, ccz=WP.z; WARP(cam.tgt[0],cam.tgt[2]); const wtx=WP.x, wtz=WP.z; // the static world is stored bent, so cull it with the bent camera
  const RAD=SET.gfx.viewDist, RS=Math.min(125,RAD*.4), gx=Math.floor(ccx/CELL), gz=Math.floor(ccz/CELL), nR=Math.ceil(RAD/CELL);
  const fx=wtx-ccx, fz=wtz-ccz, fl=Math.hypot(fx,fz)||1; const lampK=E.lamps;
  /* cull with the camera the renderer will really get: the bent-world one (ccx/ccz, wtx/wtz) that buildFrame hands over at its end */
  setCull({pos:[ccx,cam.pos[1],ccz],tgt:typeof wtx==='undefined'?cam.tgt:[wtx,cam.tgt[1],wtz],fov:cam.fov},(typeof shadowCtr==='function')?shadowCtr(pl):[pl.x-Math.sin(G.camYaw)*14,0,pl.z-Math.cos(G.camYaw)*14],E);
  // ---- static world ----
  // Each cell keeps its plain statics as ready-made instance blocks (per mesh), so a frame copies memory instead of touching every object.
  // Only statics that change per frame (lamps, blinking or bobbing things, glass) still go through drawStatic.
  if(!buildFrame.ord||buildFrame.ordN!==nR){ const a=[]; for(let i=-nR;i<=nR;i++) for(let j=-nR;j<=nR;j++) a.push([i,j]); a.sort((p,q)=>p[0]*p[0]+p[1]*p[1]-q[0]*q[0]-q[1]*q[1]); buildFrame.ord=a; buildFrame.ordN=nR; }
  const vis=buildFrame.vis||(buildFrame.vis=[]); vis.length=0; const C=CULL, shOn=C.on&&C.sr>0;
  for(const [i,j] of buildFrame.ord){ const c=cells.get((gx+i)+','+(gz+j)); if(!c) continue; /* near cells first: front-to-back helps early-Z */
    const wx=(gx+i+.5)*CELL, wz=(gz+j+.5)*CELL, ox=wx-ccx, oz=wz-ccz; const d=Math.hypot(ox,oz); if(d>RAD+CELL) continue;
    if(d>110&&(ox*fx+oz*fz)/(d*fl)<-.35) continue;
    if(C.on&&d>100){ const f=ox*C.fx+oz*C.fz; if(Math.abs(ox*C.rx+oz*C.rz)-f*C.tx>95*C.k) continue; } // whole cell outside the view cone
    const near=d<RS+CELL, mode=near?(d>120?1:0):2; const B=cellBlocks(c,mode); B.d=d; B.c=c; B.sh=shOn&&Math.hypot(wx-C.sx,wz-C.sz)<C.sr+70; vis.push(B); }
  if(shOn) for(const B of vis) if(B.sh) for(const k of B.blocks) if(k.kind===1) bulkAdd(k,true);   // shadow casters first: they must sit at the front of each list
  for(const B of vis) for(const k of B.blocks) if(!(B.sh&&k.kind===1)) bulkAdd(k,false);
  for(const o of globalStatics) drawStatic(o,t,lampK,false);
  for(const B of vis){ const d=B.d; for(const o of B.dyn) drawStatic(o,t,lampK,d<220,d>120);
    const c=B.c; if(c.sparks) for(const s of c.sparks){ if(!s.alive) continue; const y=s.y+Math.sin(t*3+s.ph)*.18; P(MESHIDX.sph,s.x,y,s.z,0,.36,.36,.36,MAT.EMI,1,.78,.35,14); if(d<120) Lt(s.x,y,s.z,5,3.4,1.2,6); } }
  const lightsOn=E.lamps>.3;
  drawCar(pl,PEOPLE_SUP,lightsOn);
  if(G.spitT>0){ G.spitT-=1/60; const c2=Math.cos(pl.h), s2=Math.sin(pl.h); const lp=G.spitP||1; Lt(pl.x+1.9*s2,1.2,pl.z+1.9*c2,60*lp,26*lp,6*lp,5+2*lp); }
  if(G.parked) drawCar(G.parked,G.state==='drive'?null:VAL_SUP,false);
  /* cars that get a soft contact shadow (see carAO in shaders.js): the player, then the nearest parked and moving cars */
  { const C=contactCars; C.length=0; const fx0=cam.tgt[0], fz0=cam.tgt[2], V0=VEH[pl.car]||VEH.kompakt; C.push([pl.x,pl.z,pl.h,V0.half[0],V0.half[1],.7]);
    if(G.parked){ const Vp=VEH[G.parked.car]||VEH.kompakt; C.push([G.parked.x,G.parked.z,G.parked.h,Vp.half[0],Vp.half[1],.7]); }
    const cand=[]; for(const k of PARKCARS){ const d=Math.hypot(k.x-fx0,k.z-fz0); if(d<110){ const Vk=VEH[k.car]||VEH.kompakt; cand.push([k.x,k.z,k.h,Vk.half[0],Vk.half[1],.65,d]); } }
    for(const t of TRAFFIC){ const d=Math.hypot(t.x-fx0,t.z-fz0); if(d<110) cand.push([t.x,t.z,t.h,.92,2.2,.65,d]); }
    cand.sort((a,b)=>a[6]-b[6]); for(const c of cand){ if(C.length>=24) break; C.push(c); } }
  { let near=null, nd=6.5; for(const k of PARKCARS){ const d=Math.hypot(k.x-pl.x,k.z-pl.z); if(d>170) continue; if(d<nd){ nd=d; near=k; } drawParts(carParts(k,d>42),k.x,0,k.z,k.h,{headOn:false}); }
    // a soft glow under the car you could take, and a one-time hint
    if(near&&G.state==='drive'&&Math.abs(pl.v)<3){ { const fx2=-Math.sin(near.h), fz2=-Math.cos(near.h), Ln=VEH[near.car].half[1]+.5; for(const e of [-1,1]) P(MESHIDX.sph,near.x+fx2*Ln*e,.35,near.z+fz2*Ln*e,0,.22,.22,.22,MAT.EMI,1,.78,.35,3+2*Math.sin(t*5)); } if(G.nearCar!==near){ G.nearCar=near; toast(isTouch?'Auto nehmen: ⇄ antippen':'Auto nehmen: Taste '+String(SET.ctl.keys.swap).toUpperCase()); } } else if(!near) G.nearCar=null; }
  for(const c of TRAFFIC){ drawParts(c.parts,c.x,0,c.z,c.h,{spin:-c.spin,headOn:lightsOn}); if(Math.hypot(c.x-cam.pos[0],c.z-cam.pos[2])<90){ const cs=Math.cos(c.h), sn=Math.sin(c.h); const lx=-.38, lz=.15; if(!c.look) c.look=pedLook();
    P(MESHIDX.head,c.x+lx*cs+lz*sn,1.2,c.z-lx*sn+lz*cs,c.h,.19,.23,.21,MAT.SKIN,...c.look.skin,0); P(MESHIDX.head,c.x+lx*cs+(lz+.02)*sn,1.28,c.z-lx*sn+(lz+.02)*cs,c.h,.21,.14,.23,MAT.STD+.85,...c.look.hair,0); P(MESHIDX.rbox,c.x+lx*cs+(lz+.05)*sn,.88,c.z-lx*sn+(lz+.05)*cs,c.h,.42,.42,.24,MAT.STD+.9,...c.look.top,0); } }
  drawHumans(cam.pos[0],cam.pos[2]);
  if(G.boostT>0){ Lt(pl.x,1.5,pl.z,30,22,10,10); for(let i=0;i<3;i++) P(MESHIDX.sphLo,pl.x+rr(-1,1),rr(.4,2.2),pl.z+rr(-1,1),0,.12,.12,rr(.6,1.6),MAT.EMI,1,.8,.4,10); }
  /* light streaks rush past while the Lichtstoß lasts (and faintly at very high speed): about a dozen thin glowing bars, cheap even on old graphics cards */
  { const bk=G.boostK||0, fast=clamp((Math.abs(pl.v)-38)/20,0,1)*.5, k=Math.max(bk*clamp(Math.abs(pl.v)/14,.2,1),fast); if(k>.05&&G.camMode==='chase'&&!G.view){ const fx=-Math.sin(pl.h), fz=-Math.cos(pl.h), rx=Math.cos(pl.h), rz=-Math.sin(pl.h), n=Math.round(14*k);
    for(let i=0;i<n;i++){ const h1=((i*7919+13)%997)/997, h2=((i*104729+7)%991)/991, side=(i&1?1:-1)*(2.2+h1*4.5), ph=((t*(2.2+h2)+h1)%1), along=lerp(30,-6,ph), y=.3+h2*2.6;
      P(MESHIDX.box,pl.x+fx*along+rx*side,y,pl.z+fz*along+rz*side,pl.h,.025,.025,1.6+2.4*k,MAT.EMI,1,.74,.36,(3+5*k)*Math.sin(ph*Math.PI)); } } }
  const M=MISSIONS[G.mission]; const tg=G.state==='drive'&&!G.event&&(M||G.trial)?currentTarget():null; const tgR=G.trial?12:(M&&M.r)||4; drawTrialMarkers(t,pl); drawGarlands(t,lampK,pl); drawLife(t,E,pl);
  if(tg){ const pulse=.6+.4*Math.sin(t*3); P(MESHIDX.cylY,tg.x,40,tg.z,0,2.2,80,2.2,MAT.EMI,1,.78,.35,1.2*pulse); P(MESHIDX.cylY,tg.x,.15,tg.z,0,tgR*1.4,.04,tgR*1.4,MAT.EMI,1,.7,.3,.8*pulse); Lt(tg.x,3,tg.z,40,28,10,24); }
  for(const o of G.dyn){
    if(o.type==='spark'){ const y=o.y+Math.sin(t*3+o.ph)*.18; P(MESHIDX.sph,o.x,y,o.z,0,.36,.36,.36,MAT.EMI,1,.78,.35,14); }
    else if(o.type==='orb'){ P(MESHIDX.sph,o.x,o.y,o.z,t*.3+o.ph,o.r*2,o.r*2,o.r*2,MAT.LAVA,1,1,1,1.0); Lt(o.x,o.y+.5,o.z,110,38,8,o.landed?18:24);
      if(!o.landed){ const pulse=.5+.5*Math.sin(t*14); const sz=o.r*2.6*(1.25-o.y/32); P(MESHIDX.cylY,o.x,.12,o.z,0,sz,.02,sz,MAT.EMI,1,.12,.05,2+pulse*5);
        for(let k=1;k<4;k++) P(MESHIDX.sphLo,o.x,o.y+k*1.3,o.z,0,o.r*1.2/k,o.r*1.2/k,o.r*1.2/k,MAT.EMI,1,.45,.1,4/k); } } }
  for(const p of G.parts){ const f=p.life/p.max; P(MESHIDX.sphLo,p.x,p.y,p.z,0,p.s,p.s,p.s,MAT.EMI,p.col[0],p.col[1],p.col[2],p.em*f); }
  if(E.rain>.05){ for(let i=0;i<240;i++){ const h=(i*7919)%1000/1000, h2=(i*104729)%1000/1000; const fall=((t*24+h*40)%22); P(MESHIDX.box,cam.pos[0]+(h-.5)*36,20-fall,cam.pos[2]+(h2-.5)*36,.3,.02,.9,.02,MAT.EMI,.7,.62,.6,1.1*E.rain,.08,0); } }
  if(G.camMode==='standing'){ const s=G.standAt; drawParts(LEO_STAND,s.x,0,s.z,Math.PI,{});
    for(const [ox,oy,oz,r] of [[-4.5,7.5,3,1.5],[0,9.5,4,2.1],[4.2,7,2.5,1.4],[-7,5.5,1,1.1],[7.5,5.8,0,1.2],[-2.5,6,6,1],[2.6,10.5,8,1.6]]){ const y=oy+Math.sin(G.time*.8+ox)*.3;
      P(MESHIDX.sph,s.x+ox,y,s.z+oz,G.time*.2,r*2,r*2,r*2,MAT.LAVA,1,1,1,.55); Lt(s.x+ox,y-.5,s.z+oz,90,30,6,18); } }
  if((G.camMode==='finale'||G.camMode==='ignite')&&G.finalePos){ const f=G.finalePos; drawParts(LEO_STAND,f.x-.2,0,f.z+3.6,-2.6,{}); drawParts(MIRA_STAND,f.x-.9,0,f.z+3.8,-2.4,{});
    if(LM.lit){ const L=LM.licht, k=clamp(G.endT/3,0,1); Lt(L.x,57,L.z,700*k,800*k,1000*k,160); const b=G.endT*.8; P(MESHIDX.box,L.x+Math.sin(b)*60,57,L.z+Math.cos(b)*60,b,1,1,120,MAT.EMI,.8,.9,1,3*k); } }
  cam.pos=[ccx,cam.pos[1],ccz]; cam.tgt=[wtx,cam.tgt[1],wtz]; // hand the renderer the camera in the bent world
}

// ---------- loop ----------
let last=0, acc=0, frames=0, adaptT=0, rafLast=0, rafMin=1, panel=1/60, tick=0, slowN=0, calm=0, backoff=2.5, holdW=1, graceUntil=6000; // no judging of speed while the page is still warming up
function graceFor(ms){ graceUntil=Math.max(graceUntil,performance.now()+ms); }
function frame(now){
  { const d=(now-rafLast)/1000; rafLast=now; if(d>.003&&d<rafMin) rafMin=d; } /* shortest callback gap = refresh period of the panel */
  const cap=SET.gfx.fpsCap||0; if(cap&&panel<.6/cap&&now-last<1000/cap-panel*500){ requestAnimationFrame(frame); return; } /* 120 Hz panel, 60 fps target: draw every second refresh */
  const dtRaw=Math.max(0,(now-last)/1000); last=now;
  const goal=Math.max(panel,cap?1/cap:1/60); if(dtRaw>goal*1.45) slowN++;
  if(window.__manual){ last=now; requestAnimationFrame(frame); return; }
  // The simulation always runs in real time: a slow frame is caught up in several small steps instead of slowing the game down.
  if(G.state!=='pause'&&G.state!=='map'){ const simT=Math.min(dtRaw,.5), n=Math.min(16,Math.max(1,Math.ceil(simT*30),Math.ceil(simT*Math.abs(G.player?G.player.v:0)/1.0))); try{ for(let i=0;i<n;i++) update(simT/n); }catch(e){ console.error(e); if(typeof showErr==='function') showErr(e); } }
  try{ buildFrame(); const pl=G.player||{x:0,z:0}; const dark=G.camMode==='dark';
    renderFrame(cam,envCur,G.time,{exposure:envCur.exposure*(dark?.55:1)*Math.pow(2,SET.gfx.exposure),bloom:.045*SET.gfx.bloom,flash:G.flash*.6,fade:0,sat:envCur.sat*(dark?.45:1),tint:envCur.tint,vignette:SET.gfx.vignette?.5:0,grain:SET.gfx.grain?.018:0,grade:{s:envCur.gS,h:envCur.gH,c:envCur.gC},dof:G.dof},shadowCtr(pl),window.__snapReq||null);
    window.__snapReq=null; }catch(e){ console.error(e); if(typeof showErr==='function') showErr(e); }
  // safety net: never an empty picture. Title state without its screen, or a conversation without its text box, puts the UI back.
  if(G.state==='title'&&$('title').hidden&&$('optO').hidden){ $('title').hidden=false; } else if(G.state==='talk'&&UI.dialog.hidden&&dlg.cur&&G.camMode==='orbit'){ UI.dialog.hidden=false; }
  if(dtRaw>.6||now<graceUntil){ requestAnimationFrame(frame); return; } // a single hitch (loading, app switch, rotation) says nothing about the device
  acc+=dtRaw; frames++; adaptT+=dtRaw;
  // Rescue ladder: clearly too slow (under ~22 pictures per second)? Cut the load step by step, quickly, until it runs.
  if(SET.gfx.adaptive&&((frames>=8&&adaptT>2&&acc/frames>.045)||(frames>=5&&acc/frames>.2))&&G.state!=='pause'&&G.state!=='map'){ rescueStep(acc/frames); acc=0; frames=0; adaptT=0; slowN=0; holdW=1; }
  if(adaptT>2.5){ const avg=acc/frames; const fb=$('fpsBox'); if(fb&&!fb.hidden) fb.textContent=Math.round(1/avg)+' FPS · '+R.W+'×'+R.H; panel=clamp(rafMin,1/240,1/30); rafMin=1; const lo=R.maxScale*(SET.gfx.minScale||.5)/Math.max(.01,SET.gfx.scale), bad=slowN/frames;
    if(!SET.gfx.adaptive||holdW>0||G.state==='pause'||G.state==='map'){ holdW=Math.max(0,holdW-1); }
    else if(bad>.12&&R.scale>lo){ R.scale=Math.max(lo,R.scale*(bad>.5?.82:.9)); R.needResize=true; if(calm<6) backoff=Math.min(120,backoff*2); calm=0; holdW=1; } /* a failed probe doubles the wait before the next one */
    else if(bad<.02){ calm+=adaptT; if(calm>=backoff&&R.scale<R.maxScale){ R.scale=Math.min(R.maxScale,R.scale*(backoff<=5?1.25:1.08)); /* climbs fast until the first failed attempt, carefully afterwards */ R.needResize=true; calm=0; holdW=1; } }
    else calm=0;
    acc=0; frames=0; adaptT=0; slowN=0; }
  requestAnimationFrame(frame); }
let gpuLost=false;
// phones often drop the GPU while the game is in the background: save, then reload by itself as soon as the page is visible again
let rescueN=0;
function rescueStep(avg){ const g=SET.gfx, floor=Math.min(.75,R.maxScale); let what=''; // never coarser than three quarters of a screen point per pixel, except in an emergency
  if(avg>.2&&(g.msaa||g.shadows>0||g.viewDist>300||R.scale>floor+.01)){ // far too slow (under 5 pictures per second): everything down at once
    g.msaa=false; g.shadows=0; g.viewDist=Math.min(g.viewDist,300); g.traffic=Math.min(g.traffic,6); g.bloom=Math.min(g.bloom,.6); g.detail=0; g.fx=0; g.preset='custom'; applySettings(); R.scale=Math.min(.5,R.maxScale); R.needResize=true; rescueN++;
    toast('Grafik stark reduziert, damit das Spiel auf diesem Gerät läuft'); return; }
  if(R.scale>floor+.01){ R.scale=Math.max(floor,R.scale*(avg>.09?.55:.72)); R.needResize=true; what='Auflösung'; }
  else if(fxLevel()>1){ g.fx=1; what='Lichteffekte'; }
  else if(g.msaa){ g.msaa=false; what='Kantenglättung'; }
  else if(g.shadows>1024){ g.shadows=1024; what='Schatten'; }
  else if(detailLevel()>1){ g.detail=1; what='Details'; }
  else if(g.viewDist>300||g.traffic>6){ g.viewDist=Math.min(g.viewDist,300); g.traffic=Math.min(g.traffic,6); what='Sichtweite'; }
  else if(g.shadows>0){ g.shadows=0; what='Schatten'; }
  else if(detailLevel()>0){ g.detail=0; what='Details'; }
  else if(fxLevel()>0){ g.fx=0; what='Lichteffekte'; }
  else if(g.bloom>0||g.grain){ g.bloom=0; g.grain=false; g.vignette=false; what='Effekte'; }
  else if(avg>.1&&R.scale>.3){ R.scale=Math.max(.3,R.scale*.7); R.needResize=true; return; } // last resort: a coarse picture beats a frozen one
  else return;
  rescueN++; if(what!=='Auflösung'){ g.preset='custom'; const keep=R.scale; applySettings(); R.scale=Math.min(keep,R.maxScale); R.needResize=true; } // not saved: the next start measures again
  if(rescueN===1||what!=='Auflösung') toast('Grafik angepasst ('+what+'), damit es flüssig läuft'); }
function onDeviceLost(info){ gpuLost=true; try{ autosave(); }catch(e){} $('errText').textContent='Die Grafik wurde zurückgesetzt ('+(info.message||info.reason)+'). Das Spiel lädt gleich neu, dein Spielstand ist gesichert.'; $('errO').hidden=false;
  const go=()=>{ if(!document.hidden) setTimeout(()=>location.reload(),1200); }; document.addEventListener('visibilitychange',go); go(); }

function shadowCtr(pl){ WARP(pl.x-Math.sin(G.camYaw)*14,pl.z-Math.cos(G.camYaw)*14); return [WP.x,0,WP.z]; }
/* test hook: render exactly one frame and wait until the GPU has finished it */
async function renderNow(snapCb){ buildFrame(); const pl=G.player||{x:0,z:0}; const dark=G.camMode==='dark';
  renderFrame(cam,envCur,G.time,{exposure:envCur.exposure*(dark?.55:1)*Math.pow(2,SET.gfx.exposure),bloom:.045*SET.gfx.bloom,flash:G.flash*.6,fade:0,sat:envCur.sat*(dark?.45:1),tint:envCur.tint,vignette:SET.gfx.vignette?.5:0,grain:SET.gfx.grain?.018:0,grade:{s:envCur.gS,h:envCur.gH,c:envCur.gC},dof:G.dof},shadowCtr(pl),snapCb||null);
  await R.device.queue.onSubmittedWorkDone(); }
