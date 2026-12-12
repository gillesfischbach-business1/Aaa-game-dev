/* ===== Quiet moments, string lights that stay, and small life in the world =====
   - Stille Momente: five beautiful places. Stop there, and the camera slowly circles the car while Léo and Mira talk. +5 sparks each.
   - Lichterketten: every finished chapter leaves strings of lights over the streets of its district. The world remembers the journey.
   - Fireflies at night over grass and water, flocks of birds by day. Both follow the detail level and cost a few dozen tiny objects. */
const QUIET_SPOTS=[
 {id:'bruecke',name:'Auf der Bogenbrücke',at:()=>LM.bridge,
  day:[['mira','Halt mal kurz. Hör mal, wie still das Tal ist.'],['leo','Als ob die ganze Stadt den Atem anhält.']],
  night:[['mira','Von hier oben sieht die Altstadt aus wie ein Schmuckkästchen.'],['leo','Und wir zwei mittendrin. Bleib noch einen Moment.']]},
 {id:'felder',name:'Zwischen den Feldern',at:()=>({x:700,z:-5}),
  day:[['leo','Riechst du das? Frisch gemähtes Gras.'],['mira','Wie in den Sommerferien bei meiner Oma.']],
  night:[['mira','Mach mal das Licht aus. Siehst du die Glühwürmchen?'],['leo','Sie leuchten nur für uns. Glaub ich jedenfalls.']]},
 {id:'windrad',name:'Bei den Windrädern',at:()=>({x:1240,z:5}),
  day:[['mira','Die Windräder winken uns zu.'],['leo','Fünf Minuten. Die A-Route läuft uns nicht weg.']],
  night:[['leo','Die roten Lichter oben auf den Windrädern. Wie ein langsamer Herzschlag.'],['mira','Unser Herzschlag. Zwischen zwei Städten.']]},
 {id:'kanal',name:'Die Kanalbrücke',at:()=>({x:CITY.ehv.cx+2*OW.P,z:(CANAL.z0+CANAL.z1)/2}),
  day:[['mira','Hier lag Noémies Boot. Genau hier, glaube ich.'],['leo','Dann sagen wir kurz Hallo.']],
  night:[['mira','Schau, die Lichter tanzen auf dem Wasser.'],['leo','Eindhoven weiß, wie man leuchtet.']]},
 {id:'platz',name:'Am Brunnen',at:()=>{ const q=PLACES.squares[0]; return q?{x:q.x,z:q.z-42}:null; },
  day:[['leo','Ein Marktplatz mit Brunnen. Fehlt nur noch ein Eis.'],['mira','Erdbeere. Für dich Pistazie, wie immer.']],
  night:[['mira','Hörst du den Brunnen? Sonst ist alles still.'],['leo','So möchte ich mich an diese Reise erinnern.']]}];
const QUIET_LEN=11;
function quietDone(){ return G.quietDone||(G.quietDone=[]); }
function quietReady(){ return G.state==='drive'&&G.mission>=1&&!G.event&&!G.trial&&!(G.tut>=0&&G.tut<TUT.length)&&G.camMode==='chase'; }
/* called every frame while driving */
function updateQuiet(dt,pl,th,br){ tickLitChapters();
  const Q=G.quiet;
  if(Q){ Q.t+=dt;
    if(!Q.l1&&Q.t>.7){ Q.l1=1; bark(Q.lines[0][0],Q.lines[0][1]); G.barkT=Math.max(G.barkT,25); }
    if(!Q.l2&&Q.t>5.4){ Q.l2=1; bark(Q.lines[1][0],Q.lines[1][1]); }
    if(!Q.gift&&Q.t>2){ Q.gift=1; G.light+=5; G.total+=5; hudPop('light'); Audio_.chime(); const n=quietDone().length; toast('✦ Stiller Moment '+n+' von '+QUIET_SPOTS.length+': '+Q.s.name+' · +5 Funken'); }
    if(Q.t>QUIET_LEN||(Q.t>3&&(th>0||br>0))) endQuiet();
    return; }
  if(!quietReady()) return;
  const M=MISSIONS[G.mission], tg=M&&!M.collect&&M.target?M.target():null;
  for(const s of QUIET_SPOTS){ if(quietDone().includes(s.id)) continue; const p=s.at(); if(!p) continue; const d=Math.hypot(p.x-pl.x,p.z-pl.z);
    if(tg&&Math.hypot(tg.x-p.x,tg.z-p.z)<40) continue; // never in the way of the story
    if(d<60&&!(G.quietHint||(G.quietHint={}))[s.id]){ G.quietHint[s.id]=1; toast('✦ Ein stiller Moment: '+s.name+'. Halt an und atme durch.'); }
    if(d<12&&Math.abs(pl.v)<.6){ G.quietStill=(G.quietStill||0)+dt; if(G.quietStill>2.2){ G.quietStill=0; startQuiet(s,pl); } return; } }
  G.quietStill=0; }
