/* ===== Nebenbei: Fotoplätze, Lackierungen, Zeitfahrten, Lernen beim Fahren =====
   Wie in der 3D-Fassung: 8 Fotoplätze, Lackierungen für Fidèle durch Fotos und Gold-Medaillen, 4 Zeitfahrten. */
const PHOTO_SPOTS=[
 {id:'kirchberg',name:'Die Glastürme',at:()=>({x:280,z:-180}),w:'mira',t:'Glas, so weit man schaut. Hier spiegelt sich sogar die Dunkelheit.'},
 {id:'park',name:'Der Stadtpark',at:()=>({x:240,z:90}),w:'mira',t:'Mein Vater hat mir hier Fahrradfahren beigebracht. Halt kurz, ich will die Bäume.'},
 {id:'west',name:'Das Westviertel',at:()=>({x:-365,z:-90}),w:'leo',t:'Hier hat Opa sein erstes Brot verkauft. Mach ein Foto, für ihn.'},
 {id:'gasse',name:'Die Grand-Rue',at:()=>({x:120,z:-270}),w:'mira',t:'Kopfsteinpflaster und gelbes Licht. Das ist Luxemburg, wie ich es liebe.'},
 {id:'grenze',name:'Die Grenze',at:()=>({x:990,z:4}),w:'mira',t:'Ein Foto genau auf der Grenze. Ein Bein in jedem Land.'},
 {id:'ufo',name:'Das UFO',at:()=>({x:2090,z:160}),w:'leo',t:'Ist das gelandet oder war das schon immer hier?'},
 {id:'strijp',name:'Die alten Fabrikhallen',at:()=>({x:1690,z:-240}),w:'mira',t:'Hier haben sie früher Glühbirnen gebaut. Passt irgendwie, oder?'},
 {id:'ehvpark',name:'Der Park am Stadtrand',at:()=>({x:2250,z:240}),w:'mira',t:'Endlich mal Grün. Bleib stehen, das Licht zwischen den Bäumen ist perfekt.'}];
const PAINTS=[
 {name:'Fidèle-Weiß',col:'#f8f9fa',need:0},
 {name:'Belval-Rost',col:'#e07a5f',need:2},
 {name:'Pont-Violet-Lila',col:'#b388eb',need:4},
 {name:'Mitternachtsblau',col:'#4361ee',need:6},
 {name:'Lichtturm-Gold',col:'#ffd166',need:8},
 {name:'Bonbon-Streifen',col:'#ff8fab',need:0,gold:2},
 {name:'Rennschwarz',col:'#343a40',need:0,gold:3}];
function paintColor(){ return (PAINTS[G.paint|0]||PAINTS[0]).col; }
function photosTaken(){ return (G.photos||(G.photos=[])).length; }
function paintUnlocked(k){ return photosTaken()>=PAINTS[k].need&&trialMedals().gold>=(PAINTS[k].gold||0); }
function cyclePaint(){ if(G.state!=='drive'&&G.state!=='pause') return; const n=PAINTS.length; let k=G.paint|0;
  for(let s=1;s<=n;s++){ const c=(k+s)%n; if(paintUnlocked(c)){ k=c; break; } }
  if(k===(G.paint|0)){ toast('Noch keine weitere Lackierung. Macht Fotos an Miras Fotoplätzen.'); return; }
  G.paint=k; toast('Fidèle trägt jetzt: '+PAINTS[k].name); Sfx.chime(); if(G.player&&G.player.kind==='fidele'){ G.player.squash=.4; FX.confetti(G.player.x,G.player.z); } updatePaintBtn(); autosave(); }
function updatePaintBtn(){ const b=$('btnPaint'); if(b) b.textContent='🎨 Lackierung: '+PAINTS[G.paint|0].name; }
function updatePhotos(dt,pl){ const got=G.photos||(G.photos=[]);
  for(const s of PHOTO_SPOTS){ if(got.includes(s.id)) continue; const p=s.at(); const d=Math.hypot(p.x-pl.x,p.z-pl.z);
    if(d<60&&!G.spotHint[s.id]){ G.spotHint[s.id]=1; toast('📷 Fotoplatz in der Nähe: '+s.name+'. Im lila Kreis anhalten.'); }
    if(d<6.5&&Math.abs(pl.v)<2){ got.push(s.id); takeSnap(s.id); Sfx.click(); flash(); pop('KLICK!',pl.x,pl.z-4,'photo'); bark(s.w,s.t); G.barkT=Math.max(G.barkT,15);
      const n=got.length; setTimeout(()=>toast('📷 Foto '+n+' von '+PHOTO_SPOTS.length+': '+s.name),1200);
      const un=PAINTS.find(q=>q.need===n&&!q.gold); if(un) setTimeout(()=>{ toast('🎨 Neue Lackierung für Fidèle: '+un.name+(isTouch?' (Pause → Lackierung)':' (Taste L)')); Sfx.chime(); },3600);
      if(n===PHOTO_SPOTS.length) setTimeout(()=>bark('mira','Alle Fotos! Das Album ist voll. Das ist das schönste Geschenk, Léo.'),7000);
      setTimeout(autosave,500); } } }
