/* ===== WGSL shaders =====
   Scene uniform layout (floats): viewProj 0, lightVP 16, camPos 32, camRight 36 (w tanX), camUp 40 (w tanY), camFwd 44,
   sunDir 48 (w shadow strength), sunCol 52 (w stars), skyTop 56 (w clouds), skyHor 60 (w fog), skyGround 64 (w sun size),
   ambTop 68 (w window light), ambBot 72 (w wetness), misc 76 (x lightCount, y time, z shadow texel, w ground haze), lightPos 80, lightCol 208,
   lightGrid 336, fx 592 (x detail level 0-2 from the graphics preset, y night weight) */
const NL=32;
const WGSL_COMMON=/* wgsl */`
const PI=3.14159265;
struct Scene{
  viewProj:mat4x4f, lightVP:mat4x4f, camPos:vec4f, camRight:vec4f, camUp:vec4f, camFwd:vec4f,
  sunDir:vec4f, sunCol:vec4f, skyTop:vec4f, skyHor:vec4f, skyGround:vec4f, ambTop:vec4f, ambBot:vec4f, misc:vec4f,
  lightPos:array<vec4f,${NL}>, lightCol:array<vec4f,${NL}>, lightGrid:array<vec4u,64>, fx:vec4f
};
fn lightMask(P:vec3f)->u32{ let c=vec2i(clamp(floor((P.xz-vec2f(S.camFwd.w,S.misc.w))/24.0),vec2f(0.0),vec2f(15.0))); let k=c.y*16+c.x; return S.lightGrid[k>>2u][k&3]; }
@group(0) @binding(0) var<uniform> S:Scene;
fn hash3(p:vec3f)->f32{ var q=fract(p*0.3183099+vec3f(0.11,0.17,0.13)); q*=17.0; return fract(q.x*q.y*q.z*(q.x+q.y+q.z)); }
fn hash2(p:vec2f)->f32{ var q=fract(p*vec2f(0.1031,0.1030)); q+=dot(q,q.yx+33.33); return fract((q.x+q.y)*q.x); }
fn noise3(x:vec3f)->f32{ let i=floor(x); let f=fract(x); let u=f*f*(3.0-2.0*f);
  return mix(mix(mix(hash3(i),hash3(i+vec3f(1,0,0)),u.x),mix(hash3(i+vec3f(0,1,0)),hash3(i+vec3f(1,1,0)),u.x),u.y),
             mix(mix(hash3(i+vec3f(0,0,1)),hash3(i+vec3f(1,0,1)),u.x),mix(hash3(i+vec3f(0,1,1)),hash3(i+vec3f(1,1,1)),u.x),u.y),u.z); }
fn noise2(x:vec2f)->f32{ let i=floor(x); let f=fract(x); let u=f*f*(3.0-2.0*f);
  return mix(mix(hash2(i),hash2(i+vec2f(1,0)),u.x),mix(hash2(i+vec2f(0,1)),hash2(i+vec2f(1,1)),u.x),u.y); }
fn fbm3(p:vec3f)->f32{ var a=0.5; var s=0.0; var q=p; for(var i=0;i<4;i++){ s+=a*noise3(q); q=q*2.03+vec3f(1.7,9.2,3.1); a*=0.5; } return s; }
fn fbm2(p:vec2f)->f32{ var a=0.5; var s=0.0; var q=p; for(var i=0;i<4;i++){ s+=a*noise2(q); q=q*2.03+vec2f(1.7,9.2); a*=0.5; } return s; }
fn skyColor(dir:vec3f)->vec3f{
  let y=dir.y;
  var c=mix(S.skyHor.rgb,S.skyTop.rgb,pow(clamp(y,0.0,1.0),0.5));
  if(y<0.0){ c=mix(S.skyHor.rgb*0.9,S.skyGround.rgb,clamp(-y*5.0,0.0,1.0)); }
  let sd=S.sunDir.xyz; let mu=max(dot(dir,sd),0.0);
  c+=S.sunCol.rgb*(pow(mu,5.0)*0.22+pow(mu,40.0)*0.5)*smoothstep(-0.25,0.05,y+0.1);
  return c;
}`;

