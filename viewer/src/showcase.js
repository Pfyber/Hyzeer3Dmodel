// Showcase viewer for GitHub Pages: one fixed "best" look, no settings. Course picked from a dropdown (?c=id).
// Same data.json + ortho.jpg as the full viewer (main.js); this file is a slimmed-down copy of its rendering plus
// instanced low-poly grass. GPU budget: native MSAA (no post-processing), shadow map rendered once, ~80k grass tufts
// in frustum-culled chunks, 30 fps when the camera is still.
import * as THREE from 'three';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const COURSES=[
 {id:'stozice',label:'Stožice · Ljubljana',dir:'courses/stozice/'},
 {id:'vogel',label:'Vogel · Julian Alps',dir:'courses/vogel/',butterflies:true},
 {id:'cottonwood',label:'Cottonwood · USA',dir:'courses/cottonwood/'}];

const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rnd=i=>{const s=Math.sin(i*91.17+7.3)*43758.5453;return s-Math.floor(s)};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const CUR=COURSES.find(c=>c.id===new URLSearchParams(location.search).get('c'))||COURSES[0];

// ---------- course picker (reloads the page: simplest way to free all GPU memory of the previous course) ----------
const pick=$('course');
pick.innerHTML=COURSES.map(c=>`<option value="${c.id}">${esc(c.label)}</option>`).join('');pick.value=CUR.id;
pick.addEventListener('change',()=>{const u=new URL(location.href);u.searchParams.set('c',pick.value);u.hash='';location.href=u.toString()});
$('loading').textContent='Loading '+CUR.label.split(' ·')[0]+'…';

const loadImg=src=>new Promise(res=>{const i=new Image();i.onload=()=>res(i);i.onerror=()=>res(null);i.src=src});