function startQuiet(s,pl){ quietDone().push(s.id); const night=envCur.lamps>.5;
  G.quiet={s,t:0,lines:night?s.night:s.day,a0:G.camYaw,x:pl.x,z:pl.z}; G.camMode='quiet'; UI.hud.hidden=true; UI.touch.classList.remove('on'); Audio_.chime(); setTimeout(autosave,600); }
function endQuiet(){ G.quiet=null; if(G.camMode==='quiet') G.camMode='chase'; UI.hud.hidden=false; UI.touch.classList.toggle('on',isTouch);
  if(quietDone().length===QUIET_SPOTS.length&&!G.quietAll){ G.quietAll=1; setTimeout(()=>bark('mira','Alle stillen Momente gesammelt. Die schönsten Fotos sind die, die man nicht macht.'),1200); } }
/* camera for a quiet moment: a slow half circle around the car, rising a little, with a wider view */
function quietCam(cam,pl){ const Q=G.quiet, k=smooth(clamp(Q.t/QUIET_LEN,0,1)), a=Q.a0+.6+k*1.9, r=lerp(8,12.5,k);
  cam.pos=[pl.x+Math.sin(a)*r,lerp(2.1,4.4,k),pl.z+Math.cos(a)*r]; cam.tgt=[pl.x-Math.sin(Q.a0)*6,lerp(1.6,2.6,k),pl.z-Math.cos(Q.a0)*6]; cam.fov=52; }
function drawQuietSpots(g,rel,z){ if(G.mission<1) return; for(const s of QUIET_SPOTS){ if(quietDone().includes(s.id)) continue; const p=s.at(); if(!p) continue; const q=rel(p.x,p.z), r=5/z;
  g.fillStyle='#fff6e0'; g.beginPath(); g.moveTo(q[0],q[1]-r); g.lineTo(q[0]+r*.7,q[1]); g.lineTo(q[0],q[1]+r); g.lineTo(q[0]-r*.7,q[1]); g.closePath(); g.fill(); } }

/* ---------- string lights that stay after each chapter ---------- */
const LIT_CH=[null,{name:'Belval',at:()=>LM.belval,cols:[[1,.55,.2],[1,.7,.35],[1,.42,.12]]},
 {name:'Die Altstadt',at:()=>LM.bar,cols:[[.7,.3,1],[.35,.45,1],[1,.75,.45]]},
 {name:'Das Viertel am Kanal',at:()=>LM.canal,cols:[[1,.85,.6],[.45,.85,1],[1,.75,.45]]},
 {name:'Eindhoven um den Lichtturm',at:()=>LM.glow,cols:[[1,.8,.35],[1,.5,.6],[.6,.8,1],[1,.95,.7]]}];
