/* ===== Side quests, rewards, learning by playing =====
   - Miras Fotoplätze: 8 Orte in beiden Städten. Anhalten = Foto fürs Album.
   - Lackierungen für Fidèle: freigeschaltet durch Fotos (L oder Pausemenü zum Wechseln).
   - Steuerung lernen beim Fahren: kleine Aufgaben statt Texttafel. */
const XY=(city,i,j)=>({x:CITY[city].cx+i*OW.P,z:CITY[city].cz+j*OW.P});
const PHOTO_SPOTS=[
 {id:'kirchberg',name:'Die Glastürme',at:()=>XY('lux',3,-2),w:'mira',t:'Glas, so weit man schaut. Hier spiegelt sich sogar die Dunkelheit.'},
 {id:'park',name:'Der Stadtpark',at:()=>XY('lux',1,1),w:'mira',t:'Mein Vater hat mir hier Fahrradfahren beigebracht. Halt kurz, ich will die Bäume.'},
 {id:'west',name:'Das Westviertel',at:()=>XY('lux',-4,0),w:'leo',t:'Hier hat Opa sein erstes Brot verkauft. Mach ein Foto, für ihn.'},
 {id:'gasse',name:'Die Altstadtgasse',at:()=>XY('lux',-1,-1),w:'mira',t:'Kopfsteinpflaster und gelbes Licht. Das ist Luxemburg, wie ich es liebe.'},
 {id:'grenze',name:'Die Grenze',at:()=>({x:990,z:0}),w:'mira',t:'Ein Foto genau auf der Grenze. Ein Bein in jedem Land.'},
 {id:'ufo',name:'Das UFO',at:()=>LM.ufo?{x:LM.ufo.x,z:LM.ufo.z-42}:XY('ehv',2,2),w:'leo',t:'Ist das gelandet oder war das schon immer hier?'},
 {id:'strijp',name:'Die alten Fabrikhallen',at:()=>XY('ehv',-3,-2),w:'mira',t:'Hier haben sie früher Glühbirnen gebaut. Passt irgendwie, oder?'},
 {id:'ehvpark',name:'Der Park am Stadtrand',at:()=>XY('ehv',2,-3),w:'mira',t:'Endlich mal Grün. Bleib stehen, das Licht zwischen den Bäumen ist perfekt.'}];
const PAINTS=[
 {name:'Fidèle-Weiß',col:null,need:0},
 {name:'Belval-Rost',col:[.42,.16,.08],need:2},
 {name:'Pont-Violet-Lila',col:[.22,.07,.32],need:4},
 {name:'Mitternachtsblau',col:[.04,.07,.2],need:6},
 {name:'Lichtturm-Gold',col:[.62,.44,.14],need:8}];
let VAN_PAINT=[];
function buildPaints(){ const w=BMAT.paint_white[1]; VAN_PAINT=PAINTS.map(p=>!p.col?VAN_P:VAN_P.map(q=>(q[8]===w[0]&&q[9]===w[1]&&q[10]===w[2])?Object.assign(q.slice(),{8:p.col[0],9:p.col[1],10:p.col[2]}):q)); }
function vanPaintParts(){ return VAN_PAINT[G.paint|0]||VAN_P; }
function photosTaken(){ return (G.photos||(G.photos=[])).length; }
function paintUnlocked(k){ return photosTaken()>=PAINTS[k].need; }
function cyclePaint(){ if(G.state!=='drive'&&G.state!=='pause') return; const n=PAINTS.length; let k=G.paint|0;
  for(let s=1;s<=n;s++){ const c=(k+s)%n; if(paintUnlocked(c)){ k=c; break; } }
  if(k===(G.paint|0)){ toast('Noch keine weitere Lackierung. Macht Fotos an Miras Fotoplätzen.'); return; }
  G.paint=k; toast('Fidèle trägt jetzt: '+PAINTS[k].name); Audio_.chime(); updatePaintBtn(); }
function updatePaintBtn(){ const b=$('btnPaint'); if(b) b.textContent='Lackierung: '+PAINTS[G.paint|0].name; }
/* called every frame while driving */
function updatePhotos(dt,pl){ const got=G.photos||(G.photos=[]);
  for(const s of PHOTO_SPOTS){ if(got.includes(s.id)) continue; const p=s.at(); if(!p) continue; const d=Math.hypot(p.x-pl.x,p.z-pl.z);
    if(d<55&&!(G.spotHint||(G.spotHint={}))[s.id]){ G.spotHint[s.id]=1; toast('📷 Fotoplatz in der Nähe: '+s.name+'. Kurz anhalten.'); }
    if(d<14&&Math.abs(pl.v)<2.5){ got.push(s.id); G.flash=.7; Audio_.chime(); bark(s.w,s.t); G.barkT=Math.max(G.barkT,15);
      const n=got.length; setTimeout(()=>{ toast('📷 Foto '+n+' von '+PHOTO_SPOTS.length+': '+s.name); },1200);
      const un=PAINTS.find(q=>q.need===n); if(un) setTimeout(()=>{ toast('Neue Lackierung für Fidèle: '+un.name+(isTouch?' (Pause → Lackierung)':' (Taste L)')); Audio_.chime(); },3600);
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
