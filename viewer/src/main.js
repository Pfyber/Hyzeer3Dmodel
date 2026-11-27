
import * as THREE from 'three';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {EffectComposer} from 'three/examples/jsm/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/examples/jsm/postprocessing/RenderPass.js';
import {OutputPass} from 'three/examples/jsm/postprocessing/OutputPass.js';
import {ShaderPass} from 'three/examples/jsm/postprocessing/ShaderPass.js';
import {SMAAPass} from 'three/examples/jsm/postprocessing/SMAAPass.js';
import {TAARenderPass} from 'three/examples/jsm/postprocessing/TAARenderPass.js';
import {SSAARenderPass} from 'three/examples/jsm/postprocessing/SSAARenderPass.js';
import {GTAOPass} from 'three/examples/jsm/postprocessing/GTAOPass.js';
import {UnrealBloomPass} from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {RenderPixelatedPass} from 'three/examples/jsm/postprocessing/RenderPixelatedPass.js';
import {FXAAShader} from 'three/examples/jsm/shaders/FXAAShader.js';
import {HueSaturationShader} from 'three/examples/jsm/shaders/HueSaturationShader.js';
import {BrightnessContrastShader} from 'three/examples/jsm/shaders/BrightnessContrastShader.js';
import {HorizontalTiltShiftShader} from 'three/examples/jsm/shaders/HorizontalTiltShiftShader.js';
import {VerticalTiltShiftShader} from 'three/examples/jsm/shaders/VerticalTiltShiftShader.js';
import {VignetteShader} from 'three/examples/jsm/shaders/VignetteShader.js';
import {createGame} from './game.js';
(async()=>{
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let D;
try{D=await (await fetch('data.json')).json()}catch(e){$('loading').textContent='Could not load course data.';throw e}
const [W,H]=D.size,T=D.terrain,C=D.course,TW=(T.w-1)*T.step,TH=(T.h-1)*T.step;
const hasOrtho=!(D.meta&&D.meta.ortho===false);
const IBREAL=(C.ob.find(a=>a.mode==='inbounds')||{}).p||null;
const rnd=i=>{const s=Math.sin(i*91.17+7.3)*43758.5453;return s-Math.floor(s)};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

// ================= settings (defaults, presets, persistence) =================
const DEF={surface:hasOrtho?'photo':'illu',paintK:8,lowPoly:true,facet:3,ex:2,grass:'#93c06c',
 shape:IBREAL?'inbounds':'hull',margin:35,round:2,depth:8,walls:'strata',soil:'#7a5a3c',lip:true,
 plinth:false,plinthColor:'#3a2f27',plinthPad:8,plinthH:3,floor:true,
 trees:true,bushes:true,treeColor:'natural',treeScale:1,
 sunAz:305,sunEl:50,light:1,shadows:true,bg:'#cfe0ea',fog:true,
 lines:true,lineArc:1,throw:'rhbh',zoomSpeed:1,
 // terrain anti-aliasing + quality + effects
 edgeAA:true,maskRes:4,aniso:8,texFilter:'smooth',aa:'msaa4',renderScale:1,shadowRes:'4096',shadowType:'pcfsoft',shadowBlur:3,
 ao:false,aoStrength:.8,aoRadius:4,tilt:0,tiltFocus:.5,vignette:0,saturation:0,contrast:0,bright:0,tone:'none',exposure:1,bloom:0,pixel:1,pixelEdges:true,
 fov:45,ambient:1,bgMode:'solid',bg2:'#8fb3cc',ob:true,labels:true,buildings:true};
const PRESETS={
 'Classic':{},
 'Museum':{surface:hasOrtho?'paint':'illu',walls:'strata',plinth:true,plinthColor:'#3a2f27',plinthPad:10,plinthH:4,bg:'#ece8e1',bg2:'#c9c1b4',bgMode:'radial',fog:false,light:1.1,sunEl:55,depth:10,ao:true,vignette:.8},
 'Miniature':{surface:hasOrtho?'paint':'illu',facet:4,plinth:true,plinthColor:'#f3efe7',plinthPad:6,plinthH:3,walls:'strata',bg:'#f6f1e8',bg2:'#cfc6b6',bgMode:'radial',fog:false,
  fov:22,tilt:4,tiltFocus:.5,ao:true,aoStrength:1,saturation:.18,contrast:.08,vignette:.7,sunEl:42,light:1.1,treeColor:'stylised'},
 'Toy':{surface:'illu',facet:5,depth:14,walls:'solid',soil:'#9a6a40',plinth:true,plinthColor:'#f2ede2',plinthPad:6,plinthH:3,bg:'#bfe3f5',treeColor:'stylised',grass:'#8fd16a',fog:false,light:1.15},
 'Realistic':{surface:hasOrtho?'photo':'illu',lowPoly:false,walls:'rock',soil:'#6b5039',plinth:false,treeColor:'natural',bg:'#b9d3e6',fog:true,depth:6},
 'Autumn evening':{surface:hasOrtho?'paint':'illu',treeColor:'autumn',sunAz:250,sunEl:16,light:.95,bg:'#f0d6b0',walls:'strata',plinth:true,plinthColor:'#4a3426',fog:true},
 'Night':{surface:hasOrtho?'paint':'illu',sunAz:200,sunEl:30,light:.55,bg:'#1c2430',bg2:'#06090d',bgMode:'gradient',fog:false,plinth:true,plinthColor:'#11161d',walls:'rock',bloom:.5,tone:'aces',exposure:1.1,vignette:1}};
const KEY='hyzeer3d:'+C.name;
function loadSettings(){let s={};try{s=JSON.parse(localStorage.getItem(KEY)||'{}')}catch(e){}
 try{if(location.hash.length>1)s=JSON.parse(decodeURIComponent(location.hash.slice(1)))}catch(e){}
 const o={...DEF};for(const k in s)if(k in DEF&&typeof s[k]===typeof DEF[k])o[k]=s[k];
 if(o.shape==='inbounds'&&!IBREAL)o.shape='hull';if(!hasOrtho&&o.surface!=='illu')o.surface='illu';return o}
const S=loadSettings();
function saveSettings(){const diff={};for(const k in DEF)if(S[k]!==DEF[k])diff[k]=S[k];
 try{localStorage.setItem(KEY,JSON.stringify(diff))}catch(e){}
 try{history.replaceState(null,'',Object.keys(diff).length?'#'+encodeURIComponent(JSON.stringify(diff)):location.pathname+location.search)}catch(e){}}

// ================= height =================
function rel(x,z){const gx=clamp(x/T.step,0,T.w-1.001),gz=clamp(z/T.step,0,T.h-1.001);const x0=Math.floor(gx),z0=Math.floor(gz),fx=gx-x0,fz=gz-z0,i=z0*T.w+x0;
 const a=T.cm[i],b=T.cm[i+1],c=T.cm[i+T.w],d=T.cm[i+T.w+1];return((a*(1-fx)+b*fx)*(1-fz)+(c*(1-fx)+d*fx)*fz)/100}
// low-poly terrain: coarse grid (S.facet fine cells per facet), planar triangles split along the a–d diagonal
let LNX,LNZ,LSX,LSZ,lowH;
function relLow(x,z){const gx=clamp(x/LSX,0,LNX-1e-3),gz=clamp(z/LSZ,0,LNZ-1e-3);const x0=Math.floor(gx),z0=Math.floor(gz),fx=gx-x0,fz=gz-z0,i=z0*(LNX+1)+x0;
 const a=lowH[i],b=lowH[i+1],c=lowH[i+LNX+1],d=lowH[i+LNX+2];return fx>=fz?a+(b-a)*fx+(d-b)*fz:a+(c-a)*fz+(d-c)*fx}
const hy=(x,z)=>(S.lowPoly?relLow(x,z):rel(x,z))*S.ex;
const realH=(x,z)=>T.min+rel(x,z);

// ================= course geometry: holes with Bézier flight paths =================
const hole=id=>C.holes[id],tee=id=>C.tees[id],bas=id=>C.baskets[id];
// Hyzeer flight-line points are Bézier control points between tee and basket (1 point = quadratic, 2 = cubic, …)
function bezier(ctrl,t){const p=ctrl.map(q=>[q[0],q[1]]);for(let k=p.length-1;k>0;k--)for(let i=0;i<k;i++){p[i][0]+=(p[i+1][0]-p[i][0])*t;p[i][1]+=(p[i+1][1]-p[i][1])*t}return p[0]}
const holes=C.layout.map((id,i)=>{const h=hole(id),t=tee(h.tee),b=bas(h.basket),ctrl=[t.p,...(C.flight[id]||[]),b.p];
 let L=0;for(let j=1;j<ctrl.length;j++)L+=Math.hypot(ctrl[j][0]-ctrl[j-1][0],ctrl[j][1]-ctrl[j-1][1]);
 const n=Math.max(16,Math.ceil(L/1.5)),path=[];for(let k=0;k<=n;k++)path.push(bezier(ctrl,k/n));
 return{id,n:i+1,par:h.par,m:h.m,t,b,ctrl,path,curved:ctrl.length>2}});
const coursePts=[...Object.values(C.tees).map(o=>o.p),...Object.values(C.baskets).map(o=>o.p),...holes.flatMap(h=>h.path.filter((_,k)=>k%3===0)),...C.mandos.map(m=>m.p)];

// ================= diorama outline =================
const inPoly=(x,z,p)=>{let c=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const[xi,zi]=p[i],[xj,zj]=p[j];if((zi>z)!==(zj>z)&&x<(xj-xi)*(z-zi)/(zj-zi)+xi)c=!c}return c};
const bboxOf=pts=>pts.reduce((b,[x,z])=>({x0:Math.min(b.x0,x),x1:Math.max(b.x1,x),z0:Math.min(b.z0,z),z1:Math.max(b.z1,z)}),{x0:1e9,x1:-1e9,z0:1e9,z1:-1e9});
function hull(pts){pts=pts.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]);const cr=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]),lo=[],up=[];
 for(const p of pts){while(lo.length>1&&cr(lo[lo.length-2],lo[lo.length-1],p)<=0)lo.pop();lo.push(p)}
 for(const p of pts.slice().reverse()){while(up.length>1&&cr(up[up.length-2],up[up.length-1],p)<=0)up.pop();up.push(p)}
 return lo.slice(0,-1).concat(up.slice(0,-1))}
function chaikin(p,n){for(let k=0;k<n;k++){const q=[];for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];q.push([a[0]*.75+b[0]*.25,a[1]*.75+b[1]*.25],[a[0]*.25+b[0]*.75,a[1]*.25+b[1]*.75])}p=q}return p}
function roundRect(x0,z0,x1,z1,r){r=Math.max(.01,Math.min(r,(x1-x0)/2,(z1-z0)/2));const p=[],c=[[x1-r,z1-r,0],[x0+r,z1-r,1],[x0+r,z0+r,2],[x1-r,z0+r,3]];
 for(const[cx,cz,q]of c)for(let s=0;s<=8;s++){const a=(q+s/8)*Math.PI/2;p.push([cx+r*Math.cos(a),cz+r*Math.sin(a)])}return p}
