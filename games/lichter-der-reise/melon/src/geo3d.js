/* ===== 3D-Bausteine: aus den Weltdaten (world2d.js) werden echte 3D-Modelle =====
   Alles wird hier aus einfachen Formen zusammengesetzt (Kästen, Zylinder, Kegel, Kugeln), ganz ohne Modelldateien.
   Gebaut wird in Metern mit "y nach oben": (x, Höhe, z). melonJS dreht das beim Zeichnen in seine eigene Richtung
   (rightHanded:true), und die Mesh-Option scale:S macht aus Metern Bildpunkte, wie in der 2D-Fassung.
   Jede Fläche bekommt ihre eigene Farbe (vertexColors) und eine flache Normale: so entsteht der kantige Spielzeug-Look,
   den melonJS mit toonBands (Comic-Schattierung) und outlineWidth (dunkle Umrandung) noch verstärkt. */
const MODE3D=!/[?&](2d|canvas)(=|&|$)/.test(location.search); // ?2d in der Adresse schaltet auf die flache Ansicht
const V3={};
const PACK=new Map();
function pk(hex){ let v=PACK.get(hex); if(v!==undefined) return v; v=(0xFF000000|parseInt(hex.slice(1),16))>>>0; PACK.set(hex,v); return v; }
class Geo{
 constructor(){ this.v=[]; this.n=[]; this.c=[]; this.i=[]; }
 get count(){ return this.v.length/3; }
 // eine ebene Fläche aus 3 oder mehr Punkten; "inside" ist ein Punkt im Inneren, damit die Normale sicher nach außen zeigt
 face(P,col,inside){ const a=P[0], b=P[1], c=P[2];
  const ux=b[0]-a[0], uy=b[1]-a[1], uz=b[2]-a[2], vx=c[0]-a[0], vy=c[1]-a[1], vz=c[2]-a[2];
  let nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx; const l=Math.hypot(nx,ny,nz); if(l<1e-9) return; nx/=l; ny/=l; nz/=l;
  let flip=false; if(inside){ let cx=0, cy=0, cz=0; for(const p of P){ cx+=p[0]; cy+=p[1]; cz+=p[2]; } cx/=P.length; cy/=P.length; cz/=P.length;
   if(nx*(cx-inside[0])+ny*(cy-inside[1])+nz*(cz-inside[2])<0){ flip=true; nx=-nx; ny=-ny; nz=-nz; } }
  const col0=typeof col==='number'?col:pk(col), base=this.count;
  for(const p of P){ this.v.push(p[0],p[1],p[2]); this.n.push(nx,ny,nz); this.c.push(col0); }
  for(let k=1;k<P.length-1;k++){ if(flip) this.i.push(base,base+k+1,base+k); else this.i.push(base,base+k,base+k+1); } }
 // waagerechtes Rechteck auf Höhe y (Boden, Straßen, Markierungen)
 top(x0,z0,x1,z1,y,col){ if(x1-x0<.01||z1-z0<.01) return; this.face([[x0,y,z0],[x1,y,z0],[x1,y,z1],[x0,y,z1]],col,[(x0+x1)/2,y-1,(z0+z1)/2]); }
 // Kasten mit eigener Dachfarbe; ohne Boden, den sieht man nie
 box(x0,y0,z0,x1,y1,z1,side,topc,bottom){ const ins=[(x0+x1)/2,(y0+y1)/2,(z0+z1)/2]; topc=topc||side;
  this.face([[x0,y1,z0],[x1,y1,z0],[x1,y1,z1],[x0,y1,z1]],topc,ins);
  this.face([[x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0]],side,ins); this.face([[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]],side,ins);
  this.face([[x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0]],side,ins); this.face([[x1,y0,z0],[x1,y0,z1],[x1,y1,z1],[x1,y1,z0]],side,ins);
  if(bottom) this.face([[x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1]],bottom,ins); }
 // Kasten mit acht frei gewählten Ecken (unten 0-3, oben 4-7), z. B. schräge Autodächer
 hexa(p,col,topc){ const ins=[0,0,0]; for(const q of p){ ins[0]+=q[0]/8; ins[1]+=q[1]/8; ins[2]+=q[2]/8; }
  this.face([p[4],p[5],p[6],p[7]],topc||col,ins); for(let k=0;k<4;k++){ const j=(k+1)%4; this.face([p[k],p[j],p[j+4],p[k+4]],col,ins); } }
 // Zylinder oder Kegel; axis 'y' steht senkrecht, 'x' und 'z' liegen (Räder, Rohre)
 cyl(cx,cy,cz,axis,a0,a1,r0,r1,n,side,cap,cap0){ const P=(t,ang,r)=>{ const u=Math.cos(ang)*r, w=Math.sin(ang)*r;
   return axis==='y'?[cx+u,cy+t,cz+w]:axis==='x'?[cx+t,cy+u,cz+w]:[cx+u,cy+w,cz+t]; };
  const mid=P((a0+a1)/2,0,0);
  for(let k=0;k<n;k++){ const A=k/n*Math.PI*2, B=(k+1)/n*Math.PI*2;
   if(r1>.001) this.face([P(a0,A,r0),P(a0,B,r0),P(a1,B,r1),P(a1,A,r1)],side,mid); else this.face([P(a0,A,r0),P(a0,B,r0),P(a1,0,0)],side,mid); }
  if(cap&&r1>.001){ const ring=[]; for(let k=0;k<n;k++) ring.push(P(a1,k/n*Math.PI*2,r1)); this.face(ring,cap,mid); }
  if(cap0){ const ring=[]; for(let k=0;k<n;k++) ring.push(P(a0,k/n*Math.PI*2,r0)); this.face(ring,cap0,mid); } }
 // kantige Kugel (auch platt gedrückt: rx, ry, rz)
 ball(cx,cy,cz,rx,ry,rz,col,seg,rings,col2){ seg=seg||7; rings=rings||4; const P=(i,j)=>{ const th=i/seg*Math.PI*2, ph=j/rings*Math.PI; return [cx+Math.cos(th)*Math.sin(ph)*rx,cy+Math.cos(ph)*ry,cz+Math.sin(th)*Math.sin(ph)*rz]; };
  const c=[cx,cy,cz];
  for(let j=0;j<rings;j++) for(let i=0;i<seg;i++){ const cc=col2&&j>=rings/2?col2:col;
   if(j===0) this.face([P(i,0),P(i+1,1),P(i,1)],cc,c); else if(j===rings-1) this.face([P(i,j),P(i+1,j),P(i,j+1)],cc,c); else this.face([P(i,j),P(i+1,j),P(i+1,j+1),P(i,j+1)],cc,c); } }
 // Satteldach: First entlang der längeren Seite
 gable(x0,z0,x1,z1,y,H,roof,wall,ov){ ov=ov||0; const alongX=(x1-x0)>=(z1-z0);
  if(alongX){ const zm=(z0+z1)/2, ins=[(x0+x1)/2,y,zm];
   this.face([[x0-ov,y,z0-ov],[x1+ov,y,z0-ov],[x1+ov,y+H,zm],[x0-ov,y+H,zm]],roof,ins); this.face([[x0-ov,y,z1+ov],[x1+ov,y,z1+ov],[x1+ov,y+H,zm],[x0-ov,y+H,zm]],roof,ins);
   this.face([[x0,y,z0],[x0,y,z1],[x0,y+H,zm]],wall,ins); this.face([[x1,y,z0],[x1,y,z1],[x1,y+H,zm]],wall,ins); }
  else { const xm=(x0+x1)/2, ins=[xm,y,(z0+z1)/2];
   this.face([[x0-ov,y,z0-ov],[x0-ov,y,z1+ov],[xm,y+H,z1+ov],[xm,y+H,z0-ov]],roof,ins); this.face([[x1+ov,y,z0-ov],[x1+ov,y,z1+ov],[xm,y+H,z1+ov],[xm,y+H,z0-ov]],roof,ins);
   this.face([[x0,y,z0],[x1,y,z0],[xm,y+H,z0]],wall,ins); this.face([[x0,y,z1],[x1,y,z1],[xm,y+H,z1]],wall,ins); } }
 // liegender Balken von (x0,z0) nach (x1,z1), z. B. Rohre und Mauern
 beam(x0,z0,x1,z1,y0,y1,r,col,topc){ const L=Math.hypot(x1-x0,z1-z0)||1, px=-(z1-z0)/L*r, pz=(x1-x0)/L*r;
  this.hexa([[x0-px,y0,z0-pz],[x1-px,y0,z1-pz],[x1+px,y0,z1+pz],[x0+px,y0,z0+pz],[x0-px,y1,z0-pz],[x1-px,y1,z1-pz],[x1+px,y1,z1+pz],[x0+px,y1,z0+pz]],col,topc); }
 // fünfzackiger Stern, stehend, dick (Funken)
 star(R,r,d,col,colEdge){ const P=[]; for(let k=0;k<10;k++){ const a=k*Math.PI/5-Math.PI/2, rad=k%2?r:R; P.push([Math.cos(a)*rad,-Math.sin(a)*rad]); }
  const ins=[0,0,0]; this.face(P.map(p=>[p[0],p[1],d]),col,ins); this.face(P.map(p=>[p[0],p[1],-d]),col,ins);
  for(let k=0;k<10;k++){ const a=P[k], b=P[(k+1)%10]; this.face([[a[0],a[1],-d],[b[0],b[1],-d],[b[0],b[1],d],[a[0],a[1],d]],colEdge||col,ins); } }
}
// die Welt wird in Streifen von 320 m geteilt: melonJS zeichnet dann nur die Streifen, die die Kamera sieht
class GeoSet extends Geo{
 constructor(ch){ super(); this.ch=ch||320; this.parts=new Map(); }
 face(P,col,inside){ let cx=0; for(const p of P) cx+=p[0]; cx/=P.length; const k=Math.floor(cx/this.ch); let g=this.parts.get(k); if(!g){ g=new Geo(); this.parts.set(k,g); } g.face(P,col,inside); }
 get count(){ let n=0; for(const g of this.parts.values()) n+=g.count; return n; } }
