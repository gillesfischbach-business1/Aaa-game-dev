/* ===== Die Welt in 2D (von oben gesehen) =====
   Alle Maße in Metern, wie in der WebGPU-Fassung: x nach rechts (Osten), z nach unten (Süden).
   Gezeichnet wird mit S Pixeln pro Meter. Luxemburg liegt links, Eindhoven rechts, dazwischen die A-Route der Lichter.
   Die Namen LM, MOTORWAY usw. sind dieselben wie im 3D-Spiel, damit story.js unverändert mitlaufen kann. */
const S=8;                                   // Pixel pro Meter
const RW=12;                                  // Straßenbreite in Metern
const WORLD={x0:-560,x1:2360,z0:-420,z1:420};
const MOTORWAY={x0:414,x1:1570,hw:11};
const LM={};
const ROADS=[], ZONES=[], WATER=[], BLDG=[], SOLID=[], TREES=[], LAMPS=[], DECO=[], BIRDS=[];
const NODES=[], EDGES=[];                      // Straßennetz für Verkehr und Navigation
let wseed=7;
function wr(){ wseed=(wseed+0x6D2B79F5)|0; let t=wseed; t=Math.imul(t^t>>>15,t|1); t^=t+Math.imul(t^t>>>7,t|61); return ((t^t>>>14)>>>0)/4294967296; }
const wrr=(a,b)=>a+(b-a)*wr();
const wpick=a=>a[Math.floor(wr()*a.length)];
const clamp=(v,a,b)=>v<a?a:v>b?b:v;

/* ---------- Farbpaletten: bonbonbunt, aber jede Stadt mit eigenem Charakter ---------- */
const PAL={
 alt:{walls:['#ffd6a5','#fdffb6','#ffadad','#caffbf','#bde0fe','#ffc6ff','#f1e3c8'],roofs:['#e76f51','#d1495b','#c8553d','#8d5a97','#f4a261']},
 lux:{walls:['#e9edc9','#fefae0','#d8e2dc','#ffe5d9','#cdeac0','#f8edeb'],roofs:['#6d6875','#b5838d','#577590','#4d908e','#9a8c98']},
 kirch:{walls:['#a2d2ff','#bde0fe','#cdb4db','#90e0ef'],roofs:['#48cae4','#5e60ce','#7400b8','#0096c7']},
 belval:{walls:['#e5989b','#b56576','#c9ada7','#d4a373'],roofs:['#7f5539','#6d4c41','#9c6644','#5e503f']},
 ehv:{walls:['#e07a5f','#c8553d','#bc6c25','#dda15e','#f2cc8f'],roofs:['#3d405b','#6b4226','#81b29a','#264653']},
 strijp:{walls:['#adb5bd','#ced4da','#c9ada7'],roofs:['#6c757d','#495057','#e63946']}
};

/* ---------- Straßenraster ---------- */
const LUX_Z=[-360,-270,-180,-90,0,90,180,270,360];
const WEST_X=[-500,-410,-320,-230,-166];
const EAST_X=[-74,0,80,160,240,320,414];
const EHV_X=[1570,1650,1730,1810,1890,1970,2050,2130,2210,2290];
const EHV_Z=[-320,-240,-160,-80,0,80,160,240,320];
const VALLEY={x0:-160,x1:-80,rx0:-134,rx1:-106};
const CANAL={z0:30,z1:50,x0:1576,x1:2284};

function nodeAt(x,z){ for(const n of NODES) if(Math.abs(n.x-x)<1&&Math.abs(n.z-z)<1) return n; const n={x,z,id:NODES.length,e:[]}; NODES.push(n); return n; }
function road(x0,z0,x1,z1,kind){ // eine gerade Straße von Kreuzung zu Kreuzung
  const a=nodeAt(x0,z0), b=nodeAt(x1,z1); const e={a,b,kind}; EDGES.push(e); a.e.push(e); b.e.push(e);
  const h=(kind==='motorway'?MOTORWAY.hw:RW/2);
  ROADS.push({x0:Math.min(x0,x1)-h,z0:Math.min(z0,z1)-h,x1:Math.max(x0,x1)+h,z1:Math.max(z0,z1)+h,kind,hor:z0===z1}); }
function grid(xs,zs,kind,skip){ for(let i=0;i<xs.length;i++) for(let j=0;j<zs.length;j++){
  if(i+1<xs.length&&!(skip&&skip(xs[i],zs[j],xs[i+1],zs[j]))) road(xs[i],zs[j],xs[i+1],zs[j],kind(xs[i]+1,zs[j]));
  if(j+1<zs.length&&!(skip&&skip(xs[i],zs[j],xs[i],zs[j+1]))) road(xs[i],zs[j],xs[i],zs[j+1],kind(xs[i],zs[j]+1)); } }