const ellipse=(cx,cz,rx,rz,n=96)=>Array.from({length:n},(_,i)=>{const a=i/n*Math.PI*2;return[cx+rx*Math.cos(a),cz+rz*Math.sin(a)]});
function outlineFor(shape){if(shape==='none')return null;const m=S.margin,bb=bboxOf(coursePts);let p;
 if(shape==='inbounds'&&IBREAL)p=chaikin(IBREAL,S.round);
 else if(shape==='rect')p=roundRect(bb.x0-m,bb.z0-m,bb.x1+m,bb.z1+m,6+S.round*10);
 else if(shape==='oval')p=ellipse((bb.x0+bb.x1)/2,(bb.z0+bb.z1)/2,(bb.x1-bb.x0)/2*1.2+m,(bb.z1-bb.z0)/2*1.2+m);
 else{const cl=[];for(const[x,z]of coursePts)for(let a=0;a<20;a++){const t=a/20*Math.PI*2;cl.push([x+m*Math.cos(t),z+m*Math.sin(t)])}p=chaikin(hull(cl),S.round)}
 return p.map(([x,z])=>[clamp(x,.5,TW-.5),clamp(z,.5,TH-.5)])}
let IB=null,ibBox=null,clip=false;
const inside=(x,z)=>!clip||inPoly(x,z,IB);
// diorama cut mask: S.maskRes px per metre (higher = finer edge); with MSAA + alpha-to-coverage the edge is smoothed
const maskCv=document.createElement('canvas');let MSX=0,maskTex=null;
function sizeMask(){const k=clamp(S.maskRes,1,8),f=Math.min(1,8192/Math.max(TW*k,TH*k));MSX=k*f;
 maskCv.width=Math.round(TW*MSX);maskCv.height=Math.round(TH*MSX);if(maskTex)maskTex.dispose();maskTex=new THREE.CanvasTexture(maskCv);maskTex.anisotropy=4}
sizeMask();
function computeOutline(){IB=outlineFor(S.shape);clip=!!IB;ibBox=IB?bboxOf(IB):null;
 const c2=maskCv.getContext('2d');c2.fillStyle='#000';c2.fillRect(0,0,maskCv.width,maskCv.height);
 if(IB){c2.fillStyle='#fff';c2.beginPath();IB.forEach(([x,z],i)=>i?c2.lineTo(x*MSX,z*MSX):c2.moveTo(x*MSX,z*MSX));c2.closePath();c2.fill()}maskTex.needsUpdate=true}

// ================= renderer + scene =================
const renderer=new THREE.WebGLRenderer({antialias:false,preserveDrawingBuffer:false});
let composer=null,cKey='',P={},lastMove=performance.now();
const pixelRatio=()=>clamp(Math.min(devicePixelRatio,2)*S.renderScale,.5,4);renderer.setPixelRatio(pixelRatio());renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.outputColorSpace=THREE.SRGBColorSpace;$('scene').appendChild(renderer.domElement);
const scene=new THREE.Scene();scene.background=new THREE.Color(S.bg);scene.fog=new THREE.Fog(S.bg,900,2200);
const camera=new THREE.PerspectiveCamera(S.fov,1,1,6000);
const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.maxPolarAngle=Math.PI*0.49;controls.minDistance=8;controls.maxDistance=4000;
const hemi=new THREE.HemisphereLight('#dfeefa','#5c6b45',1.1);scene.add(hemi);
const sun=new THREE.DirectionalLight('#fff3df',2.0);sun.castShadow=true;sun.shadow.mapSize.set(4096,4096);sun.shadow.bias=-0.0006;sun.shadow.normalBias=.4;
scene.add(sun,sun.target);
// backdrop: solid colour, vertical gradient or radial studio light (screen-space canvas texture)
let bgKey='',bgTex=null;
function setBackground(){if(S.bgMode==='solid'){if(bgTex){bgTex.dispose();bgTex=null;bgKey=''}if(!scene.background||!scene.background.isColor)scene.background=new THREE.Color();scene.background.set(S.bg);return}
 const key=S.bgMode+S.bg+S.bg2;if(key===bgKey)return;bgKey=key;const cv=document.createElement('canvas');cv.width=cv.height=512;const c2=cv.getContext('2d');
 const g=S.bgMode==='radial'?c2.createRadialGradient(256,230,20,256,256,380):c2.createLinearGradient(0,0,0,512);g.addColorStop(0,S.bg);g.addColorStop(1,S.bg2);c2.fillStyle=g;c2.fillRect(0,0,512,512);
 if(bgTex)bgTex.dispose();bgTex=new THREE.CanvasTexture(cv);bgTex.colorSpace=THREE.SRGBColorSpace;scene.background=bgTex}
function updateScene(){const bb=ibBox||{x0:0,x1:TW,z0:0,z1:TH},cx=(bb.x0+bb.x1)/2,cz=(bb.z0+bb.z1)/2,rad=Math.hypot(bb.x1-bb.x0,bb.z1-bb.z0)/2+30;
 const az=S.sunAz*Math.PI/180,el=S.sunEl*Math.PI/180,R=rad+400,cy=(T.cm.reduce((a,b)=>a+b,0)/T.cm.length/100)*S.ex;
 sun.position.set(cx+Math.sin(az)*Math.cos(el)*R,cy+Math.sin(el)*R,cz-Math.cos(az)*Math.cos(el)*R);sun.target.position.set(cx,cy,cz);sun.target.updateMatrixWorld();
 Object.assign(sun.shadow.camera,{left:-rad,right:rad,top:rad,bottom:-rad,near:1,far:R+rad*2+600});sun.shadow.camera.updateProjectionMatrix();
 // warm, lower light near the horizon
 const warm=clamp((25-S.sunEl)/20,0,1);sun.color.set('#fff3df').lerp(new THREE.Color('#ffb36b'),warm);
 sun.intensity=2.0*S.light;hemi.intensity=1.1*S.light*S.ambient*(1-warm*.25);sun.castShadow=S.shadows;
 setBackground();scene.fog.color.set(S.bg);scene.fog.near=S.fog?rad*2.5:1e5;scene.fog.far=S.fog?rad*7:2e5}

// ================= terrain =================
const tg=new THREE.PlaneGeometry(TW,TH,T.w-1,T.h-1);tg.rotateX(-Math.PI/2);tg.translate(TW/2,0,TH/2);
const tpos=tg.attributes.position;
const doneLoading=()=>{const l=$('loading');if(l)l.remove()};
const wantSurface=S.surface;
const ortho=hasOrtho?new THREE.TextureLoader().load('ortho.jpg',()=>{doneLoading();if(wantSurface==='paint'&&S.surface!=='paint'){S.surface='paint';setSurface();syncUI()}},undefined,()=>{doneLoading();S.surface='illu';setSurface();syncUI()}):new THREE.Texture();
if(!hasOrtho)setTimeout(doneLoading,0);ortho.colorSpace=THREE.SRGBColorSpace;ortho.anisotropy=8;
const photoMat=new THREE.MeshLambertMaterial({map:ortho});
const illuMat=new THREE.MeshLambertMaterial({vertexColors:true});
let paintMat=null;
const terrain=new THREE.Mesh(tg,photoMat);terrain.receiveShadow=true;scene.add(terrain);
let lg=null;
const TRI=[[[0,0],[1,1],[1,0]],[[0,0],[0,1],[1,1]]];
function buildLow(){const k=S.facet;LNX=Math.max(1,Math.round((T.w-1)/k));LNZ=Math.max(1,Math.round((T.h-1)/k));LSX=TW/LNX;LSZ=TH/LNZ;
 lowH=new Float32Array((LNX+1)*(LNZ+1));for(let iz=0;iz<=LNZ;iz++)for(let ix=0;ix<=LNX;ix++)lowH[iz*(LNX+1)+ix]=rel(ix*LSX,iz*LSZ);
 const old=lg,nt=LNX*LNZ*2;lg=new THREE.BufferGeometry();lg.setAttribute('position',new THREE.BufferAttribute(new Float32Array(nt*9),3));
 const uv=new Float32Array(nt*6);let o=0;for(let iz=0;iz<LNZ;iz++)for(let ix=0;ix<LNX;ix++)for(const tri of TRI)for(const[dx,dz]of tri){uv[o++]=(ix+dx)*LSX/TW;uv[o++]=1-(iz+dz)*LSZ/TH}
 lg.setAttribute('uv',new THREE.BufferAttribute(uv,2));lg.setAttribute('color',new THREE.BufferAttribute(new Float32Array(nt*9),3));
 if(old){if(terrain.geometry===old)terrain.geometry=lg;old.dispose()}}
function updateLow(){const p=lg.attributes.position.array;let o=0;
 for(let iz=0;iz<LNZ;iz++)for(let ix=0;ix<LNX;ix++)for(const tri of TRI)for(const[dx,dz]of tri){p[o++]=(ix+dx)*LSX;p[o++]=lowH[(iz+dz)*(LNX+1)+ix+dx]*S.ex;p[o++]=(iz+dz)*LSZ}
 lg.attributes.position.needsUpdate=true;lg.computeVertexNormals();lg.computeBoundingSphere()}
// Illustrated colours: grass with jitter, sand in the lowest spots, rock on steep slopes
function colourTerrain(){const g1=new THREE.Color(S.grass),g2=g1.clone().offsetHSL(.01,-.05,-.07),sand=new THREE.Color('#cdbb8a'),rock=new THREE.Color('#a8a397'),c=new THREE.Color();
 const tint=(k,mh,ny)=>{c.copy(g1).lerp(g2,k*.7);if(mh<1.6)c.lerp(sand,.6);return c.lerp(rock,THREE.MathUtils.smoothstep(1-ny,.2,.45))};
 {const col=tg.getAttribute('color')?.array||new Float32Array(tpos.count*3);
  for(let i=0;i<tpos.count;i++){const x=i%T.w,z=Math.floor(i/T.w),h=T.cm[i]/100,
    hx=(T.cm[z*T.w+Math.min(x+1,T.w-1)]-T.cm[z*T.w+Math.max(x-1,0)])/100/(2*T.step),hz=(T.cm[Math.min(z+1,T.h-1)*T.w+x]-T.cm[Math.max(z-1,0)*T.w+x])/100/(2*T.step);
   tint(Math.abs((Math.sin(i*12.9898)*43758.5453)%1),h,1/Math.hypot(hx,hz,1)).toArray(col,i*3)}
  tg.setAttribute('color',new THREE.BufferAttribute(col,3))}
 const col=lg.attributes.color.array,A=new THREE.Vector3(),B=new THREE.Vector3(),N=new THREE.Vector3();let o=0,f=0;
 for(let iz=0;iz<LNZ;iz++)for(let ix=0;ix<LNX;ix++)for(const tri of TRI){const P=tri.map(([dx,dz])=>[(ix+dx)*LSX,lowH[(iz+dz)*(LNX+1)+ix+dx],(iz+dz)*LSZ]);
  A.set(P[1][0]-P[0][0],P[1][1]-P[0][1],P[1][2]-P[0][2]);B.set(P[2][0]-P[0][0],P[2][1]-P[0][1],P[2][2]-P[0][2]);N.crossVectors(A,B).normalize();
  tint(Math.abs((Math.sin(f++*12.9898)*43758.5453)%1),(P[0][1]+P[1][1]+P[2][1])/3,Math.abs(N.y));for(let v=0;v<3;v++){col[o++]=c.r;col[o++]=c.g;col[o++]=c.b}}
 lg.attributes.color.needsUpdate=true}
