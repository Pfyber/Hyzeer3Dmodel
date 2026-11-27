// Disc flight model (pure, no three.js) – arcade-ish but shaped like real flight numbers.
// Units: metres, seconds. x = east, z = south, y = up. "mirror" = +1 for right-hand backhand (fades left),
// −1 for right-hand forehand / left-hand backhand (fades right).
//
// Per step: drag ∝ v², lift ∝ (v / rated speed)^0.87 (more when descending = glide), bank angle φ rolls
// right at high speed (turn) and left at low speed (fade); lift tilted by φ pushes the disc sideways.
// Constants were fitted on flat ground: full power ≈ driver 115 m, mid 85 m, putter 55 m (see docs/05-viewer.md).
export const DISCS={
 driver:{key:'driver',name:'Driver',v:27,glide:5,turn:-1.2,fade:2,cd:.0060,color:'#e8452c'},
 mid:{key:'mid',name:'Midrange',v:20,glide:4,turn:-.5,fade:1,cd:.0066,color:'#2f8fe0'},
 putter:{key:'putter',name:'Putter',v:14,glide:3,turn:0,fade:1,cd:.0075,color:'#a05fe8'},
};
export const G=9.81;

/** dir: unit [ax, az] on the ground; power 0..1; angle: release angle in rad (+ = hyzer). */
export function launch(disc,x,y,z,dir,power,angle,mirror){
 const v0=disc.v*(.32+.68*power),loft=(8.5+(1-power)*9.7)*Math.PI/180,vh=v0*Math.cos(loft);   // soft throws are lofted (putts)
 return{x,y,z,vx:dir[0]*vh,vy:v0*Math.sin(loft),vz:dir[1]*vh,phi:-mirror*angle,t:0,spin:0}}

export function aero(s,disc,mirror,dt){
 const v=Math.hypot(s.vx,s.vy,s.vz)||1e-6,r=v/disc.v,vh=Math.hypot(s.vx,s.vz)||1e-6,hx=s.vx/vh,hz=s.vz/vh;
 s.phi+=dt*mirror*(-disc.turn*.45*Math.max(0,r-.8)-disc.fade*.3*Math.max(0,.86-r)*(1+Math.max(0,.5-r)*2));
 s.phi=Math.max(-1.25,Math.min(1.25,s.phi));
 let L=1.05*G*(1+(disc.glide-4)*.05)*Math.min(1.12,Math.pow(r,.87));
 L*=1+Math.max(0,Math.min(.5,-s.vy/v))*1.48;                      // glide: lift grows as it starts to fall
 const lat=.55*L*Math.sin(s.phi),ay=L*Math.cos(s.phi)-G,k=disc.cd*v;
 s.vx+=(-k*s.vx+lat*-hz)*dt;s.vz+=(-k*s.vz+lat*hx)*dt;s.vy+=(-k*s.vy+ay)*dt;
 s.x+=s.vx*dt;s.y+=s.vy*dt;s.z+=s.vz*dt;s.t+=dt;s.spin+=dt*(10+v*1.5)}

/** Flat-ground carry for a throw (used for the HUD "≈ 64 m" hint). */
export function carry(disc,power,angle=0,mirror=1){
 const s=launch(disc,0,1.2,0,[0,-1],power,angle,mirror);while(s.y>0&&s.t<15)aero(s,disc,mirror,1/60);return Math.hypot(s.x,s.z)}