(async()=>{
let D,img;
try{[D,img]=await Promise.all([fetch(CUR.dir+'data.json').then(r=>{if(!r.ok)throw new Error(r.status);return r.json()}),CUR.ortho===false?null:loadImg(CUR.dir+'ortho.jpg')])}
catch(e){$('loading').textContent='Could not load course data.';throw e}
if(D.meta&&D.meta.ortho===false)img=null;
const T=D.terrain,C=D.course,TW=(T.w-1)*T.step,TH=(T.h-1)*T.step;
// relief exaggeration: flat parks get more, mountains keep (almost) their real shape
const relief=T.cm.reduce((a,b)=>Math.max(a,b),0)/100,EX=clamp(40/Math.max(relief,1),1.2,2);
const FACET=3,MARGIN=35,DEPTH=8,SOIL='#7a5a3c',GRASS='#93c06c',SUN_AZ=305,SUN_EL=50;

// ================= height =================
function rel(x,z){const gx=clamp(x/T.step,0,T.w-1.001),gz=clamp(z/T.step,0,T.h-1.001);const x0=Math.floor(gx),z0=Math.floor(gz),fx=gx-x0,fz=gz-z0,i=z0*T.w+x0;
 const a=T.cm[i],b=T.cm[i+1],c=T.cm[i+T.w],d=T.cm[i+T.w+1];return((a*(1-fx)+b*fx)*(1-fz)+(c*(1-fx)+d*fx)*fz)/100}
const LNX=Math.max(1,Math.round((T.w-1)/FACET)),LNZ=Math.max(1,Math.round((T.h-1)/FACET)),LSX=TW/LNX,LSZ=TH/LNZ;
const lowH=new Float32Array((LNX+1)*(LNZ+1));for(let iz=0;iz<=LNZ;iz++)for(let ix=0;ix<=LNX;ix++)lowH[iz*(LNX+1)+ix]=rel(ix*LSX,iz*LSZ);
function relLow(x,z){const gx=clamp(x/LSX,0,LNX-1e-3),gz=clamp(z/LSZ,0,LNZ-1e-3);const x0=Math.floor(gx),z0=Math.floor(gz),fx=gx-x0,fz=gz-z0,i=z0*(LNX+1)+x0;
 const a=lowH[i],b=lowH[i+1],c=lowH[i+LNX+1],d=lowH[i+LNX+2];return fx>=fz?a+(b-a)*fx+(d-b)*fz:a+(c-a)*fz+(d-c)*fx}
const hy=(x,z)=>relLow(x,z)*EX;
const realH=(x,z)=>T.min+rel(x,z);

// ================= holes (Hyzeer flight-line points are Bézier control points) =================
function bezier(ctrl,t){const p=ctrl.map(q=>[q[0],q[1]]);for(let k=p.length-1;k>0;k--)for(let i=0;i<k;i++){p[i][0]+=(p[i+1][0]-p[i][0])*t;p[i][1]+=(p[i+1][1]-p[i][1])*t}return p[0]}
const holes=C.layout.map((id,i)=>{const h=C.holes[id],t=C.tees[h.tee],b=C.baskets[h.basket],ctrl=[t.p,...(C.flight[id]||[]),b.p];
 let L=0;for(let j=1;j<ctrl.length;j++)L+=Math.hypot(ctrl[j][0]-ctrl[j-1][0],ctrl[j][1]-ctrl[j-1][1]);
 const n=Math.max(16,Math.ceil(L/1.5)),path=[];for(let k=0;k<=n;k++)path.push(bezier(ctrl,k/n));
 return{id,n:i+1,par:h.par,m:h.m,t,b,ctrl,path,curved:ctrl.length>2}});
const coursePts=[...Object.values(C.tees).map(o=>o.p),...Object.values(C.baskets).map(o=>o.p),...holes.flatMap(h=>h.path.filter((_,k)=>k%3===0)),...C.mandos.map(m=>m.p)];

// ================= diorama outline: a rounded square (cute tabletop tile) around the course =================
const inPoly=(x,z,p)=>{let c=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const[xi,zi]=p[i],[xj,zj]=p[j];if((zi>z)!==(zj>z)&&x<(xj-xi)*(z-zi)/(zj-zi)+xi)c=!c}return c};
const bboxOf=pts=>pts.reduce((b,[x,z])=>({x0:Math.min(b.x0,x),x1:Math.max(b.x1,x),z0:Math.min(b.z0,z),z1:Math.max(b.z1,z)}),{x0:1e9,x1:-1e9,z0:1e9,z1:-1e9});
// rounded square around the whole course (+ margin), shifted/shrunk to stay on the LiDAR terrain
function roundRect(x0,z0,x1,z1,r){r=Math.max(.01,Math.min(r,(x1-x0)/2,(z1-z0)/2));const p=[],c=[[x1-r,z1-r,0],[x0+r,z1-r,1],[x0+r,z0+r,2],[x1-r,z0+r,3]];
 for(const[cx,cz,q]of c)for(let s=0;s<=10;s++){const a=(q+s/10)*Math.PI/2;p.push([cx+r*Math.cos(a),cz+r*Math.sin(a)])}return p}
// Rotated to the angle where the course fits the squarest tile that still lies on the LiDAR terrain. A true square
// when it fits (Stožice); otherwise the short side is widened as far as the terrain allows (Vogel: ~1.2 : 1).
// Local frame: u=(cos a, sin a), v=(-sin a, cos a); SQ.toW maps local (u,v) back to world (x,z).
const SQ=(()=>{let best=null;
 for(const mg of[MARGIN,25,15])for(let deg=0;deg<180;deg+=1.5){const a=deg*Math.PI/180,ca=Math.cos(a),sa=Math.sin(a);let u0=1e9,u1=-1e9,v0=1e9,v1=-1e9;
  for(const[x,z]of coursePts){const u=x*ca+z*sa,v=-x*sa+z*ca;u0=Math.min(u0,u);u1=Math.max(u1,u);v0=Math.min(v0,v);v1=Math.max(v1,v)}
  const uc=(u0+u1)/2,vc=(v0+v1)/2,toW=(u,v)=>[u*ca-v*sa,u*sa+v*ca],L=Math.max(u1-u0,v1-v0)+2*mg,uLong=u1-u0>=v1-v0,minShort=Math.min(u1-u0,v1-v0)+2*mg;
  const fits=(hu,hv)=>[[-1,-1],[1,-1],[1,1],[-1,1]].every(([du,dv])=>{const[x,z]=toW(uc+du*hu*1.04,vc+dv*hv*1.04);return x>.5&&x<TW-.5&&z>.5&&z<TH-.5});
  for(let k=0;k<=20;k++){const S=L-(L-minShort)*k/20,hu=(uLong?L:S)/2,hv=(uLong?S:L)/2;if(!fits(hu,hv))continue;
   const ratio=L/S;if(!best||ratio<best.ratio-.01||(Math.abs(ratio-best.ratio)<=.01&&mg>best.mg))best={a,uc,vc,hu,hv,toW,ratio,mg};break}}
 if(!best){best={a:0,uc:TW/2,vc:TH/2,hu:TW/2-1,hv:TH/2-1,toW:(u,v)=>[u,v],ratio:1,mg:0}}
 const[cx,cz]=best.toW(best.uc,best.vc);return{...best,cx,cz,side:2*Math.max(best.hu,best.hv),short:2*Math.min(best.hu,best.hv)}})();
// rounded tile in the local frame, grown by `pad`, returned in world coordinates
const squareOutline=(pad=0)=>roundRect(SQ.uc-SQ.hu-pad,SQ.vc-SQ.hv-pad,SQ.uc+SQ.hu+pad,SQ.vc+SQ.hv+pad,SQ.short*.09+pad).map(([u,v])=>SQ.toW(u,v));
const IB=squareOutline();
const ibBox=bboxOf(IB);
// cut mask, 4 px per metre; with MSAA + alpha-to-coverage the edge is smooth
const MSX=Math.min(4,8192/Math.max(TW,TH)),maskCv=document.createElement('canvas');maskCv.width=Math.round(TW*MSX);maskCv.height=Math.round(TH*MSX);
{const c2=maskCv.getContext('2d');c2.fillStyle='#000';c2.fillRect(0,0,maskCv.width,maskCv.height);c2.fillStyle='#fff';c2.beginPath();IB.forEach(([x,z],i)=>i?c2.lineTo(x*MSX,z*MSX):c2.moveTo(x*MSX,z*MSX));c2.closePath();c2.fill()}
const maskTex=new THREE.CanvasTexture(maskCv);maskTex.anisotropy=4;

// ================= renderer + scene =================
const DPR=Math.min(devicePixelRatio||1,1.5);
const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'});
renderer.setPixelRatio(DPR);renderer.setClearColor(0x000000,0);renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;  // static scene: one shadow pass
$('scene').appendChild(renderer.domElement);
const scene=new THREE.Scene();
const camera=new THREE.PerspectiveCamera(40,1,1,6000);
const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.maxPolarAngle=Math.PI*.47;controls.minDistance=8;controls.maxDistance=2500;
controls.zoomSpeed=.8;controls.autoRotateSpeed=.35;
const hemi=new THREE.HemisphereLight('#dfeefa','#5c6b45',1.1);
const sun=new THREE.DirectionalLight('#fff3df',2.0);sun.castShadow=true;
const bigGPU=renderer.capabilities.maxTextureSize>=8192;sun.shadow.mapSize.set(bigGPU?4096:2048,bigGPU?4096:2048);sun.shadow.bias=-.0006;sun.shadow.normalBias=.4;
scene.add(hemi,sun,sun.target);
{const cx=(ibBox.x0+ibBox.x1)/2,cz=(ibBox.z0+ibBox.z1)/2,rad=Math.hypot(ibBox.x1-ibBox.x0,ibBox.z1-ibBox.z0)/2+20,cy=hy(cx,cz);
 const az=SUN_AZ*Math.PI/180,el=SUN_EL*Math.PI/180,R=rad+400;
 sun.position.set(cx+Math.sin(az)*Math.cos(el)*R,cy+Math.sin(el)*R,cz-Math.cos(az)*Math.cos(el)*R);sun.target.position.set(cx,cy,cz);sun.target.updateMatrixWorld();
 Object.assign(sun.shadow.camera,{left:-rad,right:rad,top:rad,bottom:-rad,near:1,far:R+rad*2+300});sun.shadow.camera.updateProjectionMatrix()}

// ================= terrain: low-poly facets, aerial photo (or illustrated colours without one) =================
const TRI=[[[0,0],[1,1],[1,0]],[[0,0],[0,1],[1,1]]];
const nt=LNX*LNZ*2,tp=new Float32Array(nt*9),tuv=new Float32Array(nt*6),tcol=new Float32Array(nt*9);
{let o=0,u=0;for(let iz=0;iz<LNZ;iz++)for(let ix=0;ix<LNX;ix++)for(const tri of TRI)for(const[dx,dz]of tri){
  tp[o++]=(ix+dx)*LSX;tp[o++]=lowH[(iz+dz)*(LNX+1)+ix+dx]*EX;tp[o++]=(iz+dz)*LSZ;tuv[u++]=(ix+dx)*LSX/TW;tuv[u++]=1-(iz+dz)*LSZ/TH}}
const tg=new THREE.BufferGeometry();tg.setAttribute('position',new THREE.BufferAttribute(tp,3));tg.setAttribute('uv',new THREE.BufferAttribute(tuv,2));tg.computeVertexNormals();
// "Painted" ground: the aerial photo softened and reduced to K flat colours (k-means++ on a sample, then a 3×3
// majority filter to clean speckle), light colours lifted a touch, dark ones (shadows) desaturated. Same as main.js.
function paintPhoto(img,K){const w=img.width,h=img.height,cv=document.createElement('canvas');cv.width=w;cv.height=h;const c2=cv.getContext('2d',{willReadFrequently:true});
 c2.filter=`blur(${Math.max(1,Math.round(w/1200))}px) saturate(1.15)`;c2.drawImage(img,0,0);c2.filter='none';
 const id=c2.getImageData(0,0,w,h),d=id.data,n=w*h;
 const SM=Math.min(n,30000),sm=new Float32Array(SM*3);for(let i=0;i<SM;i++){const j=Math.floor(i*n/SM)*4;sm[i*3]=d[j];sm[i*3+1]=d[j+1];sm[i*3+2]=d[j+2]}
 const cen=new Float32Array(K*3),dd=new Float32Array(SM).fill(1e12);
 const near=(r,g,b)=>{let bk=0,bd=1e12;for(let k=0;k<K;k++){const x=r-cen[k*3],y=g-cen[k*3+1],z=b-cen[k*3+2],q=x*x+y*y+z*z;if(q<bd){bd=q;bk=k}}return bk};
 let last=Math.floor(SM/2);for(let k=0;k<K;k++){cen.set(sm.subarray(last*3,last*3+3),k*3);let bi=0,bv=-1;
  for(let i=0;i<SM;i++){const x=sm[i*3]-cen[k*3],y=sm[i*3+1]-cen[k*3+1],z=sm[i*3+2]-cen[k*3+2],q=x*x+y*y+z*z;if(q<dd[i])dd[i]=q;if(dd[i]>bv){bv=dd[i];bi=i}}last=bi}
 for(let it=0;it<12;it++){const acc=new Float64Array(K*4);for(let i=0;i<SM;i++){const k=near(sm[i*3],sm[i*3+1],sm[i*3+2]);acc[k*4]+=sm[i*3];acc[k*4+1]+=sm[i*3+1];acc[k*4+2]+=sm[i*3+2];acc[k*4+3]++}
  for(let k=0;k<K;k++)if(acc[k*4+3])for(let j=0;j<3;j++)cen[k*3+j]=acc[k*4+j]/acc[k*4+3]}
 // pavement: grey (unsaturated, mid-light) pixels get their own fixed colour so roads don't melt into dirt
 // (threshold relative to the photo's median saturation: some photos are washed out overall)
 const satL=(r,g,b)=>{const mx=Math.max(r,g,b),mn=Math.min(r,g,b),l=(mx+mn)/510;return[(mx-mn)/255/Math.max(1e-3,1-Math.abs(2*l-1)),l]};
 const sats=Array.from({length:SM},(_,i)=>satL(sm[i*3],sm[i*3+1],sm[i*3+2])[0]).sort((a,b)=>a-b),pS=Math.min(.085,.4*sats[SM>>1]);
 const paved=(r,g,b)=>{const[q,l]=satL(r,g,b);return l>.3&&l<.64&&q<pS};
 const lab=new Uint8Array(n);for(let i=0;i<n;i++){const r=d[i*4],g=d[i*4+1],b=d[i*4+2];lab[i]=paved(r,g,b)?K:near(r,g,b)}
 const out=new Uint8Array(n),cnt=new Uint8Array(K+1);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;if(x===0||y===0||x===w-1||y===h-1){out[i]=lab[i];continue}cnt.fill(0);let bk=lab[i],bc=0;
  for(let oy=-w;oy<=w;oy+=w)for(let ox=-1;ox<=1;ox++){const k=lab[i+oy+ox];if(++cnt[k]>bc){bc=cnt[k];bk=k}}out[i]=cnt[lab[i]]===bc?lab[i]:bk}
 // shadows in aerial photos come out blue/near-black: repaint them as a darker shade of the most common green
 const count=new Uint32Array(K+1);for(let i=0;i<n;i++)count[out[i]]++;
 const cols=Array.from({length:K},(_,k)=>new THREE.Color(cen[k*3]/255,cen[k*3+1]/255,cen[k*3+2]/255)),H=cols.map(c=>c.getHSL({}));
 let green=-1;H.forEach((q,k)=>{if(q.h>.14&&q.h<.42&&q.l>.2&&(green<0||count[k]>count[green]))green=k});
 const pal=[],hsl={};for(let k=0;k<K;k++){const col=cols[k],q=H[k],shade=(q.h>.47&&q.h<.8&&q.s>.08)||q.l<.16;
  if(shade&&green>=0){const g=H[green];col.setHSL(g.h,Math.min(1,g.s*1.05),Math.max(.16,Math.min(g.l*.78,q.l*1.45)))}
  else if(q.l>.3)col.offsetHSL(0,.08,.02);else col.setHSL(q.h,q.s*.6,q.l);pal.push(Math.round(col.r*255),Math.round(col.g*255),Math.round(col.b*255))}
 pal.push(150,150,146);
 for(let i=0;i<n;i++){const k=out[i]*3;d[i*4]=pal[k];d[i*4+1]=pal[k+1];d[i*4+2]=pal[k+2];d[i*4+3]=255}
 c2.putImageData(id,0,0);return cv}
