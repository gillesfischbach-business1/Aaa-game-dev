/* ===== Nature and roadside details: grass tufts, wild flowers, bushes, reeds, delineator posts, field fences =====
   Everything here is small and only drawn close to the camera (and never casts shadows), so it costs little even on old graphics chips.
   o.det says from which detail level on a piece appears: 1 = Normal (Mittel, Handy), 2 = Viel (Hoch, Ultra). Niedrig shows none of it.
   This file has its own random numbers: the world's main generator must not move, or the sparks and saved games would shift. */
let dseed=97531; const dr=()=>{ dseed=(Math.imul(dseed,1103515245)+12345)>>>0; return dseed/4294967296; }, dR=(a,b)=>a+(b-a)*dr(), dP=a=>a[(dr()*a.length)|0];
function Dt(level,m,x,y,z,sx,sy,sz,mat,col,param=0,ry=0,rx=0,rz=0){ const o=S(m,x,y,z,sx,sy,sz,mat,col,param,ry,rx,rz); o.det=level; o.ext=.6; return o; }
const FLOWER_COLS=[[.78,.06,.04],[.95,.93,.86],[.96,.74,.1],[.46,.24,.72],[.88,.45,.66],[.28,.42,.92]];
const GRASS_COLS=[[.11,.19,.05],[.13,.2,.06],[.15,.19,.06],[.1,.17,.06]];
function tuft(lvl,x,z,y0,h,col){ const c=col||dP(GRASS_COLS), k=dR(.8,1.2); Dt(lvl,'tuft',x,y0+h/2,z,h*dR(.8,1.1),h,h*dR(.8,1.1),MAT.FOLIAGE,[c[0]*k,c[1]*k,c[2]*k],0,dr()*6.283); }
function flowers(lvl,x,z,y0,n,r){ const main=dP(FLOWER_COLS);
  for(let k=0;k<n;k++){ const a=dr()*6.283, d=Math.sqrt(dr())*r, fx=x+Math.cos(a)*d, fz=z+Math.sin(a)*d, h=dR(.32,.55), c=dr()<.75?main:dP(FLOWER_COLS);
    tuft(lvl,fx,fz,y0,h*.85); const s=dR(.09,.15); Dt(lvl,'sphLo',fx+dR(-.05,.05),y0+h,fz+dR(-.05,.05),s,s*.6,s,MAT.STD+.7,c); } }
function bushAt(lvl,x,z,y0,s){ const g=dP(GRASS_COLS), n=2+((dr()*2)|0);
  for(let k=0;k<n;k++){ const a=dr()*6.283, d=s*.35, r=s*dR(.7,1.05); Dt(lvl,'sphMd',x+Math.cos(a)*d,y0+r*.42,z+Math.sin(a)*d,r*1.25,r*.95,r*1.25,MAT.FOLIAGE,[g[0]*dR(.7,1.1),g[1]*dR(.8,1.2),g[2]]); } }
/* German style delineator post: white, a black band, an orange reflector towards the traffic */
function delineator(x,z,face){ Dt(1,'box',x,.5,z,.1,1,.13,MAT.STD+.5,[.85,.85,.82]); Dt(1,'box',x,.82,z,.104,.22,.134,MAT.STD+.6,[.03,.03,.03]);
  Dt(1,'box',x,.82,z+face*.07,.05,.11,.012,MAT.EMI,[1,.42,.08],1.4); }