// "Painted": the aerial photo softened and reduced to S.paintK flat colours (k-means + 3×3 majority filter)
function buildPaint(K){const img=ortho.image;if(!img||!img.width)return null;
 const w=img.width,h=img.height,cv=document.createElement('canvas');cv.width=w;cv.height=h;const c2=cv.getContext('2d',{willReadFrequently:true});
 c2.filter=`blur(${Math.max(1,Math.round(w/1200))}px)`;c2.drawImage(img,0,0);c2.filter='none';
 const id=c2.getImageData(0,0,w,h),d=id.data,n=w*h;
 const SM=Math.min(n,30000),sm=new Float32Array(SM*3);for(let i=0;i<SM;i++){const j=Math.floor(i*n/SM)*4;sm[i*3]=d[j];sm[i*3+1]=d[j+1];sm[i*3+2]=d[j+2]}
 const cen=new Float32Array(K*3),dd=new Float32Array(SM).fill(1e12);
 const near=(r,g,b)=>{let bk=0,bd=1e12;for(let k=0;k<K;k++){const x=r-cen[k*3],y=g-cen[k*3+1],z=b-cen[k*3+2],q=x*x+y*y+z*z;if(q<bd){bd=q;bk=k}}return bk};
 let last=Math.floor(SM/2);for(let k=0;k<K;k++){cen.set(sm.subarray(last*3,last*3+3),k*3);let bi=0,bv=-1;
  for(let i=0;i<SM;i++){const x=sm[i*3]-cen[k*3],y=sm[i*3+1]-cen[k*3+1],z=sm[i*3+2]-cen[k*3+2],q=x*x+y*y+z*z;if(q<dd[i])dd[i]=q;if(dd[i]>bv){bv=dd[i];bi=i}}last=bi}
 for(let it=0;it<12;it++){const acc=new Float64Array(K*4);for(let i=0;i<SM;i++){const k=near(sm[i*3],sm[i*3+1],sm[i*3+2]);acc[k*4]+=sm[i*3];acc[k*4+1]+=sm[i*3+1];acc[k*4+2]+=sm[i*3+2];acc[k*4+3]++}
  for(let k=0;k<K;k++)if(acc[k*4+3])for(let j=0;j<3;j++)cen[k*3+j]=acc[k*4+j]/acc[k*4+3]}
 const lab=new Uint8Array(n);for(let i=0;i<n;i++)lab[i]=near(d[i*4],d[i*4+1],d[i*4+2]);
 const out=new Uint8Array(n),cnt=new Uint8Array(K);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;if(x===0||y===0||x===w-1||y===h-1){out[i]=lab[i];continue}cnt.fill(0);let bk=lab[i],bc=0;
  for(let oy=-w;oy<=w;oy+=w)for(let ox=-1;ox<=1;ox++){const k=lab[i+oy+ox];if(++cnt[k]>bc){bc=cnt[k];bk=k}}out[i]=cnt[lab[i]]===bc?lab[i]:bk}
 const pal=[],col=new THREE.Color();for(let k=0;k<K;k++){col.setRGB(cen[k*3]/255,cen[k*3+1]/255,cen[k*3+2]/255);const hsl=col.getHSL({});if(hsl.l>.3)col.offsetHSL(0,.08,.02);else col.setHSL(hsl.h,hsl.s*.6,hsl.l);pal.push(Math.round(col.r*255),Math.round(col.g*255),Math.round(col.b*255))}
 for(let i=0;i<n;i++){const k=out[i]*3;d[i*4]=pal[k];d[i*4+1]=pal[k+1];d[i*4+2]=pal[k+2];d[i*4+3]=255}
 c2.putImageData(id,0,0);const tex=new THREE.CanvasTexture(cv);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=8;
 return new THREE.MeshLambertMaterial({map:tex})}
function setSurface(){if(S.surface==='paint'&&!paintMat)paintMat=buildPaint(S.paintK);if(S.surface==='paint'&&!paintMat)S.surface=hasOrtho?'photo':'illu';
 terrain.material=S.surface==='photo'?photoMat:S.surface==='paint'?paintMat:illuMat;applyClip()}
function applyClip(){for(const m of[photoMat,illuMat,paintMat]){if(!m)continue;m.alphaMap=clip?maskTex:null;m.alphaTest=clip?.5:0;m.side=clip?THREE.DoubleSide:THREE.FrontSide;m.flatShading=S.lowPoly;m.alphaToCoverage=clip&&S.edgeAA;m.needsUpdate=true}}

// ================= water + bridge + buildings =================
const shapeOf=p=>new THREE.Shape(p.map(([x,z])=>new THREE.Vector2(x,-z)));
const waterMat=new THREE.MeshLambertMaterial({color:'#4f8fb8',transparent:true,opacity:.88});
const waters=D.water.map(p=>{const g=new THREE.ShapeGeometry(shapeOf(p));g.rotateX(-Math.PI/2);const m=new THREE.Mesh(g,waterMat);m.receiveShadow=true;scene.add(m);return m});
const bridges=D.bridges.map(b=>{const g=new THREE.ExtrudeGeometry(shapeOf(b.p),{depth:1.4,bevelEnabled:false});g.rotateX(-Math.PI/2);
 const m=new THREE.Mesh(g,[new THREE.MeshLambertMaterial({color:'#8d8c87'}),new THREE.MeshLambertMaterial({color:'#6f6e69'})]);m.castShadow=m.receiveShadow=true;m.userData=b;scene.add(m);return m});
const roofM=new THREE.MeshLambertMaterial({color:'#b5523b'}),wallM=new THREE.MeshLambertMaterial({color:'#e9e3d6'});
const bldGroup=new THREE.Group();scene.add(bldGroup);
const blds=D.buildings.map(b=>{const g=new THREE.ExtrudeGeometry(shapeOf(b.p),{depth:b.h,bevelEnabled:false});g.rotateX(-Math.PI/2);
 const m=new THREE.Mesh(g,[roofM,wallM]);m.castShadow=m.receiveShadow=true;m.userData=b;bldGroup.add(m);return m});

// ================= trees: low-poly species models, instanced =================
// data: [x, z, h, crown_r, kind?, colour?]  kind 1 = conifer, 0 = broadleaf (older files: guessed from slenderness)
const ni=g=>g.index?g.toNonIndexed():g;
function norm(g){g=ni(g);g.computeBoundingBox();const b=g.boundingBox,s=new THREE.Vector3();b.getSize(s);
 g.translate(-(b.min.x+b.max.x)/2,-b.min.y,-(b.min.z+b.max.z)/2);const k=2/Math.max(s.x,s.z);g.scale(k,1/s.y,k);g.computeVertexNormals();return g}
const merge=gs=>mergeGeometries(gs.map(g=>{g=ni(g);g.deleteAttribute('uv');return g}));
const tiers=(n,r0,r1,h,seg)=>merge(Array.from({length:n},(_,i)=>{const t=i/(n-1),c=new THREE.ConeGeometry(r0+(r1-r0)*t,h,seg);c.rotateY(i*.7);c.translate(0,h/2+i*(1-h)/(n-1),0);return c}));
const blob=(r,d,x,y,z)=>{const g=new THREE.IcosahedronGeometry(r,d);g.translate(x,y,z);return g};
const MODELS=[
 {kind:1,g:norm(tiers(4,1,.32,.42,7))},                                   // spruce
 {kind:1,g:norm(tiers(3,.95,.4,.55,6))},                                  // fir
 {kind:1,g:norm(merge([new THREE.ConeGeometry(.75,1,8).translate(0,.5,0),new THREE.ConeGeometry(.42,.35,8).translate(0,.92,0)]))}, // larch / pine
 {kind:0,g:norm(new THREE.IcosahedronGeometry(1,1))},                      // round
 {kind:0,g:norm(merge([blob(.75,0,0,0,0),blob(.6,0,.5,.35,.2),blob(.6,0,-.45,.3,-.25),blob(.55,0,.05,.7,0)]))}, // lumpy beech
 {kind:0,g:norm(new THREE.DodecahedronGeometry(1,0))}];                   // oval
const treeGroup=new THREE.Group(),bushGroup=new THREE.Group();scene.add(treeGroup,bushGroup);
const trees=D.trees.map(([x,z,h,r,kind,col],i)=>{const k=kind===0||kind===1?kind:(r/h<.25?1:0);const opts=MODELS.map((m,j)=>m.kind===k?j:-1).filter(j=>j>=0);
 return{x,z,h,r,kind:k,col:col==null?-1:col,model:opts[Math.floor(rnd(i*3+1)*opts.length)],i}});
const byModel=MODELS.map((_,j)=>trees.filter(t=>t.model===j));byModel.forEach(l=>l.forEach((t,s)=>t.slot=s));
const leafMats=MODELS.map(()=>new THREE.MeshLambertMaterial({flatShading:true}));
const crowns=MODELS.map((m,j)=>{const im=new THREE.InstancedMesh(m.g,leafMats[j],Math.max(1,byModel[j].length));im.count=byModel[j].length;im.castShadow=im.receiveShadow=true;treeGroup.add(im);return im});
const trunkG=new THREE.CylinderGeometry(.6,1,1,6);trunkG.translate(0,.5,0);
const trunks=new THREE.InstancedMesh(trunkG,new THREE.MeshLambertMaterial({color:'#5b4331',flatShading:true}),Math.max(1,trees.length));trunks.count=trees.length;trunks.castShadow=true;treeGroup.add(trunks);
const bushData=D.bushes.map(([x,z,h,col],i)=>({x,z,h,col:col==null?-1:col,i}));
const bushModels=[norm(new THREE.IcosahedronGeometry(1,0)),norm(new THREE.DodecahedronGeometry(1,0))];
const bushIM=bushModels.map((g,j)=>{const list=bushData.filter(b=>Math.floor(rnd(b.i+50)*2)===j),im=new THREE.InstancedMesh(g,new THREE.MeshLambertMaterial({flatShading:true}),Math.max(1,list.length));im.count=list.length;im.userData.list=list;im.castShadow=im.receiveShadow=true;bushGroup.add(im);return im});
const lumOf=c=>c<0?-1:(((c>>16)&255)*.3+((c>>8)&255)*.59+(c&255)*.11);
const medLum=(()=>{const l=trees.map(t=>lumOf(t.col)).filter(v=>v>=0).sort((a,b)=>a-b);return l.length?l[l.length>>1]:-1})();
const PAL={natural:{c:['#2d5531','#345e37','#2a4f30','#3b6a3c'],b:['#4f8a3a','#5f9a45','#6aa24c','#4a7f38','#7aab50']},
 stylised:{c:['#2f7d55','#3a8f5f','#2a6e4c'],b:['#7cc254','#93cf5c','#68b24a','#a5d867']},
 autumn:{c:['#2d5531','#345e37','#3b6a3c'],b:['#d9822b','#e0a030','#c4512b','#e8c14a','#a8742c','#7f9a3a']}};