let GARL=null;
function buildGarlands(){ GARL=[]; for(let ch=1;ch<LIT_CH.length;ch++){ const A=LIT_CH[ch].at(); if(!A) continue;
  const near=roadsList.filter(r=>!r.osm&&Math.max(r.x1-r.x0,r.z1-r.z0)>=40&&Math.max(r.x1-r.x0,r.z1-r.z0)<200).map(r=>({r,d:Math.hypot((r.x0+r.x1)/2-A.x,(r.z0+r.z1)/2-A.z)})).filter(e=>e.d<300).sort((a,b)=>a.d-b.d).slice(0,7);
  for(const {r} of near){ const ax=(r.x1-r.x0)>(r.z1-r.z0), L=ax?r.x1-r.x0:r.z1-r.z0, hw=(ax?r.z1-r.z0:r.x1-r.x0)/2, cx=(r.x0+r.x1)/2, cz=(r.z0+r.z1)/2;
    for(const f of (L>70?[-.25,.25]:[0])) GARL.push({ch,ax,hw:hw+.5,x:ax?cx+f*L:cx,z:ax?cz:cz+f*L}); } } }
function chapterDone(ch){ let last=-1; for(let i=0;i<MISSIONS.length;i++) if(MISSIONS[i].ch===ch) last=i; return G.mission>last||(ch===4&&!!LM.lit); }
function litChapters(){ let n=0; for(let c=1;c<LIT_CH.length;c++) if(chapterDone(c)) n++; return n; }
function tickLitChapters(){ const n=litChapters(); if(G.litSeen===undefined){ G.litSeen=n; return; }
  if(n>G.litSeen){ G.litSeen=n; let ch=1; for(let c=1;c<LIT_CH.length;c++) if(chapterDone(c)) ch=c;
    setTimeout(()=>toast('✨ '+LIT_CH[ch].name+' leuchtet jetzt für euch: Lichterketten über den Straßen'),2500); } }
function drawGarlands(t,lampK,pl){ if(!GARL) buildGarlands(); let nl=0; const em=2.2+8*lampK;
  for(const g of GARL){ if(!chapterDone(g.ch)) continue; const d=Math.hypot(g.x-pl.x,g.z-pl.z); if(d>190) continue; const cols=LIT_CH[g.ch].cols;
    for(const e of [-1,1]){ const px=g.ax?g.x:g.x+e*g.hw, pz=g.ax?g.z+e*g.hw:g.z; P(MESHIDX.cylY,px,3.3,pz,0,.09,6.6,.09,MAT.STD+.5,.06,.06,.07,.8); }
    const N=d<90?15:9; for(let k=0;k<N;k++){ const u=k/(N-1)*2-1, q=u*g.hw, y=6.3-(1-u*u)*1.1, c=cols[k%cols.length], fl=.85+.15*Math.sin(t*2.2+k*1.7+g.x);
      P(MESHIDX.sphLo,g.ax?g.x:g.x+q,y,g.ax?g.z+q:g.z,0,.2,.2,.2,MAT.EMI,c[0],c[1],c[2],em*fl); }
    if(lampK>.3&&d<110&&nl<6){ nl++; const c=cols[0]; Lt(g.x,5.4,g.z,c[0]*26*lampK,c[1]*26*lampK,c[2]*26*lampK,15); } } }

/* ---------- small life: fireflies at night, birds by day ---------- */
const hf=v=>{ const s=Math.sin(v*127.1+311.7)*43758.5453; return s-Math.floor(s); };
/* ground height where fireflies may dance (grass, meadows, the valley, the parks), or null over streets and houses */
function greenAt(x,z){ const M=MOTORWAY, V=VALLEY;
  if(x>M.x0+12&&x<M.x1-12&&Math.abs(z)>M.hw+2.5&&Math.abs(z)<120) return 0;
  if(x>V.x0+4&&x<V.x1-4&&z>V.z0&&z<V.z1) return V.floor;
  for(const [key,i,j] of [['lux',1,1],['ehv',2,-3]]){ const C=CITY[key], x0=C.cx+i*OW.P+OW.W/2+1, z0=C.cz+j*OW.P+OW.W/2+1; if(x>x0&&x<x0+OW.P-OW.W-2&&z>z0&&z<z0+OW.P-OW.W-2) return .1; }
  return null; }