function toMesh(g,opt,center){ const n=g.count; if(!n) return null; let v=g.v, cx=0, cz=0, extra={};
 if(center){ let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9,z0=1e9,z1=-1e9; for(let i=0;i<v.length;i+=3){ const x=v[i],y=v[i+1],z=v[i+2]; if(x<x0)x0=x; if(x>x1)x1=x; if(y<y0)y0=y; if(y>y1)y1=y; if(z<z0)z0=z; if(z>z1)z1=z; }
  cx=(x0+x1)/2; cz=(z0+z1)/2; v=v.slice(); for(let i=0;i<v.length;i+=3){ v[i]-=cx; v[i+2]-=cz; }
  // Größe für das Aussortieren: die Kugel um das Modell muss alle drei Richtungen umfassen
  extra={width:Math.hypot(x1-x0,z1-z0)*S+S*4,height:Math.max(y1-y0,2)*S+S*4}; }
 const m=new me.Mesh(0,0,Object.assign({vertices:new Float32Array(v),normals:new Float32Array(g.n),uvs:new Float32Array(n*2),indices:Uint32Array.from(g.i),vertexColors:Uint32Array.from(g.c),
  scale:S,normalize:false,rightHanded:true,cullBackFaces:false,lit:true,castGroundShadow:false},extra,opt||{}));
 if(center){ m.pos.set(cx*S,0); m.depth=-cz*S; } return m; }