function treeColour(t,c,salt){const pal=PAL[S.treeColor]||PAL.natural,list=t.kind?pal.c:pal.b;
 if(S.treeColor==='photo'&&t.col>=0){c.setHex(t.col);return c.offsetHSL(0,.12,.04)}
 c.set(list[Math.floor(rnd(t.i*7+salt)*list.length)]);
 // brightness variation measured from the aerial photo, otherwise random
 const dl=medLum>=0&&t.col>=0?clamp((lumOf(t.col)-medLum)/255*.5,-.07,.07):(rnd(t.i+3)-.5)*.06;return c.offsetHSL(0,0,dl)}
function colourTrees(){const c=new THREE.Color();
 byModel.forEach((list,j)=>{list.forEach((t,s)=>crowns[j].setColorAt(s,treeColour(t,c,0)));if(crowns[j].instanceColor)crowns[j].instanceColor.needsUpdate=true});
 for(const im of bushIM){im.userData.list.forEach((b,s)=>im.setColorAt(s,treeColour({kind:rnd(b.i+9)<.35?1:0,i:b.i+10000,col:b.col},c,5).offsetHSL(0,0,.03)));if(im.instanceColor)im.instanceColor.needsUpdate=true}}
function placeTrees(){const m=new THREE.Matrix4(),q=new THREE.Quaternion(),s=new THREE.Vector3(),p=new THREE.Vector3(),e=new THREE.Euler(),zero=new THREE.Matrix4().makeScale(0,0,0),k=S.treeScale;
 trees.forEach((t,ti)=>{const slot=t.slot;if(!inside(t.x,t.z)){t.on=false;crowns[t.model].setMatrixAt(slot,zero);trunks.setMatrixAt(ti,zero);return}
  const g=hy(t.x,t.z),h=t.h*k*(.92+rnd(t.i+11)*.16),base=h*(t.kind?.08+rnd(t.i)*.1:.25+rnd(t.i)*.12),ch=h-base,rw=(t.kind?Math.min(t.r,.17*t.h+1):t.r)*k;
  e.set((rnd(t.i+21)-.5)*.08,rnd(t.i)*6.28,(rnd(t.i+22)-.5)*.08);q.setFromEuler(e);p.set(t.x,g+base,t.z);s.set(rw,ch,rw*(.85+rnd(t.i+9)*.3));m.compose(p,q,s);crowns[t.model].setMatrixAt(slot,m);
  const tr=(.12+.012*t.h)*k;t.on=true;t.cb=base;t.ct=h;t.cr=rw;t.tr=tr*.85;  // collider for play mode (metres above ground)
  p.set(t.x,g-.2,t.z);s.set(tr,base+ch*.3+.2,tr);m.compose(p,q.identity(),s);trunks.setMatrixAt(ti,m)});
 for(const im of bushIM)im.userData.list.forEach((b,s2)=>{if(!inside(b.x,b.z)){im.setMatrixAt(s2,zero);return}const r=(1.1+rnd(b.i)*.8)*k,hh=Math.max(.7,b.h)*k;
  p.set(b.x,hy(b.x,b.z)-.1,b.z);s.set(r,hh,r*(.8+rnd(b.i+4)*.4));q.setFromEuler(e.set(0,rnd(b.i)*6,0));m.compose(p,q,s);im.setMatrixAt(s2,m)});
 for(const im of[...crowns,trunks,...bushIM]){im.instanceMatrix.needsUpdate=true;im.computeBoundingSphere()}}

// ================= course objects =================
const course=new THREE.Group();scene.add(course);
const concrete=new THREE.MeshLambertMaterial({color:'#d7d2c6'}),metal=new THREE.MeshLambertMaterial({color:'#8c8d8a'}),yellow=new THREE.MeshLambertMaterial({color:'#f2c230'});
const chainM=new THREE.MeshLambertMaterial({color:'#b9bab5',transparent:true,opacity:.6,side:THREE.DoubleSide});
function basketMesh(){const g=new THREE.Group();
 const pole=new THREE.Mesh(new THREE.CylinderGeometry(.03,.03,1.4,8),metal);pole.position.y=.7;
 const tray=new THREE.Mesh(new THREE.CylinderGeometry(.33,.28,.2,16,1,true),metal);tray.position.y=.6;
 const bottom=new THREE.Mesh(new THREE.CircleGeometry(.28,16),metal);bottom.rotation.x=-Math.PI/2;bottom.position.y=.5;
 const chains=new THREE.Mesh(new THREE.CylinderGeometry(.26,.12,.55,16,1,true),chainM);chains.position.y=1.0;
 const band=new THREE.Mesh(new THREE.CylinderGeometry(.31,.31,.1,16,1,true),yellow);band.position.y=1.32;
 const beacon=new THREE.Mesh(new THREE.CylinderGeometry(.5,.5,.05,20),yellow);beacon.position.y=.03;
 g.add(pole,tray,bottom,chains,band,beacon);g.traverse(o=>{if(o.isMesh)o.castShadow=true});return g}
const teeMeshes=new Map(),basMeshes=new Map();
for(const [id] of Object.entries(C.tees)){const m=new THREE.Mesh(new THREE.BoxGeometry(1.6,.18,3.6),concrete);m.castShadow=m.receiveShadow=true;course.add(m);teeMeshes.set(id,m)}
for(const [id] of Object.entries(C.baskets)){const m=basketMesh();course.add(m);basMeshes.set(id,m)}
const mandoMeshes=C.mandos.map(md=>{const g=new THREE.Group();const post=new THREE.Mesh(new THREE.CylinderGeometry(.05,.05,1.6,8),new THREE.MeshLambertMaterial({color:'#eee'}));post.position.y=.8;
 const sign=new THREE.Mesh(new THREE.CylinderGeometry(.3,.3,.04,20),new THREE.MeshLambertMaterial({color:'#d63b3b'}));sign.rotation.x=Math.PI/2;sign.position.y=1.6;g.add(post,sign);g.traverse(o=>{if(o.isMesh)o.castShadow=true});course.add(g);
 let dz=null;if(md.dz){dz=new THREE.Mesh(new THREE.RingGeometry(1.2,1.5,28),new THREE.MeshBasicMaterial({color:'#2f6fbf',side:THREE.DoubleSide}));dz.rotation.x=-Math.PI/2;course.add(dz)}
 return{g,dz,md}});
const lineGroup=new THREE.Group(),obGroup=new THREE.Group();scene.add(lineGroup,obGroup);
const lineMat=new THREE.MeshBasicMaterial({color:'#ffffff',transparent:true,opacity:.8}),lineSel=new THREE.MeshBasicMaterial({color:'#f2c230'});
const clearGroup=(g,mats)=>{for(const o of[...g.children]){g.remove(o);o.traverse(c=>{if(c.geometry)c.geometry.dispose();if(mats&&c.material)c.material.dispose()})}};
// Disc flight: ground track = Hyzeer Bézier path, or for plain holes a turn-then-fade bow (backhand RH fades left).
// Height is independent of the terrain: release ~1.3 m above the tee, fast climb, apex at ~40 %, glide into the
// chains; if it would clip a hill the whole arc is lifted smoothly (never follows the ground bumps).
function flightTrack(h){const P=h.path,n=P.length-1;if(h.curved||S.throw==='straight')return P;
 const a=h.t.p,b=h.b.p,dx=b[0]-a[0],dz=b[1]-a[1],L=Math.hypot(dx,dz)||1,rx=-dz/L,rz=dx/L,A=Math.min(9,L*.07)*(S.throw==='rhbh'?1:-1);
 return P.map(([x,z],k)=>{const t=k/n,f=A*6.75*t*t*(1-t);return[x+rx*f,z+rz*f]})}
function curveFor(h){const P=flightTrack(h),n=P.length-1,a=h.t.p,b=h.b.p,L=Math.hypot(b[0]-a[0],b[1]-a[1]);
 const yT=hy(a[0],a[1])+1.3,yB=hy(b[0],b[1])+1.1,apex=clamp(L*.07,1.5,14)*S.lineArc,shape=t=>Math.sin(Math.PI*Math.pow(t,.8));
 let ys=P.map((_,k)=>{const t=k/n;return yT+(yB-yT)*t+apex*shape(t)}),need=0;
 P.forEach(([x,z],k)=>{const s=Math.sin(Math.PI*k/n);if(s>.08)need=Math.max(need,(hy(x,z)+.8-ys[k])/s)});
 if(need>0)ys=ys.map((y,k)=>y+need*Math.sin(Math.PI*k/n));
 return{air:new THREE.CatmullRomCurve3(P.map(([x,z],k)=>new THREE.Vector3(x,ys[k],z))),ground:new THREE.CatmullRomCurve3(P.map(([x,z])=>new THREE.Vector3(x,hy(x,z)+.12,z))),n:P.length}}
