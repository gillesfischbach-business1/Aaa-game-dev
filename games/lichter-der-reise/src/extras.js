/* ===== Side quests, rewards, learning by playing =====
   - Miras Fotoplätze: 8 Orte in beiden Städten. Anhalten = Foto fürs Album.
   - Lackierungen für Fidèle: freigeschaltet durch Fotos (L oder Pausemenü zum Wechseln).
   - Steuerung lernen beim Fahren: kleine Aufgaben statt Texttafel. */
const XY=(city,i,j)=>({x:CITY[city].cx+i*OW.P,z:CITY[city].cz+j*OW.P});
const PHOTO_SPOTS=[
 {id:'kirchberg',name:'Die Glastürme',at:()=>XY('lux',3,-2),w:'mira',t:'Glas, so weit man schaut. Hier spiegelt sich sogar die Dunkelheit.'},
 {id:'park',name:'Der Stadtpark',at:()=>XY('lux',1,1),w:'mira',t:'Mein Vater hat mir hier Fahrradfahren beigebracht. Halt kurz, ich will die Bäume.'},
 {id:'west',name:'Das Westviertel',at:()=>XY('lux',-4,0),w:'leo',t:'Hier hat Opa sein erstes Brot verkauft. Mach ein Foto, für ihn.'},
 {id:'gasse',name:'Die Grand-Rue',at:()=>LM.grandrue||XY('lux',-1,-1),w:'mira',t:'Kopfsteinpflaster und gelbes Licht. Das ist Luxemburg, wie ich es liebe.'},
 {id:'grenze',name:'Die Grenze',at:()=>({x:990,z:0}),w:'mira',t:'Ein Foto genau auf der Grenze. Ein Bein in jedem Land.'},
 {id:'ufo',name:'Das UFO',at:()=>LM.ufo?{x:LM.ufo.x,z:LM.ufo.z-42}:XY('ehv',2,2),w:'leo',t:'Ist das gelandet oder war das schon immer hier?'},
 {id:'strijp',name:'Die alten Fabrikhallen',at:()=>XY('ehv',-3,-2),w:'mira',t:'Hier haben sie früher Glühbirnen gebaut. Passt irgendwie, oder?'},
 {id:'ehvpark',name:'Der Park am Stadtrand',at:()=>XY('ehv',2,-3),w:'mira',t:'Endlich mal Grün. Bleib stehen, das Licht zwischen den Bäumen ist perfekt.'}];
const PAINTS=[
 {name:'Fidèle-Weiß',col:null,need:0},
 {name:'Belval-Rost',col:[.42,.16,.08],need:2},
 {name:'Pont-Violet-Lila',col:[.22,.07,.32],need:4},
 {name:'Mitternachtsblau',col:[.04,.07,.2],need:6},
 {name:'Lichtturm-Gold',col:[.62,.44,.14],need:8},
 {name:'Rennschwarz',col:[.02,.02,.025],need:0,gold:3}];
let VAN_PAINT=[];
function buildPaints(){ const w=BMAT.paint_white[1]; VAN_PAINT=PAINTS.map(p=>!p.col?VAN_P:VAN_P.map(q=>(q[8]===w[0]&&q[9]===w[1]&&q[10]===w[2])?Object.assign(q.slice(),{8:p.col[0],9:p.col[1],10:p.col[2]}):q)); }
function vanPaintParts(){ return VAN_PAINT[G.paint|0]||VAN_P; }
function photosTaken(){ return (G.photos||(G.photos=[])).length; }
function paintUnlocked(k){ return photosTaken()>=PAINTS[k].need&&trialMedals().gold>=(PAINTS[k].gold||0); }
function cyclePaint(){ if(G.state!=='drive'&&G.state!=='pause') return; const n=PAINTS.length; let k=G.paint|0;
  for(let s=1;s<=n;s++){ const c=(k+s)%n; if(paintUnlocked(c)){ k=c; break; } }
  if(k===(G.paint|0)){ toast('Noch keine weitere Lackierung. Macht Fotos an Miras Fotoplätzen.'); return; }
  G.paint=k; toast('Fidèle trägt jetzt: '+PAINTS[k].name); Audio_.chime(); updatePaintBtn(); }