/* ---------- Höhen der flachen Schichten (Meter), damit nichts flimmert ---------- */
const Y3={grass:0,zone:.05,water:.09,curb:.13,road:.19,mark:.25};

/* ---------- die ganze Welt als wenige große Modelle ---------- */
function buildWorld3d(){ const ground=new GeoSet(), houses=new GeoSet(), winOn=new GeoSet(), winOff=new GeoSet(), glowN=new GeoSet(), neon=new Geo(), plaza=new Geo(), clouds=new GeoSet(), furnaceTop=new Geo(), meadow=new Geo(), hills=new Geo();
 const dr=(()=>{ let s=99; return ()=>{ s=(s*16807)%2147483647; return s/2147483647; }; })(); // eigener Zufall, damit die Welt gleich bleibt
 // Wiese weit über den Rand hinaus, damit am Horizont kein Loch ist
 meadow.top(WORLD.x0-900,WORLD.z0-900,WORLD.x1+900,WORLD.z1+900,Y3.grass,'#a8dc7a');
 // Blumen und Grasbüschel als bunte Tupfen
 for(let k=0;k<2600;k++){ const x=WORLD.x0+dr()*(WORLD.x1-WORLD.x0), z=WORLD.z0+dr()*(WORLD.z1-WORLD.z0); if(onRoad(x,z,1.5)) continue;
  const c=dr()<.6?'#8fcb63':['#ffafcc','#ffd166','#ffffff','#cdb4db','#a2d2ff'][Math.floor(dr()*5)]; const s=c==='#8fcb63'?.5:.32; ground.top(x-s,z-s,x+s,z+s,Y3.zone-.02,c); }
 for(const zn of ZONES){ if(zn.kind==='glow'){ plazaTiles(plaza,zn); continue; }
  ground.top(zn.x0,zn.z0,zn.x1,zn.z1,Y3.zone,zn.col);
  if(zn.kind==='field') for(let z=zn.z0+3;z<zn.z1;z+=5) ground.top(zn.x0+2,z,zn.x1-2,z+.8,Y3.zone+.03,shade(zn.col,-.1));
  if(zn.kind==='cobble'||zn.kind==='plaza') for(let n=0;n<(zn.x1-zn.x0)*(zn.z1-zn.z0)/60;n++){ const x=zn.x0+1+dr()*(zn.x1-zn.x0-3), z=zn.z0+1+dr()*(zn.z1-zn.z0-3); ground.top(x,z,x+1.3,z+1.3,Y3.zone+.03,shade(zn.col,dr()<.5?.18:-.06)); } }
 for(const w of WATER){ ground.top(w.x0,w.z0,w.x1,w.z1,Y3.water,w.pond?'#48cae4':'#4cc9f0');
  for(let z=w.z0+2;z<w.z1-1;z+=5) for(let x=w.x0+2;x<w.x1-4;x+=7+dr()*5) ground.top(x,z,x+2.6,z+.45,Y3.water+.02,'#90e0ef'); }
 // Straßen: erst Bordstein, dann Asphalt, dann Markierungen
 for(const rd of ROADS) ground.top(rd.x0-1,rd.z0-1,rd.x1+1,rd.z1+1,Y3.curb,rd.kind==='bridge'?'#6d4c41':'#f2e9e4');
 for(const rd of ROADS) ground.top(rd.x0,rd.z0,rd.x1,rd.z1,Y3.road,rd.kind==='cobble'?'#b9a89a':rd.kind==='bridge'?'#c08552':rd.kind==='motorway'?'#4a4e69':'#6c6f7f');
 for(const rd of ROADS) roadMarks(ground,houses,glowN,rd);
 for(const b of BLDG) building(houses,winOn,winOff,glowN,neon,furnaceTop,b,dr);
 for(const t of TREES) tree3d(houses,t);
 for(const l of LAMPS){ houses.cyl(l.x,Y3.curb,l.z,'y',0,4.4,.13,.1,5,'#3d405b'); houses.box(l.x-.5,4.4,l.z-.5,l.x+.5,4.6,l.z+.5,'#3d405b'); glowN.ball(l.x,4.25,l.z,.42,.3,.42,'#fff3b0',6,3); }
 for(const d of DECO) deco3d(houses,glowN,neon,d,dr);
 // ferne Hügel als Horizont und weiße Wattewolken
 for(let k=0;k<46;k++){ const a=k/46*Math.PI*2; const cx=(WORLD.x0+WORLD.x1)/2+Math.cos(a)*(1750+dr()*260), cz=Math.sin(a)*(720+dr()*220);
  hills.ball(cx,-20,cz,120+dr()*140,60+dr()*70,120+dr()*120,['#95d5b2','#74c69d','#b7e4c7','#99d98c'][k%4],8,4); }
 for(let k=0;k<34;k++){ const cx=WORLD.x0+dr()*(WORLD.x1-WORLD.x0), cz=WORLD.z0-120+dr()*(WORLD.z1-WORLD.z0+240), cy=85+dr()*45;
  for(let j=0;j<4;j++) clouds.ball(cx+(j-1.5)*9+dr()*4,cy+dr()*4,cz+dr()*6,8+dr()*6,5+dr()*3,7+dr()*4,'#ffffff',7,4); }
 return {ground,houses,winOn,winOff,glowN,neon,plaza,clouds,furnaceTop,meadow,hills}; }