G.photoImg={};
function loadPhotoImgs(){ for(const s of PHOTO_SPOTS){ try{ const v=localStorage.getItem('ldr2d_photo_'+s.id); if(v) G.photoImg[s.id]=v; }catch(e){} } }
function takeSnap(id){ // Bildschirmfoto mit melonJS (renderer.toDataURL), verkleinert fürs Album
  // gleich nach dem Zeichnen eines Bildes auslesen, sonst ist das 3D-Bild schon wieder gelöscht
  try{ const pr=new Promise((ok,no)=>me.event.once(me.event.GAME_AFTER_DRAW,()=>{ try{ if(APP.renderer.flush) APP.renderer.flush(); ok(APP.renderer.getCanvas().toDataURL('image/jpeg',.8)); }catch(e){ no(e); } })); pr.then(url=>{ const im=new Image(); im.onload=()=>{ const c=document.createElement('canvas'); c.width=320; c.height=Math.round(320*im.height/im.width);
    c.getContext('2d').drawImage(im,0,0,c.width,c.height); const u=c.toDataURL('image/jpeg',.75); G.photoImg[id]=u; try{ localStorage.setItem('ldr2d_photo_'+id,u); }catch(e){} }; im.src=url; }).catch(()=>{}); }catch(e){} }
function renderAlbum(el){ const M=MISSIONS[G.mission], got=G.photos||[], gold=trialMedals().gold, nPaint=PAINTS.filter((p,k)=>paintUnlocked(k)).length;
  let h='<div class="prog"><div><b>'+(M?'Kapitel '+M.ch+' / 4':'Frei')+'</b><small>'+(M?CHAPTERS[M.ch]:'Geschichte beendet')+'</small></div><div><b>'+got.length+' / '+PHOTO_SPOTS.length+'</b><small>Fotos</small></div><div><b>'+nPaint+' / '+PAINTS.length+'</b><small>Lackierungen</small></div><div><b>'+trialMedals().all+' / '+TRIALS.length+'</b><small>Zeitfahrten ('+gold+' Gold)</small></div></div>';
  h+='<div class="albumTitle">Miras Album</div><div class="album">';
  PHOTO_SPOTS.forEach((s,i)=>{ const ok=got.includes(s.id), img=ok&&G.photoImg[s.id];
    h+='<figure class="polaroid'+(ok?'':' todo')+'" style="--r:'+((i%2?1:-1)*(1.5+i%3))+'deg">'+(img?'<img src="'+img+'" alt="">':'<div class="ph">'+(ok?'📷':'?')+'</div>')+'<span>'+(ok?s.name:'noch offen')+'</span></figure>'; });
  el.innerHTML=h+'</div>'; }
/* ---------- Zeitfahrten ---------- */
const TRIALS=[
 {id:'belval',name:'Hochofen-Sprint',from:()=>({x:-230,z:90}),to:()=>LM.furnace},
 {id:'altstadt',name:'Altstadt-Kurven',from:()=>({x:0,z:-30}),to:()=>LM.cathedral},
 {id:'autobahn',name:'A-Route Vollgas',from:()=>({x:MOTORWAY.x0+40,z:5}),to:()=>({x:MOTORWAY.x1-40,z:5})},
 {id:'backstein',name:'Backstein-Rallye',from:()=>({x:LM.station.x+40,z:LM.station.z}),to:()=>({x:LM.licht.x,z:LM.licht.z-40})}];
