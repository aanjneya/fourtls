import React,{useEffect,useRef} from 'react'
import * as THREE from 'three'
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {imp,partName} from './logic.mjs'
function makeComponent(mid){
 const root=new THREE.Group()
 const mat=(color,metalness=.7,roughness=.29)=>new THREE.MeshStandardMaterial({color,metalness,roughness})
 const silver=mat('#b4c3df',.72,.31),titanium=mat('#657a9d'),black=mat('#25365a',.6,.24),cobalt=mat('#395af8',.36,.18),gold=mat('#f9b250',.88,.32)
 function add(geo,m,x=0,y=0,z=0){
  const piece=new THREE.Mesh(geo,m);piece.position.set(x,y,z);root.add(piece);return piece
 }
 function ring(r,t,y,m){add(new THREE.TorusGeometry(r,t,12,100),m,0,y,0).rotation.x=Math.PI/2}
 function drum(rad,h,y,m){add(new THREE.CylinderGeometry(rad,rad,h,96),m,0,y,0)}
 if(mid===imp||mid.endsWith('007')){
  drum(1.34,.1,-.28,black);drum(1.39,.12,-.17,titanium);drum(1.35,.04,-.093,silver)
  ring(1.36,.028,-.08,silver);ring(1.34,.026,-.26,cobalt);ring(1.12,.025,-.345,titanium)
  for(let i=0;i<11;i++){
    let obj=new THREE.Shape()
    obj.moveTo(.27,-.06);obj.bezierCurveTo(.8,.22,1.10,.08,1.325,-.34)
    obj.lineTo(1.265,-.376);obj.bezierCurveTo(.89,-.04,.81,-.02,.31,-.18);obj.closePath()
    const blade=new THREE.ExtrudeGeometry(obj,{depth:.47,steps:2,bevelSegments:4,bevelSize:.022,bevelThickness:.025,curveSegments:26})
    const attr=blade.attributes.position
    for(let n=0;n<attr.count;n++){
      const radius=Math.hypot(attr.getX(n),attr.getY(n))
      attr.setZ(n,attr.getZ(n)*(.57+Math.pow(1.37-radius,2)*.7))
    }
    blade.rotateX(-Math.PI/2);blade.computeVertexNormals()
    const m=add(blade,mid===imp?silver:titanium,0,-.077);m.rotation.y=i*Math.PI*2/11
  }
  add(new THREE.CylinderGeometry(.31,.53,.52,96),silver,0,.19)
  drum(.324,.11,.47,titanium);ring(.316,.023,.523,silver);drum(.23,.045,.53,black);ring(.213,.022,.56,cobalt);drum(.135,.02,.568,titanium)
  add(new THREE.CylinderGeometry(.077,.077,.025,6),black,0,.58)
 }else{
   add(new RoundedBoxGeometry(2.35,.16,1.8,3,.065),black)
   add(new RoundedBoxGeometry(2.27,.1,1.73,3,.038),cobalt,0,.095)
   for(let i=0;i<19;i++){for(let side of [-1,1]) add(new THREE.BoxGeometry(.061,.035,.18),gold,(i-9)*.113,.145,.765*side)}
   for(let j=0;j<3;j++)for(let i=0;i<4;i++){const m=add(new RoundedBoxGeometry(.45,.11,.32,2,.02),j===1?titanium:black,(i-1.5)*.51,.19,(j-1)*.43)}
   add(new RoundedBoxGeometry(.8,.15,.8,4,.07),silver,0,.29);add(new RoundedBoxGeometry(.69,.06,.69,4,.055),titanium,0,.37)
 }
 return root
}
export default function Part({mid}){
 const host=useRef()
 useEffect(()=>{
 let div=host.current,r
 try{r=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'})}catch{return}
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(29,1,.1,100)
 camera.position.set(1.6,3.8,5.25);camera.lookAt(0,0,0)
 const pmrem=new THREE.PMREMGenerator(r),room=new RoomEnvironment()
 const environment=pmrem.fromScene(room,.05)
 scene.environment=environment.texture;scene.environmentIntensity=.94
 const comp=makeComponent(mid)
 comp.rotation.x=.22;comp.rotation.z=-.29;scene.add(comp)
 for(let [x,y,z,lum,col] of [[4,6,3,2.4,0xffffff],[-3,1,-2,4.7,0x829aff],[0,2,6,1.5,0xd4e7ff]]){
  const l=new THREE.DirectionalLight(col,lum);l.position.set(x,y,z);scene.add(l)
 }
 r.toneMapping=THREE.ACESFilmicToneMapping;r.toneMappingExposure=.89
 r.setPixelRatio(Math.min(2,devicePixelRatio))
 div.appendChild(r.domElement);div.classList.add('ready')
 const resize=()=>{let w=div.clientWidth,h=div.clientHeight;r.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix()}
 const obs=new ResizeObserver(resize);obs.observe(div);resize()
 let id,prev=0,grab=false,startX=0,turn=0
 const move=e=>{if(grab){comp.rotation.y=turn+(e.clientX-startX)*.013}}
 div.onpointerdown=e=>{grab=true;startX=e.clientX;turn=comp.rotation.y;div.setPointerCapture(e.pointerId)}
 div.onpointerup=div.onpointercancel=()=>grab=false;div.onpointermove=move
 const quiet=matchMedia('(prefers-reduced-motion: reduce)').matches
 const animate=t=>{id=requestAnimationFrame(animate);if(t-prev<29||document.hidden)return
 if(!grab&&!quiet){comp.rotation.y+=Math.min(50,t-prev)*.00026;comp.rotation.x=.2+.09*Math.sin(t*.00065)}
 prev=t;r.render(scene,camera)}
 id=requestAnimationFrame(animate)
 return()=>{cancelAnimationFrame(id);obs.disconnect();comp.traverse(m=>{m.geometry?.dispose();m.material?.dispose()});room.dispose();pmrem.dispose();environment.dispose();r.dispose();r.domElement.remove();div.classList.remove('ready')}
 },[mid])
 return <div className="partObj" ref={host} title="Illustrative geometry · drag to turn"><svg width="155" height="155" viewBox="-80 -80 160 160" fill="none" stroke="#cfddff" strokeWidth="1.5"><circle r="69"/><circle r="65"/><circle r="18"/><circle r="9"/>{Array.from({length:11},(_,i)=><path key={i} d="M17 0Q41 -3 56 33Q31 10 14 10Z" transform={'rotate('+i*360/11+')'}/>)}</svg></div>
}