/* ---------- Bausteine ---------- */
function house(x0,z0,x1,z1,h,pal,style){ const b={x0,z0,x1,z1,h,wall:wpick(pal.walls),roof:wpick(pal.roofs),style:style||'house',win:wr()<.7,seed:wr()}; BLDG.push(b); SOLID.push(b); return b; }
function tree(x,z,s,kind){ TREES.push({x,z,s:s||wrr(2.2,3.6),kind:kind||(wr()<.18?'pine':'round'),ph:wr()*6,col:wpick(['#52b788','#40916c','#74c69d','#2d6a4f','#95d5b2'])}); }
function lamp(x,z){ LAMPS.push({x,z}); }
function zone(x0,z0,x1,z1,col,kind){ ZONES.push({x0,z0,x1,z1,col,kind}); }

function fillBlock(x0,z0,x1,z1,d){ // ein Häuserblock zwischen vier Straßen
  const m=RW/2+2.5; x0+=m; z0+=m; x1-=m; z1-=m; const w=x1-x0, hgt=z1-z0;
  if(d==='alt'){ zone(x0-2,z0-2,x1+2,z1+2,'#efe0c8','cobble'); // enge bunte Reihenhäuser am Blockrand, Innenhof mit Baum
    for(let x=x0;x<x1-4;){ const ww=Math.min(wrr(6,10),x1-x); house(x,z0,x+ww,z0+wrr(10,13),wrr(10,16),PAL.alt); house(x,z1-wrr(10,13),x+ww,z1,wrr(10,16),PAL.alt); x+=ww; }
    const cx=(x0+x1)/2, cz=(z0+z1)/2; tree(cx,cz,3.4);
    if(wr()<.75){ for(let k=0;k<3;k++) DECO.push({t:'umbrella',x:cx+wrr(-w*.3,w*.3),z:cz+wrr(10,hgt*.3),col:wpick(['#ff70a6','#70d6ff','#ffd670','#80ed99','#c77dff'])}); }
    else DECO.push({t:'market',x:cx,z:cz+12});
    return; }
  if(d==='kirch'){ zone(x0-2,z0-2,x1+2,z1+2,'#d9f0ff','plaza'); const n=wr()<.5?1:2;
    for(let k=0;k<n;k++){ const cx=x0+w*(n===1?.5:(k?.72:.28)), cz=z0+hgt*(n===1?.5:(k?.65:.35)), s=n===1?wrr(20,26):wrr(13,17); house(cx-s,cz-s*.8,cx+s,cz+s*.8,wrr(40,70),PAL.kirch,'glass'); }
    tree(x0+3,z1-3,2.4); tree(x1-3,z0+3,2.4); return; }
  if(d==='park'){ zone(x0-3,z0-3,x1+3,z1+3,'#95d5b2','park'); for(let k=0;k<14;k++) tree(wrr(x0+3,x1-3),wrr(z0+3,z1-3)); DECO.push({t:'bench',x:(x0+x1)/2,z:z1-4}); return; }
  if(d==='field'){ return; }
  const pal=PAL[d]||PAL.lux; const tall=d==='lux'?[12,22]:d==='ehv'?[9,15]:[8,14];
  if(d==='strijp'){ zone(x0-2,z0-2,x1+2,z1+2,'#d6ccc2','plaza'); house(x0+2,z0+4,x1-2,z0+hgt*.55,16,pal,'saw'); house(x0+4,z0+hgt*.68,x0+w*.45,z1-2,12,pal,'saw'); DECO.push({t:'crate',x:x1-10,z:z1-8}); return; }
  if(d==='belval'){ zone(x0-2,z0-2,x1+2,z1+2,'#d8c3a5','plaza'); house(x0+2,z0+2,x0+w*.55,z0+hgt*.6,14,pal,'hall'); house(x0+w*.65,z0+6,x1-2,z1-12,10,pal); return; }
  // Standard: 2-4 Häuser, dazwischen Gärten
  zone(x0-2,z0-2,x1+2,z1+2,d==='ehv'?'#e9d8c4':'#dfe7c9','yard');
  const cols=wr()<.5?2:3; const cw=w/cols;
  for(let c=0;c<cols;c++){ const bx0=x0+c*cw+1.5, bx1=x0+(c+1)*cw-1.5;
    if(wr()<.82) house(bx0,z0,bx1,z0+hgt*wrr(.32,.44),wrr(tall[0],tall[1]),pal,d==='ehv'?'brick':'house');
    if(wr()<.82) house(bx0,z1-hgt*wrr(.32,.44),bx1,z1,wrr(tall[0],tall[1]),pal,d==='ehv'?'brick':'house');
    else tree((bx0+bx1)/2,z1-6); }
  if(wr()<.7) tree(x0+w*wrr(.2,.8),(z0+z1)/2,2.6); }

