import * as THREE from 'three';
import { PLAYER_POV, CORE_HIT_RADIUS, playerAabb, rotatedBoxIntersectsAabb, sphereIntersectsAabb, clampToRadius } from './collision.mjs';
const root=document.querySelector('#game'),$=id=>document.getElementById(id);
const scene=new THREE.Scene();scene.background=new THREE.Color(0x030611);scene.fog=new THREE.FogExp2(0x030611,.012);
const camera=new THREE.PerspectiveCamera(76,innerWidth/innerHeight,.08,420);camera.rotation.order='YXZ';
const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio,1.8));renderer.setSize(innerWidth,innerHeight);renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.25;root.appendChild(renderer.domElement);
scene.add(new THREE.HemisphereLight(0x78dfff,0x180c38,1.15));
const keyLight=new THREE.PointLight(0x42eaff,32,90);scene.add(keyLight);
const curveAt=z=>new THREE.Vector3(Math.sin(z*.009)*4+Math.sin(z*.021)*.8,Math.sin(z*.0065)*2.2+Math.cos(z*.017)*.45,-z);
const pathPoints=[];for(let z=0;z<=2600;z+=8)pathPoints.push(curveAt(z));
const path=new THREE.CatmullRomCurve3(pathPoints,false,'catmullrom',.18);
const cable=new THREE.Mesh(new THREE.TubeGeometry(path,1800,5.4,32,false),new THREE.MeshStandardMaterial({color:0x0a1930,metalness:.48,roughness:.36,side:THREE.BackSide,emissive:0x071a32,emissiveIntensity:.8}));scene.add(cable);
const inner=new THREE.Mesh(new THREE.TubeGeometry(path,1800,5.15,32,false),new THREE.MeshBasicMaterial({color:0x071124,side:THREE.BackSide}));scene.add(inner);
const frameAt=z=>{const t=path.getTangentAt(Math.min(.9999,z/2600)).normalize();let right=new THREE.Vector3().crossVectors(t,new THREE.Vector3(0,1,0)).normalize();if(right.length()<.1)right.set(1,0,0);const up=new THREE.Vector3().crossVectors(right,t).normalize();return{p:curveAt(z),t,right,up}};
const ribs=new THREE.Group();scene.add(ribs);const ribGeo=new THREE.TorusGeometry(5.27,.035,6,48);for(let z=10;z<2600;z+=13){const f=frameAt(z),m=new THREE.Mesh(ribGeo,new THREE.MeshBasicMaterial({color:z%52===10?0x1b9cb9:0x24375c,transparent:true,opacity:.42}));m.position.copy(f.p);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),f.t);ribs.add(m)}
// Four luminous conductor filaments run along the inside of the cable.
for(let i=0;i<4;i++){const a=i*Math.PI/2+.35,pts=[];for(let z=0;z<=2600;z+=8){const f=frameAt(z);pts.push(f.p.clone().addScaledVector(f.right,Math.cos(a)*4.88).addScaledVector(f.up,Math.sin(a)*4.88))}const c=new THREE.CatmullRomCurve3(pts);scene.add(new THREE.Mesh(new THREE.TubeGeometry(c,1800,.045,6,false),new THREE.MeshBasicMaterial({color:[0x34eaff,0xff4bd8,0x9b78ff,0x54ffbb][i],toneMapped:false})))}
const glow=new THREE.PointLight(0x25cfff,9,40);scene.add(glow);
const player={x:0,y:0,targetX:0,targetY:0,z:0,inv:0};
let objects=[],cores=[],score=0,best=Number(localStorage.getItem('nd-best')||0),running=false,last=0,elapsed=0,spawn=0,coreSpawn=0;
let hitboxDebug=false;
const povDebug=new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(PLAYER_POV.halfWidth*2,PLAYER_POV.halfHeight*2,PLAYER_POV.halfDepth*2)),
  new THREE.LineBasicMaterial({color:0x75ffad,transparent:true,opacity:.95,depthTest:false})
);
povDebug.visible=false;
povDebug.renderOrder=20;
scene.add(povDebug);
function setHitboxDebug(enabled=!hitboxDebug){
  hitboxDebug=enabled;
  povDebug.visible=enabled;
  for(const o of objects)if(o.collider)o.collider.visible=enabled;
  for(const c of cores)if(c.collider)c.collider.visible=enabled&&!c.taken;
  const button=$('debugToggle');
  if(button){button.textContent='HITBOXES: '+(enabled?'ON':'OFF');button.setAttribute('aria-pressed',String(enabled));}
}
$('best').textContent=String(best).padStart(4,'0');
const mat=(color,emissive=color)=>new THREE.MeshStandardMaterial({color,emissive,emissiveIntensity:1.5,metalness:.35,roughness:.28});
function packetTexture(label,color){const c=document.createElement('canvas');c.width=512;c.height=256;const x=c.getContext('2d');x.fillStyle='#07162b';x.fillRect(0,0,512,256);x.strokeStyle=color;x.lineWidth=10;x.strokeRect(8,8,496,240);x.fillStyle=color;x.font='bold 42px monospace';x.textAlign='center';x.fillText(label,256,112);x.font='bold 22px monospace';x.fillStyle='#d4f6ff';x.fillText('DATA STREAM // '+(label==='SYNC'?'SLOW':'INCOMING'),256,164);return new THREE.CanvasTexture(c)}
const labels=['PING','SYNC','HTTP','0101','VOICE','STREAM','PACKET','DNS'];
function makePacket(z){const label=labels[Math.floor(Math.random()*labels.length)],fast=Math.random()<.43,w=rand(1.35,2.3),h=rand(.8,1.4),d=rand(.55,1.1);const g=new THREE.Group();const body=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat(fast?0x6b244d:0x164c68,fast?0xff278e:0x21dfff));g.add(body);const face=new THREE.Mesh(new THREE.PlaneGeometry(w*.92,h*.88),new THREE.MeshBasicMaterial({map:packetTexture(label,fast?'#ff61c8':'#67f5ff')}));face.position.z=d/2+.008;g.add(face);const edge=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w,h,d)),new THREE.LineBasicMaterial({color:fast?0xff66ca:0x5cf6ff}));g.add(edge);
const collider=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w,h,d)),new THREE.LineBasicMaterial({color:fast?0xff3f91:0xffb45e,transparent:true,opacity:.98,depthTest:false}));
collider.visible=hitboxDebug;collider.renderOrder=21;g.add(collider);
const x=THREE.MathUtils.randFloat(-3.2,3.2),y=THREE.MathUtils.randFloat(-2.8,2.8);
objects.push({g,z,x,y,w,h,d,fast,speed:fast?THREE.MathUtils.randFloat(21,31):THREE.MathUtils.randFloat(7,12),label,collider});
scene.add(g);placeObject(objects[objects.length-1])}
function makeCore(z){
const g=new THREE.Group(),o=new THREE.Mesh(new THREE.IcosahedronGeometry(.32,1),new THREE.MeshBasicMaterial({color:0x9bfff0,wireframe:true}));
g.add(o);
const halo=new THREE.Mesh(new THREE.TorusGeometry(.52,.035,8,24),new THREE.MeshBasicMaterial({color:0x5cf6ff}));
g.add(halo);
const collider=new THREE.Mesh(
  new THREE.SphereGeometry(CORE_HIT_RADIUS,16,12),
  new THREE.MeshBasicMaterial({color:0xffe36e,wireframe:true,transparent:true,opacity:.9,depthTest:false})
);
collider.visible=hitboxDebug;collider.renderOrder=22;g.add(collider);
const x=THREE.MathUtils.randFloat(-3.2,3.2),y=THREE.MathUtils.randFloat(-2.8,2.8);
cores.push({g,z,x,y,collider});scene.add(g);placeObject(cores[cores.length-1])
}
function placeObject(o){const f=frameAt(Math.min(2590,o.z)),p=f.p.clone().addScaledVector(f.right,o.x).addScaledVector(f.up,o.y);o.g.position.copy(p);o.g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(f.right,f.up,f.t.clone().negate()))}
function rand(a,b){return a+Math.random()*(b-a)}
function clear(){for(const o of [...objects,...cores])scene.remove(o.g);objects=[];cores=[]}
function start(){clear();score=0;elapsed=0;spawn=.5;coreSpawn=2;player.z=0;player.x=0;player.y=0;player.targetX=0;player.targetY=0;running=true;$('overlay').hidden=true;last=performance.now();requestAnimationFrame(loop)}
$('start').addEventListener('click',start);
function finish(){running=false;best=Math.max(best,Math.floor(score));localStorage.setItem('nd-best',String(best));$('best').textContent=String(best).padStart(4,'0');$('desc').textContent='Connection lost. You transmitted '+Math.floor(score)+' data points. Your best run is '+best+'. Re-enter the cable and beat it.';$('localSave').textContent='PERSONAL BEST SAVED LOCALLY';$('start').textContent='RECONNECT';$('overlay').hidden=false}
const dirs={left:[-1,0],right:[1,0],up:[0,1],down:[0,-1]};
function move(dir){
if(!running)return;
const d=dirs[dir];
const next=clampToRadius(player.targetX+d[0]*1.7,player.targetY+d[1]*1.55);
player.targetX=next.x;player.targetY=next.y
}
addEventListener('keydown',e=>{
const k=e.key.toLowerCase();
if(k==='h'){e.preventDefault();setHitboxDebug();return}
const map={arrowleft:'left',a:'left',arrowright:'right',d:'right',arrowup:'up',w:'up',arrowdown:'down',s:'down'};
if(map[k]){e.preventDefault();move(map[k])}
});
$('debugToggle').addEventListener('click',()=>setHitboxDebug());
document.querySelectorAll('[data-move]').forEach(b=>{let timer;const d=b.dataset.move;b.addEventListener('pointerdown',e=>{e.preventDefault();move(d);timer=setInterval(()=>move(d),140)});['pointerup','pointercancel','pointerleave'].forEach(n=>b.addEventListener(n,()=>clearInterval(timer)))});
function update(dt){elapsed+=dt;const difficulty=1+elapsed/45;const travel=13+Math.min(13,elapsed*.12);player.z+=travel*dt;player.x+=(player.targetX-player.x)*Math.min(1,dt*8);player.y+=(player.targetY-player.y)*Math.min(1,dt*8);score+=dt*(12+Math.floor(elapsed/20)*2);
spawn-=dt;if(spawn<=0){makePacket(player.z+rand(105,155));spawn=Math.max(.34,rand(1.0,1.7)/Math.min(2.2,difficulty))}
coreSpawn-=dt;if(coreSpawn<=0){makeCore(player.z+rand(65,100));coreSpawn=rand(3,5)}
const povBox=playerAabb(player);
for(const o of objects){
o.g.rotation.z+=dt*(o.fast?1.1:.3);
if(rotatedBoxIntersectsAabb(povBox,{...o,rotationZ:o.g.rotation.z})){finish();return}
}
for(const c of cores){
c.g.rotation.x+=dt*1.2;c.g.rotation.y+=dt*1.7;
if(!c.taken&&sphereIntersectsAabb({x:c.x,y:c.y,z:c.z},CORE_HIT_RADIUS,povBox)){
c.taken=true;score+=150;scene.remove(c.g)
}
}
objects=objects.filter(o=>{if(o.z<player.z-12){scene.remove(o.g);return false}return true});cores=cores.filter(c=>{if(c.taken||c.z<player.z-8){scene.remove(c.g);return false}return true});
const f=frameAt(povBox.center.z);
const pos=f.p.clone().addScaledVector(f.right,povBox.center.x).addScaledVector(f.up,povBox.center.y);
camera.position.copy(pos);camera.up.copy(f.up);camera.lookAt(pos.clone().addScaledVector(f.t,12));const cameraRoll=-Math.sin(elapsed*.4)*.035;camera.rotateZ(cameraRoll);
const povRotation=new THREE.Matrix4().makeBasis(f.right,f.up,f.t.clone().negate());
povDebug.position.copy(pos);povDebug.quaternion.setFromRotationMatrix(povRotation);povDebug.rotateZ(cameraRoll);
keyLight.position.copy(pos);glow.position.copy(pos);
$('score').textContent=String(Math.floor(score)).padStart(4,'0');$('speed').textContent=(travel/13).toFixed(1)+'×'}
function loop(now){if(!running)return;const dt=Math.min(.04,(now-last)/1000||0);last=now;update(dt);if(running){renderer.render(scene,camera);requestAnimationFrame(loop)}}
function resize(){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)}addEventListener('resize',resize);
renderer.render(scene,camera);