const WGSL_SCENE=WGSL_COMMON+/* wgsl */`
struct Inst{ a:vec4f, b:vec4f, c:vec4f, d:vec4f };
@group(0) @binding(1) var<storage,read> I:array<Inst>;
@group(0) @binding(2) var shadowTex:texture_depth_2d;
@group(0) @binding(3) var shadowSmp:sampler_comparison;
@group(0) @binding(4) var atlas:texture_2d<f32>;
@group(0) @binding(5) var linSmp:sampler;
struct VO{ @builtin(position) pos:vec4f, @location(0) wp:vec3f, @location(1) n:vec3f, @location(2) lp:vec3f, @location(3) on:vec3f,
  @location(4) col:vec4f, @location(5) @interpolate(flat) mat:vec4f, @location(6) uv:vec2f, @location(7) @interpolate(flat) sc:vec4f };
fn rot(v:vec3f,it:Inst)->vec3f{
  var p=v; let cx=cos(it.d.x); let sx=sin(it.d.x); p=vec3f(p.x,p.y*cx-p.z*sx,p.y*sx+p.z*cx);
  let cz=cos(it.d.y); let sz=sin(it.d.y); p=vec3f(p.x*cz-p.y*sz,p.x*sz+p.y*cz,p.z);
  let cy=cos(it.a.w); let sy=sin(it.a.w); return vec3f(p.x*cy+p.z*sy,p.y,-p.x*sy+p.z*cy);
}
@vertex fn vs(@location(0) p:vec3f,@location(1) n:vec3f,@location(2) uv:vec2f,@builtin(instance_index) ii:u32)->VO{
  let it=I[ii]; let s=it.b.xyz; let lp=p*s; var wp=rot(lp,it)+it.a.xyz; var nw=rot(normalize(n/max(s,vec3f(1e-4))),it);
  if(floor(it.b.w)==11.0){ wp=leafDisp(wp,rot(p,it),s); }
  if(it.d.w>0.5){ let J=bendJ(wp.xz); nw=normalize(vec3f(J.x*nw.x+J.y*nw.z,nw.y,J.z*nw.x+J.w*nw.z)); wp=bendP(wp); } // ground pieces arrive in street-grid space and are bent here, vertex by vertex
  var o:VO; o.pos=S.viewProj*vec4f(wp,1.0); o.wp=wp; o.n=nw; o.lp=lp; o.on=n; o.col=it.c;
  o.mat=vec4f(floor(it.b.w),fract(it.b.w),fract(it.a.x*0.137+it.a.z*0.0713+it.a.y*0.31),it.d.z); o.uv=uv; o.sc=vec4f(s,it.d.w);
  return o;
}
// The world bend, identical to WARP() in openworld.js: street-grid position -> winding world position (and its Jacobian a,b,c,d).
fn bendP(p:vec3f)->vec3f{ let x=p.x; let z=p.z;
  return vec3f(x+24.0*sin(z/118.0+1.3)+13.0*sin(z/53.0+x/210.0+0.5)+14.0*sin(x/260.0+2.1),p.y,z+20.0*sin(x/127.0+0.7)+12.0*sin(x/49.0-z/190.0+4.0)+12.0*sin(z/240.0+1.0)); }
fn bendJ(q:vec2f)->vec4f{ let x=q.x; let z=q.y; let c1=cos(z/118.0+1.3); let c2=cos(z/53.0+x/210.0+0.5); let c3=cos(x/260.0+2.1); let c4=cos(x/127.0+0.7); let c5=cos(x/49.0-z/190.0+4.0); let c6=cos(z/240.0+1.0);
  return vec4f(1.0+13.0*c2/210.0+14.0*c3/260.0,24.0*c1/118.0+13.0*c2/53.0,20.0*c4/127.0+12.0*c5/49.0,1.0-12.0*c5/190.0+12.0*c6/240.0); }
// lumpy tree crowns: push sphere vertices in and out with 3D noise
fn leafDisp(wp:vec3f,dir:vec3f,s:vec3f)->vec3f{
  let r=min(s.x,min(s.y,s.z)); let t=S.misc.y;
  if(r<0.5){ let k=clamp(dir.y+0.5,0.0,1.0); let w=k*k*s.y; /* grass and flowers: only the tips move */
    return wp+vec3f(sin(t*2.1+wp.x*0.7+wp.z*0.5)+0.5*sin(t*5.3+wp.z*2.1),0.0,cos(t*1.8+wp.z*0.6+wp.x*0.3))*0.07*w; }
  let n=noise3(wp*(1.6/sqrt(r))+vec3f(3.1))*0.65+noise3(wp*(3.7/sqrt(r)))*0.35;
  let sway=vec3f(sin(t*1.1+wp.x*0.21+wp.z*0.13),0.0,cos(t*0.9+wp.z*0.19))*0.045*r+vec3f(sin(t*3.7+wp.y*1.3+wp.x),sin(t*4.3+wp.z*1.7),cos(t*3.1+wp.y))*0.012*r;
  return wp+normalize(dir)*(n-0.5)*r*0.42+sway; // crowns breathe in the wind
}
@vertex fn vsShadow(@location(0) p:vec3f,@builtin(instance_index) ii:u32)->@builtin(position) vec4f{
  let it=I[ii]; var wp=rot(p*it.b.xyz,it)+it.a.xyz; if(floor(it.b.w)==11.0){ wp=leafDisp(wp,rot(p,it),it.b.xyz); } if(it.d.w>0.5){ wp=bendP(wp); } return S.lightVP*vec4f(wp,1.0);
}
// analytic exponential height fog with forward scattering toward the sun
fn applyFog(col:vec3f,P:vec3f,V:vec3f,dist:f32,a:f32)->vec3f{
  let b=0.028; let cy=max(S.camPos.y,-40.0); let py=max(P.y,-40.0); let dy=py-cy;
  var k=exp(-b*cy); if(abs(dy)>0.01){ k=(exp(-b*cy)-exp(-b*py))/(b*dy); }
  let f=clamp(1.0-exp(-dist*S.skyHor.w*1.15*k),0.0,0.985);
  let mu=max(dot(-V,S.sunDir.xyz),0.0);
  let ins=skyColor(-V)*0.92+S.sunCol.rgb*S.sunDir.w*(0.05*pow(mu,6.0)+0.02*pow(mu,2.0));
  return mix(col,ins*a,f);
}
fn shadowAt(P:vec3f,N:vec3f)->f32{
  if(S.sunDir.w<=0.001){ return 1.0; }
  let q=S.lightVP*vec4f(P+N*0.06,1.0); let uv=vec2f(q.x*0.5+0.5,0.5-q.y*0.5);
  if(any(uv<vec2f(0.001)) || any(uv>vec2f(0.999)) || q.z>1.0){ return 1.0; }
  let t=S.misc.z; var s=0.0;
  for(var y=-1;y<=1;y++){ for(var x=-1;x<=1;x++){ s+=textureSampleCompareLevel(shadowTex,shadowSmp,uv+vec2f(f32(x),f32(y))*t*1.2,q.z-0.0005); } }
  s/=9.0;
  let edge=smoothstep(0.85,1.0,max(abs(q.x),abs(q.y)));
  return mix(1.0,mix(1.0,s,S.sunDir.w),1.0-edge);
}
fn Dggx(nh:f32,a:f32)->f32{ let a2=a*a; let d=nh*nh*(a2-1.0)+1.0; return a2/(PI*d*d+1e-6); }
fn Vis(nl:f32,nv:f32,a:f32)->f32{ return 0.5/(nl*(nv*(1.0-a)+a)+nv*(nl*(1.0-a)+a)+1e-5); }
fn Fs(f0:vec3f,c:f32)->vec3f{ return f0+(vec3f(1.0)-f0)*pow(1.0-c,5.0); }
struct Surf{ alb:vec3f, rough:f32, metal:f32, em:vec3f, n:vec3f, ao:f32, wet:f32, coat:f32, wrap:f32 };
fn hemi(N:vec3f)->vec3f{ return mix(S.ambBot.rgb,S.ambTop.rgb,N.y*0.5+0.5); }
fn shade(P:vec3f,V:vec3f,s:Surf,sh:f32)->vec3f{
  let N=s.n; let nv=max(dot(N,V),1e-3); let a=max(s.rough*s.rough,0.002);
  let f0=mix(vec3f(0.04),s.alb,s.metal); let dc=s.alb*(1.0-s.metal);
  var col=vec3f(0.0);
  // sun / moon
  let L=S.sunDir.xyz; let nlr=dot(N,L); let nl=max(nlr,0.0); let H=normalize(L+V);
  let wrapD=max((nlr+s.wrap)/(1.0+s.wrap),0.0);
  let F=Fs(f0,max(dot(H,V),0.0));
  col+=S.sunCol.rgb*sh*(dc*wrapD/PI*(vec3f(1.0)-F) + F*Dggx(max(dot(N,H),0.0),a)*Vis(nl,nv,a)*nl);
  if(s.coat>0.0){ col+=S.sunCol.rgb*sh*s.coat*Fs(vec3f(0.04),max(dot(H,V),0.0))*Dggx(max(dot(N,H),0.0),0.012)*Vis(nl,nv,0.012)*nl; }
  // ambient: hemisphere diffuse + sky reflection
  col+=dc*hemi(N)*s.ao;
  let R=reflect(-V,N);
  let Fr=f0+(max(vec3f(1.0-s.rough),f0)-f0)*pow(1.0-nv,5.0);
  let env=skyColor(normalize(vec3f(R.x,max(R.y,-0.2),R.z)));
  col+=env*Fr*mix(1.0,0.15,s.rough)*s.ao*mix(0.5,1.0,sh);
  if(s.coat>0.0){ col+=env*s.coat*(0.04+0.96*pow(1.0-nv,5.0))*mix(0.6,1.0,sh); }
  // point lights
  let cnt=i32(S.misc.x);
  let rightH=normalize(vec3f(-V.z,0.0,V.x)+vec3f(1e-4,0.0,0.0));
  var lm=lightMask(P);
  while(lm!=0u){
    let i=countTrailingZeros(lm); lm&=lm-1u;
    let lc=S.lightCol[i]; var Lp=S.lightPos[i].xyz-P; let d=length(Lp); if(d>lc.w){ continue; }
    Lp/=d; let x=d/lc.w; let win=clamp(1.0-x*x*x*x,0.0,1.0);
    let att=win*win/(d*d+0.6);
    let pnl=max((dot(N,Lp)+s.wrap)/(1.0+s.wrap),0.0); let Hp=normalize(Lp+V);
    let Fp=Fs(f0,max(dot(Hp,V),0.0));
    col+=lc.rgb*att*(dc*pnl/PI + Fp*Dggx(max(dot(N,Hp),0.0),a)*Vis(max(dot(N,Lp),0.0),nv,a)*max(dot(N,Lp),0.0));
    if(s.coat>0.0){ col+=lc.rgb*att*s.coat*0.04*Dggx(max(dot(N,Hp),0.0),0.015)*Vis(max(dot(N,Lp),0.0),nv,0.015)*max(dot(N,Lp),0.0); }
    if(s.wet>0.0){ let dd=R-Lp; let e1=dot(dd,rightH); let e2=dd.y;
      col+=lc.rgb*s.wet*exp(-(e1*e1*(700.0+600.0*(1.0-s.rough))+e2*e2*10.0))*win*0.09; }
  }
  return col+s.em;
}
fn bump(N:vec3f,dx:f32,dy:f32)->vec3f{ let T=normalize(cross(vec3f(0.0,1.0,0.0),N)+vec3f(1e-4,0.0,0.0)); let B=cross(N,T); return normalize(N+T*dx+B*dy); }
fn flatBump(N:vec3f,dx:f32,dz:f32)->vec3f{ return normalize(N+vec3f(dx,0.0,dz)); }

// ---------- facade ----------
fn facade(i:VO,N:vec3f,V:vec3f,fw:f32)->Surf{
  var s:Surf; s.n=N; s.ao=1.0; s.wet=0.0; s.coat=0.0; s.wrap=0.0; s.metal=0.0; s.em=vec3f(0.0);
  let style=i.col.a; let base=i.col.rgb; let on=i.on; let seed=i.mat.z;
  if(on.y>0.5){ // roof
    let g=noise2(i.wp.xz*3.0); s.alb=vec3f(0.08,0.08,0.085)*(0.7+0.6*g); s.rough=0.85; return s; }
  if(on.y<-0.5){ s.alb=base*0.3; s.rough=0.9; return s; }
  var u=select(i.lp.x*sign(on.z),i.lp.z*-sign(on.x),abs(on.x)>0.5);
  let v=i.lp.y+i.sc.y*0.5;
  var fh=3.2; var sp=2.6; var ww=1.15; var wh=1.6; var sill=0.8;
  if(style>2.5&&style<3.5){ fh=3.6; sp=1.5; ww=1.35; wh=3.0; sill=0.3; }
  if(style>5.5){ fh=1.1; sp=1.0; ww=0.98; wh=0.42; sill=0.35; }
  let fl=floor(v/fh); let fv=v-fl*fh;
  let cellU=floor(u/sp+0.5); let x=u-cellU*sp;
  var gw=ww; var gh=wh; var gs=sill;
  if(fl<0.5&&style<5.5&&style!=3.0){ gw=sp*0.78; gh=2.3; gs=0.25; }
  let inWin=abs(x)<gw*0.5 && fv>gs && fv<gs+gh && v<i.sc.y-0.6;
  let edgeX=gw*0.5-abs(x); let edgeY=min(fv-gs,gs+gh-fv);
  let fade=clamp(1.0-fw*6.0,0.0,1.0);
  // wall
  var wall=base; var rough=0.85; var dx=0.0; var dy=0.0;
  let gr=fbm2(vec2f(u,v)*vec2f(0.35,0.5)+seed*20.0);
  if(style<0.5||(style>4.5&&style<5.5)){ // brick
    let bu=u/0.25; let row=floor(v/0.075); let bx=bu+select(0.0,0.5,fract(row*0.5)>0.25);
    let fx=fract(bx); let fy=fract(v/0.075);
    let mortar=(1.0-smoothstep(0.0,0.06,min(fx,1.0-fx)*0.25/0.075))*0.0+ (1.0-smoothstep(0.03,0.09,min(fy,1.0-fy)))*0.5+(1.0-smoothstep(0.01,0.05,min(fx,1.0-fx)))*0.5;
    let bh=hash2(vec2f(floor(bx),row)+seed);
    wall=mix(base*(0.75+0.5*bh),vec3f(0.42,0.4,0.37),clamp(mortar,0.0,1.0)*fade);
    dy=(fy-0.5)*0.0; dx=0.0; rough=0.9;
  } else if(style<1.5){ // plaster
    wall=base*(0.86+0.22*gr); wall*=mix(0.75,1.0,smoothstep(0.0,1.6,v)); rough=0.9;
    let streak=noise2(vec2f(u*3.0,v*0.15))*smoothstep(0.9,0.0,gs-fv)*step(fv,gs)*step(abs(x),gw*0.5+0.1)*0.22*fade; wall*=1.0-streak; // rain streaks below the sills
  } else if(style<2.5){ // sandstone blocks
    let bx=u/0.9; let row=floor(v/0.45); let ox=bx+select(0.0,0.5,fract(row*0.5)>0.25);
    let fx=fract(ox); let fy=fract(v/0.45); let j=(1.0-smoothstep(0.0,0.04,min(fx,1.0-fx)))+(1.0-smoothstep(0.0,0.06,min(fy,1.0-fy)));
    wall=base*(0.8+0.35*hash2(vec2f(floor(ox),row)+seed))*(0.85+0.3*gr); wall=mix(wall,wall*0.55,clamp(j,0.0,1.0)*fade); rough=0.88;
  } else if(style<3.5){ // modern red metal grid
    wall=base*(0.9+0.1*gr); rough=0.45; s.metal=0.6;
  } else if(style<4.5){ // white hotel with balcony slabs
    wall=base*(0.9+0.12*gr); rough=0.8;
    if(fv<0.22){ wall=base*1.05; dy=-0.6; }
    if(fv>0.22&&fv<0.5){ s.ao=0.55; }
  } else { // yacht white
    wall=base; rough=0.25; s.coat=0.6;
  }
  // cornice band between floors
  if(style<2.5&&fv<0.16&&fl>0.5){ wall=mix(wall,base*1.15+0.06,0.7); dy=0.5; }
  s.alb=wall; s.rough=rough;
  // grime near ground
  s.alb*=mix(0.55,1.0,smoothstep(0.0,1.2,v));
  if(inWin){
    let fr=0.07;
    if(edgeX<fr||edgeY<fr){ // frame
      s.alb=select(vec3f(0.85,0.84,0.8),vec3f(0.06,0.06,0.07),style>2.5&&style<3.5); s.rough=0.5;
      if(style>2.5&&style<3.5){ s.alb=base*0.6; s.metal=0.5; }
      dx=select(0.0,sign(x)*0.6,edgeX<fr); dy=select(0.0,0.6,edgeY<fr&&fv-gs<fr);
    } else {
      let h=hash2(vec2f(cellU,fl)+seed*13.0);
      let lit=step(1.0-0.62*S.ambTop.w,h);
      // interior: warm room, ceiling lamp falloff, curtain
      let wx=(x/(gw*0.5)); let wy=(fv-gs)/gh;
      let tone=mix(mix(vec3f(1.0,0.62,0.28),vec3f(0.9,0.8,0.6),step(0.45,h)),vec3f(0.45,0.6,0.9),step(0.86,h));
      var room=tone*mix(0.35,1.0,wy)*(1.0-0.5*wx*wx);
      // interior mapping: trace the view ray into a box room behind the pane
      let Tw=normalize(cross(vec3f(0.0,1.0,0.0),N)); let rd=vec3f(-dot(V,Tw),-V.y,max(dot(V,N),0.02));
      let dep=3.4+2.0*hash2(vec2f(cellU,fl)+7.7);
      let tx=(select(-sp*0.5,sp*0.5,rd.x>0.0)-x)/(rd.x+sign(rd.x)*1e-4+1e-5);
      let ty=(select(0.0,fh,rd.y>0.0)-fv)/(rd.y+sign(rd.y)*1e-4+1e-5);
      let tz=dep/rd.z; let tt=min(tx,min(ty,tz)); let hp=vec3f(x,fv,0.0)+rd*tt;
      var surf=vec3f(0.62,0.56,0.5);
      if(tz<=tx&&tz<=ty){ surf=mix(vec3f(0.7,0.62,0.52),vec3f(0.5,0.58,0.6),step(0.5,hash2(vec2f(cellU,fl)+1.9)));
        if(hp.y<0.95&&abs(hp.x+0.3*(h-0.5)*sp)<sp*0.28){ surf*=0.35; } // furniture silhouette
        if(abs(hp.y-1.75)<0.28&&abs(hp.x-0.25*sp*(h-0.5))<0.36){ surf=vec3f(0.25,0.3,0.4)+0.4*vec3f(h,fract(h*7.0),fract(h*13.0)); } }
      else if(ty<tx){ surf=select(vec3f(0.32,0.22,0.14),vec3f(0.85,0.83,0.8),rd.y>0.0); }
      else { surf*=0.8; }
      let lampP=vec3f(0.0,fh-0.5,dep*0.45); let ld=hp-lampP; let lamp=2.2/(1.0+dot(ld,ld)*0.9);
      let iroom=surf*lamp; let ifade=fade*smoothstep(0.03,0.2,rd.z);
      room=mix(room,tone*iroom,ifade);
      let shop=step(fl,0.5); // ground floor: shop windows are lit from the street and show their goods
      let goods=mix(1.0,0.55+0.9*hash2(vec2f(floor(hp.x*3.0)+cellU*7.0,floor(hp.y*2.2))),shop*step(hp.y,1.9)*step(tz,min(tx,ty)));
      let dayRoom=surf*goods*(S.ambTop.rgb+S.ambBot.rgb)*mix(0.07,0.5,shop)*(1.0-tt/(dep*2.2))*ifade;
      let curt=step(0.6,hash2(vec2f(cellU,fl)+3.1)); let cpos=abs(wx)>0.55-0.2*h;
      if(curt>0.5&&cpos){ room*=vec3f(0.9,0.6,0.45)*(0.8+0.2*sin(wx*40.0)); }
      let env=skyColor(reflect(-V,N));
      let fres=0.05+0.95*pow(1.0-max(dot(N,V),0.0),5.0);
      s.alb=vec3f(0.02); s.rough=0.08;
      s.em=room*lit*1.5*S.ambTop.w*(0.6+0.5*hash2(vec2f(cellU*1.7,fl*3.1))) + dayRoom*(1.0-fres) + env*fres*0.6;
      s.ao=0.6;
      let top=gs+gh-fv; if(top<0.25){ s.em*=mix(0.4,1.0,top/0.25); }
      if(style>2.5&&style<3.5){ let mull=abs(fract((x/gw)*2.0+0.5)-0.5)<0.02; if(mull){ s.alb=base*0.5; s.em=vec3f(0.0); s.metal=0.6; s.rough=0.4; } }
    }
    // sill below window
  } else if(fv<gs&&fv>gs-0.12&&abs(x)<gw*0.5+0.08&&style<2.5){ s.alb=vec3f(0.75,0.73,0.7); dy=0.7; s.rough=0.6; }
  else if(fv<gs&&fv>gs-0.5&&abs(x)<gw*0.5&&style<2.5){ s.ao=0.85; }
  s.ao*=mix(0.5,1.0,smoothstep(0.0,1.8,v)); // grounding: walls darken toward the pavement
  s.n=bump(N,dx*fade,dy*fade);
  return s;
}

@fragment fn fs(i:VO,@builtin(front_facing) ff:bool)->@location(0) vec4f{ return vec4f(fsBody(i,ff).rgb,1.0); }
@fragment fn fsCut(i:VO,@builtin(front_facing) ff:bool)->@location(0) vec4f{ let c=fsBody(i,ff); if(c.a<0.5){ discard; } return vec4f(c.rgb,1.0); }
fn fsBody(i:VO,ff:bool)->vec4f{
  var cutA=1.0;
  let fwW=length(fwidth(i.wp)); let fwL=length(fwidth(i.lp));
  var N=normalize(i.n); if(!ff){ N=-N; }
  let toC=S.camPos.xyz-i.wp; let dist=length(toC); let V=toC/dist;
  let mat=i.mat.x; let t=S.misc.y; let wetG=S.ambBot.w;
  var s:Surf; s.alb=i.col.rgb; s.rough=max(i.mat.y,0.03); s.metal=0.0; s.em=vec3f(0.0); s.n=N; s.ao=1.0; s.wet=0.0; s.coat=0.0; s.wrap=0.0;
  var col=vec3f(0.0); var direct=true; var leafEm=vec3f(0.0);
  if(mat<0.5){ s.metal=i.col.a; }
  else if(mat<1.5){ col=i.col.rgb*i.col.a; direct=false; }
  else if(mat<2.5){ // lava orb
    let q=i.lp/max(i.sc.x,0.01)*2.6+vec3f(0.0,t*0.25,i.mat.z*10.0);
    let f=fbm3(q); let veins=pow(1.0-abs(f*2.0-1.0),8.0);
    let fres=pow(1.0-max(dot(N,V),0.0),2.0);
    let crust=smoothstep(0.42,0.62,fbm3(q*1.7+3.0));
    var c=mix(vec3f(2.6,0.9,0.18),vec3f(0.35,0.05,0.01),crust);
    c+=vec3f(6.0,2.6,0.6)*veins+vec3f(2.6,0.8,0.15)*fres;
    col=c*i.col.a; direct=false;
  }
  else if(mat<3.5){ // water
    let w=i.wp.xz;
    var g=vec2f(0.0);
    g+=vec2f(cos(w.x*0.21+w.y*0.05+t*0.9),0.0)*0.9; g+=vec2f(0.0,cos(w.y*0.33-w.x*0.11+t*1.2))*0.7;
    g+=vec2f(cos(dot(w,vec2f(0.7,0.5))*1.3+t*1.9),cos(dot(w,vec2f(-0.4,0.8))*1.7+t*2.3))*0.35;
    g+=(vec2f(noise2(w*1.8+t*0.6),noise2(w*1.8-t*0.5+5.0))-0.5)*0.7;
    let fade=clamp(1.0-fwW*0.8,0.15,1.0);
    let Nw=normalize(vec3f(g.x*0.08*fade,1.0,g.y*0.08*fade));
    let R=reflect(-V,Nw); var rc=skyColor(vec3f(R.x,abs(R.y),R.z));
    let mu=max(dot(R,S.sunDir.xyz),0.0); rc+=S.sunCol.rgb*pow(mu,600.0)*60.0*fade;
    let fr=0.02+0.98*pow(1.0-max(dot(Nw,V),0.0),5.0);
    let deep=i.col.rgb*(hemi(vec3f(0.0,1.0,0.0))*0.6);
    var ws:Surf; ws.alb=vec3f(0.0); ws.rough=0.05; ws.metal=0.0; ws.em=vec3f(0.0); ws.n=Nw; ws.ao=1.0; ws.wet=1.6; ws.coat=0.0; ws.wrap=0.0;
    col=mix(deep,rc,clamp(fr,0.0,1.0))+shade(i.wp,V,ws,1.0)*0.6; direct=false;
  }
  else if(mat<4.5){ s=facade(i,N,V,fwL); }
  else if(mat<5.5){ // pavers / cobbles
    let p=i.wp.xz/vec2f(0.32,0.16); let row=floor(p.y); let px=vec2f(p.x+select(0.0,0.5,fract(row*0.5)>0.25),p.y);
    let f=fract(px); let id=floor(px); let e=min(min(f.x,1.0-f.x)*0.32,min(f.y,1.0-f.y)*0.16);
    let fade=clamp(1.0-fwW*14.0,0.0,1.0);
    let joint=1.0-smoothstep(0.0,0.022,e); let hv=hash2(id);
    s.alb=i.col.rgb*(0.88+0.2*hv)*(0.92+0.16*fbm2(i.wp.xz*0.4))*mix(1.0,0.55,joint*fade);
    let puddle=smoothstep(0.55,0.62,fbm2(i.wp.xz*0.18)+wetG*0.15);
    s.wet=wetG; s.rough=mix(mix(0.6,0.22,wetG),0.03,puddle*wetG);
    let gx=select(0.0,sign(f.x-0.5),min(f.x,1.0-f.x)*0.32<0.03); let gz=select(0.0,sign(f.y-0.5),min(f.y,1.0-f.y)*0.16<0.03);
    s.n=flatBump(N,gx*0.35*fade*(1.0-puddle),gz*0.35*fade*(1.0-puddle)); s.ao=mix(1.0,0.5,joint*fade);
    s.alb*=mix(1.0,0.55,wetG*(1.0-joint*0.5));
  }
  else if(mat<6.5){ col=vec3f(0.0); direct=false; } // transparent glass handled in fsGlass
  else if(mat<7.5){ // asphalt
    let fade=clamp(1.0-fwW*4.0,0.0,1.0);
    var ag=0.0; var ag2=0.5; if(fade>0.0){ ag=noise2(i.wp.xz*9.0)*fade; ag2=noise2(i.wp.zx*9.0); } let pch=fbm2(i.wp.xz*0.08);
    let crack=(1.0-smoothstep(0.0,0.025,abs(fbm2(i.wp.xz*0.35)-0.5)))*smoothstep(0.5,0.7,pch);
    s.alb=i.col.rgb*(0.75+0.5*ag)*(0.85+0.3*pch)*(1.0-crack*0.6);
    let track=0.0;
    let puddle=smoothstep(0.58,0.66,fbm2(i.wp.xz*0.11+vec2f(3.0,1.0))+wetG*0.12);
    s.wet=wetG; s.rough=mix(mix(0.88,0.35,wetG),0.03,puddle*wetG)*(1.0-track*0.15); // dry asphalt is matte; it only shines when wet
    s.alb*=mix(1.0,0.5,wetG);
    s.n=flatBump(N,(ag-0.5)*0.04*(1.0-puddle),(ag2-0.5)*0.04*fade*(1.0-puddle));
  }
  else if(mat<8.5){ // car paint with metallic flakes + clearcoat
    let fl=hash3(floor(i.wp*420.0)); let fade=clamp(1.0-fwW*60.0,0.0,1.0);
    s.alb=i.col.rgb*(1.0+(fl-0.5)*0.35*fade*i.col.a); s.metal=0.45*i.col.a; s.coat=1.0; s.rough=max(i.mat.y,0.18);
  }
  else if(mat<9.5){ // decal from atlas
    let slot=i.mat.w; let cell=vec2f(slot%4.0,floor(slot/4.0));
    let uv=(cell+clamp(i.uv,vec2f(0.002),vec2f(0.998)))/vec2f(4.0,8.0);
    let tx=textureSampleLevel(atlas,linSmp,uv,0.0);
    cutA=tx.a;
    s.alb=tx.rgb*i.col.rgb; s.rough=0.5; s.em=tx.rgb*i.col.a;
  }
  else if(mat<10.5){ // tyre
    let ang=atan2(i.lp.y,i.lp.z); let radial=abs(i.on.x)<0.6;
    let groove=select(0.0,step(0.85,fract(ang*9.55)),radial)+select(0.0,step(0.88,fract(i.lp.x/max(i.sc.x,0.01)*4.0+0.5)),radial);
    s.alb=vec3f(0.035)*(1.0-0.5*clamp(groove,0.0,1.0)); s.rough=0.85;
  }
  else if(mat<11.5){ // foliage
    let fd=clamp(1.0-fwW*3.0,0.0,1.0); var g2=0.5; var g3=0.5; var g4=0.5; if(fd>0.0){ g2=noise3(i.wp*7.0); g3=noise3(i.wp*7.0+vec3f(5.0)); g4=noise3(i.wp*7.0+vec3f(9.0)); }
    let g=noise3(i.wp*2.2); let hgt=clamp(i.lp.y/max(i.sc.y,0.01)+0.5,0.0,1.0);
    let clump=smoothstep(0.2,0.6,g2)*0.35+0.65;
    s.alb=i.col.rgb*(0.55+0.9*g)*mix(0.5,1.35,hgt)*mix(1.0,clump,fd); s.alb=mix(s.alb,s.alb*vec3f(1.25,1.15,0.6),smoothstep(0.6,0.9,g)*0.5);
    s.rough=0.65; s.wrap=0.6; s.ao=mix(0.4,1.0,hgt);
    s.n=normalize(N+(vec3f(g2,g3,g4)-0.5)*0.9*fd);
    let back=pow(max(dot(-V,S.sunDir.xyz),0.0),4.0); leafEm=i.col.rgb*vec3f(1.6,1.9,0.5)*S.sunCol.rgb*back*0.22;
  }
  else if(mat<12.5){ // opaque glass (car windows, shop glass)
    let R=reflect(-V,N); let fres=0.04+0.96*pow(1.0-max(dot(N,V),0.0),5.0);
    s.alb=i.col.rgb; s.rough=0.05; s.em=skyColor(R)*fres*0.9;
  }
  else if(mat<13.5){ // stone / rock / concrete
    let q=i.wp*vec3f(0.6,0.9,0.6); let f=fbm3(q); let f2=noise3(q*4.0);
    s.alb=i.col.rgb*(0.6+0.7*f)*(0.85+0.3*f2); s.rough=0.9;
    let dx=noise3(q*2.0+vec3f(0.3,0.0,0.0))-noise3(q*2.0-vec3f(0.3,0.0,0.0)); let dy=noise3(q*2.0+vec3f(0.0,0.3,0.0))-noise3(q*2.0-vec3f(0.0,0.3,0.0));
    s.n=bump(N,dx*1.5,dy*1.5);
  }
  else if(mat<14.5){ s.wrap=0.45; s.rough=0.55; } // skin
  else if(mat<15.5){ // rusted metal (blast furnace)
    let f=fbm3(i.wp*vec3f(0.8,1.6,0.8)); let rust=smoothstep(0.42,0.7,f);
    s.alb=mix(i.col.rgb,vec3f(0.32,0.12,0.05),rust); s.metal=mix(0.7,0.1,rust); s.rough=mix(0.45,0.9,rust);
    let band=step(0.92,fract(i.wp.y*0.8)); s.alb*=1.0-band*0.4; s.ao=1.0-band*0.4;
  }
  else { // grass / fields
    let q=i.wp.xz; let f=fbm2(q*0.05); let f2=noise2(q*0.7); let fade=clamp(1.0-fwW*3.0,0.0,1.0);
    let big=fbm2(q*0.012+vec2f(7.0)); let blade=noise2(q*vec2f(9.0,2.5))*noise2(q*vec2f(2.5,9.0));
    var gcol=mix(i.col.rgb*vec3f(0.8,0.95,0.7),i.col.rgb*vec3f(1.6,1.35,0.75),smoothstep(0.35,0.7,big)); // dry and lush patches
    gcol=mix(gcol,gcol*vec3f(1.5,1.3,0.5),smoothstep(0.6,0.8,noise2(q*0.09+vec2f(3.0)))*0.5); // clover / flower drifts
    let mow=mix(1.0,0.88,step(0.5,fract((q.x+q.y)*0.09))*clamp(1.0-fwW*0.6,0.0,1.0));
    s.alb=gcol*(0.7+0.5*f)*(0.8+0.4*f2*fade)*(0.75+0.6*blade*fade)*mow; s.rough=0.95; s.wrap=0.35;
    if(i.col.a>0.5){ let row=fract(q.x*0.5); s.alb*=mix(1.0,0.72,step(0.5,row)*fade); }
  }
  if(direct){ let sh=shadowAt(i.wp,N); s.em+=leafEm*sh; col=shade(i.wp,V,s,sh); }
  // atmosphere: distance + height fog tinted by sky in view direction
  let fogD=S.skyHor.w;
  col=applyFog(col,i.wp,V,dist,1.0);
  return vec4f(col,cutA);
}
@fragment fn fsGlass(i:VO,@builtin(front_facing) ff:bool)->@location(0) vec4f{
  var N=normalize(i.n); if(!ff){ N=-N; }
  let toC=S.camPos.xyz-i.wp; let dist=length(toC); let V=toC/dist;
  let R=reflect(-V,N); let nv=max(dot(N,V),0.0); let fres=0.06+0.94*pow(1.0-nv,5.0);
  var refl=skyColor(R)*fres;
  let L=S.sunDir.xyz; let H=normalize(L+V); refl+=S.sunCol.rgb*shadowAt(i.wp,N)*Dggx(max(dot(N,H),0.0),0.01)*0.04*max(dot(N,L),0.0);
  let cnt=i32(S.misc.x);
  var lm=lightMask(i.wp);
  while(lm!=0u){ let k=countTrailingZeros(lm); lm&=lm-1u; let lc=S.lightCol[k]; var Lp=S.lightPos[k].xyz-i.wp; let d=length(Lp); if(d>lc.w){ continue; } Lp/=d;
    let Hp=normalize(Lp+V); refl+=lc.rgb*0.04*Dggx(max(dot(N,Hp),0.0),0.01)*max(dot(N,Lp),0.0)/(d*d+0.6); }
  let a=clamp(mix(i.col.a,1.0,fres),0.0,1.0);
  var col=i.col.rgb*hemi(N)*a+refl;
  col=applyFog(col,i.wp,V,dist,a);
  return vec4f(col,a);
}`;

