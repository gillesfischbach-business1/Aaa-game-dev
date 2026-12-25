/* ===== WebGPU renderer: shadow map, HDR forward pass (4x MSAA), transparent glass, bloom chain, ACES composite ===== */
const clamp=(v,a,b)=>v<a?a:v>b?b:v, lerp=(a,b,t)=>a+(b-a)*t, smooth=t=>t*t*(3-2*t);
function perspective(out,fovy,aspect,near,far){const f=1/Math.tan(fovy/2);out.fill(0);out[0]=f/aspect;out[5]=f;out[10]=far/(near-far);out[11]=-1;out[14]=near*far/(near-far);return out}
function ortho(out,l,r,b,t,n,f){out.fill(0);out[0]=2/(r-l);out[5]=2/(t-b);out[10]=1/(n-f);out[12]=-(r+l)/(r-l);out[13]=-(t+b)/(t-b);out[14]=n/(n-f);out[15]=1;return out}
function lookAt(out,e,c,u){let zx=e[0]-c[0],zy=e[1]-c[1],zz=e[2]-c[2];let l=Math.hypot(zx,zy,zz);zx/=l;zy/=l;zz/=l;
  let xx=u[1]*zz-u[2]*zy,xy=u[2]*zx-u[0]*zz,xz=u[0]*zy-u[1]*zx;l=Math.hypot(xx,xy,xz)||1;xx/=l;xy/=l;xz/=l;
  const yx=zy*xz-zz*xy,yy=zz*xx-zx*xz,yz=zx*xy-zy*xx;
  out[0]=xx;out[1]=yx;out[2]=zx;out[3]=0;out[4]=xy;out[5]=yy;out[6]=zy;out[7]=0;out[8]=xz;out[9]=yz;out[10]=zz;out[11]=0;
  out[12]=-(xx*e[0]+xy*e[1]+xz*e[2]);out[13]=-(yx*e[0]+yy*e[1]+yz*e[2]);out[14]=-(zx*e[0]+zy*e[1]+zz*e[2]);out[15]=1;return [xx,xy,xz,yx,yy,yz,-zx,-zy,-zz]}
function mul(out,a,b){for(let i=0;i<4;i++)for(let j=0;j<4;j++){let s=0;for(let k=0;k<4;k++)s+=a[k*4+j]*b[i*4+k];out[i*4+j]=s}return out}
function xform(m,x,y,z){ return [m[0]*x+m[4]*y+m[8]*z+m[12], m[1]*x+m[5]*y+m[9]*z+m[13], m[2]*x+m[6]*y+m[10]*z+m[14]]; }

let MESHIDX={}; const MESHES=[]; const MODEL_GROUPS={};
/* Blender models (blender/models.py -> assets/models.bin, embedded as base64 by build.py) */
function decodeModels(){ const out={}; if(typeof MODELS_B64==='undefined') return out;
  const raw=atob(MODELS_B64); const bin=new Uint8Array(raw.length); for(let i=0;i<raw.length;i++) bin[i]=raw.charCodeAt(i);
  const dv=new DataView(bin.buffer); const hl=dv.getUint32(0,true); const meta=JSON.parse(new TextDecoder().decode(bin.subarray(4,4+hl))); const base=4+hl;
  for(const m of meta){ const mb=new MB(); let o=base+m.vo;
    for(let i=0;i<m.nv;i++,o+=12){ mb.v.push(m.lo[0]+dv.getUint16(o,true)*m.sc[0],m.lo[1]+dv.getUint16(o+2,true)*m.sc[1],m.lo[2]+dv.getUint16(o+4,true)*m.sc[2],dv.getInt8(o+8)/127,dv.getInt8(o+9)/127,dv.getInt8(o+10)/127,0,0); }
    const io=base+m.io; for(let i=0;i<m.ni;i++) mb.ix.push(m.big?dv.getUint32(io+i*4,true):dv.getUint16(io+i*2,true));
    const key=m.model+'|'+m.mat; out[key]=mb; (MODEL_GROUPS[m.model]||(MODEL_GROUPS[m.model]=[])).push({key,mat:m.mat}); }
  return out; }
