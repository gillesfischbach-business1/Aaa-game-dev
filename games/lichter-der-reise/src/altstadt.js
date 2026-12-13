/* ===== Luxemburger Altstadt aus echten Kartendaten (© OpenStreetMap-Mitwirkende, ODbL 1.0) =====
   OSM_ALTSTADT (src/osm_altstadt.js, erzeugt von tools/osm_holen.py) liegt schon in Spielkoordinaten (Gitterraum vor dem WARP).
   Die Zone ersetzt die Raster-Blöcke der Altstadt; die Ringstraßen außen herum bleiben und werden mit den echten Straßen verbunden.
   - Straßen: kurze gedrehte Stücke (werden auf der GPU gebogen wie alle Straßen), Fahrbahn für Autos, Pflaster für Gassen und Wege
   - Gebäude: jede Grundfläche wird in wenige gedrehte Quader zerlegt (Fassade, Dach), Kollision als Treppe aus kleinen Rechtecken
   - Navigation: echte Kreuzungen werden Knoten im Straßengraph, Randpunkte verbinden sich mit den Ringstraßen */
const AZ={x0:-162,z0:-414,x1:246,z1:-6};
const ALT_SPARKS=[];
function inAZ(x,z,m=0){ return x>=AZ.x0-m&&x<=AZ.x1+m&&z>=AZ.z0-m&&z<=AZ.z1+m; }
function pointInPoly(x,z,P){ let c=false; for(let i=0,j=P.length-1;i<P.length;j=i++){ const a=P[i], b=P[j]; if(((a[1]>z)!==(b[1]>z))&&(x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])) c=!c; } return c; }
function polyArea(P){ let s=0; for(let i=0,j=P.length-1;i<P.length;j=i++) s+=(P[j][0]+P[i][0])*(P[j][1]-P[i][1]); return Math.abs(s/2); }
/* smallest rotated rectangle around a polygon: angle of an edge, centre, half sizes along the two axes */
function minRect(P){ let best=null;
  for(let i=0;i<P.length;i++){ const a=P[i], b=P[(i+1)%P.length]; const L=Math.hypot(b[0]-a[0],b[1]-a[1]); if(L<.5) continue; const ux=(b[0]-a[0])/L, uz=(b[1]-a[1])/L;
    let u0=1e9,u1=-1e9,v0=1e9,v1=-1e9; for(const p of P){ const u=p[0]*ux+p[1]*uz, v=-p[0]*uz+p[1]*ux; u0=Math.min(u0,u); u1=Math.max(u1,u); v0=Math.min(v0,v); v1=Math.max(v1,v); }
    const A=(u1-u0)*(v1-v0); if(!best||A<best.A) best={A,ux,uz,u0,u1,v0,v1}; }
  return best; }
/* a footprint as a few rotated boxes: one box if the shape is nearly a rectangle, otherwise slices along its long side */
function footprintBoxes(P){ const r=minRect(P); if(!r) return []; const fill=polyArea(P)/Math.max(1,r.A);
  const lu=r.u1-r.u0, lv=r.v1-r.v0, alongU=lu>=lv, toW=(u,v)=>[u*r.ux-v*r.uz,u*r.uz+v*r.ux];
  const mk=(u0,u1,v0,v1)=>{ const [x,z]=toW((u0+u1)/2,(v0+v1)/2); return {x,z,su:u1-u0,sv:v1-v0,ux:r.ux,uz:r.uz}; };
  if(fill>.82||Math.max(lu,lv)<9) return [mk(r.u0,r.u1,r.v0,r.v1)];
  const out=[], L=alongU?lu:lv, n=Math.max(2,Math.min(8,Math.round(L/6))), st=L/n;
  for(let k=0;k<n;k++){ const a0=(alongU?r.u0:r.v0)+st*k, a1=a0+st, am=(a0+a1)/2; let lo=1e9, hi=-1e9;
    const b0=alongU?r.v0:r.u0, b1=alongU?r.v1:r.u1;
    for(let b=b0+.4;b<b1;b+=.8){ for(const aa of [a0+st*.2,am,a1-st*.2]){ const [x,z]=alongU?toW(aa,b):toW(b,aa); if(pointInPoly(x,z,P)){ lo=Math.min(lo,b-.4); hi=Math.max(hi,b+.4); } } }
    if(hi-lo>1.5) out.push(alongU?mk(a0,a1,lo,hi):mk(lo,hi,a0,a1)); }
  return out; }