function plazaTiles(g,zn){ g.top(zn.x0,zn.z0,zn.x1,zn.z1,Y3.zone,'#ffb703');
 for(let x=zn.x0;x<zn.x1;x+=6) for(let z=zn.z0;z<zn.z1;z+=6){ const k=((x/6|0)+(z/6|0))&1; g.top(x+.4,z+.4,Math.min(x+5.6,zn.x1),Math.min(z+5.6,zn.z1),Y3.zone+.04,k?'#fb8500':'#ffd166'); } }

function roadMarks(g,solid,glow,rd){ const y=Y3.mark;
 if(rd.kind==='bridge'){ for(let x=rd.x0;x<rd.x1;x+=2.4) g.top(x,rd.z0,x+.35,rd.z1,y,'#8d5524');
  for(const z of [rd.z0+.2,rd.z1-.6]){ solid.box(rd.x0,Y3.road,z,rd.x1,1.25,z+.4,'#8d5524','#c08552'); for(let x=rd.x0+.5;x<rd.x1;x+=4) solid.box(x,Y3.road,z-.15,x+.5,1.4,z+.55,'#6d4c41');
   for(let x=rd.x0+4;x<rd.x1;x+=12) glow.ball(x+.25,1.7,z+.2,.45,.45,.45,'#ffd166',6,3); } return; }
 const dash=rd.kind==='motorway'?'#fefae0':'#fff3b0';
 if(rd.hor){ const z=(rd.z0+rd.z1)/2; for(let x=rd.x0+8;x<rd.x1-8;x+=6) g.top(x,z-.15,x+3,z+.15,y,dash);
  if(rd.kind==='motorway'){ for(const dz of [-5.5,5.5]) for(let x=rd.x0;x<rd.x1-4;x+=8) g.top(x,z+dz-.12,x+4,z+dz+.12,y,dash);
   g.top(rd.x0,rd.z0+.3,rd.x1,rd.z0+.65,y,'#f72585'); g.top(rd.x0,rd.z1-.65,rd.x1,rd.z1-.3,y,'#f72585');
   for(let x=rd.x0+20;x<rd.x1-10;x+=46){ solid.box(x,0,rd.z0-2.2,x+.3,1,rd.z0-1.9,'#adb5bd'); solid.box(x,0,rd.z1+1.9,x+.3,1,rd.z1+2.2,'#adb5bd'); } } }
 else { const x=(rd.x0+rd.x1)/2; for(let z=rd.z0+8;z<rd.z1-8;z+=6) g.top(x-.15,z,x+.15,z+3,y,dash); } }

function windows3d(on,off,b,x0,x1,z0,z1,y0,y1,dr,dense){ const cx=(x0+x1)/2, cz=(z0+z1)/2, cyy=(y0+y1)/2, ins=[cx,cyy,cz], e=.07;
 const ww=dense?2.2:1.4, wh=dense?2.4:1.8, stepX=dense?2.8:3.2, stepY=dense?3:3.4;
 const wall=(ax0,az0,ax1,az1)=>{ const L=Math.hypot(ax1-ax0,az1-az0), dx=(ax1-ax0)/L, dz=(az1-az0)/L; const nx=dz, nz=-dx; // nach außen zeigend prüfen wir über "ins"
  const n=Math.floor((L-1.6)/stepX); if(n<1) return; const pad=(L-n*stepX)/2+(stepX-ww)/2;
  for(let y=y0+1.6;y+wh<y1-.7;y+=stepY) for(let i=0;i<n;i++){ const s=pad+i*stepX; const px=ax0+dx*s, pz=az0+dz*s;
   const h=Math.sin(px*3.1+pz*7.7+y*1.7+b.seed*99), lit=h>-.25, g=lit?on:off;
   let ox=nx*e, oz=nz*e; if(((px-cx)*nx+(pz-cz)*nz)<0){ ox=-ox; oz=-oz; }
   g.face([[px+ox,y,pz+oz],[px+dx*ww+ox,y,pz+dz*ww+oz],[px+dx*ww+ox,y+wh,pz+dz*ww+oz],[px+ox,y+wh,pz+oz]],lit?(h>.6?'#5a6fa0':'#4a6a9a'):'#3d5a80',ins); } };
 wall(x0,z0,x1,z0); wall(x0,z1,x1,z1); wall(x0,z0,x0,z1); wall(x1,z0,x1,z1); }