let terrainMat;
const maxAniso=renderer.capabilities.getMaxAnisotropy();
let paintedCv=null;
if(img){const cv=paintedCv=paintPhoto(img,8);
 const tex=new THREE.CanvasTexture(cv);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=Math.min(8,maxAniso);tex.needsUpdate=true;terrainMat=new THREE.MeshLambertMaterial({map:tex})}
else{const g1=new THREE.Color(GRASS),g2=g1.clone().offsetHSL(.01,-.05,-.07),rock=new THREE.Color('#a8a397'),c=new THREE.Color(),nm=tg.attributes.normal.array;
 for(let f=0;f<nt;f++){c.copy(g1).lerp(g2,rnd(f)*.7).lerp(rock,THREE.MathUtils.smoothstep(1-Math.abs(nm[f*9+1]),.2,.45));for(let v=0;v<3;v++)c.toArray(tcol,f*9+v*3)}
 tg.setAttribute('color',new THREE.BufferAttribute(tcol,3));terrainMat=new THREE.MeshLambertMaterial({vertexColors:true})}
Object.assign(terrainMat,{alphaMap:maskTex,alphaTest:.5,alphaToCoverage:true,side:THREE.DoubleSide,flatShading:true});
const terrain=new THREE.Mesh(tg,terrainMat);terrain.receiveShadow=true;scene.add(terrain);

// ================= buildings inside the outline =================
const shapeOf=p=>new THREE.Shape(p.map(([x,z])=>new THREE.Vector2(x,-z)));
const roofM=new THREE.MeshLambertMaterial({color:'#b5523b'}),wallM=new THREE.MeshLambertMaterial({color:'#e9e3d6'});
for(const b of D.buildings){if(!b.p.every(([x,z])=>inPoly(x,z,IB)))continue;const g=new THREE.ExtrudeGeometry(shapeOf(b.p),{depth:b.h,bevelEnabled:false});g.rotateX(-Math.PI/2);
 const m=new THREE.Mesh(g,[roofM,wallM]);m.position.y=(b.g-T.min)*EX;m.castShadow=m.receiveShadow=true;scene.add(m)}

// ================= trees + bushes: low-poly species models, instanced =================
const ni=g=>g.index?g.toNonIndexed():g;
function norm(g){g=ni(g);g.computeBoundingBox();const b=g.boundingBox,s=new THREE.Vector3();b.getSize(s);
 g.translate(-(b.min.x+b.max.x)/2,-b.min.y,-(b.min.z+b.max.z)/2);const k=2/Math.max(s.x,s.z);g.scale(k,1/s.y,k);g.computeVertexNormals();return g}
const merge=gs=>mergeGeometries(gs.map(g=>{g=ni(g);g.deleteAttribute('uv');return g}));
const tiers=(n,r0,r1,h,seg)=>merge(Array.from({length:n},(_,i)=>{const t=i/(n-1),c=new THREE.ConeGeometry(r0+(r1-r0)*t,h,seg);c.rotateY(i*.7);c.translate(0,h/2+i*(1-h)/(n-1),0);return c}));
const blob=(r,d,x,y,z)=>{const g=new THREE.IcosahedronGeometry(r,d);g.translate(x,y,z);return g};
const MODELS=[
 {kind:1,g:norm(tiers(4,1,.32,.42,7))},
 {kind:1,g:norm(tiers(3,.95,.4,.55,6))},
 {kind:1,g:norm(merge([new THREE.ConeGeometry(.75,1,8).translate(0,.5,0),new THREE.ConeGeometry(.42,.35,8).translate(0,.92,0)]))},
 {kind:0,w:2,g:norm(new THREE.IcosahedronGeometry(1,1))},                                                      // round ball
 {kind:0,w:3,g:norm(merge([blob(.75,1,0,0,0),blob(.6,1,.5,.35,.2),blob(.6,1,-.45,.3,-.25),blob(.55,1,.05,.7,0)]))}, // lumpy puff
 {kind:0,w:3,g:norm(merge([blob(.7,1,0,.1,0),blob(.55,1,.55,0,.1),blob(.55,1,-.5,.05,-.15),blob(.5,1,.1,.1,.55),blob(.5,1,-.05,.05,-.6),blob(.5,1,0,.6,0)]))}, // cloud puff
 {kind:0,w:.5,g:norm(new THREE.DodecahedronGeometry(1,0))}];                                                   // faceted oval
const PAL={c:['#2f6338','#38703e','#2e5c36','#427a45'],b:['#5f9e45','#6fae4c','#7cbb55','#589640','#8cc25c']};
const lumOf=c=>c<0?-1:(((c>>16)&255)*.3+((c>>8)&255)*.59+(c&255)*.11);
const pickModel=(k,u)=>{const opts=MODELS.map((m,j)=>m.kind===k?j:-1).filter(j=>j>=0),tot=opts.reduce((a,j)=>a+(MODELS[j].w||1),0);let acc=0;
 for(const j of opts){acc+=(MODELS[j].w||1)/tot;if(u<acc)return j}return opts[opts.length-1]};
const trees=D.trees.map(([x,z,h,r,kind,col],i)=>{const k=kind===0||kind===1?kind:(r/h<.25?1:0);
 return{x,z,h,r,kind:k,col:col==null?-1:col,model:pickModel(k,rnd(i*3+1)),i}}).filter(t=>inPoly(t.x,t.z,IB));
const medLum=(()=>{const l=trees.map(t=>lumOf(t.col)).filter(v=>v>=0).sort((a,b)=>a-b);return l.length?l[l.length>>1]:-1})();
function treeColour(t,c,salt){const list=t.kind?PAL.c:PAL.b;c.set(list[Math.floor(rnd(t.i*7+salt)*list.length)]);
 const dl=medLum>=0&&t.col>=0?clamp((lumOf(t.col)-medLum)/255*.5,-.07,.07):(rnd(t.i+3)-.5)*.06;return c.offsetHSL(0,0,dl)}
const grassU={uTime:{value:0}};   // shared wind clock (grass, trees, flags)
// Crown sway: vertices move by local height² (crown base fixed, top moves most), scaled by crown height so tall
// trees move more in metres; phase from the tree's position + a slow gust rolling across the course.
function swayMat(amp){const m=new THREE.MeshLambertMaterial({flatShading:true});
 m.onBeforeCompile=sh=>{sh.uniforms.uTime=grassU.uTime;sh.vertexShader='uniform float uTime;\n'+sh.vertexShader.replace('#include <project_vertex>',`
  vec4 mvPosition=instanceMatrix*vec4(transformed,1.0);
  vec2 tp=instanceMatrix[3].xz;float ch=length(instanceMatrix[1].xyz),ph=dot(tp,vec2(.37,.23));
  float gust=.55+.45*sin(uTime*.35-tp.x*.012-tp.y*.008);
  float k=position.y*position.y*ch*${amp.toFixed(4)}*gust;
  mvPosition.x+=(sin(uTime*1.15+ph)*.7+sin(uTime*2.6+ph*1.9)*.3)*k;
  mvPosition.z+=(sin(uTime*.95+ph*1.3)*.5+sin(uTime*2.2+ph*.7)*.2)*k;
  mvPosition=modelViewMatrix*mvPosition;gl_Position=projectionMatrix*mvPosition;vFade=aFade;`).replace('void main() {','attribute float aFade;varying float vFade;\nvoid main() {');
  sh.fragmentShader=sh.fragmentShader.replace('void main() {',`varying float vFade;
void main() {
 if(vFade>.001){float ign=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));if(ign<vFade)discard;}`)};
 m.customProgramCacheKey=()=>'sway'+amp;return m}