function trialBest(){ try{ return JSON.parse(localStorage.getItem('ldr2d_trials')||'{}'); }catch(e){ return {}; } }
function trialMedals(){ const b=trialBest(); let gold=0, all=0; for(const t of TRIALS){ const r=b[t.id]; if(r&&r.medal){ all++; if(r.medal==='Gold') gold++; } } return {gold,all}; }
function routeLen(a,b){ const p=findPath(a.x,a.z,b.x,b.z); return Math.max(60,p.length*NAV.c); }
function trialsOpen(){ return G.mission>=2&&!G.event; }
function updateTrials(dt,pl){
  if(G.trial){ const T=G.trial; T.t+=dt; if(T.t<0){ pl.vx*=.5; pl.vz*=.5; const n=Math.ceil(-T.t); UI.objText.textContent='Start in '+n+' …'; if(n!==T.last){ T.last=n; Sfx.blip(); pop(String(n),pl.x,pl.z-4,'gold'); } return; }
    if(!T.go){ T.go=1; pop('LOS!',pl.x,pl.z-4,'boost'); Sfx.fanfare(); }
    const to=T.def.to(); const d=Math.hypot(to.x-pl.x,to.z-pl.z); UI.objText.textContent='Zeit: '+T.t.toFixed(1)+' s · Gold unter '+T.gold.toFixed(0)+' s · noch '+Math.round(d)+' m';
    if(d<14){ const medal=T.t<=T.gold?'Gold':T.t<=T.silver?'Silber':T.t<=T.bronze?'Bronze':''; const b=trialBest(), old=b[T.def.id]; const order=['','Bronze','Silber','Gold'];
      if(!old||T.t<old.t){ b[T.def.id]={t:+T.t.toFixed(2),medal:order.indexOf(medal)>=order.indexOf(old&&old.medal||'')?medal:old.medal}; try{ localStorage.setItem('ldr2d_trials',JSON.stringify(b)); }catch(e){} }
      toast((medal?'🏅 '+medal+'! ':'Ziel! ')+T.def.name+': '+T.t.toFixed(1)+' s'); FX.confetti(pl.x,pl.z);
      bark(medal==='Gold'?'mira':'leo',medal==='Gold'?'Gold! Léo, du fährst wie Opa mit Lieferverspätung.':medal?'Nicht schlecht. Aber da geht noch was.':'Zu langsam. Noch mal?'); G.barkT=Math.max(G.barkT,15); Sfx.chime();
      const un=PAINTS.find(q=>q.gold&&q.gold===trialMedals().gold&&medal==='Gold'); if(un) setTimeout(()=>toast('🎨 Neue Lackierung: '+un.name),3000);
      endTrial(); }
    else if(T.t>T.bronze*2){ toast('Zeitfahrt abgebrochen. Probiert es noch einmal.'); endTrial(); }
    return; }
  if(!trialsOpen()) return;
  for(const T of TRIALS){ const f=T.from(); const d=Math.hypot(f.x-pl.x,f.z-pl.z);
    if(d<70&&!G.trialHint[T.id]){ G.trialHint[T.id]=1; toast('🏁 Zeitfahrt „'+T.name+'“: im grünen Kreis anhalten zum Starten'); }
    if(d<6&&Math.abs(pl.v)<1.5&&!(G.trialCool>0)){ const to=T.to(); const L=routeLen(f,to);
      G.trial={def:T,t:-3,gold:L/19,silver:L/15,bronze:L/11}; UI.objTitle.textContent='Zeitfahrt: '+T.name; G.route=null; G.routeT=0; break; } }
  G.trialCool=Math.max(0,(G.trialCool||0)-dt); }
function endTrial(){ G.trial=null; G.trialCool=8; const M=MISSIONS[G.mission]; if(M){ UI.objTitle.textContent=M.title; UI.objText.textContent=M.text; } else { UI.objTitle.textContent='Freie Fahrt'; UI.objText.textContent='Erkundet beide Städte, sammelt Funken und fahrt Zeitfahrten.'; } }
/* ---------- Lernen beim Fahren ---------- */
const TUT=[
 {t:()=>isTouch?'Halte die Gas-Taste rechts unten gedrückt':'Gas geben: W oder ↑ gedrückt halten',ok:(th,br,s,pl)=>pl.v>6},
 {t:()=>isTouch?'Lenken: die Pfeiltasten links unten':'Lenken: A und D oder ← und →',ok:(th,br,s)=>Math.abs(s)>.5,hold:.6},
 {t:()=>isTouch?'Bremsen: die Bremstaste rechts unten':'Bremsen: S oder ↓',ok:(th,br)=>br>0},
 {t:()=>'Folge den goldenen Pünktchen und dem Lichtstrahl. Sie zeigen immer den Weg.',time:6}];
function tutStart(){ G.tut=0; G.tutT=0; showTut(); }
function showTut(){ const el=$('tutBox'); const s=TUT[G.tut]; if(!s){ el.classList.remove('show'); return; } el.innerHTML='<small>Steuerung '+(G.tut+1)+' / '+TUT.length+'</small>'+s.t(); el.classList.add('show'); }
function updateTut(dt,pl,th,br,s){ if(G.tut===undefined||G.tut<0||G.tut>=TUT.length) return; const st=TUT[G.tut];
  let ok=false; if(st.time){ G.tutT+=dt; ok=G.tutT>st.time; } else if(st.ok(th,br,s,pl)){ G.tutT+=dt; ok=G.tutT>=(st.hold||.25); } else G.tutT=0;
  if(ok){ G.tut++; G.tutT=0; Sfx.note(880); showTut(); if(G.tut>=TUT.length) G.tut=-1; } }
function updateHints(){ if(G.tut>=0&&G.tut<TUT.length) return; const H=G.hints;
  if(!H.boost&&G.light>=5){ H.boost=1; toast(isTouch?'5 Funken! Tippe ✦ für einen Lichtstoß':'5 Funken! Leertaste = Lichtstoß'); }
  else if(!H.map&&G.mission>=2){ H.map=1; toast(isTouch?'Tipp: 🗺 oben zeigt die große Karte':'Tipp: K zeigt die große Karte mit beiden Städten'); }
  else if(!H.drift&&G.playT>90){ H.drift=1; toast(isTouch?'Tipp: Bremsen und Lenken zugleich = Driften':'Tipp: Umschalt-Taste = Handbremse zum Driften. Lange Drifts bringen Funken!'); }
  else if(!H.photo&&G.mission>=1&&photosTaken()===0&&G.playT>200){ H.photo=1; toast('Tipp: Lila Kreise sind Miras Fotoplätze. Dort gibt es Lackierungen.'); } }