function updatePaintBtn(){ const b=$('btnPaint'); if(b) b.textContent='Lackierung: '+PAINTS[G.paint|0].name; }
/* called every frame while driving */
function updatePhotos(dt,pl){ const got=G.photos||(G.photos=[]);
  for(const s of PHOTO_SPOTS){ if(got.includes(s.id)) continue; const p=s.at(); if(!p) continue; const d=Math.hypot(p.x-pl.x,p.z-pl.z);
    if(d<55&&!(G.spotHint||(G.spotHint={}))[s.id]){ G.spotHint[s.id]=1; toast('📷 Fotoplatz in der Nähe: '+s.name+'. Kurz anhalten.'); }
    if(d<14&&Math.abs(pl.v)<2.5){ got.push(s.id); takeSnap(s.id); setTimeout(()=>{ G.flash=.7; },120); Audio_.chime(); bark(s.w,s.t); G.barkT=Math.max(G.barkT,15);
      const n=got.length; setTimeout(()=>{ toast('📷 Foto '+n+' von '+PHOTO_SPOTS.length+': '+s.name); },1200);
      const un=PAINTS.find(q=>q.need===n&&!q.gold); if(un) setTimeout(()=>{ toast('Neue Lackierung für Fidèle: '+un.name+(isTouch?' (Pause → Lackierung)':' (Taste L)')); Audio_.chime(); },3600);
      if(n===PHOTO_SPOTS.length) setTimeout(()=>bark('mira','Alle Fotos! Das Album ist voll. Das ist das schönste Geschenk, Léo.'),7000);
      setTimeout(autosave,500); } } }
function drawPhotoSpots(g,rel,z){ const got=G.photos||[]; for(const s of PHOTO_SPOTS){ if(got.includes(s.id)) continue; const p=s.at(); if(!p) continue; const q=rel(p.x,p.z);
  g.fillStyle='#7fd0ff'; g.beginPath(); g.arc(q[0],q[1],4.5/z,0,7); g.fill(); g.strokeStyle='#0b2a3a'; g.lineWidth=1.5/z; g.stroke(); } }
/* ---------- learning by playing ---------- */
const TUT=[
 {t:()=>isTouch?'Halte die Gas-Taste rechts unten gedrückt':'Gas geben: W oder ↑ gedrückt halten',ok:(th,br,s,pl)=>pl.v>6},
 {t:()=>isTouch?'Lenken: die Pfeiltasten links unten':'Lenken: A und D oder ← und →',ok:(th,br,s)=>Math.abs(s)>.5,hold:.6},
 {t:()=>isTouch?'Bremsen: die Bremstaste rechts unten':'Bremsen: S oder ↓',ok:(th,br)=>br>0},
 {t:()=>'Folge dem goldenen Pfeil oben links und dem Lichtstrahl. Die Linie auf der Karte zeigt den Weg.',time:7}];
function tutStart(){ G.tut=0; G.tutT=0; showTut(); }
function showTut(){ let el=$('tutBox'); if(!el){ el=document.createElement('div'); el.id='tutBox'; document.body.appendChild(el); }
  const s=TUT[G.tut]; if(!s){ el.classList.remove('show'); return; } el.innerHTML='<small>Steuerung '+(G.tut+1)+' / '+TUT.length+'</small>'+s.t(); el.classList.add('show'); }
function updateTut(dt,pl,th,br,s){ if(G.tut===undefined||G.tut<0||G.tut>=TUT.length) return; const st=TUT[G.tut];
  let ok=false; if(st.time){ G.tutT+=dt; ok=G.tutT>st.time; } else if(st.ok(th,br,s,pl)){ G.tutT+=dt; ok=G.tutT>=(st.hold||.25); } else G.tutT=0;
  if(ok){ G.tut++; G.tutT=0; Audio_.pickup(2); showTut(); if(G.tut>=TUT.length){ G.tut=-1; G.tipBoost=0; } } }
/* one-time hints when something becomes possible */
function updateHints(pl){ if(G.state!=='drive'||G.tut>=0&&G.tut<TUT.length) return; const H=G.hints||(G.hints={});
  if(!H.boost&&G.light>=5){ H.boost=1; toast(isTouch?'5 Funken! Tippe LICHT für einen Lichtstoß':'5 Funken! Leertaste = Lichtstoß'); }
  else if(!H.map&&G.mission>=2){ H.map=1; toast(isTouch?'Tipp: ⌖ oben zeigt die große Karte':'Tipp: K zeigt die große Karte mit beiden Städten'); }
  else if(!H.photo&&G.mission>=1&&photosTaken()===0&&G.playT>240){ H.photo=1; toast('Tipp: Blaue Punkte auf der Karte sind Miras Fotoplätze. Dort gibt es Belohnungen.'); } }