/* collision for a rotated box: a stack of thin axis-aligned strips (the car collider only knows rectangles) */
function rotBoxCol(b){ const hu=b.su/2, hv=b.sv/2, C=[[-hu,-hv],[hu,-hv],[hu,hv],[-hu,hv]].map(([u,v])=>[b.x+u*b.ux-v*b.uz,b.z+u*b.uz+v*b.ux]);
  let z0=1e9,z1=-1e9; for(const c of C){ z0=Math.min(z0,c[1]); z1=Math.max(z1,c[1]); } const step=2.2;
  for(let z=z0;z<z1;z+=step){ const za=z, zb=Math.min(z1,z+step); let x0=1e9,x1=-1e9;
    for(let i=0;i<4;i++){ const a=C[i], c=C[(i+1)%4]; for(const zz of [za,zb]){ if((a[1]-zz)*(c[1]-zz)<=0&&a[1]!==c[1]){ const t=(zz-a[1])/(c[1]-a[1]); const x=a[0]+(c[0]-a[0])*t; x0=Math.min(x0,x); x1=Math.max(x1,x); } } if(a[1]>=za&&a[1]<=zb){ x0=Math.min(x0,a[0]); x1=Math.max(x1,a[0]); } }
    if(x1>x0) addCol(x0+.15,za,x1-.15,zb); } }