const WGSL_SKY=WGSL_COMMON+/* wgsl */`
struct VO{ @builtin(position) pos:vec4f, @location(0) ndc:vec2f };
@vertex fn vs(@builtin(vertex_index) vi:u32)->VO{ var p=array<vec2f,3>(vec2f(-1,-1),vec2f(3,-1),vec2f(-1,3)); var o:VO; o.pos=vec4f(p[vi],1.0,1.0); o.ndc=p[vi]; return o; }
/* Sky dome. Everything here only runs for pixels no geometry covers, so it costs nothing where the city fills the screen.
   Layers, back to front: gradient, sun or moon, cumulus, cirrus streaks, stars and the Milky Way, then two mountain ranges on the horizon.
   S.fx.x is the detail level of the graphics preset (0 = Niedrig): the finer layers switch off there. */
fn ridgeH(az:vec2f,k:f32,o:vec2f,base:f32,amp:f32,fine:f32)->f32{ return base+amp*max(fbm2(az*k+o)-0.32,0.0)+fine*(noise2(az*k*6.0+o*2.0)-0.5); }
@fragment fn fs(i:VO)->@location(0) vec4f{
  let d=normalize(S.camFwd.xyz+S.camRight.xyz*i.ndc.x*S.camRight.w+S.camUp.xyz*i.ndc.y*S.camUp.w);
  var c=skyColor(d); let t=S.misc.y; let det=S.fx.x; let aa=fwidth(d.y)*1.5+1e-4; // derivatives only in uniform control flow
  let sd=S.sunDir.xyz; let mu=dot(d,sd); let ss=S.skyGround.w;
  let night=smoothstep(0.3,0.8,S.sunCol.w); // at night sunDir points at the moon
  if(ss>0.0&&night<0.99){ let disc=smoothstep(1.0-ss,1.0-ss*0.6,mu); c+=S.sunCol.rgb*disc*12.0*(1.0-night); }
  if(night>0.01){ // moon: a disc with soft seas, and a wide pale halo
    let r=0.034; let tx=normalize(cross(sd,vec3f(0.0,1.0,0.0))+vec3f(1e-4,0.0,0.0)); let ty=cross(tx,sd); let q=vec2f(dot(d,tx),dot(d,ty))/r;
    let inD=1.0-smoothstep(0.92,1.02,length(q))*1.0; let front=step(0.0,mu);
    let seas=fbm2(q*1.6+vec2f(4.0,1.0)); let limb=sqrt(max(0.0,1.0-dot(q,q)));
    let moonCol=vec3f(0.95,0.95,1.0)*(0.5+0.5*smoothstep(0.38,0.6,seas))*(0.65+0.35*limb)*1.5;
    c=mix(c,moonCol,inD*front*night);
    c+=vec3f(0.55,0.65,0.95)*(pow(max(mu,0.0),900.0)*0.35+pow(max(mu,0.0),60.0)*0.05)*night;
  }
  var cov=0.0;
  if(d.y>-0.02){
    let sp=d.xz/max(d.y+0.12,0.05);
    let cl=fbm2(sp*0.55+vec2f(t*0.004,0.0)); let cl2=fbm2(sp*1.6+vec2f(t*0.01,3.0));
    cov=smoothstep(0.5-S.skyTop.w*0.18,0.85,cl*0.75+cl2*0.35)*S.skyTop.w*smoothstep(-0.02,0.2,d.y);
    let lit=S.skyHor.rgb*0.7+S.sunCol.rgb*(0.25+pow(max(mu,0.0),3.0)*0.9)*(0.6+0.6*cl2);
    let base=mix(1.0,0.72,smoothstep(0.4,0.9,cl2)); // thicker parts are darker underneath
    c=mix(c,(lit*0.8+S.skyTop.rgb*0.25)*base,cov*0.9);
    c+=S.sunCol.rgb*cov*pow(max(mu,0.0),10.0)*0.35*(1.0-cov*0.6); // silver lining
    if(det>0.5){ // cirrus: thin high streaks, pink at sunset, nearly invisible at night
      let sp2=d.xz/max(d.y+0.35,0.1); let w=vec2f(sp2.x*0.35+sp2.y*0.2,sp2.y*2.6-sp2.x*0.5)+vec2f(t*0.0025,0.0);
      let ci=smoothstep(0.55,0.85,fbm2(w*1.3))*smoothstep(0.3,0.7,noise2(sp2*0.4+vec2f(9.0)))*smoothstep(0.04,0.3,d.y)*(1.0-cov);
      let cc=S.skyHor.rgb*0.55+S.sunCol.rgb*(0.18+pow(max(mu,0.0),2.0)*0.4);
      c=mix(c,cc,ci*0.32*(1.0-night));
    }
    let g=floor(d*820.0); let h=hash3(g);
    // Milky Way: a soft band across the night sky with dark dust lanes; more stars inside it
    let nrm=normalize(vec3f(0.35,0.62,0.7)); let bd=dot(d,nrm); let band=exp(-bd*bd*26.0)*select(0.0,1.0,det>0.5);
    let thr=0.9988-band*0.0016;
    let st=step(thr,h)*S.sunCol.w*smoothstep(0.02,0.3,d.y)*(1.0-cov)*(0.55+0.45*sin(t*2.0+h*90.0));
    c+=vec3f(st*3.2)*mix(vec3f(0.75,0.85,1.0),vec3f(1.0,0.95,0.85),fract(h*777.0));
    if(band>0.01){ let glow=band*(0.3+0.9*fbm3(d*5.0))*(1.0-0.55*smoothstep(0.45,0.75,noise3(d*11.0+vec3f(3.0))));
      c+=vec3f(0.5,0.55,0.8)*0.06*glow*S.sunCol.w*(1.0-cov)*smoothstep(0.0,0.3,d.y); }
  }
  // distant mountains: a far pale range and a nearer darker one, coloured by the air in between (aerial perspective)
  if(d.y<0.13){
    let az=normalize(d.xz+vec2f(1e-5,0.0));
    let hz=S.skyHor.rgb; let sunAz=normalize(sd.xz+vec2f(1e-5,0.0));
    let rim=pow(max(dot(az,sunAz),0.0),5.0)*(1.0-smoothstep(0.05,0.45,sd.y))*(1.0-night);
    let h1=ridgeH(az,2.1,vec2f(3.0,7.0),0.01,0.17,0.007);
    let farC=mix(S.ambTop.rgb*0.3+S.skyGround.rgb*0.4,hz,0.6)+S.sunCol.rgb*rim*0.035;
    c=mix(c,farC,1.0-smoothstep(h1-aa,h1+aa,d.y));
    let h2=ridgeH(az,3.6,vec2f(11.0,2.0),0.0,0.1,0.005)-0.004;
    var nearC=mix(S.ambTop.rgb*0.18+S.skyGround.rgb*0.6,hz,0.42)+S.sunCol.rgb*rim*0.05;
    if(det>0.5&&night>0.2){ // little villages light up on the hills at night
      let cell=floor(vec2f(atan2(az.y,az.x)*260.0,(h2-d.y)*900.0)); let lh=hash2(cell);
      nearC+=vec3f(1.0,0.62,0.3)*step(0.992,lh)*smoothstep(0.0,0.004,h2-d.y)*night*0.6; }
    c=mix(c,nearC,1.0-smoothstep(h2-aa,h2+aa,d.y));
  }
  return vec4f(c,1.0);
}`;