function building(g,on,off,glow,neon,furnaceTop,b,dr){ const w=b.x1-b.x0, d=b.z1-b.z0, cx=(b.x0+b.x1)/2, cz=(b.z0+b.z1)/2, h=b.h;
 if(b.style==='furnace'){ const R=w/2; g.cyl(cx,0,cz,'y',0,h,R,R*.86,10,'#9c6644','#5c3d2e'); for(let y=3;y<h;y+=5) g.cyl(cx,0,cz,'y',y,y+.7,R*(1-y/h*.14)+.25,R*(1-(y+.7)/h*.14)+.25,10,'#7f5539','#7f5539');
  furnaceTop.cyl(cx,h+.05,cz,'y',0,.1,R*.6,R*.6,10,'#ff7b00','#ff7b00'); g.cyl(cx+R*.6,0,cz,'y',0,h+16,1.6,1.3,8,'#6d4c41','#3a2618'); return; }
 if(b.style==='tower'){ const R=w/2; for(let y=0,k=0;y<h;y+=6,k++) g.cyl(cx,0,cz,'y',y,Math.min(h,y+6),R*(1-y/h*.25),R*(1-Math.min(h,y+6)/h*.25),12,k%2?'#e63946':'#f8f9fa','#f8f9fa');
  const r2=R*.75; g.cyl(cx,h,cz,'y',0,.6,r2+1.4,r2+1.4,12,'#3d405b','#3d405b'); g.cyl(cx,h+5.2,cz,'y',0,3.4,r2*.9,.2,12,'#e63946');
  V3.towerHead={x:cx,y:h+2.8,z:cz,r:r2*.85}; return; }
 if(b.style==='ufo'){ const R=w/2; for(const [lx,lz] of [[-1,-1],[1,-1],[1,1],[-1,1]]) g.beam(cx,cz,cx+lx*R*.7,cz+lz*R*.7,0,.8,.5,'#adb5bd'); for(const [lx,lz] of [[-1,-1],[1,-1],[1,1],[-1,1]]) g.cyl(cx+lx*R*.6,0,cz+lz*R*.6,'y',0,h*.5,.6,.5,6,'#adb5bd');
  g.ball(cx,h*.62,cz,R,h*.18,R,'#e5e5e5',14,5,'#ced4da'); g.ball(cx,h*.78,cz,R*.5,h*.28,R*.5,'#bde0fe',10,4);
  for(let k=0;k<12;k++){ const a=k/12*Math.PI*2; neon.ball(cx+Math.cos(a)*R*.93,h*.6,cz+Math.sin(a)*R*.93,.9,.6,.9,k%2?'#4cc9f0':'#f72585',6,3); } return; }
 if(b.style==='cathedral'){ g.box(b.x0,0,b.z0+6,b.x1,h*.62,b.z1,b.wall); g.gable(b.x0,b.z0+6,b.x1,b.z1,h*.62,8,'#adb5bd',b.wall,.6);
  for(const tx of [b.x0+6,b.x1-6]){ g.box(tx-5,0,b.z1-10,tx+5,h,b.z1,shade(b.wall,-.06)); g.cyl(tx,h,b.z1-5,'y',0,20,6.2,0,4,'#6c757d'); glow.ball(tx,h+20.6,b.z1-5,.9,.9,.9,'#ffd166',6,3);
   on.face([[tx-1.4,h*.55,b.z1+.08],[tx+1.4,h*.55,b.z1+.08],[tx+1.4,h*.8,b.z1+.08],[tx-1.4,h*.8,b.z1+.08]],'#ffe8a3',[tx,h/2,b.z1-5]); }
  neon.cyl(cx,h*.42,b.z1+.1,'z',0,.15,3,3,12,'#f72585','#4cc9f0'); g.box(cx-2,0,b.z1,cx+2,5,b.z1+.3,'#6d4c41'); return; }
 const wall=b.wall, roof=b.roof;
 if(b.style==='glass'){ g.box(b.x0,0,b.z0,b.x1,h,b.z1,shade(roof,.15),roof); windows3d(on,off,b,b.x0,b.x1,b.z0,b.z1,0,h,dr,true); g.box(cx-w*.2,h,cz-d*.2,cx+w*.2,h+2.4,cz+d*.2,shade(roof,-.25)); neon.ball(cx,h+2.9,cz,.6,.6,.6,'#ff006e',6,3); return; }
 g.box(b.x0,0,b.z0,b.x1,h,b.z1,wall,roof);
 if(b.style==='saw'||b.style==='hall'){ for(let x=b.x0;x<b.x1-1;x+=5){ const x1=Math.min(b.x1,x+5); g.face([[x,h,b.z0],[x1,h,b.z0],[x1,h+3,b.z0]],wall,[x+2,h,cz]); g.face([[x,h,b.z1],[x1,h,b.z1],[x1,h+3,b.z1]],wall,[x+2,h,cz]);
   g.face([[x,h,b.z0],[x,h,b.z1],[x1,h+3,b.z1],[x1,h+3,b.z0]],shade(roof,.12),[x1,h,cz]); off.face([[x1-.05,h,b.z0+.5],[x1-.05,h,b.z1-.5],[x1-.05,h+2.6,b.z1-.5],[x1-.05,h+2.6,b.z0+.5]],'#90e0ef',[x1+2,h+1,cz]); }
  for(let x=b.x0+3;x<b.x1-3;x+=8) g.box(x,0,b.z1,x+4,4.6,b.z1+.15,shade(wall,-.25)); return; }
 windows3d(on,off,b,b.x0,b.x1,b.z0,b.z1,0,h,dr,false);
 if(b.style==='house'){ g.gable(b.x0,b.z0,b.x1,b.z1,h,Math.min(w,d)*.42,roof,wall,.45); if(b.seed>.55) g.box(b.x0+w*.25,h,cz-.7,b.x0+w*.25+1.2,h+Math.min(w,d)*.42+1.2,cz+.5,shade(roof,-.3),'#5c3d2e');
  const dz=b.z1, dx=cx; g.box(dx-.8,0,dz,dx+.8,2.3,dz+.12,shade(roof,-.2)); return; }
 if(b.style==='brick'){ g.box(b.x0-.2,h,b.z0-.2,b.x1+.2,h+.8,b.z1+.2,shade(roof,.12),roof); if(b.seed>.6&&w>6) g.box(b.x1-3.2,h+.8,b.z0+1,b.x1-1.2,h+2.6,b.z0+3,'#9a8c98'); return; }
 if(b.style==='station'){ g.box(b.x0-1,h,b.z0-1,b.x1+1,h+1,b.z1+1,roof); g.cyl(cx,h*.6,b.z1+.1,'z',0,.4,2.6,2.6,16,'#fefae0','#fefae0'); V3.clock={x:cx,y:h*.6,z:b.z1+.6};
  g.box(b.x0+4,0,b.z1,b.x1-4,4,b.z1+5,'#264653'); return; }
 if(b.style==='bar'){ g.box(b.x0-.2,h,b.z0-.2,b.x1+.2,h+.6,b.z1+.2,roof); neon.box(b.x0+3,h*.62,b.z1+.1,b.x1-3,h*.62+2.4,b.z1+.5,'#ff70a6'); V3.barSign=true; return; }
}