const shadowLineMat=new THREE.MeshBasicMaterial({color:'#000',transparent:true,opacity:.28,depthWrite:false});
let sel=-1,GAME=null;
function placeCourse(){
 for(const [id,t] of Object.entries(C.tees)){const m=teeMeshes.get(id),h=holes.find(o=>o.t===t),to=h?h.ctrl[1]:[t.p[0],t.p[1]-1];m.position.set(t.p[0],hy(t.p[0],t.p[1])+.09,t.p[1]);m.rotation.y=Math.atan2(to[0]-t.p[0],to[1]-t.p[1]);m.visible=inside(t.p[0],t.p[1])||!clip}
 for(const [id,b] of Object.entries(C.baskets))basMeshes.get(id).position.set(b.p[0],hy(b.p[0],b.p[1]),b.p[1]);
 for(const {g,dz,md} of mandoMeshes){g.position.set(md.p[0],hy(md.p[0],md.p[1]),md.p[1]);g.rotation.y=-md.bearing*Math.PI/180;if(dz)dz.position.set(md.dz[0],hy(md.dz[0],md.dz[1])+.08,md.dz[1])}
 clearGroup(lineGroup);holes.forEach((h,i)=>{const c=curveFor(h),seg=Math.max(32,c.n*2);
  const mesh=new THREE.Mesh(new THREE.TubeGeometry(c.air,seg,i===sel?.2:.11,8),i===sel?lineSel:lineMat);mesh.userData.i=i;lineGroup.add(mesh);
  if(i===sel)lineGroup.add(new THREE.Mesh(new THREE.TubeGeometry(c.ground,seg,.09,5),shadowLineMat))});
 clearGroup(obGroup,true);for(const a of C.ob){if(a.mode!=='inbounds'&&a.mode!=='ob')continue;const p=[...a.p,a.p[0]],v=[],idx=[];let k=0;
  for(let i=0;i<p.length-1;i++){const n=Math.max(1,Math.ceil(Math.hypot(p[i+1][0]-p[i][0],p[i+1][1]-p[i][1])/2));for(let s=0;s<=n;s++){const t=s/n,x=p[i][0]+(p[i+1][0]-p[i][0])*t,z=p[i][1]+(p[i+1][1]-p[i][1])*t,y=hy(x,z);v.push(x,y,z,x,y+.9,z);if(s>0){idx.push(k-2,k,k-1,k-1,k,k+1)}k+=2}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.setIndex(idx);
  obGroup.add(new THREE.Mesh(g,new THREE.MeshBasicMaterial({color:'#e23b3b',transparent:true,opacity:.42,side:THREE.DoubleSide,depthWrite:false})))}}

// ================= diorama: walls, base, plinth, floor shadow =================
const dio=new THREE.Group();scene.add(dio);
function strataTex(style,soil){const N=7,cv=document.createElement('canvas');cv.width=4;cv.height=N*8;const c2=cv.getContext('2d'),c=new THREE.Color();
 const base=style==='rock'?new THREE.Color('#8f8a82'):new THREE.Color(soil),offs=[0,-.07,.05,-.12,.02,-.05,-.1],hues=[0,.01,-.01,.015,0,-.015,.01];
 for(let i=0;i<N;i++){c.copy(base).offsetHSL(hues[i],style==='rock'?-.02:0,offs[i]);c2.fillStyle='#'+c.getHexString();c2.fillRect(0,i*8,4,8);c2.fillStyle='rgba(0,0,0,.12)';c2.fillRect(0,i*8+7,4,1)}
 const t=new THREE.CanvasTexture(cv);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.NearestFilter;return t}
const blobTex=(()=>{const cv=document.createElement('canvas');cv.width=cv.height=128;const c2=cv.getContext('2d'),g=c2.createRadialGradient(64,64,10,64,64,64);g.addColorStop(0,'rgba(0,0,0,.45)');g.addColorStop(.6,'rgba(0,0,0,.18)');g.addColorStop(1,'rgba(0,0,0,0)');c2.fillStyle=g;c2.fillRect(0,0,128,128);return new THREE.CanvasTexture(cv)})();
function densify(p,step){const out=[];for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length],n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/step));for(let s=0;s<n;s++)out.push([a[0]+(b[0]-a[0])*s/n,a[1]+(b[1]-a[1])*s/n])}out.push(out[0]);return out}
// vertical wall strip between two height functions; uv.v = world y so strata stay horizontal
function strip(pts,topF,botF,mat,cTop,cBot){const v=[],uv=[],col=[],idx=[];let k=0,u=0;
 pts.forEach(([x,z],i)=>{if(i)u+=Math.hypot(x-pts[i-1][0],z-pts[i-1][1]);const yt=topF(x,z),yb=Math.min(yt-.01,botF(x,z));v.push(x,yt,z,x,yb,z);uv.push(u/6,yt,u/6,yb);if(cTop)col.push(cTop.r,cTop.g,cTop.b,cBot.r,cBot.g,cBot.b);if(i)idx.push(k-2,k,k-1,k-1,k,k+1);k+=2});
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));if(cTop)g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.setIndex(idx);g.computeVertexNormals();
 const m=new THREE.Mesh(g,mat);m.castShadow=true;m.receiveShadow=true;return m}
const extrude=(p,depth,bevel)=>{const g=new THREE.ExtrudeGeometry(shapeOf(p),{depth,bevelEnabled:bevel>0,bevelThickness:bevel,bevelSize:bevel,bevelSegments:2,curveSegments:24});g.rotateX(-Math.PI/2);return g};
let dioBase=0;
function buildDiorama(){clearGroup(dio);for(const o of dio.userData.mats||[]){o.map&&o.map.dispose();o.dispose()}dio.userData.mats=[];if(!IB)return;
 const mats=dio.userData.mats,bb=ibBox;let minIn=1e9;
 for(let x=bb.x0;x<=bb.x1;x+=3)for(let z=bb.z0;z<=bb.z1;z+=3)if(inPoly(x,z,IB))minIn=Math.min(minIn,hy(x,z));for(const[x,z]of IB)minIn=Math.min(minIn,hy(x,z));
 const base=minIn-S.depth;dioBase=base;const pts=densify(IB,1),soil=new THREE.Color(S.soil);
 const lipT=S.lip?.45:0,soilT=Math.min(1.4,S.depth*.3),top=(x,z)=>hy(x,z)+.03;
 if(S.lip){const gr=new THREE.Color(S.grass).offsetHSL(0,-.05,-.1),mat=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});mats.push(mat);
  dio.add(strip(pts,top,(x,z)=>Math.max(base+.02,top(x,z)-lipT),mat,gr,gr.clone().offsetHSL(0,0,-.04)))}
 const ts=soil.clone().offsetHSL(0,.03,.06),tm=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});mats.push(tm);
 dio.add(strip(pts,(x,z)=>top(x,z)-lipT,(x,z)=>Math.max(base+.01,top(x,z)-lipT-soilT),tm,ts,ts.clone().offsetHSL(0,0,-.04)));
 const bodyTop=(x,z)=>Math.max(base+.005,top(x,z)-lipT-soilT);
 if(S.walls==='solid'){const bm=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});mats.push(bm);dio.add(strip(pts,bodyTop,()=>base,bm,soil,soil.clone().multiplyScalar(.55)))}
 else{const tex=strataTex(S.walls,S.soil),band=2.4,N=7;tex.repeat.set(1,1/(band*N));tex.offset.set(0,-base/(band*N));const bm=new THREE.MeshLambertMaterial({map:tex,side:THREE.DoubleSide});mats.push(bm);dio.add(strip(pts,bodyTop,()=>base,bm))}
 const capM=new THREE.MeshLambertMaterial({color:soil.clone().multiplyScalar(.45),side:THREE.DoubleSide});mats.push(capM);
 const capG=new THREE.ShapeGeometry(shapeOf(IB));capG.rotateX(-Math.PI/2);const cap=new THREE.Mesh(capG,capM);cap.position.y=base;dio.add(cap);
 let bottom=base;
 // plinth: the outline grown by the border, as a rounded convex board (rect/oval keep their own shape)
 let pb=bb;
 if(S.plinth){const pad=Math.max(.5,S.plinthPad),po=S.shape==='oval'?ellipse((bb.x0+bb.x1)/2,(bb.z0+bb.z1)/2,(bb.x1-bb.x0)/2+pad,(bb.z1-bb.z0)/2+pad):S.shape==='rect'?roundRect(bb.x0-pad,bb.z0-pad,bb.x1+pad,bb.z1+pad,6+S.round*10+pad):
   hull(IB.flatMap(([x,z])=>Array.from({length:16},(_,a)=>[x+pad*Math.cos(a/16*Math.PI*2),z+pad*Math.sin(a/16*Math.PI*2)])));pb=bboxOf(po);
  const pm=new THREE.MeshLambertMaterial({color:S.plinthColor});mats.push(pm);const bev=Math.min(.6,S.plinthH*.2),pl=new THREE.Mesh(extrude(po,S.plinthH,bev),pm);pl.position.y=base-S.plinthH-bev;pl.castShadow=pl.receiveShadow=true;dio.add(pl);bottom=base-S.plinthH-bev*2}
 if(S.floor){const w=pb.x1-pb.x0,d=pb.z1-pb.z0,fm=new THREE.MeshBasicMaterial({map:blobTex,transparent:true,depthWrite:false,opacity:clamp(.5+(S.light-1)*.3,.2,.8)});mats.push(fm);
  const sh=new THREE.Mesh(new THREE.PlaneGeometry(w*1.35,d*1.35),fm);sh.rotation.x=-Math.PI/2;const az=S.sunAz*Math.PI/180,off=8/Math.tan(Math.max(.2,S.sunEl*Math.PI/180));
  sh.position.set((pb.x0+pb.x1)/2-Math.sin(az)*off,bottom-.6,(pb.z0+pb.z1)/2+Math.cos(az)*off);dio.add(sh)}}

function placeStatic(){for(let i=0;i<tpos.count;i++)tpos.setY(i,T.cm[i]/100*S.ex);tpos.needsUpdate=true;tg.computeVertexNormals();tg.computeBoundingSphere();
 if(S.lowPoly)updateLow();terrain.geometry=S.lowPoly?lg:tg;
 const wy=(D.waterLevel-T.min)*S.ex+.05;waters.forEach(w=>w.position.y=wy);
 bridges.forEach(b=>b.position.y=(b.userData.z-T.min)*S.ex-1.4);
 blds.forEach(b=>b.position.y=(b.userData.g-T.min)*S.ex);
 placeTrees();placeCourse();buildDiorama();if(GAME)GAME.relayout();
 waters.forEach(w=>w.visible=!clip);bridges.forEach(b=>b.visible=!clip);blds.forEach(b=>b.visible=!clip||inPoly(b.userData.p[0][0],b.userData.p[0][1],IB))}

// ================= labels =================
const labelsEl=$('labels'),labels=[];
function addLabel(text,cls,get){const el=document.createElement('div');el.className='lb '+cls;el.textContent=text;labelsEl.appendChild(el);labels.push({el,get,cls});return el}
for(const t of Object.values(C.tees))addLabel('T'+t.name,'t',()=>[t.p[0],hy(t.p[0],t.p[1])+1.2,t.p[1]]).dataset.tee=t.name;
for(const b of Object.values(C.baskets))addLabel(b.name,'b',()=>[b.p[0],hy(b.p[0],b.p[1])+2.4,b.p[1]]).dataset.bas=b.name;
for(const md of C.mandos){const ml=addLabel('Mando '+(md.pass==='right'?'↱ R':'↰ L'),'m',()=>[md.p[0],hy(md.p[0],md.p[1])+2.4,md.p[1]]);ml.dataset.holes=md.holes.join(' ');if(md.dz){const dl=addLabel('DZ','dz',()=>[md.dz[0],hy(md.dz[0],md.dz[1])+.8,md.dz[1]]);dl.dataset.holes=md.holes.join(' ')}}
const v3=new THREE.Vector3();
function updateLabels(){if(!S.labels){labelsEl.style.display='none';return}labelsEl.style.display='';const w=innerWidth,h=innerHeight,cur=holes[sel];
 for(const L of labels){const p=L.get();v3.set(p[0],p[1],p[2]);const d=v3.distanceTo(camera.position);v3.project(camera);
  if(v3.z>1||d>1600){L.el.style.display='none';continue}L.el.style.display='';L.el.style.left=((v3.x+1)/2*w).toFixed(1)+'px';L.el.style.top=((1-v3.y)/2*h).toFixed(1)+'px';
  const mine=cur&&((L.el.dataset.tee&&L.el.dataset.tee===cur.t.name)||(L.el.dataset.bas&&L.el.dataset.bas===cur.b.name)||(L.el.dataset.holes&&L.el.dataset.holes.includes(cur.id)));
  L.el.classList.toggle('dim',!!cur&&!mine&&!L.el.dataset.holes);L.el.classList.toggle('hide',!!cur&&!mine&&!!L.el.dataset.holes)}}