const WGSL_POST=/* wgsl */`
struct VO{ @builtin(position) pos:vec4f, @location(0) uv:vec2f };
@vertex fn vs(@builtin(vertex_index) vi:u32)->VO{ var p=array<vec2f,3>(vec2f(-1,-1),vec2f(3,-1),vec2f(-1,3)); var o:VO; o.pos=vec4f(p[vi],0.0,1.0); o.uv=vec2f(p[vi].x*0.5+0.5,0.5-p[vi].y*0.5); return o; }
@group(0) @binding(0) var src:texture_2d<f32>;
@group(0) @binding(1) var smp:sampler;
@group(0) @binding(2) var<uniform> P:vec4f;
fn tap(uv:vec2f)->vec3f{ return textureSampleLevel(src,smp,uv,0.0).rgb; }
@fragment fn down(i:VO)->@location(0) vec4f{
  let t=P.xy; let uv=i.uv;
  let a=tap(uv+t*vec2f(-2,-2)); let b=tap(uv+t*vec2f(0,-2)); let c=tap(uv+t*vec2f(2,-2));
  let d=tap(uv+t*vec2f(-2,0)); let e=tap(uv); let f=tap(uv+t*vec2f(2,0));
  let g=tap(uv+t*vec2f(-2,2)); let h=tap(uv+t*vec2f(0,2)); let k=tap(uv+t*vec2f(2,2));
  let j=tap(uv+t*vec2f(-1,-1)); let l=tap(uv+t*vec2f(1,-1)); let m=tap(uv+t*vec2f(-1,1)); let n=tap(uv+t*vec2f(1,1));
  var o=e*0.125+(a+c+g+k)*0.03125+(b+d+f+h)*0.0625+(j+l+m+n)*0.125;
  if(P.w>0.5){ let br=max(o.r,max(o.g,o.b)); let kn=P.z*0.5; var rq=clamp(br-P.z+kn,0.0,2.0*kn); rq=rq*rq/(4.0*kn+1e-4);
    let w=max(rq,br-P.z)/max(br,1e-4); o=min(o*w,vec3f(30.0)); }
  return vec4f(o,1.0);
}
@fragment fn up(i:VO)->@location(0) vec4f{
  let t=P.xy*P.z; let uv=i.uv;
  let o=tap(uv)*4.0+(tap(uv+vec2f(-t.x,0))+tap(uv+vec2f(t.x,0))+tap(uv+vec2f(0,-t.y))+tap(uv+vec2f(0,t.y)))*2.0
    +tap(uv+vec2f(-t.x,-t.y))+tap(uv+vec2f(t.x,-t.y))+tap(uv+vec2f(-t.x,t.y))+tap(uv+vec2f(t.x,t.y));
  return vec4f(o/16.0*P.w,1.0);
}`;
const WGSL_COMP=/* wgsl */`
struct VO{ @builtin(position) pos:vec4f, @location(0) uv:vec2f };
@vertex fn vs(@builtin(vertex_index) vi:u32)->VO{ var p=array<vec2f,3>(vec2f(-1,-1),vec2f(3,-1),vec2f(-1,3)); var o:VO; o.pos=vec4f(p[vi],0.0,1.0); o.uv=vec2f(p[vi].x*0.5+0.5,0.5-p[vi].y*0.5); return o; }
@group(0) @binding(0) var hdr:texture_2d<f32>;
@group(0) @binding(1) var blm:texture_2d<f32>;
@group(0) @binding(2) var smp:sampler;
@group(0) @binding(3) var<uniform> C:array<vec4f,4>; // [exposure,bloom,flash,fade] [time,saturation,grain,chromatic] [tint rgb, vignette] [fxaa on,-,-,-]
fn aces(x:vec3f)->vec3f{
  let m1=mat3x3f(vec3f(0.59719,0.07600,0.02840),vec3f(0.35458,0.90834,0.13383),vec3f(0.04823,0.01566,0.83777));
  let m2=mat3x3f(vec3f(1.60475,-0.10208,-0.00327),vec3f(-0.53108,1.10813,-0.07276),vec3f(-0.07367,-0.00605,1.07602));
  let v=m1*x; let a=v*(v+0.0245786)-0.000090537; let b=v*(0.983729*v+0.4329510)+0.238081; return clamp(m2*(a/b),vec3f(0.0),vec3f(1.0)); }
/* FXAA (edge smoothing after Lottes): edges are found on the tone-mapped brightness, then the HDR colour is blended along the edge.
   Nine texture reads per pixel, cheap enough for older graphics cards; works on every graphics level, also without MSAA. */
fn lum(c:vec3f)->f32{ return dot(aces(c*C[0].x*C[2].rgb),vec3f(0.299,0.587,0.114)); }
fn fxaa(uv:vec2f,cM:vec3f)->vec3f{
  let px=1.0/vec2f(textureDimensions(hdr));
  let lNW=lum(textureSampleLevel(hdr,smp,uv+vec2f(-1.0,-1.0)*px,0.0).rgb); let lNE=lum(textureSampleLevel(hdr,smp,uv+vec2f(1.0,-1.0)*px,0.0).rgb);
  let lSW=lum(textureSampleLevel(hdr,smp,uv+vec2f(-1.0,1.0)*px,0.0).rgb); let lSE=lum(textureSampleLevel(hdr,smp,uv+vec2f(1.0,1.0)*px,0.0).rgb); let lM=lum(cM);
  let lMin=min(lM,min(min(lNW,lNE),min(lSW,lSE))); let lMax=max(lM,max(max(lNW,lNE),max(lSW,lSE)));
  if(lMax-lMin<max(0.0312,lMax*0.125)){ return cM; }
  var dir=vec2f(-((lNW+lNE)-(lSW+lSE)),(lNW+lSW)-(lNE+lSE));
  let red=max((lNW+lNE+lSW+lSE)*0.03125,1.0/128.0); let rcp=1.0/(min(abs(dir.x),abs(dir.y))+red);
  dir=clamp(dir*rcp,vec2f(-8.0),vec2f(8.0))*px;
  let a=0.5*(textureSampleLevel(hdr,smp,uv+dir*(1.0/3.0-0.5),0.0).rgb+textureSampleLevel(hdr,smp,uv+dir*(2.0/3.0-0.5),0.0).rgb);
  let b=a*0.5+0.25*(textureSampleLevel(hdr,smp,uv-dir*0.5,0.0).rgb+textureSampleLevel(hdr,smp,uv+dir*0.5,0.0).rgb);
  let lB=lum(b); if(lB<lMin||lB>lMax){ return a; } return b; }
@fragment fn fs(i:VO)->@location(0) vec4f{
  let uv=i.uv; let cc=uv-0.5; let r2=dot(cc,cc); let ca=C[1].w*r2;
  var h=vec3f(textureSampleLevel(hdr,smp,uv-cc*ca,0.0).r,textureSampleLevel(hdr,smp,uv,0.0).g,textureSampleLevel(hdr,smp,uv+cc*ca,0.0).b);
  if(C[3].x>0.5){ h=fxaa(uv,h); }
  let b=textureSampleLevel(blm,smp,uv,0.0).rgb;
  var col=(h+b*C[0].y)*C[0].x*C[2].rgb;
  col+=vec3f(1.0,0.12,0.05)*C[0].z*(0.3+r2*3.0);
  col=aces(col);
  let l=dot(col,vec3f(0.2126,0.7152,0.0722)); col=mix(vec3f(l),col,C[1].y);
  col*=1.0-C[2].w*smoothstep(0.12,0.8,r2*1.7);
  col=pow(max(col,vec3f(0.0)),vec3f(1.0/2.2));
  let gn=fract(sin(dot(uv*vec2f(1931.0,1097.0)+C[1].x*61.0,vec2f(12.9898,78.233)))*43758.5453)-0.5;
  col+=gn*C[1].z; col*=1.0-C[0].w;
  return vec4f(col,1.0);
}`;
