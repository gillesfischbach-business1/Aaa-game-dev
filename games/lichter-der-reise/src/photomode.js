/* ===== Fotomodus: stop the world, walk the camera around the car, pick a look, save the picture =====
   Key F (or the button in the pause menu). Arrows / WASD or dragging turn the camera, Q/E or the mouse wheel zoom,
   T switches the look, the slider sets the time of day, Space / Enter saves a PNG, F or Esc goes back to driving.
   The time of day is put back on leaving, so the story clock is not touched. */
const PHOTO_LOOKS=[
  {name:'Natürlich'},
  {name:'Warm',tint:[1.08,1.0,.88],sat:1.08,c:.06},
  {name:'Kühl',tint:[.9,.98,1.1],sat:.95,c:.04},
  {name:'Film',tint:[1.04,1.0,.92],sat:.82,c:.2,grain:.035,vig:.85},
  {name:'Schwarzweiß',sat:0,c:.22,grain:.03,vig:.7}];
function photoAllowed(){ return !!G.player&&(G.state==='drive'||G.state==='pause')&&UI.dialog.hidden; }
function enterPhoto(){ if(!photoAllowed()) return; const pl=G.player;
  if(G.state==='pause'){ $('pauseO').hidden=true; }
  G.photo={yaw:G.camYaw+.5,pitch:.18,dist:9,look:G.photo?G.photo.look:0,hour:G.hour,mode:G.camMode,view:G.view,state:'drive'};
  pl.v=0; G.state='photo'; G.camMode='photo'; G.view=0; Audio_.setEngine(0,false); UI.bark.classList.remove('show');
  document.body.classList.add('photo-mode'); $('photoUI').hidden=false; $('phHour').value=G.hour.toFixed(2); photoLabels(); }
function exitPhoto(){ const P=G.photo; if(!P||G.state!=='photo') return; G.hour=P.hour; envAt(G.hour,envCur); G.camMode=P.mode==='photo'?'chase':P.mode; G.view=P.view;
  G.state='drive'; document.body.classList.remove('photo-mode'); $('photoUI').hidden=true; Audio_.resume(); }
function photoLabels(){ const P=G.photo; if(!P) return; $('phLook').textContent='Stil: '+PHOTO_LOOKS[P.look].name; const h=Math.floor(G.hour), m=Math.floor((G.hour-h)*60); $('phHourT').textContent=String(h).padStart(2,'0')+':'+String(m).padStart(2,'0'); }
function photoLook(){ const P=G.photo; if(!P) return; P.look=(P.look+1)%PHOTO_LOOKS.length; photoLabels(); }
/* camera: an orbit around the car that never goes below the road or into a house (same test as the chase camera) */
function photoCam(cam,pl){ const P=G.photo; const dt=1/60, k=keys, K=SET.ctl.keys;
  if(k[K.left]||k['arrowleft']) P.yaw+=dt*1.2; if(k[K.right]||k['arrowright']) P.yaw-=dt*1.2;
  if(k[K.up]||k['arrowup']) P.pitch=Math.min(1.2,P.pitch+dt*.7); if(k[K.down]||k['arrowdown']) P.pitch=Math.max(-.05,P.pitch-dt*.7);
  if(k['q']) P.dist=Math.min(26,P.dist*(1+dt*1.2)); if(k['e']) P.dist=Math.max(3.2,P.dist*(1-dt*1.2));
  const tx=pl.x, ty=1.0, tz=pl.z, cp=Math.cos(P.pitch); let d=P.dist;
  for(let s=1;s<=16;s++){ const t=s/16, px=tx+Math.sin(P.yaw)*cp*d*t, pz=tz+Math.cos(P.yaw)*cp*d*t; colsNear(px,pz,_camCols); let hit=false;
    for(const b of _camCols){ if((Math.min(b.x1-b.x0,b.z1-b.z0)>3||b.tag==='bld')&&px>b.x0-.4&&px<b.x1+.4&&pz>b.z0-.4&&pz<b.z1+.4){ hit=true; break; } } if(hit){ d=Math.max(2.6,d*(t-.08)); break; } }
  cam.pos=[tx+Math.sin(P.yaw)*cp*d,Math.max(.35,ty+Math.sin(P.pitch)*d),tz+Math.cos(P.yaw)*cp*d]; cam.tgt=[tx,ty,tz]; cam.fov=lerp(cam.fov,50+SET.gfx.fov,.2); }