// ================= stats per hole (along the Bézier path) =================
function segDist(px,pz,a,b){const dx=b[0]-a[0],dz=b[1]-a[1],l=dx*dx+dz*dz;let t=l?((px-a[0])*dx+(pz-a[1])*dz)/l:0;t=clamp(t,0,1);return Math.hypot(px-a[0]-dx*t,pz-a[1]-dz*t)}
holes.forEach(h=>{h.elev=realH(h.b.p[0],h.b.p[1])-realH(h.t.p[0],h.t.p[1]);const bb=bboxOf(h.path);
 h.trees=D.trees.filter(([x,z,,r])=>{if(x<bb.x0-r-2||x>bb.x1+r+2||z<bb.z0-r-2||z>bb.z1+r+2)return false;for(let i=0;i<h.path.length-1;i++)if(segDist(x,z,h.path[i],h.path[i+1])<r+2)return true;return false}).length});

// ================= hole list + card =================
const par=holes.reduce((a,h)=>a+h.par,0),len=holes.reduce((a,h)=>a+h.m,0);
$('cname').textContent=C.name;document.title=C.name+' – 3D';if(D.meta&&D.meta.attribution)$('attr').textContent=D.meta.attribution;$('csub').textContent=`${holes.length} holes · par ${par} · ${len} m`;
$('holes').innerHTML=holes.map((h,i)=>`<button type="button" role="listitem" class="hole" data-i="${i}" aria-pressed="false"><b>${h.n}</b><span>Par ${esc(h.par)}${h.curved?' <i title="Curved flight line">⤻</i>':''}</span><span>${esc(h.m)} m</span></button>`).join('');
$('holes').addEventListener('click',e=>{const b=e.target.closest('[data-i]');if(b){stopTour();selectHole(+b.dataset.i)}});
const fmt=v=>(v>=0?'+':'−')+Math.abs(v).toFixed(1)+' m';
function selectHole(i){sel=i;placeCourse();for(const b of document.querySelectorAll('.hole'))b.setAttribute('aria-pressed',+b.dataset.i===i);
 const btn=document.querySelector(`.hole[data-i="${i}"]`);btn&&btn.scrollIntoView({block:'nearest'});
 if(i<0){$('card').classList.remove('on');flyTo(...overviewView());return}
 const h=holes[i];$('kNum').textContent=h.n;
 $('kStats').innerHTML=[['Par',h.par],['Length',h.m+' m'],['Elevation',fmt(h.elev)],['Trees near line',h.trees],['Tee → basket',`T${h.t.name} → ${h.b.name}`]].map(([k,v])=>`<div class="stat"><span>${k}</span><b>${esc(v)}</b></div>`).join('')+
  (h.curved?`<div class="stat"><span>Shape</span><b>Curved</b></div>`:'')+(C.mandos.some(m=>m.holes.includes(h.id))?`<div class="stat"><span>Mando</span><b>${esc(C.mandos.filter(m=>m.holes.includes(h.id)).map(m=>m.pass).join(' / '))}</b></div>`:'');
 $('card').classList.add('on');
 const t=h.t.p,f=h.ctrl[1],dx=f[0]-t[0],dz=f[1]-t[1],l=Math.hypot(dx,dz)||1,ux=dx/l,uz=dz/l,mid=h.path[Math.round(h.path.length*.62)]||h.b.p;
 const back=22+h.m*.28,up=24+h.m*.12;
 flyTo(new THREE.Vector3(t[0]-ux*back,hy(t[0],t[1])+up,t[1]-uz*back),new THREE.Vector3(mid[0],hy(mid[0],mid[1]),mid[1]))}
$('prev').addEventListener('click',()=>{stopTour();selectHole((sel-1+holes.length)%holes.length)});
$('next').addEventListener('click',()=>{stopTour();selectHole((sel+1)%holes.length)});
$('overview').addEventListener('click',()=>{stopTour();selectHole(-1)});
addEventListener('keydown',e=>{if(e.target.closest('input,select')||(GAME&&GAME.active))return;if(e.key==='ArrowRight'||e.key==='n'){stopTour();selectHole((sel+1)%holes.length)}if(e.key==='ArrowLeft'||e.key==='p'){stopTour();selectHole((sel-1+holes.length)%holes.length)}if(e.key==='Escape'){stopTour();selectHole(-1)}});
let tourT=null;function stopTour(){clearInterval(tourT);tourT=null;const b=$('tour');if(b)b.textContent='Play flyover'}

// ================= settings panel =================
const ON={margin:()=>S.shape!=='inbounds'&&S.shape!=='none',round:()=>S.shape!=='oval'&&S.shape!=='none',plinthColor:()=>S.plinth,plinthPad:()=>S.plinth,plinthH:()=>S.plinth,
 facet:()=>S.lowPoly,paintK:()=>hasOrtho,grass:()=>true,maskRes:()=>clip,edgeAA:()=>clip,aoStrength:()=>S.ao,aoRadius:()=>S.ao,tiltFocus:()=>S.tilt>0,
 pixelEdges:()=>S.pixel>1,shadowBlur:()=>S.shadowType!=='pcfsoft',exposure:()=>S.tone!=='none',bg2:()=>S.bgMode!=='solid'};
const UI=[
 ['Diorama',true,[
  {k:'shape',l:'Shape',t:'select',o:[...(IBREAL?[['inbounds','Inbounds area']]:[]),['hull','Around the course'],['rect','Rounded box'],['oval','Oval'],['none','Whole terrain']]},
  {k:'margin',l:'Margin',t:'range',min:5,max:120,step:5,u:' m'},
  {k:'round',l:'Smooth edge',t:'range',min:0,max:4,step:1},
  {k:'depth',l:'Base depth',t:'range',min:1,max:60,step:1,u:' m'},
  {k:'walls',l:'Walls',t:'select',o:[['strata','Soil layers'],['rock','Rock layers'],['solid','Solid soil']]},
  {k:'soil',l:'Soil',t:'color'},
  {k:'lip',l:'Grass edge',t:'check'},
  {k:'plinth',l:'Plinth',t:'check'},
  {k:'plinthColor',l:'Plinth colour',t:'color'},
  {k:'plinthPad',l:'Plinth border',t:'range',min:0,max:50,step:1,u:' m'},
  {k:'plinthH',l:'Plinth height',t:'range',min:.5,max:15,step:.5,u:' m'},
  {k:'floor',l:'Floor shadow',t:'check'}]],
 ['Terrain',false,[
  {k:'ex',l:'Relief exaggeration',t:'range',min:1,max:5,step:.5,u:'×'},
  {k:'lowPoly',l:'Low-poly',t:'check'},
  {k:'facet',l:'Facet size',t:'range',min:1,max:8,step:1,lazy:1,f:v=>(v*T.step).toFixed(0)+' m'},
  {k:'paintK',l:'Painted colours',t:'range',min:3,max:16,step:1,lazy:1},
  {k:'grass',l:'Illustrated grass',t:'color'},
  {k:'edgeAA',l:'Smooth diorama edge',t:'check'},
  {k:'texFilter',l:'Texture',t:'select',o:[['smooth','Smooth'],['crisp','Crisp pixels']]},
  {k:'maskRes',l:'Edge resolution',t:'range',min:1,max:8,step:1,lazy:1,f:v=>v+' px/m'},
  {k:'aniso',l:'Texture sharpness (anisotropic)',t:'range',min:1,max:16,step:1,u:'×'}]],
 ['Anti-aliasing & quality',false,[
  {k:'aa',l:'Anti-aliasing',t:'select',o:[['msaa4','MSAA 4× – fast, clean edges'],['msaa8','MSAA 8×'],['smaa','SMAA – post, smooth'],['fxaa','FXAA – fastest, softer'],['taa','TAA – perfect when still'],['ssaa','SSAA 4× – heaviest'],['none','Off']]},
  {k:'renderScale',l:'Render scale (supersampling)',t:'range',min:.5,max:2,step:.25,u:'×',lazy:1},
  {k:'shadowRes',l:'Shadow detail',t:'select',o:[['1024','Low'],['2048','Medium'],['4096','High'],['8192','Ultra']]},
  {k:'shadowType',l:'Shadow edges',t:'select',o:[['pcfsoft','Soft'],['pcf','Blurred'],['vsm','Very soft']]},
  {k:'shadowBlur',l:'Shadow blur',t:'range',min:1,max:12,step:.5}]],
 ['Effects',false,[
  {k:'ao',l:'Ambient occlusion',t:'check'},
  {k:'aoStrength',l:'AO strength',t:'range',min:.1,max:1.5,step:.05},
  {k:'aoRadius',l:'AO radius',t:'range',min:1,max:15,step:.5,u:' m'},
  {k:'tilt',l:'Tilt-shift (miniature blur)',t:'range',min:0,max:10,step:.5},
  {k:'tiltFocus',l:'Focus line',t:'range',min:.15,max:.85,step:.01,f:v=>Math.round(v*100)+'% up'},
  {k:'vignette',l:'Vignette',t:'range',min:0,max:1.6,step:.05},
  {k:'saturation',l:'Saturation',t:'range',min:-.6,max:.6,step:.02},
  {k:'contrast',l:'Contrast',t:'range',min:-.3,max:.4,step:.02},
  {k:'bright',l:'Brightness',t:'range',min:-.2,max:.2,step:.01},
  {k:'tone',l:'Tone mapping',t:'select',o:[['none','None'],['aces','ACES filmic'],['agx','AgX'],['reinhard','Reinhard'],['cineon','Cineon']]},
  {k:'exposure',l:'Exposure',t:'range',min:.4,max:2,step:.05,u:'×'},
  {k:'bloom',l:'Glow (bloom)',t:'range',min:0,max:1.5,step:.05},
  {k:'pixel',l:'Pixel art',t:'range',min:1,max:8,step:1,f:v=>v<=1?'off':v+' px'},
  {k:'pixelEdges',l:'Pixel outlines',t:'check'}]],
 ['Trees',false,[
  {k:'trees',l:'Trees',t:'check'},{k:'bushes',l:'Bushes',t:'check'},
  {k:'treeColor',l:'Colours',t:'select',o:[['natural','Natural'],['stylised','Stylised'],['autumn','Autumn'],['photo','From photo']]},
  {k:'treeScale',l:'Size',t:'range',min:.5,max:1.5,step:.05,u:'×'}]],
 ['Light & scene',false,[
  {k:'sunAz',l:'Sun direction',t:'range',min:0,max:355,step:5,f:v=>v+'° '+['N','NE','E','SE','S','SW','W','NW'][Math.round(v/45)%8]},
  {k:'sunEl',l:'Sun height',t:'range',min:5,max:85,step:1,u:'°'},
  {k:'light',l:'Brightness',t:'range',min:.4,max:1.8,step:.05,u:'×'},
  {k:'shadows',l:'Shadows',t:'check'},{k:'fog',l:'Haze',t:'check'},
  {k:'fov',l:'Lens (field of view)',t:'range',min:12,max:75,step:1,f:v=>v+'° '+(v<28?'tele':v>55?'wide':'normal')},
  {k:'ambient',l:'Ambient light',t:'range',min:.2,max:2,step:.05,u:'×'},
  {k:'bgMode',l:'Backdrop',t:'select',o:[['solid','Solid'],['gradient','Gradient'],['radial','Studio (radial)']]},
  {k:'bg',l:'Background',t:'color'},{k:'bg2',l:'Background 2',t:'color'},
  {k:'zoomSpeed',l:'Scroll zoom speed',t:'range',min:.2,max:3,step:.1,u:'×'}]],
 ['Course',false,[
  {k:'lines',l:'Hole lines',t:'check'},{k:'lineArc',l:'Flight height',t:'range',min:0,max:3,step:.25,u:'×'},
  {k:'throw',l:'Disc flight (holes without a Hyzeer curve)',t:'select',o:[['rhbh','Backhand (RH) – fades left'],['rhfh','Forehand (RH) – fades right'],['straight','Straight']]},
  {k:'ob',l:'OB boundary',t:'check'},{k:'labels',l:'Labels',t:'check'},{k:'buildings',l:'Buildings',t:'check'}]]];