function tree3d(g,t){ const s=t.s;
 if(t.kind==='pine'){ g.cyl(t.x,0,t.z,'y',0,1.6,.35,.3,5,'#7f5539'); g.cyl(t.x,1.2,t.z,'y',0,s*1.7,s*1.05,0,7,'#2d6a4f'); g.cyl(t.x,1.2+s*.9,t.z,'y',0,s*1.5,s*.8,0,7,'#40916c'); return; }
 g.cyl(t.x,0,t.z,'y',0,s*.9+1,.4,.3,5,'#7f5539'); g.ball(t.x,s*1.15+1.2,t.z,s,s*.9,s,t.col,7,4,shade(t.col,-.08));
 if(t.ph>4.6) for(let k=0;k<3;k++){ const a=t.ph*3+k*2.1; g.ball(t.x+Math.cos(a)*s*.8,s*1.1+.9,t.z+Math.sin(a)*s*.8,.32,.32,.32,'#ff595e',5,3); } }

function deco3d(g,glow,neon,d,dr){ const t=d.t;
 if(t==='fountain'){ g.cyl(d.x,0,d.z,'y',0,.9,8,8,14,'#bde0fe','#4cc9f0'); g.cyl(d.x,0,d.z,'y',0,2.6,1.2,.8,8,'#e0fbfc','#ffd166'); V3.fountain=d; return; }
 if(t==='border'){ for(const [dx,c] of [[-4,['#ef233c','#fefae0','#4cc9f0']],[4,['#d62828','#fefae0','#1d3557']]]){ const fx=d.x+dx, fz=-15; g.cyl(fx,0,fz,'y',0,8,.18,.15,5,'#2b1d3a'); for(let i=0;i<3;i++) g.box(fx+.2,7.6-i*1.1-1.1,fz-.08,fx+4.8,7.6-i*1.1,fz+.08,c[i]); }
  for(let z=-11;z<11;z+=2) g.top(d.x-.3,z,d.x+.3,z+1.2,Y3.mark+.01,'#fefae0'); return; }
 if(t==='wall'){ g.box(d.x0-1.6,0,d.z0,d.x0+.4,2.6,d.z1,'#c9ada7','#9a8c98'); for(let z=d.z0;z<d.z1-1;z+=3) g.box(d.x0-1.7,2.6,z,d.x0+.5,3.4,z+1.4,'#c9ada7'); return; }
 if(t==='pipe'){ g.beam(d.x0,d.z0,d.x1,d.z1,4,5.6,.8,'#bc6c25'); const L=Math.hypot(d.x1-d.x0,d.z1-d.z0); for(let s=0;s<L;s+=14){ const f=s/L; g.cyl(d.x0+(d.x1-d.x0)*f,0,d.z0+(d.z1-d.z0)*f,'y',0,4,.3,.3,5,'#6d4c41'); } return; }
 if(t==='boat'){ g.hexa([[d.x-11,.1,d.z-3],[d.x+11,.1,d.z-3],[d.x+11,.1,d.z+3],[d.x-11,.1,d.z+3],[d.x-12,1.6,d.z-4],[d.x+12.5,1.6,d.z-4],[d.x+12.5,1.6,d.z+4],[d.x-12,1.6,d.z+4]],'#e9edc9');
  g.box(d.x-6,1.6,d.z-3,d.x+5,4.2,d.z+3,'#ffafcc','#ff8fab'); glow.ball(d.x+7,2.3,d.z,.7,.7,.7,'#ffd166',6,3); return; }
 if(t==='bench'){ g.box(d.x-2.5,.5,d.z-.6,d.x+2.5,.7,d.z+.6,'#bc6c25'); g.box(d.x-2.5,.7,d.z+.4,d.x+2.5,1.5,d.z+.6,'#bc6c25'); for(const s of [-2,2]) g.box(d.x+s-.15,0,d.z-.5,d.x+s+.15,.5,d.z+.5,'#3d405b'); return; }
 if(t==='crate'){ g.box(d.x-2,0,d.z-2,d.x+2,2.6,d.z+2,'#e9c46a'); g.box(d.x+1,0,d.z-4,d.x+4,2,d.z-1,'#f4a261'); g.box(d.x-1.5,2.6,d.z-1.5,d.x+1.2,4.4,d.z+1.2,'#e76f51'); return; }
 if(t==='umbrella'){ g.cyl(d.x,0,d.z,'y',0,2.6,.08,.08,4,'#ffffff'); g.cyl(d.x,2.4,d.z,'y',0,1.1,3,0,8,d.col);
  for(const s of [-1,1]) g.box(d.x+s*1.4-.5,0,d.z-.5,d.x+s*1.4+.5,.75,d.z+.5,'#ffffff'); return; }
 if(t==='market'){ const cols=['#ff70a6','#ffd670','#70d6ff','#80ed99']; for(let k=0;k<4;k++){ const x=d.x-12+k*6.2; g.box(x,0,d.z-2.5,x+5,1,d.z+2.5,'#e9c46a');
   for(const [px,pz] of [[x,d.z-2.5],[x+4.8,d.z-2.5],[x,d.z+2.3],[x+4.8,d.z+2.3]]) g.box(px,1,pz,px+.2,2.6,pz+.2,'#ffffff');
   for(let j=0;j<5;j++) g.box(x+j,2.6,d.z-2.8,x+j+1,3,d.z+2.8,j%2?'#ffffff':cols[k]); g.ball(x+1.3,1.35,d.z,.45,.4,.45,['#ff595e','#ffd166','#8ac926','#ff924c'][k],5,3); g.ball(x+3,1.35,d.z+.6,.45,.4,.45,['#8ac926','#ff595e','#ffca3a','#6a4c93'][k],5,3); } return; }
 if(t==='mill'){ g.cyl(d.x,0,d.z,'y',0,22,1.6,.9,8,'#fefae0','#fefae0'); g.box(d.x-1,21.4,d.z-1.6,d.x+1,23,d.z+.8,'#fefae0'); (V3.mills=V3.mills||[]).push(d); return; }
 if(t==='cow'){ const c=d.x, z=d.z, yb=1.1; g.box(c-1.6,yb,z-.75,c+1.4,yb+1.2,z+.75,'#ffffff'); g.box(c-.8,yb+.2,z-.8,c+.1,yb+1.25,z+.1,'#2b1d3a'); g.box(c+.6,yb+.6,z+.2,c+1.2,yb+1.25,z+.8,'#2b1d3a');
  g.box(c+1.4,yb+.6,z-.45,c+2.3,yb+1.5,z+.45,'#ffffff'); g.box(c+2.3,yb+.6,z-.4,c+2.7,yb+1.1,z+.4,'#ffafcc'); g.box(c+1.6,yb+1.5,z-.6,c+1.8,yb+1.9,z-.4,'#fefae0'); g.box(c+1.6,yb+1.5,z+.4,c+1.8,yb+1.9,z+.6,'#fefae0');
  for(const [lx,lz] of [[-1.3,-.5],[-1.3,.3],[1,-.5],[1,.3]]) g.box(c+lx,0,z+lz,c+lx+.3,yb,z+lz+.25,'#ffffff'); return; }
}