function fenceRun(x0,x1,z,y0){ for(let x=x0;x<x1;x+=4){ Dt(2,'box',x,y0+.55,z,.12,1.1,.12,MAT.STD+.9,[.3,.22,.14]); if(x+4<x1) for(const h of [.45,.9]) Dt(2,'box',x+2,y0+h,z,4,.07,.05,MAT.STD+.9,[.36,.27,.17]); } }
function decorate(){ dseed=97531; GRP=null; const M=MOTORWAY, V=VALLEY;
  /* 1. a little ground under every tree: grass, and flowers under some of them */
  const bases=statics.filter(o=>o.treeBase);
  for(const b of bases){ const y0=b.y-.26, r=b.sx*1.2+.4;
    for(let k=0;k<3;k++){ const a=dr()*6.283; tuft(k<2?1:2,b.x+Math.cos(a)*r*dR(.4,1),b.z+Math.sin(a)*r*dR(.4,1),y0,dR(.35,.6)); }
    if(dr()<.3) flowers(2,b.x+dR(-1,1),b.z+dR(-1,1),y0,4,r); }
  /* 2. the motorway verges: delineator posts, long grass, wild flowers, bushes, fences along the fields */
  for(const sd of [-1,1]){ const zr=sd*(M.hw+1.55), y0=-.15;
    for(let x=M.x0+25;x<M.x1-20;x+=50) delineator(x,zr,-sd);
    for(let x=M.x0+14;x<M.x1-10;x+=dR(2.2,4.2)){ const z=sd*dR(M.hw+2.2,M.hw+9); tuft(dr()<.5?1:2,x,z,y0,dR(.45,.85)); }
    for(let x=M.x0+20;x<M.x1-10;x+=dR(14,30)) flowers(dr()<.6?1:2,x,sd*dR(M.hw+3,M.hw+8),y0,5+((dr()*5)|0),1.6);
    for(let x=M.x0+40;x<M.x1-20;x+=dR(45,80)) bushAt(1,x,sd*dR(M.hw+5,M.hw+9),y0,dR(1.2,2));
    for(let x=M.x0+60;x<M.x1-60;){ const L=dR(60,160); fenceRun(x,Math.min(x+L,M.x1-60),sd*20.5,y0); x+=L+dR(30,90); } }
  /* 3. the valley under the old town: reeds along the river, meadows with flowers */
  { const cx=(V.x0+V.x1)/2, y0=V.floor;
    for(const sd of [-1,1]) for(let z=V.z0+6;z<V.z1-6;z+=dR(1.8,3.2)){ const c=[.24*dR(.8,1.1),.27*dR(.85,1.1),.08]; tuft(dr()<.55?1:2,cx+sd*dR(7.1,8.4),z,y0,dR(1.1,1.8),c); }
    for(let z=V.z0+10;z<V.z1-10;z+=dR(10,22)) flowers(1,cx+dP([-1,1])*dR(10,28),z,y0,6,2);
    for(let z=V.z0+8;z<V.z1-8;z+=dR(2.5,5)) tuft(2,cx+dP([-1,1])*dR(9,30),z,y0,dR(.4,.7)); }
  /* 4. the two city parks: flower ring round the fountain, beds, long grass, bushes */
  for(const [key,i,j] of [['lux',1,1],['ehv',2,-3]]){ const C=CITY[key], x0=C.cx+i*OW.P+OW.W/2, x1=C.cx+(i+1)*OW.P-OW.W/2, z0=C.cz+j*OW.P+OW.W/2, z1=C.cz+(j+1)*OW.P-OW.W/2, cx=(x0+x1)/2, cz=(z0+z1)/2, y0=.1;
    for(let k=0;k<26;k++){ const a=k/26*6.283; flowers(1,cx+Math.cos(a)*6.4,cz+Math.sin(a)*6.4,y0,2,.4); }
    for(let k=0;k<9;k++) flowers(1,dR(x0+5,x1-5),dR(z0+5,z1-5),y0,7,1.8);
    for(let k=0;k<90;k++) tuft(k<45?1:2,dR(x0+2,x1-2),dR(z0+2,z1-2),y0,dR(.3,.55));
    for(let k=0;k<10;k++) bushAt(1,dR(x0+3,x1-3),dP([z0+3,z1-3]),y0,dR(1.1,1.8)); }
  /* 5. town squares and car-free lanes: flowers in the tree pits */
  for(const q of PLACES.squares) for(let k=0;k<10;k++){ const a=k/10*6.283+.3; flowers(1,q.x+Math.cos(a)*24,q.z+Math.sin(a)*24,.17,5,1.0); }
}