const crownSets=[];   // per crown mesh: its trees + fade attribute (see-through trees along the selected hole)
{const m=new THREE.Matrix4(),q=new THREE.Quaternion(),s=new THREE.Vector3(),p=new THREE.Vector3(),e=new THREE.Euler(),c=new THREE.Color();
 MODELS.forEach((md,j)=>{const list=trees.filter(t=>t.model===j);if(!list.length)return;
  const im=new THREE.InstancedMesh(md.g,swayMat(md.kind?.014:.026),list.length);im.castShadow=im.receiveShadow=true;
  list.forEach((t,k)=>{const g=hy(t.x,t.z),h=t.h*(.92+rnd(t.i+11)*.16),base=h*(t.kind?.08+rnd(t.i)*.1:.25+rnd(t.i)*.12),ch=h-base,rw=t.kind?Math.min(t.r,.17*t.h+1):t.r;
   const L=t.kind?.1:.24;e.set((rnd(t.i+21)-.5)*L,rnd(t.i)*6.28,(rnd(t.i+22)-.5)*L);q.setFromEuler(e);t.q=q.clone();
   p.set(0,base,0).applyQuaternion(q).add(new THREE.Vector3(t.x,g,t.z));s.set(rw,ch,rw*(.85+rnd(t.i+9)*.3));
   im.setMatrixAt(k,m.compose(p,q,s));im.setColorAt(k,treeColour(t,c,0));t.base=base;t.ch=ch;t.cy=g+base+ch*.5;t.rw=rw});
  const fa=new THREE.InstancedBufferAttribute(new Float32Array(list.length),1);fa.setUsage(THREE.DynamicDrawUsage);md.g.setAttribute('aFade',fa);
  crownSets.push({list,fa,cur:new Float32Array(list.length),goal:new Float32Array(list.length)});
  im.computeBoundingSphere();scene.add(im)});
 const trunkG=new THREE.CylinderGeometry(.6,1,1,6);trunkG.translate(0,.5,0);
 const trunks=new THREE.InstancedMesh(trunkG,new THREE.MeshLambertMaterial({color:'#5b4331',flatShading:true}),Math.max(1,trees.length));trunks.castShadow=true;trunks.count=trees.length;
 trees.forEach((t,k)=>{const tr=.12+.012*t.h;p.set(t.x,hy(t.x,t.z)-.2,t.z);s.set(tr,t.base+t.ch*.3+.2,tr);trunks.setMatrixAt(k,m.compose(p,t.q,s))});
 trunks.computeBoundingSphere();scene.add(trunks);
 const bushes=D.bushes.map(([x,z,h,col],i)=>({x,z,h,col:col==null?-1:col,i})).filter(b=>inPoly(b.x,b.z,IB));
 [norm(new THREE.IcosahedronGeometry(1,0)),norm(new THREE.DodecahedronGeometry(1,0))].forEach((g,j)=>{const list=bushes.filter(b=>Math.floor(rnd(b.i+50)*2)===j);if(!list.length)return;
  const im=new THREE.InstancedMesh(g,new THREE.MeshLambertMaterial({flatShading:true}),list.length);im.castShadow=im.receiveShadow=true;
  list.forEach((b,k)=>{const r=1.1+rnd(b.i)*.8,hh=Math.max(.7,b.h);p.set(b.x,hy(b.x,b.z)-.1,b.z);s.set(r,hh,r*(.8+rnd(b.i+4)*.4));q.setFromEuler(e.set(0,rnd(b.i)*6,0));
   im.setMatrixAt(k,m.compose(p,q,s));im.setColorAt(k,treeColour({kind:rnd(b.i+9)<.35?1:0,i:b.i+10000,col:b.col},c,5).offsetHSL(0,0,.03))});
  im.computeBoundingSphere();scene.add(im)});
 var BUSHES=bushes}

// ================= low-poly grass =================
// Tufts of 3 single-triangle blades on a jittered 1 m grid inside the outline. Placement and colour come from the
// aerial photo (1 px/m): only green-ish pixels grow grass, tinted with that pixel, so lawns, meadows and fairways
// get it and paths, roofs, shadows under trees don't. Normals point up so tufts light like the ground they stand on.
// Wind: a few sines in the vertex shader, phase by world position. No shadow casting (cheap), they do receive.
{const GW=Math.ceil(TW),GH=Math.ceil(TH),cv=document.createElement('canvas');cv.width=GW;cv.height=GH;const c2=cv.getContext('2d',{willReadFrequently:true});
 // allowed area: inside the outline, minus water, buildings, trunks, bushes, tees, baskets
 c2.fillStyle='#000';c2.fillRect(0,0,GW,GH);c2.fillStyle='#fff';c2.beginPath();IB.forEach(([x,z],i)=>i?c2.lineTo(x,z):c2.moveTo(x,z));c2.closePath();c2.fill();
 c2.fillStyle='#000';c2.strokeStyle='#000';c2.lineWidth=2;
 const poly=p=>{c2.beginPath();p.forEach(([x,z],i)=>i?c2.lineTo(x,z):c2.moveTo(x,z));c2.closePath();c2.fill();c2.stroke()};
 const dot=(x,z,r)=>{c2.beginPath();c2.arc(x,z,r,0,Math.PI*2);c2.fill()};
 D.water.forEach(poly);D.buildings.forEach(b=>poly(b.p));
 trees.forEach(t=>dot(t.x,t.z,Math.max(.8,t.r*.3)));BUSHES.forEach(b=>dot(b.x,b.z,1.1));
 Object.values(C.tees).forEach(t=>dot(t.p[0],t.p[1],2.3));Object.values(C.baskets).forEach(b=>dot(b.p[0],b.p[1],1));
 const allow=c2.getImageData(0,0,GW,GH).data;
 let photo=null,paint=null;if(img){c2.drawImage(img,0,0,GW,GH);photo=c2.getImageData(0,0,GW,GH).data}
 // the painted ground decides where grass grows: only its green colour areas (incl. the repainted shadow greens),
 // never the beige/grey rock, paths, roofs; nearest-neighbour so cluster colours aren't blended at the borders
 if(paintedCv){c2.imageSmoothingEnabled=false;c2.drawImage(paintedCv,0,0,GW,GH);paint=c2.getImageData(0,0,GW,GH).data;c2.imageSmoothingEnabled=true}
 const pc=new THREE.Color(),phsl={},isGreen=i=>{pc.setRGB(paint[i]/255,paint[i+1]/255,paint[i+2]/255).getHSL(phsl);return phsl.h>.16&&phsl.h<.45&&phsl.s>.15&&phsl.l>.1&&phsl.l<.75};
 let area=0;for(let i=0;i<GW*GH;i++)if(allow[i*4]>127)area++;
 const isMobile=matchMedia('(pointer:coarse)').matches,MAXN=isMobile?50000:120000,keep=Math.min(1,MAXN/Math.max(area/.75/.75,1));
 // chunks for frustum culling
 const NC=8,cw=(ibBox.x1-ibBox.x0)/NC+1e-3,chh=(ibBox.z1-ibBox.z0)/NC+1e-3,chunks=Array.from({length:NC*NC},()=>[]);
 const base=new THREE.Color(GRASS),c=new THREE.Color(),hsl={};let n=0;
 const ST=.75;for(let z=ibBox.z0;z<ibBox.z1;z+=ST)for(let x=ibBox.x0;x<ibBox.x1;x+=ST){const seed=Math.round(x/ST)*7919+Math.round(z/ST)*104729;
  const px=x+rnd(seed)*ST,pz=z+rnd(seed+1)*ST,ix=Math.min(GW-1,Math.floor(px)),iz=Math.min(GH-1,Math.floor(pz)),i4=(iz*GW+ix)*4;
  if(allow[i4]<128||rnd(seed+2)>keep)continue;
  if(photo){if(paint&&!isGreen(i4))continue;const r=photo[i4],g=photo[i4+1],b=photo[i4+2];
   c.setRGB(r/255,g/255,b/255,THREE.SRGBColorSpace).lerp(base,.45).getHSL(hsl);c.setHSL(hsl.h,Math.min(1,hsl.s*1.25),hsl.l*1.05)}
  else c.copy(base).offsetHSL((rnd(seed+4)-.5)*.03,0,(rnd(seed+5)-.5)*.08);
  const k=clamp(Math.floor((px-ibBox.x0)/cw),0,NC-1)+NC*clamp(Math.floor((pz-ibBox.z0)/chh),0,NC-1);
  chunks[k].push(px,pz,c.r,c.g,c.b,rnd(seed+6));n++}
 // one tuft: 3 blades leaning out, ~1 m footprint, 1 m tall (scaled per instance)
 const pos=[],col=[];
 for(let b=0;b<3;b++){const a=b*2.09+.4,ca=Math.cos(a),sa=Math.sin(a),w=.17,off=.14,lean=.32;
  const P=[[-w,0,off],[w,0,off],[0,1,off+lean]].map(([x,y,z])=>[x*ca+z*sa,y,-x*sa+z*ca]);
  for(const q of P){pos.push(...q);const v=q[1]?1.18:.5;col.push(v,v,v)}}
 const tuft=new THREE.BufferGeometry();tuft.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));tuft.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
 tuft.setAttribute('normal',new THREE.Float32BufferAttribute(pos.map((_,i)=>i%3===1?1:0),3));
 const gm=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
 gm.onBeforeCompile=sh=>{sh.uniforms.uTime=grassU.uTime;
  sh.vertexShader='uniform float uTime;\n'+sh.vertexShader.replace('#include <project_vertex>',`
   vec4 mvPosition=instanceMatrix*vec4(transformed,1.0);
   float ph=dot(mvPosition.xz,vec2(.11,.07));
   float sw=(sin(uTime*1.3+ph)*.6+sin(uTime*2.3+ph*2.7)*.25)*position.y*position.y*.22;
   mvPosition.x+=sw;mvPosition.z+=sw*.6;
   mvPosition=modelViewMatrix*mvPosition;gl_Position=projectionMatrix*mvPosition;`);
  // keep the up-normal on back faces too (DoubleSide would flip it and darken half the blades)
  sh.fragmentShader=sh.fragmentShader.replace('#include <normal_fragment_begin>',THREE.ShaderChunk.normal_fragment_begin.replace(/normal \*= faceDirection;/g,''))};
 const m=new THREE.Matrix4(),q=new THREE.Quaternion(),s=new THREE.Vector3(),p=new THREE.Vector3(),up=new THREE.Vector3(0,1,0);
 for(const L of chunks){const cnt=L.length/6;if(!cnt)continue;const im=new THREE.InstancedMesh(tuft,gm,cnt);im.receiveShadow=true;
  for(let j=0;j<cnt;j++){const[x,z,r,g,b,u]=L.slice(j*6,j*6+6),hgt=.45+u*.6,wd=.55+rnd(u*999)*.4;
   p.set(x,hy(x,z)-.04,z);q.setFromAxisAngle(up,u*40);s.set(wd,hgt,wd);im.setMatrixAt(j,m.compose(p,q,s));im.setColorAt(j,c.setRGB(r,g,b))}
  im.computeBoundingSphere();scene.add(im)}
 console.info(`[showcase] ${n} grass tufts, relief ×${EX.toFixed(2)}`)}