/* ---------- Autos: Kasten-Bauweise wie Holzspielzeug ---------- */
function carGeo(kind){ const body=new Geo(), det=new Geo(), lamp=new Geo(); const C=CARS[kind]||{L:4.2,W:2}; const L=C.L, W=C.W, hw=W/2, r=.42;
 const wheel=(x,z,gold)=>{ det.cyl(x,r,z,'z',-.32,.32,r,r,10,'#2b1d3a','#2b1d3a','#2b1d3a'); det.cyl(x,r,z+(z>0?.33:-.35),'z',0,.03,r*.5,r*.5,8,gold?'#e9c46a':'#dee2e6','#dee2e6'); };
 for(const [x,z] of [[L*.3,hw-.18],[L*.3,-hw+.18],[-L*.32,hw-.18],[-L*.32,-hw+.18]]) wheel(x,z,kind==='smaragd');
 if(kind==='fidele'){ body.box(-L/2,.35,-hw,L/2,1.15,hw,'#ffffff');
  body.hexa([[-L/2,1.15,-hw],[L*.2,1.15,-hw],[L*.2,1.15,hw],[-L/2,1.15,hw],[-L/2,2.5,-hw+.05],[L*.1,2.5,-hw+.05],[L*.1,2.5,hw-.05],[-L/2,2.5,hw-.05]],'#ffffff');
  body.box(L*.2,1.15,-hw+.05,L/2-.05,1.45,hw-.05,'#ffffff');
  det.face([[L*.2+.02,1.25,-hw+.25],[L*.2+.02,1.25,hw-.25],[L*.1+.04,2.35,hw-.3],[L*.1+.04,2.35,-hw+.3]],'#90e0ef',[0,1.6,0]);
  for(const s of [-1,1]) det.face([[L*-.02,1.35,s*(hw+.03)],[L*.17,1.35,s*(hw+.03)],[L*.09,2.3,s*(hw+.03)],[L*-.02,2.3,s*(hw+.03)]],'#90e0ef',[0,1.6,0]);
  for(const s of [-1,1]) det.ball(-L*.2,1.75,s*(hw+.02),.38,.38,.05,'#ff8fab',8,3);
  det.box(L/2-.05,.4,-hw,L/2+.15,.75,hw,'#adb5bd'); det.box(-L/2-.15,.4,-hw,-L/2+.05,.75,hw,'#adb5bd');
  det.box(-L*.45,2.5,-hw+.2,L*0,2.65,hw-.2,'#ffd166'); }
 else if(kind==='smaragd'){ body.hexa([[-L/2,.3,-hw],[L/2,.3,-hw],[L/2,.3,hw],[-L/2,.3,hw],[-L/2,1,-hw],[L/2-.1,.85,-hw],[L/2-.1,.85,hw],[-L/2,1,hw]],'#ffffff');
  body.hexa([[-L*.3,1,-hw+.25],[L*.16,.9,-hw+.25],[L*.16,.9,hw-.25],[-L*.3,1,hw-.25],[-L*.24,1.6,-hw+.4],[-L*.02,1.6,-hw+.4],[-L*.02,1.6,hw-.4],[-L*.24,1.6,hw-.4]],'#ffffff');
  det.face([[L*.16+.03,.93,-hw+.3],[L*.16+.03,.93,hw-.3],[-L*.02+.03,1.62,hw-.42],[-L*.02+.03,1.62,-hw+.42]],'#1b263b',[0,1.2,0]);
  for(const s of [-1,1]) det.face([[-L*.27,1.05,s*(hw-.22)],[L*.12,1,s*(hw-.22)],[-L*.03,1.55,s*(hw-.36)],[-L*.22,1.55,s*(hw-.36)]],'#1b263b',[0,1.2,0]);
  det.box(-L/2+.1,.99,-.2,L/2-.2,1.03,.2,'#e9c46a'); det.box(-L/2-.2,1.5,-hw,-L/2+.5,1.62,hw,'#2b1d3a'); for(const s of [-1,1]) det.box(-L/2+.1,1,s*hw*.6-.08,-L/2+.25,1.5,s*hw*.6+.08,'#2b1d3a'); }
 else { // Verkehr: rundliche Kugelautos
  body.hexa([[-L/2,.35,-hw],[L/2,.35,-hw],[L/2,.35,hw],[-L/2,.35,hw],[-L/2+.1,1.05,-hw+.05],[L/2-.1,1.05,-hw+.05],[L/2-.1,1.05,hw-.05],[-L/2+.1,1.05,hw-.05]],'#ffffff');
  body.hexa([[-L*.32,1.05,-hw+.2],[L*.2,1.05,-hw+.2],[L*.2,1.05,hw-.2],[-L*.32,1.05,hw-.2],[-L*.26,1.75,-hw+.35],[L*.06,1.75,-hw+.35],[L*.06,1.75,hw-.35],[-L*.26,1.75,hw-.35]],'#ffffff');
  det.face([[L*.2+.03,1.08,-hw+.26],[L*.2+.03,1.08,hw-.26],[L*.06+.03,1.72,hw-.4],[L*.06+.03,1.72,-hw+.4]],'#caf0f8',[0,1.3,0]);
  for(const s of [-1,1]) det.face([[-L*.29,1.1,s*(hw-.17)],[L*.17,1.1,s*(hw-.17)],[L*.05,1.7,s*(hw-.33)],[-L*.24,1.7,s*(hw-.33)]],'#caf0f8',[0,1.3,0]); }
 // Scheinwerfer und Rücklichter leuchten selbst
 const yl=kind==='smaragd'?.62:.8; for(const s of [-1,1]){ lamp.box(L/2-.02,yl-.15,s*(hw-.45)-.22,L/2+.08,yl+.15,s*(hw-.45)+.22,'#fff3b0'); }
 for(const s of [-1,1]) lamp.box(-L/2-.08,yl-.12,s*(hw-.4)-.25,-L/2+.02,yl+.12,s*(hw-.4)+.25,'#ff0054');
 return {body,det,lamp}; }
function starGeo(){ const g=new Geo(); g.star(1.15,.48,.22,'#ffd166','#ff9e00'); return g; }
function birdGeo(){ const g=new Geo(); g.ball(0,0,0,.55,.4,.4,'#adb5bd',6,3); g.ball(.5,.15,0,.25,.25,.25,'#adb5bd',5,3); g.box(.7,.08,-.06,.95,.18,.06,'#ffb703');
 g.face([[-.2,.1,0],[.25,.1,0],[0,.15,1.1]],'#8d99ae',[0,-1,0]); g.face([[-.2,.1,0],[.25,.1,0],[0,.15,-1.1]],'#8d99ae',[0,-1,0]); return g; }