function genAltstadt(env){ const D=typeof OSM_ALTSTADT!=='undefined'?OSM_ALTSTADT:null; if(!D) return;
  const cx=(AZ.x0+AZ.x1)/2, cz=(AZ.z0+AZ.z1)/2;
  S('box',cx,0,cz,AZ.x1-AZ.x0,.1,AZ.z1-AZ.z0,MAT.PAVER+.5,[.46,.43,.39]); mapItems.push({kind:'plaza2',x0:AZ.x0,z0:AZ.z0,x1:AZ.x1,z1:AZ.z1});
  // squares and parks: grass and trees inside the real outlines
  for(const a of D.areas){ mapItems.push({kind:a.k==='park'?'park':'plaza2',pts:a.p,x0:0,z0:0,x1:0,z1:0});
    if(a.k==='park'){ let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9; for(const p of a.p){ x0=Math.min(x0,p[0]); x1=Math.max(x1,p[0]); z0=Math.min(z0,p[1]); z1=Math.max(z1,p[1]); }
      const n=Math.min(30,Math.round(polyArea(a.p)/160)); for(let k=0,t=0;k<n&&t<n*6;t++){ const x=rr(x0,x1), z=rr(z0,z1); if(!pointInPoly(x,z,a.p)) continue; tree(x,z,rr(6,9)); addCol(x-.35,z-.35,x+.35,z+.35); k++; } } }
  // streets
  const nodesHere=[];
  for(const r of D.roads){ const car=!!r.c, w=r.w, mat=car?MAT.ROAD+.6:MAT.PAVER+.5, col=car?ASPH:[.58,.54,.48], y=car?.062:.058;
    mapItems.push({kind:car?'road':'path',line:r.p,w,x0:0,z0:0,x1:0,z1:0});
    for(let i=0;i<r.p.length-1;i++){ const a=r.p[i], b=r.p[i+1]; const dx=b[0]-a[0], dz=b[1]-a[1], L=Math.hypot(dx,dz); if(L<.2) continue; const ry=Math.atan2(dx,dz), n=Math.ceil(L/14);
      for(let k=0;k<n;k++){ const t=(k+.5)/n, x=a[0]+dx*t, z=a[1]+dz*t; S('box',x,y,z,w,.03,L/n+.25,mat,col,0,ry);
        roadsList.push({x0:x-w/2-L/n/2*Math.abs(dx/L),z0:z-w/2-L/n/2*Math.abs(dz/L),x1:x+w/2+L/n/2*Math.abs(dx/L),z1:z+w/2+L/n/2*Math.abs(dz/L),osm:1}); }
      if(car) for(let s=19;s<L;s+=38) if(rnd()<.5) ALT_SPARKS.push([a[0]+dx*s/L+rr(-1.5,1.5),a[1]+dz*s/L+rr(-1.5,1.5)]);
      /* every street and lane goes into the route graph (the car fits through the lanes too); traffic only uses real roads (lanes 1) */
      const na=node(a[0],a[1]), nb=node(b[0],b[1]); if(na!==nb) edge(na,nb,car?1:0); nodesHere.push(na,nb); }
    /* round joints only where the street bends (fewer pieces to draw) */
    for(let i=1;i<r.p.length-1;i++){ const a=r.p[i-1], p=r.p[i], b=r.p[i+1]; const t1=Math.atan2(p[0]-a[0],p[1]-a[1]), t2=Math.atan2(b[0]-p[0],b[1]-p[1]); let d=Math.abs(t2-t1); if(d>Math.PI) d=2*Math.PI-d; if(d>.12) S('cylY',p[0],y,p[1],w,.03,w,mat,col,0); } }
  // street ends on the edge of the zone join the ring roads around it
  const ring=[...graph.nodes.values()].filter(n=>!inAZ(n.x,n.z,-1)&&inAZ(n.x,n.z,30));
  for(const n of new Set(nodesHere)){ const onEdge=Math.min(n.x-AZ.x0,AZ.x1-n.x,n.z-AZ.z0,AZ.z1-n.z)<2; if(!onEdge) continue;
    let best=null, bd=70; for(const m of ring){ const d=Math.hypot(m.x-n.x,m.z-n.z); if(d<bd){ bd=d; best=m; } } if(best) edge(n,best,1); }
  // buildings
  // a box that a real street runs through is left out: in OSM such places are passages or arcades, and the car must get through
  const roadPts=[]; for(const r of D.roads){ if(!r.c) continue; for(let i=0;i<r.p.length-1;i++){ const a=r.p[i], b=r.p[i+1], L=Math.hypot(b[0]-a[0],b[1]-a[1]); for(let s=0;s<=L;s+=1.5) roadPts.push([a[0]+(b[0]-a[0])*s/L,a[1]+(b[1]-a[1])*s/L]); } }
  // the street points are sorted into a coarse grid, so each box only checks the points near it (same result, much faster while loading)
  const GC=16, grid=new Map(); for(const p of roadPts){ const k=Math.floor(p[0]/GC)+','+Math.floor(p[1]/GC); let a=grid.get(k); if(!a){ a=[]; grid.set(k,a); } a.push(p); }
  const blocksRoad=q=>{ const hu=q.su/2-.3, hv=q.sv/2-.3, R=q.su+q.sv;
    for(let gx=Math.floor((q.x-R)/GC);gx<=Math.floor((q.x+R)/GC);gx++) for(let gz=Math.floor((q.z-R)/GC);gz<=Math.floor((q.z+R)/GC);gz++){ const a=grid.get(gx+','+gz); if(!a) continue;
      for(const p of a){ const dx=p[0]-q.x, dz=p[1]-q.z; if(Math.abs(dx)>R||Math.abs(dz)>R) continue; const u=dx*q.ux+dz*q.uz, v=-dx*q.uz+dz*q.ux; if(Math.abs(u)<hu&&Math.abs(v)<hv) return true; } }
    return false; };
  const ST=STYLE.altstadt;
  for(const b of D.buildings){ if(b.p.length<3) continue; const church=b.k==='church'; const h=b.h>3?b.h:church?24:rr(ST.h[0],ST.h[1]); const col=church?[.66,.6,.5]:pick(ST.cols);
    const boxes=footprintBoxes(b.p).filter(q=>!blocksRoad(q)); if(!boxes.length) continue; let gx=0,gz=0; for(const q of boxes){ gx+=q.x; gz+=q.z; } gx/=boxes.length; gz/=boxes.length;
    GRP={x:gx,z:gz,ax:false};
    for(const q of boxes){ const ry=Math.atan2(q.uz,q.ux)*-1; // local x of the box runs along the rectangle's u axis
      const hh=church?h:h*rr(.92,1.06); S('box',q.x,hh/2+.1,q.z,q.su-.1,hh,q.sv-.1,MAT.FACADE+.6,col,ST.fac,ry);
      const lo=Math.min(q.su,q.sv); if(lo>4&&!church){ if(q.sv>=q.su) S('gable',q.x,hh+.1,q.z,q.su*1.02,Math.min(lo*.42,6),q.sv*1.02,MAT.STONE,ST.roof,0,ry); else S('gable',q.x,hh+.1,q.z,q.sv*1.02,Math.min(lo*.42,6),q.su*1.02,MAT.STONE,ST.roof,0,ry+Math.PI/2); }
      else S('box',q.x,hh+.35,q.z,q.su*.97,.5,q.sv*.97,MAT.STONE,church?[.15,.3,.26]:ST.roof,0,ry);
      rotBoxCol(q); }
    if(church&&b.n==='Kathedrale Notre-Dame'&&boxes.length){ const big=boxes.reduce((m,q)=>q.su*q.sv>m.su*m.sv?q:m); const along=big.su>=big.sv, ex=(along?big.su:big.sv)/2-4, dx=along?big.ux:-big.uz, dz=along?big.uz:big.ux;
      for(const s of [-1,1]){ const tx=big.x-dx*ex+(along?-big.uz:big.ux)*s*4, tz=big.z-dz*ex+(along?big.ux:big.uz)*s*4; S('box',tx,h/2+9,tz,6,h+18,6,MAT.FACADE+.6,col,2); S('cone',tx,h+24,tz,6.4,12,6.4,MAT.STONE,[.15,.3,.26]); const o=S('sph',tx,h+31,tz,.6,.6,.6,MAT.EMI,[1,.8,.5],8); lightAt(o,tx,h+14,tz,[1,.75,.45],400,40); } }
    GRP=null;
    mapItems.push({kind:'block',pts:b.p,x0:0,z0:0,x1:0,z1:0}); }
  // lanterns along the bigger streets
  for(const r of D.roads){ if(!r.c||r.w<7) continue; let acc=0; for(let i=0;i<r.p.length-1;i++){ const a=r.p[i], b=r.p[i+1], L=Math.hypot(b[0]-a[0],b[1]-a[1]); if(L<1) continue; const ux=(b[0]-a[0])/L, uz=(b[1]-a[1])/L;
      for(let s=(34-acc)%34;s<L;s+=34){ const side=((i+Math.round(s))&1)?1:-1, x=a[0]+ux*s-uz*side*(r.w/2+.6), z=a[1]+uz*s+ux*side*(r.w/2+.6); lampAt(x,z,Math.atan2(-ux*side,-uz*side),env.lamp,'lantern'); }
      acc=(acc+L)%34; } }
  // landmarks from the real map
  const N=D.names||{}, near=(p)=>{ let best=null,bd=1e9; for(const n of graph.nodes.values()){ if(!inAZ(n.x,n.z,-1)) continue; const d=Math.hypot(n.x-p[0],n.z-p[1]); if(d<bd){ bd=d; best=n; } } return best?{x:best.x,z:best.z}:{x:p[0],z:p[1]}; };
  const ch=D.buildings.find(b=>b.n==='Kathedrale Notre-Dame')||D.buildings.filter(b=>b.k==='church').sort((a,b)=>polyArea(b.p)-polyArea(a.p))[0];
  if(ch){ let x=0,z=0; for(const p of ch.p){ x+=p[0]; z+=p[1]; } LM.cathedral=near([x/ch.p.length,z/ch.p.length]); }
  if(N['Palais Grand Ducal']) LM.palais=near(N['Palais Grand Ducal']);
  // pieces of the street net that touch nothing else are joined to their nearest neighbour, so every place can be reached
  // (plain number arrays instead of Map lookups and squared distances: same joins as before, but a lot faster while loading)
  const all=[...graph.nodes.values()], NI=new Map(); all.forEach((n,i)=>NI.set(n,i)); const cc=new Int32Array(all.length); let cid=0;
  for(let i=0;i<all.length;i++){ if(cc[i]) continue; cid++; const st=[all[i]]; cc[i]=cid; while(st.length){ const n=st.pop(); for(const e of n.edges){ const j=NI.get(e.a===n?e.b:e.a); if(j!==undefined&&!cc[j]){ cc[j]=cid; st.push(all[j]); } } } }
  const main=cc[NI.get(nearestNode(LM.belval?LM.belval.x:0,LM.belval?LM.belval.z:400)||all[0])];
  for(let pass=0;pass<6;pass++){ const loose=[]; for(let i=0;i<all.length;i++) if(inAZ(all[i].x,all[i].z,1)&&cc[i]!==main) loose.push(i); if(!loose.length) break; const done=new Set();
    for(const li of loose){ const c=cc[li]; if(done.has(c)) continue; let best=-1,bn=-1,bd=1e18;
      for(const mi of loose){ if(cc[mi]!==c) continue; const mx=all[mi].x, mz=all[mi].z; for(let oi=0;oi<all.length;oi++){ if(cc[oi]===c) continue; const dx=all[oi].x-mx, dz=all[oi].z-mz, d=dx*dx+dz*dz; if(d<bd){ bd=d; best=oi; bn=mi; } } }
      if(best>=0){ edge(all[bn],all[best],0); const t=cc[best]; for(let i=0;i<all.length;i++) if(cc[i]===c) cc[i]=t; } done.add(c); } }
  const gr=D.roads.find(r=>r.n==='Grand-Rue'); if(gr) LM.grandrue={x:gr.p[Math.floor(gr.p.length/2)][0],z:gr.p[Math.floor(gr.p.length/2)][1]};
}