/* ---------- photo snapshots for the album: the real picture on screen at that moment ---------- */
G.photoImg=G.photoImg||{};
function loadPhotoImgs(){ for(const s of PHOTO_SPOTS){ try{ const v=localStorage.getItem('ldr_photo_'+s.id); if(v) G.photoImg[s.id]=v; }catch(e){} } }
function takeSnap(id){ try{ renderNow(d=>{ try{ const cv=document.createElement('canvas'); cv.width=d.w; cv.height=d.h; const cx=cv.getContext('2d'); const im=cx.createImageData(d.w,d.h); const bgra=/^bgra/.test(d.fmt||'');
    for(let y=0;y<d.h;y++){ const ro=y*d.bpr, wo=y*d.w*4; for(let x=0;x<d.w;x++){ const i=ro+x*4, o=wo+x*4; im.data[o]=d.data[i+(bgra?2:0)]; im.data[o+1]=d.data[i+1]; im.data[o+2]=d.data[i+(bgra?0:2)]; im.data[o+3]=255; } }
    cx.putImageData(im,0,0); const sm=document.createElement('canvas'); sm.width=360; sm.height=Math.round(360*d.h/d.w); sm.getContext('2d').drawImage(cv,0,0,sm.width,sm.height);
    const url=sm.toDataURL('image/jpeg',.72); G.photoImg[id]=url; try{ localStorage.setItem('ldr_photo_'+id,url); }catch(e){} }catch(e){ console.warn('snap',e); } }); }catch(e){} }
/* ---------- album and progress in the pause menu ---------- */
function renderAlbum(){ let w=$('pauseAlbum'); const card=document.querySelector('#pauseO .card'); if(!card) return;
  if(!w){ w=document.createElement('div'); w.id='pauseAlbum'; card.insertBefore(w,card.querySelector('.row')); }
  const M=MISSIONS[G.mission], ch=M?M.ch:4, got=G.photos||[], gold=trialMedals().gold, nPaint=PAINTS.filter((p,k)=>paintUnlocked(k)).length;
  let h='<div class="prog"><div><b>'+(M?'Kapitel '+ch+' von 4':'Freie Fahrt')+'</b><small>'+(M?CHAPTERS[ch]:'Geschichte beendet')+'</small></div><div><b>'+got.length+' / '+PHOTO_SPOTS.length+'</b><small>Fotos</small></div><div><b>'+nPaint+' / '+PAINTS.length+'</b><small>Lackierungen</small></div><div><b>'+trialMedals().all+' / '+TRIALS.length+'</b><small>Zeitfahrten ('+gold+' Gold)</small></div><div><b>'+quietDone().length+' / '+QUIET_SPOTS.length+'</b><small>Stille Momente</small></div><div><b>'+litChapters()+' / 4</b><small>Viertel mit Lichterketten</small></div><div><b>'+G.total+'</b><small>Funken gesammelt</small></div></div>';
  h+='<div class="eyebrow" style="margin:14px 0 8px;color:var(--gold)">Miras Album</div><div class="album mini">';
  for(const s of PHOTO_SPOTS){ const ok=got.includes(s.id), img=ok&&G.photoImg[s.id];
    h+='<figure class="polaroid'+(ok?'':' todo')+'">'+(img?'<img src="'+img+'" alt="">':'<div class="ph">'+(ok?'📷':'?')+'</div>')+'<span>'+(ok?s.name:'noch offen')+'</span></figure>'; }
  w.innerHTML=h+'</div>'; }
/* ---------- time trials: replay value after chapter 1 ---------- */
const TRIALS=[
 {id:'belval',name:'Hochofen-Sprint',from:()=>LM.belval&&{x:LM.belval.x+30,z:LM.belval.z},to:()=>LM.furnace},
 {id:'altstadt',name:'Altstadt-Kurven',from:()=>LM.bar,to:()=>LM.cathedral},
 {id:'autobahn',name:'A-Route Vollgas',from:()=>({x:MOTORWAY.x0+30,z:4}),to:()=>({x:MOTORWAY.x1-30,z:4})},
 {id:'backstein',name:'Backstein-Rallye',from:()=>LM.station,to:()=>LM.licht&&{x:LM.licht.x,z:LM.licht.z-42}}];