function buildMeshes(){
  const list={ box:meshBox(), quad:meshQuad(), sph:meshSphere(24,16), sphMd:meshSphere(14,9), sphLo:meshSphere(8,6), cylY:meshCylY(24), cylX:meshLathe([[0,-.5],[.5,-.5],[.5,-.5],[.5,.5],[.5,.5],[0,.5]],24,'x'),
    cone:meshCone(24), tuft:meshTuft(), gable:meshGable(), caps:meshLathe([[0,-.5],[.27,-.46],[.44,-.36],[.5,-.2],[.5,.2],[.44,.36],[.27,.46],[0,.5]],12), rbox:meshRBox(.5,.5,.5,.14,3),
    yHull:meshLoft([{z:-15,w:.12,yb:2.2,yt:3.9,e:2.5,tw:1},{z:-13.6,w:1.1,yb:.9,yt:3.7,e:3,tw:1},{z:-10,w:2.1,yb:.1,yt:3.4,e:4,tw:1},{z:-3,w:2.5,yb:-.4,yt:3.2,e:5,tw:1},{z:8,w:2.5,yb:-.4,yt:3.2,e:6,tw:1},{z:14.2,w:2.3,yb:.2,yt:3.2,e:7,tw:1},{z:15,w:2.2,yb:.6,yt:3.15,e:8,tw:1}],28),
    ...carMeshes(), ...decodeModels() };
  for(const k in list){ MESHIDX[k]=MESHES.length; MESHES.push({key:k,m:list[k]}); }
}
const R={ device:null, ctx:null, fmt:'bgra8unorm', W:1, H:1, scale:1, maxScale:1, needResize:true, ok:false };
const MAXI=48000;
const lists=[]; // per mesh: {op:Float32Array, nop, gl:Float32Array, ngl}
// P draws something given in street-grid coordinates: it is moved and turned by the world bend (see WARP). Praw takes final world coordinates.
function P(m,x,y,z,ry,sx,sy,sz,mat,r,g,b,p,rx=0,rz=0,slot=0){ WARP(x,z); const sn=Math.sin(ry), cs=Math.cos(ry); Praw(m,WP.x,y,WP.z,Math.atan2(WP.a*sn+WP.b*cs,WP.c*sn+WP.d*cs),sx,sy,sz,mat,r,g,b,p,rx,rz,slot); }
// bend=1: x,z are street-grid coordinates bent in the vertex shader; qx0,qz0 is where the piece ends up (for culling)
function Praw(m,x,y,z,ry,sx,sy,sz,mat,r,g,b,p,rx=0,rz=0,slot=0,bend=0,qx0=x,qz0=z){ const L=lists[m]; const glass=mat>=6&&mat<7; if(mat>=9&&mat<10){ const n=L.nct|0; if(n>=1500) return; const c=L.ct||(L.ct=new Float32Array(1500*16)), o=n*16; c[o]=x;c[o+1]=y;c[o+2]=z;c[o+3]=ry;c[o+4]=sx;c[o+5]=sy;c[o+6]=sz;c[o+7]=mat;c[o+8]=r;c[o+9]=g;c[o+10]=b;c[o+11]=p;c[o+12]=rx;c[o+13]=rz;c[o+14]=slot;c[o+15]=bend; L.nct=n+1; return; }
  const a=glass?L.gl:L.op; let n=glass?L.ngl:L.nop; if(n>=(glass?400:L.cap)) return;
  let sh=false;
  if(CULL.on){ const C=CULL, rad=L.rad*Math.max(Math.abs(sx),Math.abs(sy),Math.abs(sz));
    if(!glass&&C.sr>0){ const ax=qx0-C.sx, az=qz0-C.sz, t=ax*C.dx+y*C.dy+az*C.dz, qx=ax-C.dx*t, qy=y-C.dy*t, qz=az-C.dz*t, q=C.sr+rad; sh=qx*qx+qy*qy+qz*qz<q*q; } /* distance to the sun axis through the shadow centre */
    if(!sh){ const vx=qx0-C.cx, vy=y-C.cy, vz=qz0-C.cz, f=vx*C.fx+vy*C.fy+vz*C.fz; if(f<-rad||Math.abs(vx*C.rx+vz*C.rz)-f*C.tx>rad*C.k) return; } }
  let o=n*16; if(sh){ const q=L.nsh*16; if(q!==o) for(let k=0;k<16;k++) a[o+k]=a[q+k]; o=q; L.nsh++; } /* shadow casters stay packed at the front of the list */
  a[o]=x;a[o+1]=y;a[o+2]=z;a[o+3]=ry;a[o+4]=sx;a[o+5]=sy;a[o+6]=sz;a[o+7]=mat;a[o+8]=r;a[o+9]=g;a[o+10]=b;a[o+11]=p;a[o+12]=rx;a[o+13]=rz;a[o+14]=slot;a[o+15]=bend;
  if(glass) L.ngl=n+1; else L.nop=n+1; }
const CULL={on:false,cx:0,cy:0,cz:0,fx:0,fy:0,fz:1,rx:1,rz:0,tx:1,k:1,sx:0,sz:0,dx:0,dy:1,dz:0,sr:-1};
function meshRad(m){ const v=m.v; let r2=0; for(let k=0;k<v.length;k+=8) r2=Math.max(r2,v[k]*v[k]+v[k+1]*v[k+1]+v[k+2]*v[k+2]); return Math.sqrt(r2)*1.3+.05; } /* bounding radius, +30 % for wind and leaf displacement */
/* call once per frame BEFORE the instances are pushed, with exactly the camera and shadow centre that go to renderFrame */
function setCull(cam,sc,env){ const C=CULL, as=R.W/R.H, x=cam.tgt[0]-cam.pos[0], y=cam.tgt[1]-cam.pos[1], z=cam.tgt[2]-cam.pos[2], l=Math.hypot(x,y,z)||1, h=Math.hypot(x,z)||1, s=env.sunDir, sl=Math.hypot(s[0],s[1],s[2])||1;
  C.cx=cam.pos[0]; C.cy=cam.pos[1]; C.cz=cam.pos[2]; C.fx=x/l; C.fy=y/l; C.fz=z/l; C.rx=-z/h; C.rz=x/h;
  C.tx=Math.tan(Math.min(89,(as<1?Math.min(cam.fov*1.35,95):cam.fov)+6)*Math.PI/360)*as*1.08; C.k=Math.hypot(1,C.tx);
  C.sx=sc[0]; C.sz=sc[2]; C.dx=s[0]/sl; C.dy=s[1]/sl; C.dz=s[2]/sl; C.sr=env.shadow>.01?58*1.4143+1:-1; C.on=true; }
let lightsTmp=[]; function LtRaw(x,y,z,r,g,b,rad){ lightsTmp.push([x,y,z,r,g,b,rad,0]); } function Lt(x,y,z,r,g,b,rad){ WARP(x,z); lightsTmp.push([WP.x,y,WP.z,r,g,b,rad,0]); }