const tools=$('tools');
tools.innerHTML=`<label class="f wide"><span>Preset</span><select id="preset"><option value="">Choose a look…</option>${Object.keys(PRESETS).map(k=>`<option>${esc(k)}</option>`).join('')}</select></label>
 <div class="seg wide" role="group" aria-label="Surface"><button type="button" data-surface="photo">Photo</button><button type="button" data-surface="paint">Painted</button><button type="button" data-surface="illu">Illustrated</button></div>
 ${UI.map(([sec,open,items])=>`<details class="wide"${open?' open':''}><summary>${sec}</summary><div class="grid">${items.map(it=>{const id='s_'+it.k;
  if(it.t==='check')return`<label class="chk"><input type="checkbox" id="${id}" data-k="${it.k}">${it.l}</label>`;
  if(it.t==='select')return`<label class="f wide"><span>${it.l}</span><select id="${id}" data-k="${it.k}">${it.o.map(([v,l])=>`<option value="${v}">${l}</option>`).join('')}</select></label>`;
  if(it.t==='color')return`<label class="f clr"><span>${it.l}</span><input type="color" id="${id}" data-k="${it.k}"></label>`;
  return`<label class="f wide"><span class="row">${it.l}<output id="${id}_v"></output></span><input type="range" id="${id}" data-k="${it.k}" min="${it.min}" max="${it.max}" step="${it.step}"></label>`}).join('')}</div></details>`).join('')}
 <div class="btns wide"><button type="button" id="tour">Play flyover</button><button type="button" id="shot">Screenshot</button><button type="button" id="copy">Copy link</button><button type="button" id="reset">Reset</button></div>`;
const fmtVal=(it,v)=>it.f?it.f(v):(it.step<1?String(+(+v).toFixed(2)):String(v))+(it.u||'');
const ITEMS=Object.fromEntries(UI.flatMap(([,,it])=>it).map(it=>[it.k,it]));
function syncUI(){for(const[k,it]of Object.entries(ITEMS)){const el=$('s_'+k);if(!el)continue;if(it.t==='check')el.checked=S[k];else el.value=S[k];
  if(it.t==='range')$('s_'+k+'_v').textContent=fmtVal(it,S[k]);
  el.disabled=ON[k]?!ON[k]():false;el.closest('label').classList.toggle('off',el.disabled)}
 for(const b of tools.querySelectorAll('[data-surface]')){b.setAttribute('aria-pressed',b.dataset.surface===S.surface);b.disabled=!hasOrtho&&b.dataset.surface!=='illu'}}
const FXK=new Set(['zoomSpeed','edgeAA','maskRes','aniso','texFilter','aa','renderScale','shadowRes','shadowType','shadowBlur','ao','aoStrength','aoRadius','tilt','tiltFocus',
 'vignette','saturation','contrast','bright','tone','exposure','bloom','pixel','pixelEdges','fov','ambient','bgMode','bg','bg2','shadows','fog']);
const pend=new Set();let raf=0;
function mark(...ks){lastMove=performance.now();ks.forEach(k=>pend.add(k));saveSettings();syncUI();if(!raf)raf=requestAnimationFrame(flush)}
function flush(){raf=0;const has=(...ks)=>ks.some(k=>pend.has(k));
 if(has('facet','*'))buildLow();
 if(has('shape','margin','round','*'))computeOutline();
 if(has('grass','facet','*'))colourTerrain();
 if(has('paintK')&&paintMat){paintMat.map.dispose();paintMat.dispose();paintMat=null}
 if(has('surface','paintK','*'))setSurface();
 if(has('treeColor','*'))colourTrees();
 if(!pend.has('*')&&[...pend].every(k=>FXK.has(k))){applyFx();pend.clear();return}
 applyClip();placeStatic();applyFx();
 treeGroup.visible=S.trees;bushGroup.visible=S.bushes;bldGroup.visible=S.buildings;lineGroup.visible=S.lines;obGroup.visible=S.ob;
 if(has('shape','margin','*')&&sel<0)flyTo(...overviewView());else if(sel>=0&&has('ex','facet','lowPoly'))selectHole(sel);
 pend.clear()}
tools.addEventListener('input',e=>{const k=e.target.dataset.k;if(!k)return;if(ITEMS[k].lazy){$('s_'+k+'_v').textContent=fmtVal(ITEMS[k],+e.target.value);return}const it=ITEMS[k];S[k]=it.t==='check'?e.target.checked:it.t==='range'?+e.target.value:e.target.value;mark(k)});
tools.addEventListener('change',e=>{const k=e.target.dataset.k;if(k){const it=ITEMS[k];S[k]=it.t==='check'?e.target.checked:it.t==='range'?+e.target.value:e.target.value;mark(k);return}
 if(e.target.id==='preset'&&e.target.value){const keep={shape:S.shape,margin:S.margin,round:S.round};Object.assign(S,DEF,PRESETS[e.target.value],keep);if(!hasOrtho)S.surface='illu';e.target.value='';mark('*')}});
tools.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
 if(b.dataset.surface){const s=b.dataset.surface;if(s==='paint'&&!paintMat){b.textContent='Painting…';setTimeout(()=>{S.surface=s;mark('surface');b.textContent='Painted'},30)}else{S.surface=s;mark('surface')}}
 if(b.id==='tour'){if(tourT)return stopTour();b.textContent='Stop flyover';selectHole((sel+1)%holes.length);tourT=setInterval(()=>selectHole((sel+1)%holes.length),5200)}
 if(b.id==='reset'){Object.assign(S,DEF);mark('*')}
 if(b.id==='copy'){saveSettings();const done=()=>{b.textContent='Copied';setTimeout(()=>b.textContent='Copy link',1400)};navigator.clipboard?navigator.clipboard.writeText(location.href).then(done,()=>{b.textContent='Copy failed'}):(b.textContent='Copy failed')}
 if(b.id==='shot'){composer.render();const a=document.createElement('a');a.href=renderer.domElement.toDataURL('image/png');a.download=C.name.replace(/[^\w\-]+/g,'_')+'.png';a.click()}});
$('viewBtn').addEventListener('click',()=>{const o=tools.classList.toggle('open');$('viewBtn').setAttribute('aria-expanded',o)});

// ================= camera =================
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
function overviewView(){const bb=clip&&ibBox?ibBox:{x0:0,x1:TW,z0:0,z1:TH},cx=(bb.x0+bb.x1)/2,cz=(bb.z0+bb.z1)/2,sz=Math.max(bb.x1-bb.x0,bb.z1-bb.z0)*Math.tan(22.5*Math.PI/180)/Math.tan(S.fov/2*Math.PI/180),cy=hy(cx,cz),t=new THREE.Vector3(cx,cy,cz+(camera.aspect<1?sz*.12:0));
 return camera.aspect<1?[t.clone().add(new THREE.Vector3(0,sz*1.35,sz*.75)),t]:[t.clone().add(new THREE.Vector3(sz*.15,sz*.62,sz*.95)),t]}
let fly=null;
function flyTo(pos,target){if(reduce){camera.position.copy(pos);controls.target.copy(target);return}fly={p0:camera.position.clone(),t0:controls.target.clone(),p1:pos,t1:target,s:performance.now()}}
renderer.domElement.addEventListener('pointerdown',()=>{fly=null;zoomGoal=null});
// Smooth wheel zoom: each wheel event moves at most ~15 % (× speed), eased over a few frames. Captured on the
// parent so OrbitControls never sees the wheel (pinch-zoom on touch still goes through OrbitControls).
let zoomGoal=null;
$('scene').addEventListener('wheel',e=>{e.preventDefault();e.stopPropagation();fly=null;
 const d=clamp(e.deltaMode===1?e.deltaY*33:e.deltaMode===2?e.deltaY*400:e.deltaY,-100,100),cur=zoomGoal??camera.position.distanceTo(controls.target);
 zoomGoal=clamp(cur*Math.exp(d*.0014*S.zoomSpeed),controls.minDistance,controls.maxDistance)},{passive:false,capture:true});
const zoomDir=new THREE.Vector3();
function stepZoom(){if(zoomGoal==null)return;zoomDir.subVectors(camera.position,controls.target);const dist=zoomDir.length(),next=dist+(zoomGoal-dist)*.2;
 camera.position.copy(controls.target).addScaledVector(zoomDir.normalize(),next);if(Math.abs(zoomGoal-next)<.02)zoomGoal=null}
function resize(){renderer.setPixelRatio(pixelRatio());renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();if(composer)buildComposer()}
addEventListener('resize',resize);resize();

// ================= post-processing: anti-aliasing + effects =================
// The diorama hides terrain outside the outline with an alpha mask. AO / pixel-outline passes render normals with an
// override material that would ignore that mask and shade "ghost" terrain in the background, so normals are drawn
// here: everything except terrain + transparent meshes with the override, then the terrain with a masked normal material.
// (MeshNormalMaterial has no alphaMap, hence a tiny shader: packed flat view-space normals, discard outside the mask)
const terrainNormalMat=new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:{mask:{value:null},useMask:{value:0}},
 vertexShader:'varying vec2 vUv;varying vec3 vView;void main(){vUv=uv;vec4 mv=modelViewMatrix*vec4(position,1.);vView=-mv.xyz;gl_Position=projectionMatrix*mv;}',
 fragmentShader:'uniform sampler2D mask;uniform float useMask;varying vec2 vUv;varying vec3 vView;void main(){if(useMask>.5&&texture2D(mask,vUv).r<.5)discard;vec3 n=normalize(cross(dFdx(vView),dFdy(vView)));gl_FragColor=vec4(n*.5+.5,1.);}'});