function district(x,z){
  if(x<VALLEY.x0){ if(z>150) return 'belval'; return 'lux'; }
  if(x<414){ if(x<160&&z<40) return 'alt'; if(x>=240&&z<-170) return 'kirch'; if(x>=160&&x<320&&z>80&&z<280) return 'park'; return 'lux'; }
  if(x<1570) return 'field';
  if(x<1730&&z<-150) return 'strijp';
  return 'ehv'; }

/* ---------- Sonderorte aus der Geschichte ---------- */
function special(){
  // Belval: Hochöfen und die Plaza
  zone(-494,186,-316,354,'#c9b79c','plaza');
  for(const [x,z] of [[-450,230],[-372,232],[-410,312]]){ const f={x0:x-14,z0:z-14,x1:x+14,z1:z+14,h:46,wall:'#8d5b4c',roof:'#5c3d2e',style:'furnace',seed:wr()}; BLDG.push(f); SOLID.push(f); }
  DECO.push({t:'pipe',x0:-450,z0:230,x1:-372,z1:232},{t:'pipe',x0:-372,z0:232,x1:-410,z1:312});
  LM.furnace={x:-365,z:180};
  zone(-304,186,-236,264,'#f1d5b5','plaza'); DECO.push({t:'fountain',x:-270,z:225}); LM.belval={x:-270,z:180};
  for(let k=0;k<6;k++) BIRDS.push({x:-270+wrr(-20,20),z:225+wrr(-20,20),hx:0,hz:0,fly:0});
  // Das Tal mit Fluss und zwei Brücken
  zone(VALLEY.x0,WORLD.z0,VALLEY.x1,WORLD.z1,'#7fb77e','valley');
  WATER.push({x0:VALLEY.rx0,z0:WORLD.z0,x1:VALLEY.rx1,z1:-96},{x0:VALLEY.rx0,z0:-84,x1:VALLEY.rx1,z1:264},{x0:VALLEY.rx0,z0:276,x1:VALLEY.rx1,z1:WORLD.z1});
  for(let z=WORLD.z0+10;z<WORLD.z1;z+=wrr(12,22)){ if(Math.abs(z+90)<14||Math.abs(z-270)<14) continue; tree(wrr(VALLEY.x0+4,VALLEY.rx0-5),z,wrr(2.4,3.4)); tree(wrr(VALLEY.rx1+5,VALLEY.x1-4),z+wrr(-5,5),wrr(2.4,3.4)); }
  road(-166,-90,-74,-90,'bridge'); road(-166,270,-74,270,'bridge');
  LM.bridge={x:-120,z:-90};
  // Le Pont Violet, die Bar gleich hinter der Brücke
  { const b=house(-62,-80,-30,-60,9,PAL.alt,'bar'); b.wall='#5a189a'; b.roof='#3c096c'; LM.bar={x:-46,z:-90}; }
  // Die Kathedrale
  { const c={x0:14,z0:-262,x1:66,z1:-196,h:28,wall:'#d6ccc2',roof:'#7f8c8d',style:'cathedral',seed:.5}; BLDG.push(c); SOLID.push(c); zone(6,-264,74,-186,'#e3d5ca','plaza'); LM.cathedral={x:40,z:-180}; }
  // Mauer über dem Grund (Aussicht)
  DECO.push({t:'wall',x0:-80,z0:-300,x1:-80,z1:-150}); LM.view={x:-74,z:-225};
  LM.grandrue={x:40,z:-90};
  // Kirchberg-Brunnen und Park-Teich
  WATER.push({x0:206,z0:150,x1:236,z1:176,pond:1});
  // Grenze auf der Autobahn
  DECO.push({t:'border',x:990,z:0});
  for(let x=440;x<1550;x+=wrr(30,60)){ tree(x,wrr(-60,-20),wrr(2.4,3.6)); tree(x+wrr(-10,10),wrr(20,60),wrr(2.4,3.6)); }
  for(let x=1060;x<1540;x+=110) DECO.push({t:'mill',x,z:-110+wrr(-20,20),ph:wr()*6});
  for(let x=460;x<940;x+=95) DECO.push({t:'cow',x:x+wrr(0,40),z:wrr(60,140),ph:wr()*6});
  for(let k=0;k<7;k++) zone(450+k*160,-300+wrr(-20,20),560+k*160,-150,wpick(['#f4d35e','#ee964b','#b5e48c','#d9ed92','#ffcad4']),'field');
  for(let k=0;k<7;k++) zone(450+k*160,170,570+k*160,300+wrr(-20,20),wpick(['#f4d35e','#b5e48c','#d9ed92','#ffcad4','#cdb4db']),'field');
  // Eindhoven: Bahnhof, Kanal, Glutplatz, Lichtturm, UFO
  { const st={x0:1736,z0:-232,x1:1804,z1:-178,h:14,wall:'#e9c46a',roof:'#264653',style:'station',seed:.3}; BLDG.push(st); SOLID.push(st); zone(1736,-234,1804,-166,'#ede0d4','plaza'); LM.station={x:1770,z:-160}; }
  WATER.push({x0:CANAL.x0,z0:CANAL.z0,x1:CANAL.x1,z1:CANAL.z1,canal:1});
  DECO.push({t:'boat',x:1930,z:40}); LM.canal={x:1930,z:8};
  LM.glow={x:1970,z:-120,x0:1896,z0:-154,x1:2044,z1:-86}; zone(1896,-154,2044,-86,'#ffb703','glow');
  for(let k=0;k<8;k++) BIRDS.push({x:1970+wrr(-50,50),z:-120+wrr(-25,25),hx:0,hz:0,fly:0});
  { const t={x0:2156,z0:-296,x1:2184,z1:-268,h:60,wall:'#f8f9fa',roof:'#ffd166',style:'tower',seed:.2}; BLDG.push(t); SOLID.push(t); zone(2136,-314,2204,-246,'#e0e1dd','plaza'); LM.licht={x:2170,z:-282}; }
  { const u={x0:2068,z0:178,x1:2112,z1:222,h:22,wall:'#e5e5e5',roof:'#bde0fe',style:'ufo',seed:.4}; BLDG.push(u); SOLID.push(u); zone(2056,166,2124,234,'#dee2e6','plaza'); LM.ufo={x:2090,z:200}; }
}

