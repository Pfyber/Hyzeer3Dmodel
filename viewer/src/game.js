// Play mode: throw a disc round the LiDAR course, hole by hole, with a scorecard.
//
// Physics runs in real metres (disc.js); the terrain is drawn with vertical exaggeration, so the disc is shown at
// "terrain as drawn + real height above ground". Trees collide with the same crown sizes the viewer draws
// (cone for conifers, ellipsoid for broadleaf, plus the trunk). Foliage is porous: inside a crown each metre has a
// chance to hit, so some throws punch through gaps. OB = outside the Hyzeer inbounds area, inside an OB area,
// in water, or off the diorama edge: +1 stroke, play from where it last was in bounds (PDGA style).
import {DISCS,launch,aero,carry} from './disc.js';

const NAMES={'-3':'Albatross','-2':'Eagle','-1':'Birdie','0':'Par','1':'Bogey','2':'Double bogey','3':'Triple bogey'};
const DT=1/120,REL=1.2,MAXOVER=6;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const CSS=`
#playBtn{width:100%;margin:0 0 8px;background:var(--acc);color:#1b1a10;border-color:transparent;font-weight:700}
#playBtn:hover{background:#ffd54a}
body.playing #card,body.playing #holes,body.playing #overview,body.playing #playBtn{display:none!important}
#hud{left:260px;right:296px;bottom:12px;margin:0 auto;max-width:660px;padding:10px 14px 12px;display:none;gap:8px}
body.playing #hud{display:grid}
#hud .top{display:flex;align-items:baseline;gap:14px;flex-wrap:wrap}
#hud .hn{font:700 40px/0.9 "Barlow Condensed",sans-serif;color:var(--acc)}
#hud .st{display:grid}#hud .st span{font-size:11px;color:var(--mute)}#hud .st b{font:700 21px/1.1 "Barlow Condensed",sans-serif;white-space:nowrap}
#hud .row2{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
#hud .row2 button{min-height:34px;padding:0 9px}
#hud .chip[aria-pressed=true]{background:var(--dc,var(--acc));color:#fff;border-color:transparent}
#hud .sep{width:1px;align-self:stretch;background:var(--line);margin:0 2px}
#hud .ang{font:700 17px "Barlow Condensed",sans-serif;min-width:92px;text-align:center}
#hud .pw{display:grid;grid-template-columns:1fr auto;gap:10px;align-items:center}
#hud .bar{position:relative;height:16px;border-radius:999px;background:rgba(255,255,255,.1);overflow:hidden;border:1px solid var(--line)}
#hud .bar i{position:absolute;inset:0 auto 0 0;width:0;background:linear-gradient(90deg,#7bd389,#f2c230 70%,#e8452c)}
#hud .bar u{position:absolute;top:-2px;bottom:-2px;width:2px;background:#fff;opacity:.85;left:0}
#hud #gThrow{min-height:44px;min-width:128px;background:var(--acc);color:#1b1a10;border-color:transparent;font-weight:700;touch-action:none}
#hud .hint{font-size:12px;color:var(--mute)}
#hud kbd{font:600 11px Inter,sans-serif;border:1px solid var(--line);border-bottom-width:2px;border-radius:4px;padding:0 4px;color:var(--ink)}
#score{display:none;overflow-y:auto;overflow-x:hidden;flex:1;align-content:start}
body.playing #score{display:grid;gap:2px}
#score .sr{display:grid;grid-template-columns:24px 1fr 30px;align-items:center;gap:4px;padding:3px 6px;border-radius:6px;font-variant-numeric:tabular-nums}
#score .sr.cur{background:rgba(242,194,48,.18);outline:1px solid var(--acc)}
#score .sr b{font:700 17px "Barlow Condensed",sans-serif;color:var(--acc)}
#score .sr span{color:var(--mute);font-size:12px}
#score .sr.hd{color:var(--mute);font-size:11px;text-transform:uppercase;letter-spacing:.04em}
#score .tot{margin-top:6px;border-top:1px solid var(--line);padding-top:6px;font:700 20px "Barlow Condensed",sans-serif;display:flex;justify-content:space-between}
.sc{display:inline-grid;place-items:center;width:26px;height:24px;font:700 16px "Barlow Condensed",sans-serif;justify-self:end}
.sc.b1{border-radius:50%;box-shadow:0 0 0 1.5px #ff7a6a}.sc.b2{border-radius:50%;box-shadow:0 0 0 1.5px #ff7a6a,0 0 0 4px rgba(16,22,18,.82),0 0 0 5.5px #ff7a6a}
.sc.ace{border-radius:50%;background:var(--acc);color:#1b1a10}
.sc.o1{box-shadow:0 0 0 1.5px #8fc4ff}.sc.o2{box-shadow:0 0 0 1.5px #8fc4ff,0 0 0 4px rgba(16,22,18,.82),0 0 0 5.5px #8fc4ff}
#gQuit{margin-top:8px;width:100%}
#toast{position:fixed;left:50%;top:22%;transform:translate(-50%,-50%) scale(.9);font:700 54px/1 "Barlow Condensed",sans-serif;color:#fff;
 text-shadow:0 2px 0 rgba(0,0,0,.35),0 6px 24px rgba(0,0,0,.45);opacity:0;pointer-events:none;transition:opacity .25s,transform .25s;text-align:center;white-space:nowrap}
#toast.on{opacity:1;transform:translate(-50%,-50%) scale(1)}#toast small{display:block;font-size:22px;margin-top:6px;opacity:.9}
#gCard{left:50%;top:50%;transform:translate(-50%,-50%);padding:18px 22px;display:none;min-width:300px;max-width:min(560px,92vw);text-align:center;z-index:5}
#gCard.on{display:block}
#gCard h2{font:700 34px/1 "Barlow Condensed",sans-serif;margin:0 0 4px;color:var(--acc)}
#gCard p{margin:4px 0 12px;color:var(--mute)}
#gCard .big{font:700 64px/1 "Barlow Condensed",sans-serif;color:var(--ink)}
#gCard .btns{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:12px}
#gCard .btns button:first-child{background:var(--acc);color:#1b1a10;border-color:transparent}
#gCard table{margin:8px auto 0;border-collapse:collapse;font-variant-numeric:tabular-nums;font-size:13px}
#gCard td,#gCard th{padding:2px 5px;border-bottom:1px solid var(--line)}#gCard th{color:var(--mute);font-weight:500}
@media(max-width:760px){#hud{left:8px;right:8px;bottom:calc(38vh + 8px);padding:8px 10px}#hud .hn{font-size:32px}#hud .hint{display:none}#toast{font-size:40px}}
`;