/* the chosen look changes the final grade only (renderFrame calls this when it exists) */
function photoPost(post){ if(G.state!=='photo'||!G.photo) return post; const L=PHOTO_LOOKS[G.photo.look]; if(!L.tint&&L.sat===undefined) return post;
  const o=Object.assign({},post); if(L.tint) o.tint=post.tint.map((v,i)=>v*L.tint[i]); if(L.sat!==undefined) o.sat=L.sat; if(L.grain) o.grain=L.grain; if(L.vig) o.vignette=L.vig;
  o.grade=Object.assign({},post.grade||{}); o.grade.c=(o.grade.c||0)+(L.c||0); return o; }
/* save: the real rendered frame at full render resolution, as PNG */
function savePhoto(){ if(G.state!=='photo') return; const ui=$('photoUI'); try{ renderNow(d=>{ try{ const cv=document.createElement('canvas'); cv.width=d.w; cv.height=d.h; const cx=cv.getContext('2d'); const im=cx.createImageData(d.w,d.h); const bgra=/^bgra/.test(d.fmt||'');
    for(let y=0;y<d.h;y++){ const ro=y*d.bpr, wo=y*d.w*4; for(let x=0;x<d.w;x++){ const i=ro+x*4, o=wo+x*4; im.data[o]=d.data[i+(bgra?2:0)]; im.data[o+1]=d.data[i+1]; im.data[o+2]=d.data[i+(bgra?0:2)]; im.data[o+3]=255; } }
    cx.putImageData(im,0,0); const t=new Date(), p=n=>String(n).padStart(2,'0'), name='Lichter-der-Reise-'+t.getFullYear()+p(t.getMonth()+1)+p(t.getDate())+'-'+p(t.getHours())+p(t.getMinutes())+p(t.getSeconds())+'.png';
    cv.toBlob(b=>{ if(!b) return; const a=document.createElement('a'); a.href=URL.createObjectURL(b); a.download=name; document.body.appendChild(a); a.click(); setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); },4000); toast('📷 Foto gespeichert: '+name); },'image/png');
    ui.classList.add('flash'); setTimeout(()=>ui.classList.remove('flash'),350); }catch(e){ console.warn('photo',e); } }); }catch(e){ console.warn('photo',e); } }
function initPhotoMode(){ const ui=$('photoUI'); if(!ui) return;
  $('phLook').onclick=photoLook; $('phSave').onclick=savePhoto; $('phBack').onclick=exitPhoto; $('btnPhoto').onclick=enterPhoto;
  $('phHour').addEventListener('input',e=>{ G.hour=+e.target.value; envAt(G.hour,envCur); if(!SET.gfx.shadows) envCur.shadow=0; photoLabels(); });
  /* drag on the picture to turn the camera, wheel to zoom (mouse and touch) */
  const cv=$('gfx'); let drag=null;
  cv.addEventListener('pointerdown',e=>{ if(G.state!=='photo') return; drag={x:e.clientX,y:e.clientY,id:e.pointerId}; try{ cv.setPointerCapture(e.pointerId); }catch(_){} });
  cv.addEventListener('pointermove',e=>{ if(!drag||drag.id!==e.pointerId||!G.photo) return; G.photo.yaw-=(e.clientX-drag.x)*.006; G.photo.pitch=clamp(G.photo.pitch+(e.clientY-drag.y)*.004,-.05,1.2); drag.x=e.clientX; drag.y=e.clientY; });
  const up=()=>{ drag=null; }; cv.addEventListener('pointerup',up); cv.addEventListener('pointercancel',up);
  cv.addEventListener('wheel',e=>{ if(G.state!=='photo'||!G.photo) return; e.preventDefault(); G.photo.dist=clamp(G.photo.dist*(1+Math.sign(e.deltaY)*.08),3.2,26); },{passive:false});
  addEventListener('keydown',e=>{ const k=(e.key||'').toLowerCase(); if(!$('optO').hidden||e.repeat) return;
    if(G.state==='photo'){ if(k==='f'||k==='escape'){ e.stopImmediatePropagation(); exitPhoto(); } else if(k===' '||k==='enter'){ e.preventDefault(); e.stopImmediatePropagation(); savePhoto(); } else if(k==='t'){ photoLook(); } return; }
    if(k==='f'&&!actionOfKey(k)&&photoAllowed()) enterPhoto(); },true); }