async function initGPU(canvas){
  if(!navigator.gpu) throw new Error('nogpu');
  const adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'}); if(!adapter) throw new Error('noadapter');
  R.adapterInfo=adapter.info||null; { const i=R.adapterInfo||{}; R.gpuName=[i.vendor,i.architecture,i.description].filter(Boolean).join(' ')||'unbekannt'; R.fallback=!!(adapter.isFallbackAdapter||i.isFallbackAdapter||/swiftshader|llvmpipe|software|basic render/i.test(R.gpuName)); }
  const f11=adapter.features.has('rg11b10ufloat-renderable'); R.bloomFmt=f11?'rg11b10ufloat':'rgba16float';
  const device=R.device=await adapter.requestDevice({requiredFeatures:f11?['rg11b10ufloat-renderable']:[]});
  device.lost.then(info=>{ if(info.reason!=='destroyed') onDeviceLost(info); });
  R.ctx=canvas.getContext('webgpu'); R.fmt=navigator.gpu.getPreferredCanvasFormat();
  R.ctx.configure({device,format:R.fmt,alphaMode:'opaque',usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC});
  buildMeshes();
  R.mesh=MESHES.map(({m})=>{ const vb=device.createBuffer({size:m.v.length*4,usage:GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST}); device.queue.writeBuffer(vb,0,new Float32Array(m.v));
    const big=m.n>65535; const ia=big?new Uint32Array(m.ix):new Uint16Array(Math.ceil(m.ix.length/2)*2); if(!big) ia.set(m.ix);
    const ib=device.createBuffer({size:ia.byteLength,usage:GPUBufferUsage.INDEX|GPUBufferUsage.COPY_DST}); device.queue.writeBuffer(ib,0,ia); return {vb,ib,n:m.ix.length,fmt:big?'uint32':'uint16'}; });
  for(let i=0;i<MESHES.length;i++) { const cap=i===MESHIDX.box?28000:8000; lists.push({cap,op:new Float32Array(cap*16),nop:0,gl:new Float32Array(400*16),ngl:0,nsh:0,rad:meshRad(MESHES[i].m)}); }
  R.lin=device.createSampler({magFilter:'linear',minFilter:'linear',addressModeU:'clamp-to-edge',addressModeV:'clamp-to-edge'});
  R.cmp=device.createSampler({compare:'less',magFilter:'linear',minFilter:'linear'});
  R.sceneBuf=device.createBuffer({size:808*4,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
  R.instBuf=device.createBuffer({size:MAXI*64,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST});
  R.compBuf=device.createBuffer({size:128,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
  R.shadowFar=device.createTexture({size:[1,1],format:'depth32float',usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING}); /* 1x1 until fx level 2 asks for the far map */
  R.shadowSize=2048; R.shadow=device.createTexture({size:[R.shadowSize,R.shadowSize],format:'depth32float',usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING});
  // atlas
  R.atlas=device.createTexture({size:[ATLAS_W,ATLAS_H],format:'rgba8unorm',usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST});
  let px=null; try{ px=buildAtlas(); }catch(e){ console.warn('atlas',e); }
  if(px) device.queue.writeTexture({texture:R.atlas},px,{bytesPerRow:ATLAS_W*4},[ATLAS_W,ATLAS_H]);
  else device.queue.writeTexture({texture:R.atlas},new Uint8Array(ATLAS_W*ATLAS_H*4).fill(255),{bytesPerRow:ATLAS_W*4},[ATLAS_W,ATLAS_H]);
  const mods={scene:WGSL_SCENE,sky:WGSL_SKY,post:WGSL_POST,comp:WGSL_COMP,lin1:WGSL_FX_LIN(false),lin4:WGSL_FX_LIN(true),ao:WGSL_FX_AO,blur:WGSL_FX_BLUR,rays:WGSL_FX_RAYS,adapt:WGSL_FX_ADAPT,dof:WGSL_FX_DOF}, M={};
  for(const k in mods){ M[k]=device.createShaderModule({code:mods[k]}); if(M[k].getCompilationInfo){ const info=await M[k].getCompilationInfo(); for(const msg of info.messages) if(msg.type==='error') throw new Error('WGSL '+k+': '+msg.message+' @'+msg.lineNum+':'+msg.linePos); } }
  const VS=GPUShaderStage.VERTEX, FS=GPUShaderStage.FRAGMENT;
  const bgl=device.createBindGroupLayout({entries:[{binding:0,visibility:VS|FS,buffer:{type:'uniform'}},{binding:1,visibility:VS,buffer:{type:'read-only-storage'}},
    {binding:2,visibility:FS,texture:{sampleType:'depth'}},{binding:3,visibility:FS,sampler:{type:'comparison'}},{binding:4,visibility:FS,texture:{sampleType:'float'}},{binding:5,visibility:FS,sampler:{type:'filtering'}},{binding:6,visibility:FS,texture:{sampleType:'depth'}}]});
  const bglS=device.createBindGroupLayout({entries:[{binding:0,visibility:VS|FS,buffer:{type:'uniform'}},{binding:1,visibility:VS,buffer:{type:'read-only-storage'}}]});
  const vbuf=[{arrayStride:32,attributes:[{shaderLocation:0,offset:0,format:'float32x3'},{shaderLocation:1,offset:12,format:'float32x3'},{shaderLocation:2,offset:24,format:'float32x2'}]}];
  const HDR='rgba16float';
  device.pushErrorScope('validation');
  const lay=device.createPipelineLayout({bindGroupLayouts:[bgl]}); R.pipes={}; R.bgl=bgl;
  for(const MS of [1,4]){
  R.pScene=device.createRenderPipeline({layout:lay,vertex:{module:M.scene,entryPoint:'vs',buffers:vbuf},fragment:{module:M.scene,entryPoint:'fs',targets:[{format:HDR}]},
    primitive:{topology:'triangle-list',cullMode:'none'},depthStencil:{format:'depth24plus',depthWriteEnabled:true,depthCompare:'less'},multisample:{count:MS}});
  R.pGlass=device.createRenderPipeline({layout:lay,vertex:{module:M.scene,entryPoint:'vs',buffers:vbuf},fragment:{module:M.scene,entryPoint:'fsGlass',targets:[{format:HDR,blend:{color:{srcFactor:'one',dstFactor:'one-minus-src-alpha'},alpha:{srcFactor:'zero',dstFactor:'one-minus-src-alpha'}}}]}, /* alpha: glass lowers the AO mask / sky mark behind it */
    primitive:{topology:'triangle-list',cullMode:'none'},depthStencil:{format:'depth24plus',depthWriteEnabled:false,depthCompare:'less'},multisample:{count:MS}});
  R.pShadow=device.createRenderPipeline({layout:device.createPipelineLayout({bindGroupLayouts:[bglS]}),vertex:{module:M.scene,entryPoint:'vsShadow',buffers:[{arrayStride:32,attributes:[{shaderLocation:0,offset:0,format:'float32x3'}]}]},
    primitive:{topology:'triangle-list',cullMode:'none'},depthStencil:{format:'depth32float',depthWriteEnabled:true,depthCompare:'less',depthBias:3,depthBiasSlopeScale:2.0,depthBiasClamp:0.01}});
  R.pShadow2=device.createRenderPipeline({layout:device.createPipelineLayout({bindGroupLayouts:[bglS]}),vertex:{module:M.scene,entryPoint:'vsShadow2',buffers:[{arrayStride:32,attributes:[{shaderLocation:0,offset:0,format:'float32x3'}]}]},
    primitive:{topology:'triangle-list',cullMode:'none'},depthStencil:{format:'depth32float',depthWriteEnabled:true,depthCompare:'less',depthBias:4,depthBiasSlopeScale:3.0,depthBiasClamp:0.02}}); /* far map: coarser texels, more bias */
  R.pSky=device.createRenderPipeline({layout:'auto',vertex:{module:M.sky,entryPoint:'vs'},fragment:{module:M.sky,entryPoint:'fs',targets:[{format:HDR}]},primitive:{topology:'triangle-list'},
    depthStencil:{format:'depth24plus',depthWriteEnabled:false,depthCompare:'less-equal'},multisample:{count:MS}});
  const pCut=device.createRenderPipeline({layout:lay,vertex:{module:M.scene,entryPoint:'vs',buffers:vbuf},fragment:{module:M.scene,entryPoint:'fsCut',targets:[{format:HDR}]},
    primitive:{topology:'triangle-list',cullMode:'none'},depthStencil:{format:'depth24plus',depthWriteEnabled:true,depthCompare:'less'},multisample:{count:MS}});
  R.pipes[MS]={cut:pCut,scene:R.pScene,glass:R.pGlass,sky:R.pSky,bgSky:device.createBindGroup({layout:R.pSky.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:R.sceneBuf}}]})}; }
  R.pDown=device.createRenderPipeline({layout:'auto',vertex:{module:M.post,entryPoint:'vs'},fragment:{module:M.post,entryPoint:'down',targets:[{format:R.bloomFmt}]},primitive:{topology:'triangle-list'}});
  R.pUp=device.createRenderPipeline({layout:'auto',vertex:{module:M.post,entryPoint:'vs'},fragment:{module:M.post,entryPoint:'up',targets:[{format:R.bloomFmt,blend:{color:{srcFactor:'one',dstFactor:'one'},alpha:{srcFactor:'one',dstFactor:'one'}}}]},primitive:{topology:'triangle-list'}});
  R.pComp=device.createRenderPipeline({layout:'auto',vertex:{module:M.comp,entryPoint:'vs'},fragment:{module:M.comp,entryPoint:'fs',targets:[{format:R.fmt}]},primitive:{topology:'triangle-list'}});
  /* modern screen effects (see WGSL_FX_* in shaders.js): built once here, their targets and bind groups in resizeTargets */
  const fxP=(mod,fmt,blend)=>device.createRenderPipeline({layout:'auto',vertex:{module:M[mod],entryPoint:'vs'},fragment:{module:M[mod],entryPoint:'fs',targets:[blend?{format:fmt,blend}:{format:fmt}]},primitive:{topology:'triangle-list'}});
  const keep={srcFactor:'constant',dstFactor:'one-minus-constant'};
  R.fxP={lin1:fxP('lin1','r32float'),lin4:fxP('lin4','r32float'),ao:fxP('ao','r8unorm'),blur:fxP('blur','r8unorm'),rays:fxP('rays','rgba16float'),dof:fxP('dof','rgba16float'),adapt:fxP('adapt','rgba16float',{color:keep,alpha:keep})};
  R.fxBuf=device.createBuffer({size:80,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
  R.lumTex=device.createTexture({size:[1,1],format:'rgba16float',usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_SRC}); R.lumView=R.lumTex.createView(); R.aeReset=true; R.fx=1;
  const err=await device.popErrorScope(); if(err) throw new Error('Pipeline: '+err.message);
  R.makeSceneBG=()=>{ R.bgScene=device.createBindGroup({layout:bgl,entries:[{binding:0,resource:{buffer:R.sceneBuf}},{binding:1,resource:{buffer:R.instBuf}},{binding:2,resource:R.shadow.createView()},{binding:3,resource:R.cmp},{binding:4,resource:R.atlas.createView()},{binding:5,resource:R.lin},{binding:6,resource:R.shadowFar.createView()}]}); }; R.makeSceneBG(); R.ms=4;
  R.bgShadow=device.createBindGroup({layout:bglS,entries:[{binding:0,resource:{buffer:R.sceneBuf}},{binding:1,resource:{buffer:R.instBuf}}]});
  R.canvas=canvas; R.ok=true;
}
const TEX={};
function setShadowSize(n){ if(!R.device||!n||n===R.shadowSize) return; R.shadow.destroy(); R.shadowSize=n; R.shadow=R.device.createTexture({size:[n,n],format:'depth32float',usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING}); R.makeSceneBG(); }
function setFarShadow(on){ if(!R.device) return; const n=on?2048:1; if(R.shadowFar.width===n) return; R.shadowFar.destroy();
  R.shadowFar=R.device.createTexture({size:[n,n],format:'depth32float',usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING}); R.farValid=false; R.makeSceneBG(); }
function setMSAA(on){ const ms=on?4:1; if(ms!==R.ms){ R.ms=ms; R.needResize=true; } }
function resizeTargets(){ const d=R.device, c=R.canvas; if((!c.clientWidth||!c.clientHeight)&&TEX.hdr) { R.needResize=false; return; } // hidden or mid-rotation: keep the last size instead of collapsing to 1x1
  const lim=d.limits.maxTextureDimension2D; R.W=Math.max(1,Math.min(lim,Math.floor(c.clientWidth*R.scale))); R.H=Math.max(1,Math.min(lim,Math.floor(c.clientHeight*R.scale)));
  c.width=R.W; c.height=R.H;
  for(const k in TEX){ const t=TEX[k]; (Array.isArray(t)?t:[t]).forEach(x=>x.destroy()); delete TEX[k]; }
  if(R.ms>1) TEX.msaa=d.createTexture({size:[R.W,R.H],format:'rgba16float',sampleCount:R.ms,usage:GPUTextureUsage.RENDER_ATTACHMENT});
  TEX.depth=d.createTexture({size:[R.W,R.H],format:'depth24plus',sampleCount:R.ms,usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING});
  TEX.hdr=d.createTexture({size:[R.W,R.H],format:'rgba16float',usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING});
  TEX.mips=[]; let w=R.W,h=R.H; for(let i=0;i<6;i++){ w=Math.max(1,w>>1); h=Math.max(1,h>>1); TEX.mips.push(d.createTexture({size:[w,h],format:R.bloomFmt,usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING})); }
  (R.postBufs||[]).forEach(b=>b.destroy()); R.postBufs=[]; R.down=[]; R.up=[];
  const mk=(pipe,src,vals)=>{ const ub=d.createBuffer({size:16,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST}); d.queue.writeBuffer(ub,0,new Float32Array(vals)); R.postBufs.push(ub);
    return d.createBindGroup({layout:pipe.getBindGroupLayout(0),entries:[{binding:0,resource:src.createView()},{binding:1,resource:R.lin},{binding:2,resource:{buffer:ub}}]}); };
  let src=TEX.hdr; for(let i=0;i<TEX.mips.length;i++){ R.down.push(mk(R.pDown,src,[1/src.width,1/src.height,1.4,i===0?1:0])); src=TEX.mips[i]; }
  for(let i=TEX.mips.length-1;i>0;i--){ const s=TEX.mips[i]; R.up.push({bg:mk(R.pUp,s,[1/s.width,1/s.height,1.0,1.0]),dst:TEX.mips[i-1]}); }
  { const RT=GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING, hw=Math.max(1,Math.ceil(R.W/2)), hh=Math.max(1,Math.ceil(R.H/2)), qw=Math.max(1,Math.ceil(R.W/4)), qh=Math.max(1,Math.ceil(R.H/4));
    const mk2=(w,h,f)=>d.createTexture({size:[w,h],format:f,usage:RT});
    TEX.lin=mk2(hw,hh,'r32float'); TEX.aoR=mk2(hw,hh,'r8unorm'); TEX.ao=mk2(hw,hh,'r8unorm'); TEX.rays=d.createTexture({size:[qw,qh],format:'rgba16float',usage:RT|GPUTextureUsage.COPY_SRC}); TEX.dof=mk2(hw,hh,'rgba16float');
    const V=R.view={}; for(const k of ['hdr','lin','aoR','ao','rays','dof']) V[k]=TEX[k].createView(); V.depth=TEX.depth.createView(); V.mip0=TEX.mips[0].createView();
    const F={binding:0,resource:{buffer:R.fxBuf}}, bg=(p,e)=>d.createBindGroup({layout:p.getBindGroupLayout(0),entries:e});
    R.bgFx={lin:bg(R.fxP['lin'+(R.ms>1?4:1)],[{binding:1,resource:V.depth}]), ao:bg(R.fxP.ao,[F,{binding:1,resource:V.lin}]), blur:bg(R.fxP.blur,[{binding:1,resource:V.lin},{binding:2,resource:V.aoR}]),
      rays:bg(R.fxP.rays,[F,{binding:1,resource:V.hdr},{binding:2,resource:R.lin}]), adapt:bg(R.fxP.adapt,[{binding:1,resource:V.hdr},{binding:2,resource:R.lin}]),
      dof:bg(R.fxP.dof,[F,{binding:1,resource:V.hdr},{binding:2,resource:R.lin},{binding:3,resource:V.lin}])}; }
  R.bgComp=d.createBindGroup({layout:R.pComp.getBindGroupLayout(0),entries:[{binding:0,resource:R.view.hdr},{binding:1,resource:R.view.mip0},{binding:2,resource:R.lin},{binding:3,resource:{buffer:R.compBuf}},
    {binding:4,resource:R.view.ao},{binding:5,resource:R.view.rays},{binding:6,resource:R.lumView},{binding:7,resource:R.view.dof}]});
  R.needResize=false; }

const sceneF=new Float32Array(808), LV2=new Float32Array(16), LP2=new Float32Array(16), LVP2=new Float32Array(16), sceneU=new Uint32Array(sceneF.buffer), V16=new Float32Array(16), P16=new Float32Array(16), VP=new Float32Array(16), LV=new Float32Array(16), LP=new Float32Array(16), LVP=new Float32Array(16), compF=new Float32Array(32), fxF=new Float32Array(20);
const instAll=new Float32Array(MAXI*16);
/* cam: {pos,tgt,fov}; env: current environment; post: {exposure,bloom,flash,fade,sat,tint,vignette} */
function renderFrame(cam,env,time,post,shadowCenter,snapCb){
  if(typeof photoPost==='function') post=photoPost(post);
  const d=R.device; const c=R.canvas;
  if(R.needResize||Math.abs(c.width-Math.min(d.limits.maxTextureDimension2D,Math.max(1,Math.floor(c.clientWidth*R.scale))))>1) resizeTargets();
  const aspect=R.W/R.H; const fovy=(aspect<1?Math.min(cam.fov*1.35,95):cam.fov)*Math.PI/180;
  const basis=lookAt(V16,cam.pos,cam.tgt,[0,1,0]); perspective(P16,fovy,aspect,0.3,2200); mul(VP,P16,V16);
  // sun shadow camera, snapped to texels
  const sl=Math.hypot(...env.sunDir); const sd=env.sunDir.map(v=>v/sl); const ext=58;
  const sc=shadowCenter; lookAt(LV,[sc[0]+sd[0]*200,sc[1]+sd[1]*200,sc[2]+sd[2]*200],sc,Math.abs(sd[1])>.95?[0,0,1]:[0,1,0]);
  const texel=ext*2/R.shadowSize; const cv=xform(LV,sc[0],sc[1],sc[2]); const snx=Math.round(cv[0]/texel)*texel-cv[0], sny=Math.round(cv[1]/texel)*texel-cv[1];
  ortho(LP,-ext-snx,ext-snx,-ext-sny,ext-sny,10,420); mul(LVP,LP,LV);
  sceneF.set(VP,0); sceneF.set(LVP,16); sceneF.set([...cam.pos,time],32);
  const ty=Math.tan(fovy/2), tx=ty*aspect;
  sceneF.set([basis[0],basis[1],basis[2],tx],36); sceneF.set([basis[3],basis[4],basis[5],ty],40); sceneF.set([basis[6],basis[7],basis[8],0],44);
  sceneF.set([sd[0],sd[1],sd[2],env.shadow],48); sceneF.set([...env.sunCol,env.stars],52); sceneF.set([...env.skyTop,env.clouds],56); sceneF.set([...env.skyHor,env.fog],60);
  sceneF.set([...env.skyGround,env.sunSize],64); sceneF.set([...env.ambTop,env.windows],68); sceneF.set([...env.ambBot,env.wet],72);
  const fx=cam.tgt[0], fz=cam.tgt[2]; const lc=lightsTmp; for(const l of lc) l[7]=Math.hypot(l[0]-fx,(l[2]-fz)*0.7)-l[6]*0.5; lc.sort((a,b)=>a[7]-b[7]); const nL=Math.min(NL,lc.length);
  for(let i=0;i<nL;i++){ const l=lc[i]; sceneF.set([l[0],l[1],l[2],0],80+i*4); sceneF.set([l[3],l[4],l[5],l[6]],208+i*4); }
  const gx0=fx-192, gz0=fz-192; sceneU.fill(0,336,592); /* 16x16 tiles of 24 m around the focus point, one bit per light */
  for(let i=0;i<nL;i++){ const l=lc[i], a0=clamp(Math.floor((l[0]-l[6]-gx0)/24),0,15), a1=clamp(Math.floor((l[0]+l[6]-gx0)/24),0,15), b0=clamp(Math.floor((l[2]-l[6]-gz0)/24),0,15), b1=clamp(Math.floor((l[2]+l[6]-gz0)/24),0,15);
    for(let b=b0;b<=b1;b++) for(let a=a0;a<=a1;a++) sceneU[336+b*16+a]|=1<<i; }
  sceneF.set([nL,time,1/R.shadowSize,gz0],76); sceneF[47]=gx0;
  const lvl=R.fx|0; setFarShadow(lvl>=2&&R.shadowSize>0&&typeof SET!=='undefined'&&SET.gfx.shadows>0);
  /* far shadow map: ahead of the camera, 420 m wide, snapped to its texels; redrawn every frame on Ultra, every second frame on Hoch */
  const farOn=R.shadowFar.width>1&&env.shadow>.01; R.farTick=(R.farTick|0)+1; const farDraw=farOn&&(lvl>2||!R.farValid||(R.farTick&1)===0);
  if(farDraw){ const fl=Math.hypot(basis[6],basis[8])||1, ex2=210, fc=[cam.pos[0]+basis[6]/fl*170,0,cam.pos[2]+basis[8]/fl*170];
    lookAt(LV2,[fc[0]+sd[0]*450,fc[1]+sd[1]*450,fc[2]+sd[2]*450],fc,Math.abs(sd[1])>.95?[0,0,1]:[0,1,0]);
    const tx2=ex2*2/R.shadowFar.width, cv2=xform(LV2,fc[0],fc[1],fc[2]), nx2=Math.round(cv2[0]/tx2)*tx2-cv2[0], ny2=Math.round(cv2[1]/tx2)*tx2-cv2[1];
    ortho(LP2,-ex2-nx2,ex2-nx2,-ex2-ny2,ex2-ny2,10,1000); mul(LVP2,LP2,LV2); R.farValid=true; }
  if(!farOn) R.farValid=false;
  sceneF.set(LVP2,596);
  { const C=typeof contactCars!=='undefined'?contactCars:[], n=Math.min(24,C.length); sceneF.fill(0,612,808); sceneF[612]=n;
    for(let i=0;i<n;i++){ const c=C[i], o=616+i*8; sceneF[o]=c[0]; sceneF[o+1]=c[1]; sceneF[o+2]=Math.cos(c[2]); sceneF[o+3]=Math.sin(c[2]); sceneF[o+4]=c[3]; sceneF[o+5]=c[4]; sceneF[o+6]=c[5]; } }
  sceneF.set([typeof detailLevel==='function'?detailLevel():1,env.stars||0,lvl<2?1:lvl,farOn&&R.farValid?1:0],592);
  d.queue.writeBuffer(R.sceneBuf,0,sceneF);
  // pack instances
  let off=0; const opF=[], glF=[];
  for(let m=0;m<lists.length;m++){ const L=lists[m]; opF.push(off); if(L.nop&&off+L.nop<=MAXI){ instAll.set(L.op.subarray(0,L.nop*16),off*16); off+=L.nop; } }
  for(let m=0;m<lists.length;m++){ const L=lists[m]; glF.push(off); if(L.ngl&&off+L.ngl<=MAXI){ instAll.set(L.gl.subarray(0,L.ngl*16),off*16); off+=L.ngl; } }
  const ctF=[]; for(let m=0;m<lists.length;m++){ const L=lists[m]; ctF.push(off); if(L.nct&&off+L.nct<=MAXI){ instAll.set(L.ct.subarray(0,L.nct*16),off*16); off+=L.nct; } else L.nct=0; }
  if(off) d.queue.writeBuffer(R.instBuf,0,instAll,0,off*16);
  /* ---- modern effects for this frame (fx level 0 Aus .. 3 Ultra) ---- */
  const now=performance.now(), fdt=Math.min(.5,Math.max(0,(now-(R.lastT||now))/1000)); R.lastT=now;
  const dofK=post.dof?post.dof.k:0, dofOn=lvl>=2&&dofK>.01, aoOn=lvl>=2, needDepth=aoOn||dofOn;
  let raysK=0, su=.5, sv=.5; if(lvl>=1&&env.shadow>.01){ const x=cam.pos[0]+sd[0]*1000, y=cam.pos[1]+sd[1]*1000, z=cam.pos[2]+sd[2]*1000;
    const cx=VP[0]*x+VP[4]*y+VP[8]*z+VP[12], cy=VP[1]*x+VP[5]*y+VP[9]*z+VP[13], cw=VP[3]*x+VP[7]*y+VP[11]*z+VP[15];
    if(cw>0){ su=cx/cw*.5+.5; sv=.5-cy/cw*.5; const off=Math.max(Math.abs(su-.5),Math.abs(sv-.5))-.5; const low=1-smooth(clamp((sd[1]-.1)/.45,0,1)), moon=clamp((env.stars||0)*1.5,0,1);
      raysK=env.shadow*(1-smooth(clamp(off/.6,0,1)))*lerp(low,.3*low+.15,moon)*(post.rays===undefined?1:post.rays); } }
  const raysOn=raysK>.01, sc0=Math.max(...env.sunCol,1e-3);
  fxF.set([tx,ty,1.6,lvl>2?1.15:1.0, su,sv,lvl>2?32:lvl>1?24:16,.85, post.dof?post.dof.focus:10,post.dof?Math.max(2,post.dof.focus*.55):5,lvl>2?9:7,0,
    Math.ceil(R.W/2),Math.ceil(R.H/2),lvl>2?12:8,0, env.sunCol[0]/sc0,env.sunCol[1]/sc0,env.sunCol[2]/sc0,0]); if(lvl>=1) d.queue.writeBuffer(R.fxBuf,0,fxF);
  const gr=post.grade||{}, gS=gr.s||[1,1,1], gH=gr.h||[1,1,1], cw0=R.canvas.clientWidth*(window.devicePixelRatio||1), ratio=cw0>0?R.W/cw0:1;
  const night=clamp((env.stars||0)*1.4,0,1);
  compF.set([post.exposure,post.bloom,post.flash,post.fade, time,post.sat,post.grain===undefined?0.018:post.grain,0.01, post.tint[0],post.tint[1],post.tint[2],post.vignette,
    (typeof SET==='undefined'||SET.gfx.fxaa!==false)?1:0, aoOn?1:0, raysOn?.26*raysK:0, lvl>=1?1:0,
    gS[0],gS[1],gS[2],gr.c||0, gH[0],gH[1],gH[2],lvl>=1?clamp(.1+(1-ratio)*.5,.1,.3):0,
    R.aeTarget||.17,.72,lerp(1.45,1.12,night),dofOn?Math.min(1,dofK):0, window.__fxDebug||0,0,0,0]);
  d.queue.writeBuffer(R.compBuf,0,compF);
  const enc=d.createCommandEncoder();
  const drawList=(pass,glass,shadow,all)=>{ for(let m=0;m<lists.length;m++){ const L=lists[m]; const n=glass?L.ngl:(shadow&&CULL.on&&!all)?L.nsh:L.nop; if(!n)continue; if(shadow&&(m===MESHIDX.quad||m===MESHIDX.sphLo)) continue; const me=R.mesh[m]; pass.setVertexBuffer(0,me.vb); pass.setIndexBuffer(me.ib,me.fmt); pass.drawIndexed(me.n,n,0,0,glass?glF[m]:opF[m]); } };
  // shadow
  const shOn=env.shadow>0.01; if(shOn||R.shDirty!==R.shadow){ R.shDirty=shOn?null:R.shadow; /* the shader ignores the map when shadow strength is 0: clear it once, not every frame */
  const sp=enc.beginRenderPass({colorAttachments:[],depthStencilAttachment:{view:R.shadow.createView(),depthLoadOp:'clear',depthStoreOp:'store',depthClearValue:1}});
  if(shOn){ sp.setPipeline(R.pShadow); sp.setBindGroup(0,R.bgShadow); drawList(sp,false,true); } sp.end(); }
  if(farDraw){ const p=enc.beginRenderPass({colorAttachments:[],depthStencilAttachment:{view:R.shadowFar.createView(),depthLoadOp:'clear',depthStoreOp:'store',depthClearValue:1}});
    p.setPipeline(R.pShadow2); p.setBindGroup(0,R.bgShadow); drawList(p,false,true,true); p.end(); } /* everything in view casts: the near list plus all visible instances */
  // scene
  const PP=R.pipes[R.ms];
  const pass=enc.beginRenderPass({colorAttachments:[R.ms>1?{view:TEX.msaa.createView(),resolveTarget:TEX.hdr.createView(),loadOp:'clear',storeOp:'discard',clearValue:{r:0,g:0,b:0,a:1}}:{view:TEX.hdr.createView(),loadOp:'clear',storeOp:'store',clearValue:{r:0,g:0,b:0,a:1}}],
    depthStencilAttachment:{view:R.view.depth,depthLoadOp:'clear',depthStoreOp:needDepth?'store':'discard',depthClearValue:1}});
  pass.setPipeline(PP.scene); pass.setBindGroup(0,R.bgScene); drawList(pass,false);
  pass.setPipeline(PP.cut); for(let m=0;m<lists.length;m++){ const L=lists[m]; if(!L.nct) continue; const me=R.mesh[m]; pass.setVertexBuffer(0,me.vb); pass.setIndexBuffer(me.ib,me.fmt); pass.drawIndexed(me.n,L.nct,0,0,ctF[m]); L.nct=0; }
  pass.setPipeline(PP.sky); pass.setBindGroup(0,PP.bgSky); pass.draw(3); /* sky last: only pixels no geometry covered */
  pass.setPipeline(PP.glass); pass.setBindGroup(0,R.bgScene); drawList(pass,true);
  pass.end();
  const fxPass=(view,pipe,bgp,load)=>{ const p=enc.beginRenderPass({colorAttachments:[{view,loadOp:load?'load':'clear',storeOp:'store',clearValue:{r:1,g:1,b:1,a:1}}]}); p.setPipeline(pipe); p.setBindGroup(0,bgp); return p; };
  if(lvl>=1){ const k=(R.aeReset||window.__aeInstant)?1:1-Math.exp(-fdt/1.1); R.aeReset=false; const p=fxPass(R.lumView,R.fxP.adapt,R.bgFx.adapt,true); p.setBlendConstant({r:k,g:k,b:k,a:k}); p.draw(3); p.end(); }
  if(needDepth){ const p=fxPass(R.view.lin,R.fxP['lin'+(R.ms>1?4:1)],R.bgFx.lin); p.draw(3); p.end(); }
  if(aoOn){ let p=fxPass(R.view.aoR,R.fxP.ao,R.bgFx.ao); p.draw(3); p.end(); p=fxPass(R.view.ao,R.fxP.blur,R.bgFx.blur); p.draw(3); p.end(); }
  if(raysOn){ const p=fxPass(R.view.rays,R.fxP.rays,R.bgFx.rays); p.draw(3); p.end(); }
  if(dofOn){ const p=fxPass(R.view.dof,R.fxP.dof,R.bgFx.dof); p.draw(3); p.end(); }
  for(let i=0;i<TEX.mips.length;i++){ const p=enc.beginRenderPass({colorAttachments:[{view:TEX.mips[i].createView(),loadOp:'clear',storeOp:'store',clearValue:{r:0,g:0,b:0,a:1}}]}); p.setPipeline(R.pDown); p.setBindGroup(0,R.down[i]); p.draw(3); p.end(); }
  for(const u of R.up){ const p=enc.beginRenderPass({colorAttachments:[{view:u.dst.createView(),loadOp:'load',storeOp:'store'}]}); p.setPipeline(R.pUp); p.setBindGroup(0,u.bg); p.draw(3); p.end(); }
  const cur=R.ctx.getCurrentTexture();
  const fp=enc.beginRenderPass({colorAttachments:[{view:cur.createView(),loadOp:'clear',storeOp:'store',clearValue:{r:0,g:0,b:0,a:1}}]}); fp.setPipeline(R.pComp); fp.setBindGroup(0,R.bgComp); fp.draw(3); fp.end();
  let snap=null;
  if(snapCb){ const bpr=Math.ceil(R.W*4/256)*256; snap={buf:d.createBuffer({size:bpr*R.H,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ}),bpr,w:R.W,h:R.H};
    enc.copyTextureToBuffer({texture:cur},{buffer:snap.buf,bytesPerRow:bpr},[R.W,R.H]); }
  d.queue.submit([enc.finish()]);
  if(snap) snap.buf.mapAsync(GPUMapMode.READ).then(()=>{ snapCb({data:new Uint8Array(snap.buf.getMappedRange().slice(0)),bpr:snap.bpr,w:snap.w,h:snap.h,fmt:R.fmt}); snap.buf.destroy(); });
  // reset lists
  for(const L of lists){ L.nop=0; L.ngl=0; L.nsh=0; } lightsTmp.length=0;
}