function trialBest(){ try{ return JSON.parse(localStorage.getItem('ldr_trials')||'{}'); }catch(e){ return {}; } }
function trialMedals(){ const b=trialBest(); let gold=0, all=0; for(const t of TRIALS){ const r=b[t.id]; if(r&&r.medal){ all++; if(r.medal==='Gold') gold++; } } return {gold,all}; }
function routeLen(a,b){ const r=findRoute(a.x,a.z,b.x,b.z)||[]; let L=0, p=a; for(const n of r){ L+=Math.hypot(n.x-p.x,n.z-p.z); p=n; } return L+Math.hypot(b.x-p.x,b.z-p.z); }
function trialsOpen(){ return G.mission>=2&&!G.event; }
function updateTrials(dt,pl){
  if(G.trial){ const T=G.trial; T.t+=dt; if(T.t<0){ pl.v=0; setT(UI.objText,'Start in '+Math.ceil(-T.t)+' …'); return; } const to=T.def.to(); const d=Math.hypot(to.x-pl.x,to.z-pl.z);
    setT(UI.objText,'Zeit: '+T.t.toFixed(1)+' s · Gold unter '+T.gold.toFixed(0)+' s · noch '+Math.round(d)+' m');
    if(d<14){ const medal=T.t<=T.gold?'Gold':T.t<=T.silver?'Silber':T.t<=T.bronze?'Bronze':''; const b=trialBest(), old=b[T.def.id]; let rec=false;
      if(!old||T.t<old.t){ b[T.def.id]={t:+T.t.toFixed(2),medal:medal||(old&&old.medal)||''}; if(old&&old.medal&&medal&&['Bronze','Silber','Gold'].indexOf(old.medal)>['Bronze','Silber','Gold'].indexOf(medal)) b[T.def.id].medal=old.medal; rec=!!old; try{ localStorage.setItem('ldr_trials',JSON.stringify(b)); }catch(e){} }
      toast((medal?'🏅 '+medal+'! ':'Ziel! ')+T.def.name+': '+T.t.toFixed(1)+' s'+(rec?' · neuer Rekord':''));
      bark(medal==='Gold'?'mira':'leo',medal==='Gold'?'Gold! Léo, du fährst wie Opa mit Lieferverspätung.':medal?'Nicht schlecht. Aber da geht noch was.':'Zu langsam. Noch mal?'); G.barkT=Math.max(G.barkT,15); Audio_.chime();
      const un=PAINTS.find(q=>q.gold&&q.gold===trialMedals().gold&&medal==='Gold'); if(un) setTimeout(()=>toast('Neue Lackierung: '+un.name+(isTouch?' (Pause → Lackierung)':' (Taste L)')),3000);
      endTrial(); }
    else if(T.t>T.bronze*2){ toast('Zeitfahrt abgebrochen. Probiert es noch einmal.'); endTrial(); }
    return; }
  if(!trialsOpen()) return;
  for(const T of TRIALS){ const f=T.from(); if(!f) continue; const d=Math.hypot(f.x-pl.x,f.z-pl.z);
    if(d<60&&!(G.trialHint||(G.trialHint={}))[T.id]){ G.trialHint[T.id]=1; toast('🏁 Zeitfahrt „'+T.name+'“: im grünen Kreis anhalten zum Starten'); }
    if(d<7&&Math.abs(pl.v)<1.5&&!(G.trialCool>0)){ const to=T.to(); if(!to) continue; const L=routeLen(f,to);
      G.trial={def:T,t:-3,gold:L/19,silver:L/15,bronze:L/11}; toast('🏁 '+T.name+' · 3 … 2 … 1 … los!'); Audio_.chime(); UI.objTitle.textContent='Zeitfahrt: '+T.name; break; } }
  G.trialCool=Math.max(0,(G.trialCool||0)-dt); }
function endTrial(){ G.trial=null; G.trialCool=8; const M=MISSIONS[G.mission]; if(M){ UI.objTitle.textContent=M.title; UI.objText.textContent=M.text; } else { UI.objTitle.textContent='Freie Fahrt'; UI.objText.textContent='Erkundet beide Städte, sammelt Funken und fahrt Zeitfahrten.'; } }
function drawTrialMarkers(t,pl){ if(G.trial||!trialsOpen()) return; for(const T of TRIALS){ const f=T.from(); if(!f) continue; if(Math.hypot(f.x-pl.x,f.z-pl.z)>380) continue; const p=.7+.3*Math.sin(t*2.5);
  P(MESHIDX.cylY,f.x,.15,f.z,0,10,.05,10,MAT.EMI,.3,1,.55,.9*p); P(MESHIDX.cylY,f.x,18,f.z,0,.9,36,.9,MAT.EMI,.3,1,.55,.8*p); } }
function drawTrialSpots(g,rel,z){ if(!trialsOpen()) return; for(const T of TRIALS){ const f=T.from(); if(!f) continue; const q=rel(f.x,f.z); g.fillStyle='#5dff9a'; g.fillRect(q[0]-4/z,q[1]-4/z,8/z,8/z); } }