export function createGame(ctx){
 const {THREE,scene,camera,controls,dom,hy,ex,holes,trees,courseName,$}=ctx;
 const st=document.createElement('style');st.textContent=CSS;document.head.appendChild(st);

 // ---------- DOM ----------
 const side=$('side'),playBtn=document.createElement('button');playBtn.id='playBtn';playBtn.type='button';playBtn.textContent='▶ Play a round';
 $('overview').before(playBtn);
 const score=document.createElement('div');score.id='score';$('holes').after(score);
 const hud=document.createElement('div');hud.id='hud';hud.className='panel';hud.setAttribute('aria-label','Disc golf game');
 hud.innerHTML=`<div class="top"><div class="hn" id="gHole">1</div>
  <div class="st"><span>Par</span><b id="gPar">3</b></div><div class="st"><span>Throw</span><b id="gThrowN">1</b></div>
  <div class="st"><span>To basket</span><b id="gDist">–</b></div><div class="st"><span>Round</span><b id="gTot">E</b></div>
  <div class="st"><span>Carry</span><b id="gCarry">–</b></div></div>
 <div class="row2" role="group" aria-label="Disc">${Object.values(DISCS).map(d=>`<button type="button" class="chip" data-disc="${d.key}" style="--dc:${d.color}" aria-pressed="false">${d.name}</button>`).join('')}
  <span class="sep"></span><button type="button" id="gHand" title="Backhand / forehand (F)">Backhand</button>
  <span class="sep"></span><button type="button" id="gAngM" aria-label="More anhyzer">−</button><span class="ang" id="gAng">Flat</span><button type="button" id="gAngP" aria-label="More hyzer">+</button>
  <span class="sep"></span><button type="button" id="gAimL" aria-label="Aim left">⟲</button><button type="button" id="gAimR" aria-label="Aim right">⟳</button>
  <button type="button" id="gView" title="Camera (V)">View</button><button type="button" id="gGuide" title="Flight guide (G)">Guide</button></div>
 <div class="pw"><div class="bar" aria-hidden="true"><i id="gBar"></i><u id="gMark"></u></div><button type="button" id="gThrow">Hold to throw</button></div>
 <div class="hint" id="gHint"></div>`;
 document.body.appendChild(hud);
 const toast=document.createElement('div');toast.id='toast';toast.setAttribute('aria-live','assertive');document.body.appendChild(toast);
 const card=document.createElement('div');card.id='gCard';card.className='panel';card.setAttribute('role','dialog');document.body.appendChild(card);

 // ---------- scene objects ----------
 const discGroup=new THREE.Group(),discTilt=new THREE.Group(),discSpin=new THREE.Group();discGroup.add(discTilt);discTilt.add(discSpin);
 const discMat=new THREE.MeshLambertMaterial({color:'#e8452c'});
 const discBody=new THREE.Mesh(new THREE.CylinderGeometry(.105,.095,.028,28),discMat);discBody.castShadow=true;
 const discStripe=new THREE.Mesh(new THREE.BoxGeometry(.16,.031,.025),new THREE.MeshLambertMaterial({color:'#ffffff'}));
 discSpin.add(discBody,discStripe);
 const fx=new THREE.Group();scene.add(fx);fx.add(discGroup);fx.visible=false;
 const ring=(r0,r1,c,o)=>{const m=new THREE.Mesh(new THREE.RingGeometry(r0,r1,40),new THREE.MeshBasicMaterial({color:c,transparent:true,opacity:o,side:THREE.DoubleSide,depthWrite:false}));m.rotation.x=-Math.PI/2;m.renderOrder=3;return m};
 const lieRing=ring(.55,.75,'#f2c230',.95),landRing=ring(1.6,2.1,'#ffffff',.7),circle1=ring(9.7,10,'#ffffff',.35);fx.add(lieRing,landRing,circle1);
 const guideMat=new THREE.MeshBasicMaterial({color:'#ffe27a',transparent:true,opacity:.85,depthWrite:false});
 const trailMat=new THREE.LineBasicMaterial({color:'#ffffff',transparent:true,opacity:.9}),oldTrailMat=new THREE.LineBasicMaterial({color:'#ffffff',transparent:true,opacity:.35});
 let guide=null;const trails=[];
 let trail=null,trailN=0;const TRAILMAX=3000;

 // ---------- state ----------
 const KEYB='hyzeer3d-best:'+courseName;
 const G={active:false};
 let hi=0,scores=[],strokes=0,lie=null,prevLie=null,dir=[0,-1],angle=0,hand=ctx.throwStyle()==='rhfh'?-1:1,discKey='driver',
  state='idle',power=0,chargeT=0,s=null,skid=false,lastIn=null,hitCool=0,hitIdx=-1,inBasket=false,restT=0,view=1,guideMode='short',
  goal=null,guideR=0,guideT=0,flightMsg='',spat=null,aimHeld=0,holeMsg='';
 const disc=()=>DISCS[discKey];
 const H=()=>holes[hi];
 const gR=(x,z)=>hy(x,z)/ex();                                // real ground height (frame of the drawn terrain)
 const vis=(x,y,z)=>new THREE.Vector3(x,hy(x,z)+(y-gR(x,z)),z);

 function obReason(x,z){
  if(x<0||z<0||x>ctx.TW||z>ctx.TH)return'Off the map';
  if(ctx.inbounds&&!ctx.inPoly(x,z,ctx.inbounds))return'OB';
  const o=ctx.outline();if(o&&!ctx.inPoly(x,z,o))return'Off the diorama';
  for(const a of ctx.obAreas)if(ctx.inPoly(x,z,a))return'OB';
  for(const w of ctx.water)if(ctx.inPoly(x,z,w))return'Water';
  return null}

 function buildSpatial(){spat=new Map();for(let i=0;i<trees.length;i++){const t=trees[i];if(!t.on)continue;const k=Math.floor(t.x/12)*4096+Math.floor(t.z/12);
  (spat.get(k)||spat.set(k,[]).get(k)).push(i)}}
 function nearTrees(x,z,cb){const cx=Math.floor(x/12),cz=Math.floor(z/12);for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){const l=spat.get((cx+a)*4096+cz+b);if(l)for(const i of l)cb(trees[i],i)}}

 // ---------- HUD ----------
 const fmtAng=a=>{const d=Math.round(a*180/Math.PI);return d===0?'Flat':d>0?`Hyzer ${d}°`:`Anhyzer ${-d}°`};
 const rel=v=>v===0?'E':(v>0?'+':'−')+Math.abs(v);
 function total(){let t=0,p=0;scores.forEach((v,i)=>{if(v!=null){t+=v;p+=holes[i].par}});return{t,d:t-p}}
 function scCls(v,par){if(v===1)return'ace';const d=v-par;return d<=-2?'b2':d===-1?'b1':d===1?'o1':d>=2?'o2':''}
 function renderScore(){let html='<div class="sr hd"><span>#</span><span>Par · length</span><span>You</span></div>';
  holes.forEach((h,i)=>{const v=scores[i];html+=`<div class="sr${i===hi&&G.active?' cur':''}"><b>${h.n}</b><span>Par ${h.par} · ${h.m} m</span>${v!=null?`<span class="sc ${scCls(v,h.par)}">${v}</span>`:i===hi?`<span class="sc">${strokes||'·'}</span>`:'<span class="sc" style="opacity:.3">–</span>'}</div>`});
  const T=total();html+=`<div class="tot"><span>Total ${T.t||0}</span><span>${rel(T.d)}</span></div><button type="button" id="gQuit">Quit round</button>`;
  score.innerHTML=html;$('gQuit').onclick=()=>stop();const c=score.querySelector('.cur');c&&c.scrollIntoView({block:'nearest'})}
 function hint(){$('gHint').innerHTML=state==='flight'?'Disc in the air… <kbd>V</kbd> camera':
  `<kbd>Space</kbd> hold &amp; release to throw · <kbd>←</kbd><kbd>→</kbd> aim (click the ground to aim) · <kbd>↑</kbd><kbd>↓</kbd> angle · <kbd>1</kbd><kbd>2</kbd><kbd>3</kbd> disc · <kbd>F</kbd> hand · <kbd>V</kbd> view · <kbd>G</kbd> guide`}
 function updHud(){const h=H();$('gHole').textContent=h.n;$('gPar').textContent=h.par;$('gThrowN').textContent=strokes+1;
  $('gDist').textContent=lie?Math.round(Math.hypot(h.b.p[0]-lie[0],h.b.p[1]-lie[1]))+' m':'–';$('gTot').textContent=rel(total().d);
  for(const b of hud.querySelectorAll('[data-disc]'))b.setAttribute('aria-pressed',b.dataset.disc===discKey);
  $('gHand').textContent=hand>0?'Backhand':'Forehand';$('gAng').textContent=fmtAng(angle);
  $('gView').textContent=['Behind','High','Top'][view]+' view';$('gGuide').textContent='Guide: '+{off:'off',short:'short',full:'full'}[guideMode];
  $('gCarry').textContent='≈'+Math.round(carry(disc(),state==='charge'?power:1,angle,hand))+' m';
  const sug=suggestPower();$('gMark').style.left=(sug*100).toFixed(1)+'%';$('gMark').style.display=guideMode==='off'?'none':'';hint()}   // guide off = no aids (harder)
 function setBar(p){$('gBar').style.width=(p*100).toFixed(1)+'%'}
 let toastT=0;function say(big,small=''){toast.innerHTML=esc(big)+(small?`<small>${esc(small)}</small>`:'');toast.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>toast.classList.remove('on'),1800)}

 // power that would carry (flat ground) to the basket, for the white tick on the power bar
 let sugKey='',sugV=1;
 function suggestPower(){const h=H(),d=lie?Math.hypot(h.b.p[0]-lie[0],h.b.p[1]-lie[1]):0,k=discKey+'|'+Math.round(d)+'|'+angle.toFixed(2);if(k===sugKey)return sugV;
  let a=0,b=1;for(let i=0;i<14;i++){const m=(a+b)/2;if(carry(disc(),m,angle,hand)<d)a=m;else b=m}sugKey=k;return sugV=(a+b)/2}

 // ---------- holes ----------
 function autoDisc(){const h=H(),d=Math.hypot(h.b.p[0]-lie[0],h.b.p[1]-lie[1]);discKey=d>86?'driver':d>40?'mid':'putter'}
 function aimAtBasket(){const h=H(),dx=h.b.p[0]-lie[0],dz=h.b.p[1]-lie[1],l=Math.hypot(dx,dz)||1;dir=[dx/l,dz/l]}
 function startHole(i){hi=i;strokes=0;prevLie=null;const h=H();lie=[h.t.p[0],h.t.p[1]];
  // aim along the Hyzeer line's first control point (a dogleg tee points the right way), else at the basket
  const f=h.ctrl[1],dx=f[0]-lie[0],dz=f[1]-lie[1],l=Math.hypot(dx,dz)||1;dir=[dx/l,dz/l];angle=0;
  for(const t of trails){fx.remove(t);t.geometry.dispose()}trails.length=0;
  buildSpatial();ctx.focusHole(i);autoDisc();state='aim';card.classList.remove('on');
  const b=h.b.p;circle1.position.set(b[0],hy(b[0],b[1])+.06,b[1]);
  say(`Hole ${h.n}`,`Par ${h.par} · ${h.m} m`);newLie();renderScore()}
 function newLie(){state='aim';power=0;setBar(0);lieRing.position.set(lie[0],hy(lie[0],lie[1])+.05,lie[1]);
  discMat.color.set(disc().color);placeHeld();camAim(false);updGuide();updHud()}
 function placeHeld(){discGroup.position.copy(vis(lie[0],gR(lie[0],lie[1])+REL,lie[1]));discGroup.rotation.set(0,Math.atan2(-dir[0],-dir[1]),0);discTilt.rotation.set(0,0,hand*angle);discGroup.visible=true}   // same bank as flight start (z = −φ)

 // ---------- camera ----------
 function camAim(){const h=H(),b=h.b.p,d=Math.hypot(b[0]-lie[0],b[1]-lie[1]),g=hy(lie[0],lie[1]);let pos,tgt;
  if(view===0){const back=9+Math.min(d,120)*.05,ahead=clamp(d*.45,10,45);pos=new THREE.Vector3(lie[0]-dir[0]*back,g+3.2+back*.18,lie[1]-dir[1]*back);
   const tx=lie[0]+dir[0]*ahead,tz=lie[1]+dir[1]*ahead;tgt=new THREE.Vector3(tx,hy(tx,tz)+1.5,tz)}
  else if(view===1){const back=22+d*.18;pos=new THREE.Vector3(lie[0]-dir[0]*back,g+14+d*.28,lie[1]-dir[1]*back);const mx=(lie[0]+b[0])/2,mz=(lie[1]+b[1])/2;tgt=new THREE.Vector3(mx,hy(mx,mz),mz)}
  else{const mx=(lie[0]+b[0])/2,mz=(lie[1]+b[1])/2;pos=new THREE.Vector3(mx-dir[0]*.1,hy(mx,mz)+Math.max(45,d*1.25),mz-dir[1]*.1+.01);tgt=new THREE.Vector3(mx,hy(mx,mz),mz)}
  pos.y=Math.max(pos.y,hy(pos.x,pos.z)+2.5);clearOfTrees(pos);goal={pos,tgt,force:false}}
 // lift the camera out of any tree crown it would sit in (lies under trees are common)
 function clearOfTrees(pos){if(!spat)buildSpatial();nearTrees(pos.x,pos.z,t=>{const d=Math.hypot(pos.x-t.x,pos.z-t.z),top=hy(t.x,t.z)+t.ct;if(d<t.cr+1.2&&pos.y<top+1)pos.y=top+1.5})}
 function camStep(dt){
  if(state==='flight'&&s){const p=vis(s.x,s.y,s.z),vh=Math.hypot(s.vx,s.vz)||1,hx=skid||vh<.5?dir[0]:s.vx/vh,hz=skid||vh<.5?dir[1]:s.vz/vh;
   if(view===0){const pos=new THREE.Vector3(p.x-hx*8,p.y+2.6,p.z-hz*8);pos.y=Math.max(pos.y,hy(pos.x,pos.z)+1.5);if(skid||s.vy<0)clearOfTrees(pos);goal={pos,tgt:new THREE.Vector3(p.x+hx*4,p.y,p.z+hz*4),force:true}}
   else goal={pos:camera.position.clone(),tgt:p,force:true}}
  if(!goal)return;const k=1-Math.exp(-dt*(state==='flight'?5:3.2));
  camera.position.lerp(goal.pos,k);controls.target.lerp(goal.tgt,k);
  if(!goal.force&&camera.position.distanceTo(goal.pos)<.05&&controls.target.distanceTo(goal.tgt)<.05)goal=null}

 // ---------- guide (predicted flight, ignores trees) ----------
 function predict(p){const L=lie,s2=launch(disc(),L[0],gR(L[0],L[1])+REL,L[1],dir,p,angle,hand),pts=[vis(s2.x,s2.y,s2.z)];let k=0;
  while(s2.t<15){aero(s2,disc(),hand,1/60);if(++k%3===0)pts.push(vis(s2.x,s2.y,s2.z));if(s2.y<=gR(s2.x,s2.z))break}
  pts.push(vis(s2.x,gR(s2.x,s2.z)+.05,s2.z));return pts}
 function updGuide(){if(guide){fx.remove(guide);guide.geometry.dispose();guide=null}landRing.visible=false;
  if(state!=='aim'&&state!=='charge')return;
  const p=state==='charge'?power:suggestPower(),pts=predict(Math.max(.02,p));
  const use=guideMode==='off'?pts.slice(0,Math.min(pts.length,5)):guideMode==='short'?pts.slice(0,Math.max(4,Math.ceil(pts.length*.38))):pts;
  if(use.length<2)return;const r=clamp((goal?goal.pos:camera.position).distanceTo(discGroup.position)*.0022,.03,.22);guideR=r;
  guide=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(use),Math.min(160,use.length*2),r,5),guideMat);guide.renderOrder=2;fx.add(guide);
  if(guideMode==='full'){const e=pts[pts.length-1];landRing.position.set(e.x,e.y+.02,e.z);landRing.visible=true}}

 // ---------- throwing ----------
 function beginCharge(){if(state!=='aim')return;state='charge';chargeT=0;power=0}
 function release(){if(state!=='charge')return;
  const err=(Math.random()*2-1)*(.4+3.2*power**3)*Math.PI/180,c=Math.cos(err),sn=Math.sin(err),d=[dir[0]*c-dir[1]*sn,dir[0]*sn+dir[1]*c];
  s=launch(disc(),lie[0],gR(lie[0],lie[1])+REL,lie[1],d,Math.max(.02,power),angle+(Math.random()*2-1)*.02,hand);
  strokes++;prevLie=lie.slice();skid=false;inBasket=false;hitCool=0;hitIdx=-1;lastIn=obReason(lie[0],lie[1])?null:lie.slice();flightMsg='';
  buildSpatial();state='flight';updGuide();lieRing.visible=false;
  trail=new THREE.Line(new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(new Float32Array(TRAILMAX*3),3)),trailMat);
  trail.geometry.setDrawRange(0,0);trail.frustumCulled=false;trailN=0;fx.add(trail);trails.push(trail);for(const t of trails)if(t!==trail)t.material=oldTrailMat;
  updHud();renderScore()}

 function physStep(){const disc_=disc(),b=H().b.p;
  if(!skid){aero(s,disc_,hand,DT)}
  else{const vh=Math.hypot(s.vx,s.vz),nv=Math.max(0,vh-7.5*DT);if(vh>0){s.vx*=nv/vh;s.vz*=nv/vh}s.x+=s.vx*DT;s.z+=s.vz*DT;s.y=gR(s.x,s.z);s.t+=DT;s.spin+=DT*nv*4;if(nv<.25)return'rest'}
  const g=gR(s.x,s.z),hag=s.y-g,v=Math.hypot(s.vx,s.vy,s.vz);
  if(s.x<-5||s.z<-5||s.x>ctx.TW+5||s.z>ctx.TH+5||s.t>18)return'rest';
  // basket: inside the chains/tray volume
  const bd=Math.hypot(s.x-b[0],s.z-b[1]),bh=s.y-gR(b[0],b[1]);
  if(!inBasket&&bd<.34&&bh>.42&&bh<1.42){if(v<17||skid){inBasket=true;return'in'}
   if(!flightMsg){flightMsg='spit';say('Spit out!');const k=-.22;s.vx*=k;s.vz*=k;s.vy=Math.min(s.vy,0)}}
  // trees
  if(!skid&&hitCool<=0&&hag>0){let hit=null;nearTrees(s.x,s.z,(t,i)=>{if(hit)return;const dx=s.x-t.x,dz=s.z-t.z,d=Math.hypot(dx,dz);if(d>t.cr+.4)return;
    if(d<t.tr+.12&&hag<t.cb+(t.ct-t.cb)*.6){hit={t,i,trunk:true,dx,dz,d};return}
    if(hag<t.cb||hag>t.ct)return;let inside;
    if(t.kind)inside=d<t.cr*(t.ct-hag)/(t.ct-t.cb);else{const c=(t.cb+t.ct)/2,a=(t.ct-t.cb)/2;inside=(d/t.cr)**2+((hag-c)/a)**2<1}
    if(inside&&Math.random()<1-Math.exp(-(t.kind?.34:.24)*v*DT))hit={t,i,trunk:false,dx,dz,d}});
   if(hit){hitCool=.12;hitIdx=hit.i;const vh=Math.hypot(s.vx,s.vz)||1;
    if(hit.trunk){const nx=hit.dx/(hit.d||1),nz=hit.dz/(hit.d||1),dot=s.vx*nx+s.vz*nz;if(dot<0){s.vx-=2*dot*nx;s.vz-=2*dot*nz}s.vx*=.3;s.vz*=.3;s.vy=Math.min(s.vy,.5)*.3}
    else{const a=(Math.random()-.5)*Math.PI*1.3,k=.12+Math.random()*.28,c=Math.cos(a),sn=Math.sin(a),vx=s.vx*c-s.vz*sn,vz=s.vx*sn+s.vz*c;s.vx=vx*k;s.vz=vz*k;s.vy=Math.min(s.vy,0)*.4-Math.random()}
    s.phi*=.2;if(flightMsg!=='tree'){flightMsg='tree';say(hit.trunk?'Clank! Trunk':'Into the trees')}}}
  hitCool-=DT;
  // ground
  if(!skid&&hag<=0){s.y=g;const r=obReason(s.x,s.z);if(r==='Water')return'rest';
   const vh=Math.hypot(s.vx,s.vz),steep=Math.min(1,Math.abs(s.vy)/(v||1)),f=clamp(.6-steep*.9,.08,.6);s.vx*=f;s.vz*=f;s.vy=0;skid=true;if(vh*f<.3)return'rest'}
  return null}

 function trailPush(){if(!trail||trailN>=TRAILMAX)return;const p=vis(s.x,s.y,s.z),a=trail.geometry.attributes.position;a.setXYZ(trailN++,p.x,p.y,p.z);a.needsUpdate=true;trail.geometry.setDrawRange(0,trailN)}

 function endThrow(kind){state='rest';restT=0;const h=H();
  if(kind==='in'){const b=h.b.p;s.x=b[0];s.z=b[1];s.y=gR(b[0],b[1])+.62;discGroup.position.copy(vis(s.x,s.y,s.z));discTilt.rotation.set(0,0,0);
   scores[hi]=strokes;const d=strokes-h.par,nm=strokes===1?'ACE!':NAMES[d]||((d>0?'+':'')+d);holeMsg=nm;
   say(strokes===1?'ACE!':'Chains!',`${nm} · ${strokes} ${strokes===1?'throw':'throws'}`);renderScore();updHud();return}
  const r=obReason(s.x,s.z);
  if(r){strokes++;const back=lastIn||prevLie;lie=back.slice();say(r==='Water'?'Splash!':r==='Off the diorama'?'Off the table!':'Out of bounds',`+1 penalty · play from where it went out`)}
  else{lie=[s.x,s.z];const d=Math.hypot(h.b.p[0]-lie[0],h.b.p[1]-lie[1]);if(!flightMsg)say(Math.round(d)+' m to go',d<10?'Inside circle 1':'')}
  if(strokes>=h.par+MAXOVER){scores[hi]=h.par+MAXOVER;holeMsg='Picked up';say('Picked up',`Max ${h.par+MAXOVER} on this hole`);s=null;state='holed';restT=0;renderScore();return}}

 function showHoleCard(){const h=H(),last=scores.every(v=>v!=null),nx=(hi+1)%holes.length,T=total();state='card';   // a round started mid-course wraps round (shotgun start)
  if(last){const best=JSON.parse(localStorage.getItem(KEYB)||'null'),played=scores.filter(v=>v!=null).length,full=played===holes.length;
   let isBest=false;if(full&&(!best||T.d<best.d)){localStorage.setItem(KEYB,JSON.stringify({d:T.d,t:T.t,date:new Date().toISOString().slice(0,10)}));isBest=true}
   card.innerHTML=`<h2>Round complete</h2><div class="big">${T.t} <span style="font-size:36px;color:var(--acc)">${rel(T.d)}</span></div>
    <p>${played} holes · par ${holes.reduce((a,h2,i)=>a+(scores[i]!=null?h2.par:0),0)}${isBest?' · new personal best!':best?` · best ${rel(best.d)} (${esc(best.date)})`:''}</p>
    <table><tr><th>Hole</th>${holes.map(h2=>`<th>${h2.n}</th>`).join('')}</tr><tr><th>Par</th>${holes.map(h2=>`<td>${h2.par}</td>`).join('')}</tr>
    <tr><th>You</th>${holes.map((h2,i)=>`<td><span class="sc ${scores[i]!=null?scCls(scores[i],h2.par):''}">${scores[i]??'–'}</span></td>`).join('')}</tr></table>
    <div class="btns"><button type="button" id="gAgain">Play again</button><button type="button" id="gExit">Back to the map</button></div>`;
   card.classList.add('on');$('gAgain').onclick=()=>start(0);$('gExit').onclick=()=>stop();$('gAgain').focus();return}
  card.innerHTML=`<h2>Hole ${h.n}: ${esc(holeMsg)}</h2><div class="big">${scores[hi]}</div><p>Par ${h.par} · round ${rel(T.d)}</p>
   <div class="btns"><button type="button" id="gNext">Hole ${holes[nx].n} ›</button><button type="button" id="gRetry">Replay hole</button></div>`;
  card.classList.add('on');$('gNext').onclick=()=>startHole(nx);$('gRetry').onclick=()=>{scores[hi]=null;startHole(hi)};$('gNext').focus()}

 // ---------- input ----------
 const keys=new Set();
 function onKey(e,down){if(!G.active||(e.target.closest&&e.target.closest('input,select,textarea')))return;const k=e.key;
  if(k===' '||k==='Enter'){e.preventDefault();if(e.repeat)return;
   if(state==='card'){if(down){const b=card.querySelector('button');b&&b.click()}return}
   if(k===' '){down?beginCharge():release()}return}
  if(!down){keys.delete(k);return}
  keys.add(k);
  if(state!=='aim'&&state!=='charge')return;
  if(k==='ArrowUp'||k==='w'){e.preventDefault();setAngle(angle+5*Math.PI/180)}
  else if(k==='ArrowDown'||k==='s'){e.preventDefault();setAngle(angle-5*Math.PI/180)}
  else if(k==='1'||k==='2'||k==='3'){setDisc(['driver','mid','putter'][+k-1])}
  else if(k==='f'||k==='F'){hand=-hand;changed()}
  else if(k==='v'||k==='V'){view=(view+1)%3;camAim();updHud()}
  else if(k==='g'||k==='G'){guideMode={off:'short',short:'full',full:'off'}[guideMode];changed()}
  else if(k==='Escape'){stop()}}
 addEventListener('keydown',e=>onKey(e,true));addEventListener('keyup',e=>onKey(e,false));
 addEventListener('blur',()=>{keys.clear();if(state==='charge')release()});
 function setAngle(a){angle=clamp(Math.round(a*180/Math.PI/5)*5,-40,40)*Math.PI/180;changed()}
 function setDisc(k){discKey=k;discMat.color.set(disc().color);changed()}
 function changed(){placeHeld();updGuide();updHud()}
 function turn(a){const c=Math.cos(a),sn=Math.sin(a);dir=[dir[0]*c-dir[1]*sn,dir[0]*sn+dir[1]*c];placeHeld();updGuide();if(view!==2)camAim()}
 hud.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||(state!=='aim'&&state!=='charge'))return;
  if(b.dataset.disc)setDisc(b.dataset.disc);else if(b.id==='gHand'){hand=-hand;changed()}else if(b.id==='gAngM')setAngle(angle-5*Math.PI/180);else if(b.id==='gAngP')setAngle(angle+5*Math.PI/180);
  else if(b.id==='gView'){view=(view+1)%3;camAim();updHud()}else if(b.id==='gGuide'){guideMode={off:'short',short:'full',full:'off'}[guideMode];changed()}});
 for(const [id,sgn] of [['gAimL',-1],['gAimR',1]]){const b=$(id);b.addEventListener('pointerdown',e=>{e.preventDefault();aimHeld=sgn});for(const ev of['pointerup','pointerleave','pointercancel'])b.addEventListener(ev,()=>aimHeld=0)}
 const tb=$('gThrow');tb.addEventListener('pointerdown',e=>{e.preventDefault();tb.setPointerCapture(e.pointerId);beginCharge()});tb.addEventListener('pointerup',()=>release());tb.addEventListener('pointercancel',()=>release());
 // click (not drag) on the ground = aim there
 let pd=null;dom.addEventListener('pointerdown',e=>{pd={x:e.clientX,y:e.clientY,t:performance.now()}});
 dom.addEventListener('pointerup',e=>{if(!G.active||!pd||state!=='aim')return;const moved=Math.hypot(e.clientX-pd.x,e.clientY-pd.y);if(moved>6||performance.now()-pd.t>450)return;
  const p=ctx.pick(e.clientX,e.clientY);if(!p)return;const dx=p[0]-lie[0],dz=p[1]-lie[1],l=Math.hypot(dx,dz);if(l<1)return;dir=[dx/l,dz/l];placeHeld();updGuide()});
 playBtn.addEventListener('click',()=>start(ctx.selected()>=0?ctx.selected():0));

 // ---------- lifecycle ----------
 function start(i=0){ctx.stopTour();G.active=true;document.body.classList.add('playing');fx.visible=true;scores=holes.map(()=>null);
  ctx.setLines(false);controls.minDistance=1.5;card.classList.remove('on');startHole(i)}
 function stop(){G.active=false;state='idle';document.body.classList.remove('playing');fx.visible=false;card.classList.remove('on');toast.classList.remove('on');
  if(guide){fx.remove(guide);guide.geometry.dispose();guide=null}for(const t of trails){fx.remove(t);t.geometry.dispose()}trails.length=0;
  controls.minDistance=8;ctx.setLines(true);goal=null;ctx.exit()}

 G.start=start;G.stop=stop;
 // called every frame from the render loop; returns true while the game drives the camera
 G.update=function(dt){if(!G.active)return false;dt=Math.min(dt,.05);
  if(state==='charge'){chargeT+=dt;const ph=(chargeT/1.15)%2;power=ph<1?ph:2-ph;setBar(power);updGuide();$('gCarry').textContent='≈'+Math.round(carry(disc(),power,angle,hand))+' m'}
  if(state==='aim'&&(guideT+=dt)>.3){guideT=0;const r=clamp(camera.position.distanceTo(discGroup.position)*.0022,.03,.22);if(Math.abs(r-guideR)>guideR*.25)updGuide()}   // keep the guide thin as the camera moves
  if((state==='aim'||state==='charge')){const a=(keys.has('ArrowLeft')||keys.has('a')?-1:0)+(keys.has('ArrowRight')||keys.has('d')?1:0)+aimHeld;
   if(a)turn(a*dt*(keys.has('Shift')?.12:.6))}
  if(state==='flight'){let n=Math.round(dt/DT),res=null;for(let i=0;i<n&&!res;i++){res=physStep();if(!res&&!obReason(s.x,s.z)&&s.t%0.1<DT)lastIn=[s.x,s.z]}
   trailPush();const p=vis(s.x,s.y,s.z);discGroup.position.copy(p);
   const vh=Math.hypot(s.vx,s.vz);if(vh>.1)discGroup.rotation.y=Math.atan2(-s.vx,-s.vz);discTilt.rotation.set(0,0,skid?0:-s.phi);discSpin.rotation.y=-hand*s.spin;
   if(res)endThrow(res)}
  else if(state==='rest'){restT+=dt;if(restT>1.4){if(scores[hi]!=null){state='holed';restT=0}else{autoDisc();aimAtBasket();lieRing.visible=true;newLie()}}}
  else if(state==='holed'){restT+=dt;if(restT>.9)showHoleCard()}
  const sc=clamp(camera.position.distanceTo(discGroup.position)/14,1,12);discGroup.scale.setScalar(sc);
  camStep(dt);return true};
 G.relayout=()=>{if(G.active&&lie){lieRing.position.set(lie[0],hy(lie[0],lie[1])+.05,lie[1]);if(state==='aim')placeHeld();updGuide();const b=H().b.p;circle1.position.set(b[0],hy(b[0],b[1])+.06,b[1])}};
 renderScore();
 return G}