// ================= course objects =================
const concrete=new THREE.MeshLambertMaterial({color:'#d7d2c6'}),metal=new THREE.MeshLambertMaterial({color:'#8c8d8a'}),yellow=new THREE.MeshLambertMaterial({color:'#f2c230'});
const chainM=new THREE.MeshLambertMaterial({color:'#b9bab5',transparent:true,opacity:.6,side:THREE.DoubleSide});
function basketMesh(){const g=new THREE.Group();
 const add=(geo,mat,y,rx)=>{const o=new THREE.Mesh(geo,mat);o.position.y=y;if(rx)o.rotation.x=rx;o.castShadow=true;g.add(o)};
 add(new THREE.CylinderGeometry(.03,.03,1.4,8),metal,.7);add(new THREE.CylinderGeometry(.33,.28,.2,16,1,true),metal,.6);add(new THREE.CircleGeometry(.28,16),metal,.5,-Math.PI/2);
 add(new THREE.CylinderGeometry(.26,.12,.55,16,1,true),chainM,1);add(new THREE.CylinderGeometry(.31,.31,.1,16,1,true),yellow,1.32);add(new THREE.CylinderGeometry(.5,.5,.05,20),yellow,.03);
 add(new THREE.CylinderGeometry(.03,.03,2.1,6),metal,2.42);const f=new THREE.Mesh(flagG,flagM);f.scale.setScalar(1.9);f.position.y=3.08;g.add(f);return g}