function renderNormalsMasked(r,cam,mat){const hidden=[];
 scene.traverse(o=>{if(o.visible&&(o===terrain||o.isPoints||o.isLine||(o.isMesh&&!Array.isArray(o.material)&&o.material.transparent))){o.visible=false;hidden.push(o)}});
 scene.overrideMaterial=mat;r.render(scene,cam);scene.overrideMaterial=null;hidden.forEach(o=>o.visible=true);
 terrainNormalMat.uniforms.mask.value=maskTex;terrainNormalMat.uniforms.useMask.value=clip?1:0;
 const ac=r.autoClear,m=terrain.material;r.autoClear=false;terrain.material=terrainNormalMat;r.render(terrain,cam);terrain.material=m;r.autoClear=ac}
class MaskedGTAOPass extends GTAOPass{renderOverride(r,mat,rt,cc,ca){if(mat!==this.normalMaterial)return super.renderOverride(r,mat,rt,cc,ca);
 r.getClearColor(this.originalClearColor);const oa=r.getClearAlpha(),ac=r.autoClear;r.setRenderTarget(rt);r.autoClear=false;r.setClearColor(cc);r.setClearAlpha(ca);r.clear();
 renderNormalsMasked(r,this.camera,mat);r.autoClear=ac;r.setClearColor(this.originalClearColor);r.setClearAlpha(oa)}}
class MaskedPixelPass extends RenderPixelatedPass{render(r,writeBuffer){const u=this.fsQuad.material.uniforms;u.normalEdgeStrength.value=this.normalEdgeStrength;u.depthEdgeStrength.value=this.depthEdgeStrength;
 r.setRenderTarget(this.beautyRenderTarget);r.render(this.scene,this.camera);
 r.setRenderTarget(this.normalRenderTarget);r.clear();renderNormalsMasked(r,this.camera,this.normalMaterial);
 u.tDiffuse.value=this.beautyRenderTarget.texture;u.tDepth.value=this.beautyRenderTarget.depthTexture;u.tNormal.value=this.normalRenderTarget.texture;
 if(this.renderToScreen)r.setRenderTarget(null);else{r.setRenderTarget(writeBuffer);if(this.clear)r.clear()}this.fsQuad.render(r)}}
function buildComposer(){const pr=pixelRatio(),w=innerWidth,h=innerHeight,grade=S.saturation!==0,bc=S.contrast!==0||S.bright!==0;
 const key=[S.aa,pr,w,h,S.ao,S.bloom>0,S.tilt>0,S.vignette>0,grade,bc,S.pixel].join();if(key===cKey&&composer)return;cKey=key;
 if(composer){composer.passes.forEach(p=>p.dispose&&p.dispose());composer.renderTarget1.dispose();composer.renderTarget2.dispose()}
 renderer.setPixelRatio(pr);renderer.setSize(w,h);
 const samples=S.aa==='msaa4'?4:S.aa==='msaa8'?8:0;
 const rt=new THREE.WebGLRenderTarget(Math.round(w*pr),Math.round(h*pr),{type:THREE.HalfFloatType,samples});
 composer=new EffectComposer(renderer,rt);composer.setPixelRatio(pr);composer.setSize(w,h);P={};
 if(S.pixel>1){P.pix=new MaskedPixelPass(S.pixel,scene,camera);composer.addPass(P.pix)}
 else if(S.aa==='taa'){P.taa=new TAARenderPass(scene,camera);P.taa.sampleLevel=1;P.taa.unbiased=true;composer.addPass(P.taa)}
 else if(S.aa==='ssaa'){const p=new SSAARenderPass(scene,camera);p.sampleLevel=2;p.unbiased=true;composer.addPass(p)}
 else composer.addPass(new RenderPass(scene,camera));
 if(S.ao){P.ao=new MaskedGTAOPass(scene,camera,w*pr,h*pr);P.aoR=-1;composer.addPass(P.ao)}
 if(S.bloom>0){P.bloom=new UnrealBloomPass(new THREE.Vector2(w*pr,h*pr),S.bloom,.5,.82);composer.addPass(P.bloom)}
 composer.addPass(new OutputPass());
 if(grade){P.hs=new ShaderPass(HueSaturationShader);composer.addPass(P.hs)}
 if(bc){P.bc=new ShaderPass(BrightnessContrastShader);composer.addPass(P.bc)}
 if(S.tilt>0){P.th=new ShaderPass(HorizontalTiltShiftShader);P.tv=new ShaderPass(VerticalTiltShiftShader);composer.addPass(P.th);composer.addPass(P.tv);if(GAME&&GAME.active)P.th.enabled=P.tv.enabled=false}
 if(S.vignette>0){P.vig=new ShaderPass(VignetteShader);composer.addPass(P.vig)}
 if(S.aa==='fxaa'&&S.pixel<=1){P.fxaa=new ShaderPass(FXAAShader);P.fxaa.uniforms.resolution.value.set(1/(w*pr),1/(h*pr));composer.addPass(P.fxaa)}
 if(S.aa==='smaa'&&S.pixel<=1)composer.addPass(new SMAAPass(w*pr,h*pr));
 P.w=w*pr;P.h=h*pr}
const TONES={none:THREE.NoToneMapping,aces:THREE.ACESFilmicToneMapping,agx:THREE.AgXToneMapping,reinhard:THREE.ReinhardToneMapping,cineon:THREE.CineonToneMapping};
let shKey='',texKey='',maskKey=S.maskRes;
function applyFx(){
 // textures: anisotropic filtering + crisp/smooth magnification
 const tk=[S.aniso,S.texFilter,paintMat&&paintMat.uuid].join();if(tk!==texKey){texKey=tk;const max=renderer.capabilities.getMaxAnisotropy();
  for(const t of[ortho,paintMat&&paintMat.map]){if(!t)continue;t.anisotropy=Math.min(S.aniso,max);t.magFilter=S.texFilter==='crisp'?THREE.NearestFilter:THREE.LinearFilter;if(t.image)t.needsUpdate=true}}
 if(S.maskRes!==maskKey){maskKey=S.maskRes;sizeMask();computeOutline()}
 // shadows
 const sk=[S.shadowRes,S.shadowType].join();if(sk!==shKey){const first=!shKey;shKey=sk;renderer.shadowMap.type=S.shadowType==='vsm'?THREE.VSMShadowMap:S.shadowType==='pcf'?THREE.PCFShadowMap:THREE.PCFSoftShadowMap;
  sun.shadow.mapSize.set(+S.shadowRes,+S.shadowRes);if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null}
  if(!first)scene.traverse(o=>{const ms=o.material?(Array.isArray(o.material)?o.material:[o.material]):[];ms.forEach(m=>m.needsUpdate=true)})}
 sun.shadow.radius=S.shadowType==='pcfsoft'?1:S.shadowBlur;sun.shadow.blurSamples=16;
 // camera + tone
 if(camera.fov!==S.fov){camera.fov=S.fov;camera.updateProjectionMatrix()}
 renderer.toneMapping=TONES[S.tone]??THREE.NoToneMapping;renderer.toneMappingExposure=S.exposure;
 applyClip();updateScene();
 buildComposer();
 if(P.ao){P.ao.blendIntensity=S.aoStrength;if(P.aoR!==S.aoRadius){P.aoR=S.aoRadius;P.ao.updateGtaoMaterial({radius:S.aoRadius,distanceExponent:1.5,thickness:2,scale:1,samples:16})}}
 if(P.bloom)P.bloom.strength=S.bloom;
 if(P.hs)P.hs.uniforms.saturation.value=S.saturation;
 if(P.bc){P.bc.uniforms.contrast.value=S.contrast;P.bc.uniforms.brightness.value=S.bright}
 if(P.th){P.th.uniforms.h.value=S.tilt/P.w;P.tv.uniforms.v.value=S.tilt/P.h;P.th.uniforms.r.value=P.tv.uniforms.r.value=S.tiltFocus}
 if(P.vig){P.vig.uniforms.offset.value=1;P.vig.uniforms.darkness.value=S.vignette}
 if(P.pix){P.pix.normalEdgeStrength=S.pixelEdges?.3:0;P.pix.depthEdgeStrength=S.pixelEdges?.4:0}
 lastMove=performance.now()}
controls.addEventListener('change',()=>{lastMove=performance.now()});

// ================= play mode (game.js) =================
const ray=new THREE.Raycaster(),ndc=new THREE.Vector2();
GAME=createGame({THREE,scene,camera,controls,dom:renderer.domElement,$,hy,ex:()=>S.ex,holes,trees,courseName:C.name,TW,TH,inPoly,
 inbounds:IBREAL,obAreas:C.ob.filter(a=>a.mode==='ob').map(a=>a.p),water:D.water,outline:()=>clip?IB:null,throwStyle:()=>S.throw,
 pick:(cx,cy)=>{const r=renderer.domElement.getBoundingClientRect();ndc.set((cx-r.left)/r.width*2-1,-(cy-r.top)/r.height*2+1);ray.setFromCamera(ndc,camera);const h=ray.intersectObject(terrain,false)[0];return h?[h.point.x,h.point.z]:null},
 focusHole:i=>{sel=i;placeCourse();for(const b of document.querySelectorAll('.hole'))b.setAttribute('aria-pressed',+b.dataset.i===i);$('card').classList.remove('on')},
 setLines:v=>{lineGroup.visible=v&&S.lines;if(P.th)P.th.enabled=P.tv.enabled=v},   // tilt-shift blurs close-up play views
 selected:()=>sel,stopTour,exit:()=>selectHole(-1)});

// ================= start =================
buildLow();computeOutline();colourTerrain();colourTrees();setSurface();applyClip();placeStatic();applyFx();syncUI();
treeGroup.visible=S.trees;bushGroup.visible=S.bushes;bldGroup.visible=S.buildings;lineGroup.visible=S.lines;obGroup.visible=S.ob;
{const[op,ot]=overviewView();camera.position.copy(op);controls.target.copy(ot)}
let lastT=performance.now();
renderer.setAnimationLoop(()=>{const now=performance.now(),dt=(now-lastT)/1000;lastT=now;if(GAME.active){fly=null;zoomGoal=null;GAME.update(dt);lastMove=now}
 if(fly){let k=clamp((performance.now()-fly.s)/1600,0,1);k=k<.5?4*k*k*k:1-Math.pow(-2*k+2,3)/2;camera.position.lerpVectors(fly.p0,fly.p1,k);controls.target.lerpVectors(fly.t0,fly.t1,k);if(k>=1)fly=null}
 stepZoom();controls.update();if(P.taa)P.taa.accumulate=performance.now()-lastMove>300&&!fly&&zoomGoal==null;composer.render();updateLabels()});
})();