function buildWorld(){
  wseed=7; ROADS.length=ZONES.length=WATER.length=BLDG.length=SOLID.length=TREES.length=LAMPS.length=DECO.length=BIRDS.length=NODES.length=EDGES.length=0;
  special();
  const reserved=[[-494,186,-236,354],[6,-264,74,-186],[1736,-234,1804,-166],[1896,-154,2044,-86],[2136,-314,2204,-246],[2056,166,2124,234]];
  const isRes=(x0,z0,x1,z1)=>reserved.some(r=>x0<r[2]&&x1>r[0]&&z0<r[3]&&z1>r[1]);
  // Westufer (Belval und Westviertel)
  grid(WEST_X,LUX_Z,()=> 'street');
  // Ostufer: Altstadt mit Kopfsteinpflaster, Kirchberg, Park
  grid(EAST_X,LUX_Z,(x,z)=>(x<160&&z<40)?'cobble':'street');
  // A-Route der Lichter
  road(414,0,1570,0,'motorway');
  // Eindhoven: Glutplatz ohne die Straße mitten durch
  grid(EHV_X,EHV_Z,()=> 'street',(x0,z0,x1,z1)=>x0===1970&&x1===1970&&z0===-160&&z1===-80);
  // Blöcke füllen
  const blocks=(xs,zs)=>{ for(let i=0;i+1<xs.length;i++) for(let j=0;j+1<zs.length;j++){ const x0=xs[i],x1=xs[i+1],z0=zs[j],z1=zs[j+1];
    if(isRes(x0+8,z0+8,x1-8,z1-8)) continue; if(z0<CANAL.z1&&z1>CANAL.z0&&x0>=1570){ // Kanal-Block: Häuser nur am Rand
      fillBlock(x0,z0,x1,CANAL.z0-2+RW/2+2.5,'ehv'); fillBlock(x0,CANAL.z1+2-RW/2-2.5,x1,z1,'ehv'); continue; }
    fillBlock(x0,z0,x1,z1,district((x0+x1)/2,(z0+z1)/2)); } };
  blocks(WEST_X,LUX_Z); blocks(EAST_X,LUX_Z); blocks(EHV_X,EHV_Z);
  // Laternen an den Kreuzungen
  for(const n of NODES){ if(n.x>420&&n.x<1560) continue; lamp(n.x+RW/2+1.2,n.z+RW/2+1.2); }
  for(let x=460;x<1540;x+=80){ lamp(x,-MOTORWAY.hw-2); }
  // Bäume, die versehentlich auf Straßen stehen, entfernen
  for(let i=TREES.length-1;i>=0;i--){ const t=TREES[i]; if(onRoad(t.x,t.z,t.s)||inWater(t.x,t.z)) TREES.splice(i,1); }
  // Weltgrenze
  SOLID.push({x0:WORLD.x0-50,z0:WORLD.z0-50,x1:WORLD.x1+50,z1:WORLD.z0,inv:1},{x0:WORLD.x0-50,z0:WORLD.z1,x1:WORLD.x1+50,z1:WORLD.z1+50,inv:1},
             {x0:WORLD.x0-50,z0:WORLD.z0,x1:WORLD.x0,z1:WORLD.z1,inv:1},{x0:WORLD.x1,z0:WORLD.z0,x1:WORLD.x1+50,z1:WORLD.z1,inv:1});
  for(const w of WATER) SOLID.push({x0:w.x0,z0:w.z0,x1:w.x1,z1:w.z1,inv:1,water:1});
  buildGrid();
}
function onRoad(x,z,pad){ pad=pad||0; for(const r of ROADS) if(x>r.x0-pad&&x<r.x1+pad&&z>r.z0-pad&&z<r.z1+pad) return r; return null; }
function inWater(x,z){ for(const w of WATER) if(x>w.x0&&x<w.x1&&z>w.z0&&z<w.z1) return !onRoad(x,z); return false; }

