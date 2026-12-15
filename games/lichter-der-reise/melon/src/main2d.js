/* ===== Start: melonJS-Anwendung, Spielszene, Knöpfe ===== */
class PlayStage extends me.Stage{
 onResetEvent(app){ STAGE=this; const w=app.world;
  w.addChild(new GroundLayer(),1); w.addChild(new CarLayer(),20); w.addChild(new TopLayer(),30);
  FX.init(w); makeLights(w);
  app.viewport.setBounds(X(WORLD.x0),X(WORLD.z0),X(WORLD.x1-WORLD.x0),X(WORLD.z1-WORLD.z0));
  app.viewport.follow(CAMT,app.viewport.AXIS.BOTH,.14);
  // die Spielschleife hängt an melonJS: jedes Bild ruft die Welt update() auf
  const ticker=new me.Renderable(0,0,1,1); ticker.alwaysUpdate=true; ticker.update=dt=>{ tick(dt); return true; }; ticker.draw=()=>{}; w.addChild(ticker,0); } }

async function boot(){
  bindUI(); if(isTouch){ document.body.classList.add('touch'); UI.keysInfo.textContent='Tasten am Rand: lenken, Gas, Bremse, ✦ Lichtstoß, ⇄ Auto wechseln, 🗺 Karte'; }
  UI.loadInfo.textContent='Welt wird gebaut …';
  buildWorld(); buildHash(); spawnSparks(); spawnTraffic(); bakeMap(); loadPhotoImgs();
  const opt={parent:'screen',scaleMethod:'flex',scaleTarget:$('stage'),renderer:/canvas/.test(location.search)?me.video.CANVAS:/webgl/.test(location.search)?me.video.WEBGL:me.video.AUTO,backgroundColor:MODE3D?'#cfe9ff':'#a8dc7a',antiAlias:true,subPixel:!MODE3D,powerPreference:'high-performance'};
  if(MODE3D) opt.cameraClass=me.Camera3d; // die Entscheidung für 3D: melonJS bekommt eine perspektivische Kamera
  const app=new me.Application(960,540,opt);
  await app.init(); APP=app;
  // ohne Grafikkarten-Tiefenpuffer (nur Canvas) geht kein 3D: dann automatisch die flache Ansicht
  if(MODE3D&&!app.renderer.supportsDepthBuffer){ location.replace(location.pathname+'?2d'); return; }
  if(!MODE3D) me.event.on(me.event.CANVAS_ONRESIZE,()=>{ app.viewport.setBounds(X(WORLD.x0),X(WORLD.z0),X(WORLD.x1-WORLD.x0),X(WORLD.z1-WORLD.z0)); });
  bindKeys(); bindTouch();
  if(MODE3D){ use3d(); document.body.classList.add('v3d'); } else { const a=$('lnkView'); if(a){ a.textContent='3D-Ansicht'; a.href=location.pathname; } }
  me.state.set(me.state.PLAY,MODE3D?new PlayStage3D():new PlayStage()); me.state.change(me.state.PLAY);
  // Startbild im Hintergrund: Fidèle wartet vor der Belval Plaza
  placeAtStart(); G.state='title'; G.hour=19.2;
  const rn=app.renderer.type||app.renderer.constructor.name; UI.loadInfo.textContent='melonJS '+(me.version||'')+' · '+(MODE3D?'3D':'2D')+' · Grafik: '+rn;
  const sv=loadSave(); UI.btnCont.hidden=!(sv&&sv.mission>=0);
  UI.btnNew.onclick=()=>{ Music.start(); startGame(); };
  UI.btnCont.onclick=()=>{ Music.start(); continueGame(loadSave()); };
  UI.btnMapClose.onclick=closeMap; UI.btnResume.onclick=closePause; UI.btnPaint.onclick=()=>{ cyclePaint(); renderAlbum(UI.pauseAlbum); };
  UI.btnMute.onclick=()=>{ toggleMute(); UI.btnMute.textContent=muted?'🔇 Ton ist aus':'🔊 Ton ist an'; };
  UI.btnRestart.onclick=()=>{ UI.pauseO.hidden=true; startGame(); };
  UI.btnFree.onclick=freeRoam; UI.btnAgain.onclick=()=>{ UI.endO.hidden=true; startGame(); };
  UI.btnRethink.onclick=()=>{ UI.endO.hidden=true; G.state='talk'; LM.lit=false; say(STORY.finale.slice(-1)); };
  UI.dlgBox.addEventListener('click',advance);
  UI.mapO.addEventListener('click',e=>{ if(e.target===UI.mapO) closeMap(); });
  window.__ready=true; }
function placeAtStart(){ const b=LM.belval; G.player=newCar('fidele',b.x+6,b.z,Math.PI); G.parked=newCar('smaragd',b.x-10,b.z+3.5,Math.PI); updateCarName(); }
function resetRun(){ G.playT=0; G.light=0; G.total=0; G.boosts=0; G.hits=0; G.mission=-1; G.event=null; G.flags={}; G.lastCh=0; G.photos=[]; G.paint=0; G.hints={}; G.spotHint={}; G.trialHint={}; G.trial=null;
  G.skids=[]; G.boostTrail=[]; G.embers=[]; LM.lit=false; spawnSparks(); }
function startGame(){ UI.title.hidden=true; resetRun(); placeAtStart(); G.hour=18.6; G.state='talk'; showHud(false);
  say(STORY.prologue,()=>{ nextMission(); tutStart(); }); }
function continueGame(s){ UI.title.hidden=true; resetRun(); if(!s){ startGame(); return; }
  G.mission=s.mission-1; G.light=s.light||0; G.total=s.total||0; G.boosts=s.boosts||0; G.flags=s.flags||{}; G.photos=s.photos||[]; G.paint=s.paint||0; G.hour=s.hour||19; LM.lit=!!s.lit;
  placeAtStart(); G.player.kind=s.car||'fidele'; G.parked.kind=G.player.kind==='fidele'?'smaragd':'fidele'; G.player.x=s.x; G.player.z=s.z; G.player.h=s.h||0; G.parked.x=s.x-6; G.parked.z=s.z+4; collide(G.parked,2); updateCarName();
  G.tut=-1; G.hints={boost:1,map:1}; nextMission(); toast('Willkommen zurück! '+G.light+' Funken im Glas.'); }
boot().catch(e=>{ console.error(e); const el=document.getElementById('loadInfo'); if(el) el.textContent='Fehler beim Start: '+e.message; window.__err=String(e.stack||e); });