// pennant: a strip along +x narrowing to a point; the vertex shader waves it more towards the tip, phase by position
const flagG=(()=>{const N=8,Lf=.75,v=[],idx=[];for(let i=0;i<=N;i++){const x=i/N*Lf,hh=.2*(1-i/N)+.004;v.push(x,hh,0,x,-hh,0);if(i)idx.push(2*i-2,2*i-1,2*i,2*i-1,2*i+1,2*i)}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.setIndex(idx);g.computeVertexNormals();return g})();
const flagM=new THREE.MeshLambertMaterial({color:'#ffc93a',side:THREE.DoubleSide});
flagM.onBeforeCompile=sh=>{sh.uniforms.uTime=grassU.uTime;sh.vertexShader='uniform float uTime;\n'+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
 float fk=position.x/.75,fph=modelMatrix[3].x*.31+modelMatrix[3].z*.17;
 transformed.z+=sin(uTime*7.-position.x*9.+fph)*.12*fk;transformed.y+=sin(uTime*4.3-position.x*6.+fph)*.025*fk;`)};
for(const t of Object.values(C.tees)){const m=new THREE.Mesh(new THREE.BoxGeometry(1.6,.18,3.6),concrete),h=holes.find(o=>o.t===t),to=h?h.ctrl[1]:[t.p[0],t.p[1]-1];
 m.position.set(t.p[0],hy(t.p[0],t.p[1])+.09,t.p[1]);m.rotation.y=Math.atan2(to[0]-t.p[0],to[1]-t.p[1]);m.castShadow=m.receiveShadow=true;scene.add(m)}
for(const b of Object.values(C.baskets)){const m=basketMesh();m.position.set(b.p[0],hy(b.p[0],b.p[1]),b.p[1]);scene.add(m)}
for(const md of C.mandos){const g=new THREE.Group(),post=new THREE.Mesh(new THREE.CylinderGeometry(.05,.05,1.6,8),new THREE.MeshLambertMaterial({color:'#eee'}));post.position.y=.8;
 const sign=new THREE.Mesh(new THREE.CylinderGeometry(.3,.3,.04,20),new THREE.MeshLambertMaterial({color:'#d63b3b'}));sign.rotation.x=Math.PI/2;sign.position.y=1.6;
 g.add(post,sign);g.traverse(o=>{if(o.isMesh)o.castShadow=true});g.position.set(md.p[0],hy(md.p[0],md.p[1]),md.p[1]);g.rotation.y=-md.bearing*Math.PI/180;scene.add(g);
 if(md.dz){const dz=new THREE.Mesh(new THREE.RingGeometry(1.2,1.5,28),new THREE.MeshBasicMaterial({color:'#2f6fbf',side:THREE.DoubleSide}));dz.rotation.x=-Math.PI/2;dz.position.set(md.dz[0],hy(md.dz[0],md.dz[1])+.08,md.dz[1]);scene.add(dz)}}
// OB areas inside the course: low red fence
for(const a of C.ob){if(a.mode!=='ob')continue;const p=[...a.p,a.p[0]],v=[],idx=[];let k=0;
 for(let i=0;i<p.length-1;i++){const n=Math.max(1,Math.ceil(Math.hypot(p[i+1][0]-p[i][0],p[i+1][1]-p[i][1])/2));for(let s=0;s<=n;s++){const t=s/n,x=p[i][0]+(p[i+1][0]-p[i][0])*t,z=p[i][1]+(p[i+1][1]-p[i][1])*t,y=hy(x,z);v.push(x,y,z,x,y+.9,z);if(s>0)idx.push(k-2,k,k-1,k-1,k,k+1);k+=2}}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.setIndex(idx);
 scene.add(new THREE.Mesh(g,new THREE.MeshBasicMaterial({color:'#e23b3b',transparent:true,opacity:.42,side:THREE.DoubleSide,depthWrite:false})))}

// flight lines: Hyzeer Bézier ground track (plain holes: right-hand backhand bow), arc above the terrain
function flightTrack(h){const P=h.path,n=P.length-1;if(h.curved)return P;
 const a=h.t.p,b=h.b.p,dx=b[0]-a[0],dz=b[1]-a[1],L=Math.hypot(dx,dz)||1,rx=-dz/L,rz=dx/L,A=Math.min(9,L*.07);
 return P.map(([x,z],k)=>{const t=k/n,f=A*6.75*t*t*(1-t);return[x+rx*f,z+rz*f]})}
function curveFor(h){const P=flightTrack(h),n=P.length-1,a=h.t.p,b=h.b.p,L=Math.hypot(b[0]-a[0],b[1]-a[1]);
 const yT=hy(a[0],a[1])+1.3,yB=hy(b[0],b[1])+1.1,apex=clamp(L*.07,1.5,14),shape=t=>Math.sin(Math.PI*Math.pow(t,.8));
 let ys=P.map((_,k)=>{const t=k/n;return yT+(yB-yT)*t+apex*shape(t)}),need=0;
 P.forEach(([x,z],k)=>{const s=Math.sin(Math.PI*k/n);if(s>.08)need=Math.max(need,(hy(x,z)+.8-ys[k])/s)});
 if(need>0)ys=ys.map((y,k)=>y+need*Math.sin(Math.PI*k/n));
 return{air:new THREE.CatmullRomCurve3(P.map(([x,z],k)=>new THREE.Vector3(x,ys[k],z))),ground:new THREE.CatmullRomCurve3(P.map(([x,z])=>new THREE.Vector3(x,hy(x,z)+.12,z))),n:P.length}}
const lineGroup=new THREE.Group();scene.add(lineGroup);
// Flight lines keep a minimum width on screen: the tube is built with radius uR and every vertex is pushed out along
// its normal to max(uR, distance × uK), where uK = pixels per metre-at-1m (set on resize). Close up = real tube,
// far away = a constant few pixels, so lines stay readable in the overview.
const pxK={value:0};
function lineMaterial(color,opacity,r,px,depthWrite=true,depthTest=true){return new THREE.ShaderMaterial({transparent:opacity<1,depthWrite,depthTest,
 uniforms:{uColor:{value:new THREE.Color(color)},uOpacity:{value:opacity},uR:{value:r},uPx:{value:px},uK:pxK},
 vertexShader:`uniform float uR,uPx,uK;void main(){vec3 c=position-normal*uR;vec4 wc=modelMatrix*vec4(c,1.);
  float r=max(uR,distance(wc.xyz,cameraPosition)*uK*uPx);gl_Position=projectionMatrix*viewMatrix*vec4(wc.xyz+normalize(mat3(modelMatrix)*normal)*r,1.);}`,
 fragmentShader:`uniform vec3 uColor;uniform float uOpacity;void main(){gl_FragColor=vec4(uColor,uOpacity);
  #include <colorspace_fragment>
 }`})}
const lineMat=lineMaterial('#ffffff',.92,.14,1.5),lineSel=lineMaterial('#f2c230',1,.24,2.6);
const lineXray=lineMaterial('#f2c230',.4,.24,2.2,false,false),lineHalo=lineMaterial('#1d2a20',.35,.2,2.6,false),shadowLineMat=lineMaterial('#000000',.3,.1,1.2,false);
const curves=holes.map(curveFor);
let sel=-1;
function drawLines(){for(const o of[...lineGroup.children]){lineGroup.remove(o);o.geometry.dispose()}
 holes.forEach((h,i)=>{const c=curves[i],seg=Math.max(32,c.n*2),on=i===sel;
  // unselected: white line with a faint dark halo behind it so it reads on light grass and paths
  if(!on){const halo=new THREE.Mesh(new THREE.TubeGeometry(c.air,seg,.2,6),lineHalo);halo.renderOrder=-1;lineGroup.add(halo)}
  lineGroup.add(new THREE.Mesh(new THREE.TubeGeometry(c.air,seg,on?.24:.14,8),on?lineSel:lineMat));
  if(on){const x=new THREE.Mesh(new THREE.TubeGeometry(c.air,seg,.24,8),lineXray);x.renderOrder=10;lineGroup.add(x)}
  if(on)lineGroup.add(new THREE.Mesh(new THREE.TubeGeometry(c.ground,seg,.1,5),shadowLineMat))})}

// ================= diorama walls: grass lip, topsoil, soil strata, base, soft floor shadow =================
function densify(p,step){const out=[];for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length],n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/step));for(let s=0;s<n;s++)out.push([a[0]+(b[0]-a[0])*s/n,a[1]+(b[1]-a[1])*s/n])}out.push(out[0]);return out}
function strip(pts,topF,botF,mat,cTop,cBot){const v=[],uv=[],col=[],idx=[];let k=0,u=0;
 pts.forEach(([x,z],i)=>{if(i)u+=Math.hypot(x-pts[i-1][0],z-pts[i-1][1]);const yt=topF(x,z),yb=Math.min(yt-.01,botF(x,z));v.push(x,yt,z,x,yb,z);uv.push(u/6,yt,u/6,yb);if(cTop)col.push(cTop.r,cTop.g,cTop.b,cBot.r,cBot.g,cBot.b);if(i)idx.push(k-2,k,k-1,k-1,k,k+1);k+=2});
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));if(cTop)g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.setIndex(idx);g.computeVertexNormals();
 const m=new THREE.Mesh(g,mat);m.castShadow=m.receiveShadow=true;return m}
{let minIn=1e9;for(let x=ibBox.x0;x<=ibBox.x1;x+=3)for(let z=ibBox.z0;z<=ibBox.z1;z+=3)if(inPoly(x,z,IB))minIn=Math.min(minIn,hy(x,z));for(const[x,z]of IB)minIn=Math.min(minIn,hy(x,z));
 const base=minIn-DEPTH,pts=densify(IB,1),soil=new THREE.Color(SOIL),lipT=.45,soilT=Math.min(1.4,DEPTH*.3),top=(x,z)=>hy(x,z)+.03;
 const gr=new THREE.Color(GRASS).offsetHSL(0,-.05,-.1),vc=()=>new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
 scene.add(strip(pts,top,(x,z)=>Math.max(base+.02,top(x,z)-lipT),vc(),gr,gr.clone().offsetHSL(0,0,-.04)));
 const ts=soil.clone().offsetHSL(0,.03,.06);scene.add(strip(pts,(x,z)=>top(x,z)-lipT,(x,z)=>Math.max(base+.01,top(x,z)-lipT-soilT),vc(),ts,ts.clone().offsetHSL(0,0,-.04)));
 // soil strata texture, v = world height so layers stay horizontal
 const N=7,cv=document.createElement('canvas');cv.width=4;cv.height=N*8;const c2=cv.getContext('2d'),c=new THREE.Color(),offs=[0,-.07,.05,-.12,.02,-.05,-.1],hues=[0,.01,-.01,.015,0,-.015,.01];
 for(let i=0;i<N;i++){c.copy(soil).offsetHSL(hues[i],0,offs[i]);c2.fillStyle='#'+c.getHexString();c2.fillRect(0,i*8,4,8);c2.fillStyle='rgba(0,0,0,.12)';c2.fillRect(0,i*8+7,4,1)}
 const tex=new THREE.CanvasTexture(cv);tex.colorSpace=THREE.SRGBColorSpace;tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.magFilter=THREE.NearestFilter;tex.repeat.set(1,1/(2.4*N));tex.offset.set(0,-base/(2.4*N));
 scene.add(strip(pts,(x,z)=>Math.max(base+.005,top(x,z)-lipT-soilT),()=>base,new THREE.MeshLambertMaterial({map:tex,side:THREE.DoubleSide})));
 const capG=new THREE.ShapeGeometry(shapeOf(IB));capG.rotateX(-Math.PI/2);const cap=new THREE.Mesh(capG,new THREE.MeshLambertMaterial({color:soil.clone().multiplyScalar(.45),side:THREE.DoubleSide}));cap.position.y=base;scene.add(cap);
 // cream plinth: the square grown by a border, bevelled, like the board under a tabletop model
 const pad=SQ.short*.035,ph=SQ.short*.012,bev=Math.min(1.5,ph*.3),po=squareOutline(pad);
 const pg=new THREE.ExtrudeGeometry(shapeOf(po),{depth:ph,bevelEnabled:true,bevelThickness:bev,bevelSize:bev,bevelSegments:3,curveSegments:24});pg.rotateX(-Math.PI/2);
 const pl=new THREE.Mesh(pg,new THREE.MeshLambertMaterial({color:'#f1ebdf'}));pl.position.y=base-ph-bev;pl.castShadow=pl.receiveShadow=true;scene.add(pl);
 const bottom=base-ph-bev*2;
 const bc=document.createElement('canvas');bc.width=bc.height=128;const b2=bc.getContext('2d'),gr2=b2.createRadialGradient(64,64,10,64,64,64);
 gr2.addColorStop(0,'rgba(0,0,0,.45)');gr2.addColorStop(.6,'rgba(0,0,0,.18)');gr2.addColorStop(1,'rgba(0,0,0,0)');b2.fillStyle=gr2;b2.fillRect(0,0,128,128);
 const sh=new THREE.Mesh(new THREE.PlaneGeometry((2*SQ.hu+2*pad)*1.3,(2*SQ.hv+2*pad)*1.3),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(bc),transparent:true,depthWrite:false,opacity:.5}));
 const az=SUN_AZ*Math.PI/180,off=8/Math.tan(SUN_EL*Math.PI/180);sh.rotation.set(-Math.PI/2,0,-SQ.a);sh.position.set(SQ.cx-Math.sin(az)*off,bottom-.6,SQ.cz+Math.cos(az)*off);scene.add(sh)}


// ================= life: clouds drifting round the tile, butterflies (per course) =================
const life=[];
let fadeLast=0;life.push(t=>{const dt=Math.min(.1,t-fadeLast);fadeLast=t;updateFade();
 for(const c of crownSets){let ch=false;for(let k=0;k<c.cur.length;k++){const d=c.goal[k]-c.cur[k];if(Math.abs(d)>.002){c.cur[k]+=d*Math.min(1,dt*6);c.fa.array[k]=c.cur[k];ch=true}}if(ch)c.fa.needsUpdate=true}});
{let top=-1e9,sum=0,cnt=0;for(let x=ibBox.x0;x<=ibBox.x1;x+=8)for(let z=ibBox.z0;z<=ibBox.z1;z+=8)if(inPoly(x,z,IB)){const h=hy(x,z);top=Math.max(top,h);sum+=h;cnt++}
 const mid=sum/Math.max(cnt,1),half=Math.max(SQ.hu,SQ.hv);
 // clouds: merged low-poly puffs, orbiting outside the tile at about tile height
 const cloudM=new THREE.MeshLambertMaterial({color:'#ffffff',emissive:'#fff6ea',emissiveIntensity:.35,flatShading:true});
 for(let i=0;i<5;i++){const parts=[],n=4+Math.floor(rnd(i+300)*3),sc=half*.055*(.8+rnd(i+301)*.6);
  for(let j=0;j<n;j++){const r=(.55+rnd(i*9+j)*.5)*sc;parts.push(blob(r,1,(j-(n-1)/2)*sc*.75,rnd(i*9+j+3)*sc*.25,(rnd(i*9+j+5)-.5)*sc*.6))}
  const g=merge(parts);g.scale(1,.72,1);const cm=cloudM.clone();cm.transparent=true;const m=new THREE.Mesh(g,cm);scene.add(m);
  const a0=i/5*Math.PI*2+rnd(i+302),R=half*(1.3+rnd(i+303)*.35),y=mid+(top-mid)*.6+half*(.05+rnd(i+304)*.18),sp=.012+rnd(i+305)*.008;
  life.push(t=>{const a=a0+t*sp,ca=Math.cos(a),sa=Math.sin(a);m.position.set(SQ.cx+ca*R,y+Math.sin(t*.3+i)*2,SQ.cz+sa*R);m.rotation.y=-a-Math.PI/2;
   // fade out while drifting between the camera and the tile so it never hides the course
   const cx=camera.position.x-SQ.cx,cz=camera.position.z-SQ.cz,d=(ca*cx+sa*cz)/(Math.hypot(cx,cz)||1);
   cm.opacity=1-THREE.MathUtils.smoothstep(d,.05,.55);m.visible=cm.opacity>.02;cm.depthWrite=cm.opacity>.98})}
 // butterflies: two wings flapping, wandering around a home spot just above the grass
 if(CUR.butterflies){const cols=['#ffe14d','#ffffff','#ff9a3c','#9fd3ff','#ffd1e8'],wG=new THREE.PlaneGeometry(.38,.32);wG.translate(.19,0,0);
  let made=0;for(let k=0;made<28&&k<400;k++){const x=ibBox.x0+rnd(k+500)*(ibBox.x1-ibBox.x0),z=ibBox.z0+rnd(k+501)*(ibBox.z1-ibBox.z0);if(!inPoly(x,z,IB))continue;
   if(trees.some(t=>Math.abs(t.x-x)<t.r&&Math.abs(t.z-z)<t.r))continue;made++;
   const mat=new THREE.MeshLambertMaterial({color:cols[k%cols.length],emissive:cols[k%cols.length],emissiveIntensity:.45,side:THREE.DoubleSide}),b=new THREE.Group(),l=new THREE.Mesh(wG,mat),r=new THREE.Mesh(wG,mat);r.scale.x=-1;
   b.add(l,r);b.scale.setScalar(3.4);scene.add(b);const ph=rnd(k+502)*20,sx=2+rnd(k+503)*3,sz=2+rnd(k+504)*3;
   life.push(t=>{const u=t*.6+ph,px=x+Math.sin(u)*sx,pz=z+Math.sin(u*1.3+1)*sz;b.position.set(px,hy(px,pz)+1.6+Math.sin(t*2.2+ph)*.6,pz);
    b.rotation.y=Math.atan2(Math.cos(u)*sx,Math.cos(u*1.3+1)*sz*1.3);const f=Math.sin(t*11+ph)*1.1;l.rotation.z=f;r.rotation.z=-f})}}}

// ================= labels (DOM) =================
const labelsEl=$('labels'),labels=[];
function addLabel(text,cls,pos,holesOf){const el=document.createElement('div');el.className='lb '+cls;el.textContent=text;labelsEl.appendChild(el);labels.push({el,pos,cls,holesOf,shown:null})}
for(const t of Object.values(C.tees))addLabel('T'+t.name,'t',[t.p[0],hy(t.p[0],t.p[1])+1.2,t.p[1]],new Set(holes.filter(h=>h.t===t).map(h=>h.n-1)));
for(const b of Object.values(C.baskets))addLabel(b.name,'b',[b.p[0],hy(b.p[0],b.p[1])+2.4,b.p[1]],new Set(holes.filter(h=>h.b===b).map(h=>h.n-1)));
for(const md of C.mandos)addLabel('Mando '+(md.pass==='right'?'↱ R':'↰ L'),'m',[md.p[0],hy(md.p[0],md.p[1])+2.4,md.p[1]],new Set(holes.filter(h=>md.holes.includes(h.id)).map(h=>h.n-1)));
const v3=new THREE.Vector3();
function updateLabels(){const w=innerWidth,h=innerHeight;
 for(const L of labels){const want=sel<0?L.cls==='b':L.holesOf.has(sel);v3.set(...L.pos);const far=v3.distanceTo(camera.position)>1400;v3.project(camera);
  const on=want&&!far&&v3.z<1;if(on!==L.shown){L.el.style.display=on?'':'none';L.shown=on}
  if(on)L.el.style.transform=`translate(${((v3.x+1)/2*w).toFixed(1)}px,${((1-v3.y)/2*h).toFixed(1)}px) translate(-50%,-100%)`}}

// ================= hole list + card =================
function segDist(px,pz,a,b){const dx=b[0]-a[0],dz=b[1]-a[1],l=dx*dx+dz*dz;let t=l?((px-a[0])*dx+(pz-a[1])*dz)/l:0;t=clamp(t,0,1);return Math.hypot(px-a[0]-dx*t,pz-a[1]-dz*t)}
holes.forEach(h=>{h.elev=realH(h.b.p[0],h.b.p[1])-realH(h.t.p[0],h.t.p[1]);const bb=bboxOf(h.path);
 h.trees=D.trees.filter(([x,z,,r])=>{if(x<bb.x0-r-2||x>bb.x1+r+2||z<bb.z0-r-2||z>bb.z1+r+2)return false;for(let i=0;i<h.path.length-1;i++)if(segDist(x,z,h.path[i],h.path[i+1])<r+2)return true;return false}).length});
const par=holes.reduce((a,h)=>a+h.par,0),len=holes.reduce((a,h)=>a+h.m,0);
$('cname').textContent=C.name;document.title=C.name+' · 3D disc golf';
$('csub').textContent=`${holes.length} holes · par ${par} · ${len.toLocaleString('en')} m · ${Math.round(T.min)} m a.s.l.`;
$('attr').textContent=(D.meta&&D.meta.attribution)||'3D course from LiDAR. Course data: Hyzeer.';
$('holes').innerHTML=holes.map((h,i)=>`<button type="button" class="hole" data-i="${i}" aria-pressed="false" aria-label="Hole ${h.n}, par ${esc(h.par)}, ${esc(h.m)} metres"><b>${h.n}</b><span>Par ${esc(h.par)} · ${esc(h.m)} m</span></button>`).join('');
const fmt=v=>(v>=0?'+':'−')+Math.abs(v).toFixed(1)+' m';
// See-through trees: whenever the camera moves, a crown fades if on screen it overlaps the selected hole's flight
// line AND it is nearer to the camera than that part of the line (so trees behind the line stay solid).
let fadeKey='',fadePts=null,fadeSel=-2;const fv=new THREE.Vector3();
function fadeTreesFor(){fadeKey=''}
function updateFade(){
 if(sel<0){if(fadeKey!=='off'){fadeKey='off';for(const c of crownSets)c.goal.fill(0)}return}
 const key=sel+':'+camera.position.toArray().map(v=>v.toFixed(1)).join()+controls.target.toArray().map(v=>v.toFixed(1)).join()+innerWidth+'x'+innerHeight;
 if(key===fadeKey)return;fadeKey=key;
 if(fadeSel!==sel){fadeSel=sel;fadePts=curves[sel].air.getPoints(64)}
 const W=innerWidth/2,H=innerHeight/2,f=H/Math.tan(camera.fov*Math.PI/360),cp=camera.position;
 const sp=fadePts.map(q=>{fv.copy(q).project(camera);return[fv.x*W,fv.y*H,q.distanceTo(cp),fv.z<1]});
 for(const c of crownSets)c.list.forEach((t,k)=>{fv.set(t.x,t.cy,t.z);const d=fv.distanceTo(cp);fv.project(camera);
  let hit=false;if(fv.z<1){const x=fv.x*W,y=fv.y*H,r=Math.max(t.rw,t.ch*.5)*f/d+6;
   for(let j=0;j<sp.length-1&&!hit;j++){const a=sp[j],b=sp[j+1];if(!a[3]||!b[3])continue;
    const dx=b[0]-a[0],dy=b[1]-a[1],l=dx*dx+dy*dy,u=l?clamp(((x-a[0])*dx+(y-a[1])*dy)/l,0,1):0;
    if(Math.hypot(x-a[0]-dx*u,y-a[1]-dy*u)<r&&d<a[2]+(b[2]-a[2])*u-t.rw*.3)hit=true}}
  c.goal[k]=hit?.75:0})}
function selectHole(i){sel=i;drawLines();for(const b of document.querySelectorAll('.hole'))b.setAttribute('aria-pressed',+b.dataset.i===i);
 $('overview').setAttribute('aria-pressed',i<0);
 if(i<0){$('card').classList.remove('on');fadeTreesFor(-1);flyTo(...overviewView());return}
 const btn=document.querySelector(`.hole[data-i="${i}"]`);btn&&btn.scrollIntoView({block:'nearest'});
 const h=holes[i],mandos=C.mandos.filter(m=>m.holes.includes(h.id));$('kNum').textContent=h.n;
 $('kStats').innerHTML=[['Par',h.par],['Length',h.m+' m'],['Elevation',fmt(h.elev)],['Trees near line',h.trees],...(h.curved?[['Shape','Curved']]:[]),...(mandos.length?[['Mando',mandos.map(m=>m.pass).join(' / ')]]:[])]
  .map(([k,v])=>`<div class="stat"><span>${k}</span><b>${esc(v)}</b></div>`).join('');
 $('card').classList.add('on');
 const t=h.t.p,f=h.ctrl[1],dx=f[0]-t[0],dz=f[1]-t[1],l=Math.hypot(dx,dz)||1,ux=dx/l,uz=dz/l,mid=h.path[Math.round(h.path.length*.62)]||h.b.p,back=22+h.m*.28,up=24+h.m*.12;
 const camPos=new THREE.Vector3(t[0]-ux*back,hy(t[0],t[1])+up,t[1]-uz*back);fadeTreesFor(i,camPos);
 flyTo(camPos,new THREE.Vector3(mid[0],hy(mid[0],mid[1]),mid[1]))}
let tourT=null;
function stopTour(){clearInterval(tourT);tourT=null;$('tour').textContent='▶ Flyover';$('tour').setAttribute('aria-pressed','false')}
$('holes').addEventListener('click',e=>{const b=e.target.closest('[data-i]');if(b){stopTour();selectHole(+b.dataset.i)}});
$('prev').addEventListener('click',()=>{stopTour();selectHole((sel-1+holes.length)%holes.length)});
$('next').addEventListener('click',()=>{stopTour();selectHole((sel+1)%holes.length)});
$('overview').addEventListener('click',()=>{stopTour();selectHole(-1)});
$('tour').addEventListener('click',()=>{if(tourT)return stopTour();$('tour').textContent='■ Stop';$('tour').setAttribute('aria-pressed','true');selectHole((sel+1)%holes.length);tourT=setInterval(()=>selectHole((sel+1)%holes.length),5500)});
addEventListener('keydown',e=>{if(e.target.closest('select'))return;
 if(e.key==='ArrowRight'){stopTour();selectHole((sel+1)%holes.length)}if(e.key==='ArrowLeft'){stopTour();selectHole((sel-1+holes.length)%holes.length)}if(e.key==='Escape'){stopTour();selectHole(-1)}});

// ================= camera =================
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
// looks at the tile square-on from its "south" side (local +v), a little off-axis so two walls show
function overviewView(){const sz=SQ.side*1.4*Math.tan(22.5*Math.PI/180)/Math.tan(camera.fov/2*Math.PI/180)*(camera.aspect<1?1.6:1),t=new THREE.Vector3(SQ.cx,hy(SQ.cx,SQ.cz),SQ.cz);
 const[ou,ov]=camera.aspect<1?[0,sz*.75]:[sz*.22,sz*.95],[ox,oz]=SQ.toW(ou,ov);return[t.clone().add(new THREE.Vector3(ox,sz*(camera.aspect<1?1.35:.7),oz)),t]}
let fly=null,lastInput=performance.now(),moving=true;
function flyTo(pos,target){if(reduce){camera.position.copy(pos);controls.target.copy(target);return}fly={p0:camera.position.clone(),t0:controls.target.clone(),p1:pos,t1:target,s:performance.now()}}
renderer.domElement.addEventListener("pointerdown",()=>{fly=null;zoomGoal=null;lastInput=performance.now();$('hint').classList.add('gone')});
// Smooth wheel zoom towards the point under the cursor: each wheel event changes the distance by at most ~12 %,
// eased over a few frames; camera and target are scaled about the terrain point under the mouse. Captured on the
// parent so OrbitControls never sees the wheel (pinch-zoom on touch still goes through OrbitControls).
let zoomGoal=null;const zoomAnchor=new THREE.Vector3(),zRay=new THREE.Raycaster(),zNdc=new THREE.Vector2(),zTmp=new THREE.Vector3();
$('scene').addEventListener('wheel',e=>{e.preventDefault();e.stopPropagation();fly=null;lastInput=performance.now();$('hint').classList.add('gone');
 const d=clamp(e.deltaMode===1?e.deltaY*33:e.deltaMode===2?e.deltaY*400:e.deltaY,-100,100),cur=zoomGoal??camera.position.distanceTo(controls.target);
 zoomGoal=clamp(cur*Math.exp(d*.0012),controls.minDistance,controls.maxDistance);
 const r=renderer.domElement.getBoundingClientRect();zNdc.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);zRay.setFromCamera(zNdc,camera);
 const hit=zRay.intersectObject(terrain,false).find(h=>inPoly(h.point.x,h.point.z,IB));zoomAnchor.copy(hit?hit.point:controls.target)},{passive:false,capture:true});
function stepZoom(){if(zoomGoal==null)return;const dist=camera.position.distanceTo(controls.target),next=dist+(zoomGoal-dist)*.18,f=next/dist;
 zTmp.subVectors(camera.position,zoomAnchor).multiplyScalar(f);camera.position.copy(zoomAnchor).add(zTmp);
 zTmp.subVectors(controls.target,zoomAnchor).multiplyScalar(f);controls.target.copy(zoomAnchor).add(zTmp);
 moving=true;if(Math.abs(zoomGoal-next)<.02)zoomGoal=null}
controls.addEventListener('change',()=>{moving=true});
function resize(){renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();pxK.value=2*Math.tan(camera.fov*Math.PI/360)/innerHeight;moving=true}
addEventListener('resize',resize);resize();

// ================= start =================
drawLines();
{const[op,ot]=overviewView();camera.position.copy(op);controls.target.copy(ot)}
renderer.shadowMap.needsUpdate=true;
$('loading').remove();
let lastFrame=0;
renderer.setAnimationLoop(now=>{
 if(fly){let k=clamp((now-fly.s)/1600,0,1);k=k<.5?4*k*k*k:1-Math.pow(-2*k+2,3)/2;camera.position.lerpVectors(fly.p0,fly.p1,k);controls.target.lerpVectors(fly.t0,fly.t1,k);moving=true;if(k>=1)fly=null}
 // slow turntable on the overview once nobody has touched it for a while
 controls.autoRotate=!reduce&&sel<0&&!fly&&!tourT&&now-lastInput>6000;
 stepZoom();controls.update();
 // camera still: only the grass moves, 30 fps is plenty
 if(!moving&&now-lastFrame<32)return;
 moving=false;lastFrame=now;const ts=now/1000;grassU.uTime.value=ts;for(const f of life)f(ts);
 renderer.render(scene,camera);updateLabels()});
})();