function drawLife(t,E,pl){ const dl=detailLevel(); if(!dl) return;
  const night=clamp((E.lamps-.4)/.5,0,1), day=clamp(1-E.lamps*1.5,0,1)*(1-(E.rain||0));
  if(night>0){ const n=dl>1?46:24;
    for(let i=0;i<n;i++){ const life=6.5, ti=t+hf(i)*life, cyc=Math.floor(ti/life), u=(ti/life)-cyc, h1=hf(i*1.7+cyc*3.3), h2=hf(i*2.9+cyc*7.1), h3=hf(i*5.1+cyc*1.3);
      const a=h2*6.283, d=7+h1*36; let x=pl.x+Math.cos(a)*d, z=pl.z+Math.sin(a)*d; const gy=greenAt(x,z); if(gy===null) continue;
      x+=Math.sin(t*.6+i*1.3)*.9; z+=Math.cos(t*.5+i*2.1)*.9; const y=gy+.5+h3*1.9+Math.sin(t*.8+i)*.35;
      const blink=Math.pow(Math.max(0,Math.sin(t*(1.4+h3*1.2)+i*2.3)),4), fade=Math.sin(u*Math.PI);
      P(MESHIDX.sphLo,x,y,z,0,.07,.07,.07,MAT.EMI,.75,1,.32,(1.2+10*blink)*fade*night); } }
  if(day>0){ const flocks=dl>1?2:1, fx=-Math.sin(G.camYaw), fz=-Math.cos(G.camYaw);
    for(let f=0;f<flocks;f++){ const per=48, k=Math.floor((t+f*21)/per), h1=hf(k*3.7+f*11), h2=hf(k*1.3+f*5);
      if(!G.birdA||G.birdA[f]===undefined||G.birdK[f]!==k){ G.birdA=G.birdA||[]; G.birdK=G.birdK||[]; G.birdK[f]=k; const side=(h1-.5)*2;
        G.birdA[f]={x:pl.x+fx*(110+h2*80)-fz*side*70,z:pl.z+fz*(110+h2*80)+fx*side*70,y:32+h1*22,r:28+h2*26,w:(h1<.5?1:-1)*(.16+h2*.08)}; }
      const A=G.birdA[f], ph=(t+f*21)%per, vis=clamp(ph/4,0,1)*clamp((per-ph)/4,0,1);
      if(vis<=0) continue;
      for(let b=0;b<9;b++){ const lag=b*.09, row=Math.ceil(b/2), sdb=b%2?1:-1, ang=(t-lag*4)*A.w+f*2;
        const cx=A.x+Math.cos(ang)*A.r, cz=A.z+Math.sin(ang)*A.r, hd=Math.atan2(-Math.sin(ang)*A.w,Math.cos(ang)*A.w), dx=Math.sin(hd), dz=Math.cos(hd);
        const bx=cx-dx*row*1.6+dz*sdb*row*1.3, bz=cz-dz*row*1.6-dx*sdb*row*1.3, by=A.y+Math.sin(t*.7+b)*.6, ry=hd+Math.PI/2, rxv=Math.cos(hd), rzv=-Math.sin(hd);
        const flap=Math.sin(t*(8+b*.4)+b*1.7)*.55*vis, col=.06;
        P(MESHIDX.box,bx,by,bz,hd,.1,.07,.32,MAT.STD+.8,col,col,col+.01,0);
        for(const s of [-1,1]){ const wx=bx+rxv*s*.3*Math.cos(flap), wz=bz+rzv*s*.3*Math.cos(flap), wy=by+.3*Math.sin(flap);
          P(MESHIDX.box,wx,wy,wz,hd,.6*vis,.025,.2,MAT.STD+.8,col,col,col+.01,0,0,s*flap); } } } } }