/* ---------- Navigation: grobes Raster (8 m), Weg nur über Straßen ---------- */
const NAV={c:8,w:0,h:0,ok:null};
function buildGrid(){ NAV.w=Math.ceil((WORLD.x1-WORLD.x0)/NAV.c); NAV.h=Math.ceil((WORLD.z1-WORLD.z0)/NAV.c); NAV.ok=new Uint8Array(NAV.w*NAV.h);
  for(const r of ROADS){ const i0=Math.floor((r.x0+2-WORLD.x0)/NAV.c), i1=Math.floor((r.x1-2-WORLD.x0)/NAV.c), j0=Math.floor((r.z0+2-WORLD.z0)/NAV.c), j1=Math.floor((r.z1-2-WORLD.z0)/NAV.c);
    for(let i=i0;i<=i1;i++) for(let j=j0;j<=j1;j++) NAV.ok[j*NAV.w+i]=1; }
  const glow=LM.glow; for(let x=glow.x0;x<glow.x1;x+=4) for(let z=glow.z0;z<glow.z1;z+=4){ NAV.ok[Math.floor((z-WORLD.z0)/NAV.c)*NAV.w+Math.floor((x-WORLD.x0)/NAV.c)]=1; } }
function navCell(x,z){ let i=Math.floor((x-WORLD.x0)/NAV.c), j=Math.floor((z-WORLD.z0)/NAV.c); i=clamp(i,0,NAV.w-1); j=clamp(j,0,NAV.h-1); return [i,j]; }
function nearestOk(i,j){ if(NAV.ok[j*NAV.w+i]) return [i,j]; for(let r=1;r<20;r++) for(let di=-r;di<=r;di++) for(let dj=-r;dj<=r;dj++){ if(Math.abs(di)!==r&&Math.abs(dj)!==r) continue; const a=i+di,b=j+dj; if(a>=0&&b>=0&&a<NAV.w&&b<NAV.h&&NAV.ok[b*NAV.w+a]) return [a,b]; } return [i,j]; }
function findPath(x0,z0,x1,z1){ // Breitensuche, liefert eine Liste von Punkten (alle 8 m)
  const [si,sj]=nearestOk(...navCell(x0,z0)), [ti,tj]=nearestOk(...navCell(x1,z1)); const W=NAV.w, N=W*NAV.h;
  const prev=new Int32Array(N).fill(-1); const q=new Int32Array(N); let qh=0,qt=0; const s=sj*W+si, t=tj*W+ti; prev[s]=s; q[qt++]=s;
  while(qh<qt){ const c=q[qh++]; if(c===t) break; const ci=c%W, cj=(c-ci)/W;
    for(const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1]]){ const a=ci+di,b=cj+dj; if(a<0||b<0||a>=W||b>=NAV.h) continue; const n=b*W+a; if(prev[n]>=0||!NAV.ok[n]) continue; prev[n]=c; q[qt++]=n; } }
  if(prev[t]<0) return [];
  const out=[]; for(let c=t;c!==s;c=prev[c]){ const ci=c%W; out.push({x:WORLD.x0+(ci+.5)*NAV.c,z:WORLD.z0+((c-ci)/W+.5)*NAV.c}); if(out.length>3000) break; }
  return out.reverse(); }
