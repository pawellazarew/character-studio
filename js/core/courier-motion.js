import {clamp,sample,setKey} from './animation.js';

const TAU=Math.PI*2,DEG=180/Math.PI;
const smooth=u=>u*u*(3-2*u);
const mix=(a,b,u)=>a+(b-a)*u;
const at=(poses,t,column)=>sample(poses.map(p=>({t:p[0],v:p[column],ease:p.ease||'smooth'})),t,poses[0][column]);

// Bake joint angles from an ankle target; the editor still receives ordinary keys.
export function solveCourierLeg(dx,dy,upper=37,lower=35){
  const distance=clamp(Math.hypot(dx,dy),Math.abs(upper-lower)+.001,upper+lower-.001);
  const direction=Math.atan2(dy,dx);
  const offset=Math.acos(clamp((upper*upper+distance*distance-lower*lower)/(2*upper*distance),-1,1));
  const knee=Math.PI-Math.acos(clamp((upper*upper+lower*lower-distance*distance)/(2*upper*lower),-1,1));
  return {thigh:(direction-offset)*DEG,knee:knee*DEG};
}

function cycleFoot(phase,{stanceFraction,halfStride,lift}){
  phase=((phase%1)+1)%1;
  if(phase<stanceFraction)return {travel:halfStride-2*halfStride*phase/stanceFraction,y:-7,angle:0};
  const u=(phase-stanceFraction)/(1-stanceFraction),u2=u*u,u3=u2*u;
  // Retract at touchdown and continue backwards at toe-off without a velocity jump.
  const tangent=-2*halfStride*(1-stanceFraction)/stanceFraction;
  const travel=(2*u3-3*u2+1)*(-halfStride)+(u3-2*u2+u)*tangent+(-2*u3+3*u2)*halfStride+(u3-u2)*tangent;
  return {travel,y:-7-lift*Math.sin(Math.PI*u)**2,angle:-18*Math.sin(Math.PI*u)**2};
}

export function applyCourierMotion(project){
  project.animations=[];
  const make=(id,name,duration,loop=true)=>{
    const clip={id,name,duration,loop,fps:24,bones:{},slots:{},events:[]};project.animations.push(clip);return clip;
  };
  const write=(clip,t,p)=>{
    const put=(id,ch,v)=>setKey(clip,id,ch,t,v,'linear');
    put('root','y',270);
    put('hips','x',p.hipX||0);put('hips','y',p.hipY);
    put('body','rotation',p.body);put('head','rotation',(p.headWorld||0)-p.body);
    for(const side of ['front','back']){
      const foot=p.feet[side],hipX=(p.hipX||0)+(side==='front'?10:-10);
      const angles=solveCourierLeg(foot.x-hipX,foot.y-p.hipY);
      put(`leg-${side}`,'rotation',angles.thigh);put(`shin-${side}`,'rotation',angles.knee);
      put(`foot-${side}`,'rotation',foot.angle-angles.thigh-angles.knee);
      const arm=p.arms[side];put(`arm-${side}`,'rotation',arm.upper-p.body);put(`hand-${side}`,'rotation',arm.elbow);
    }
    put('scarf','rotation',(p.scarfWorld??85)-p.body);
    const arm=p.arms.front;put('weapon','rotation',(p.bladeAngle??30)+90-arm.upper-arm.elbow);
    setKey(clip,'shadow','opacity',t,.12*(1-clamp(p.height||0,0,70)/100),'linear',true);
  };
  const bake=(clip,fn)=>{
    const samples=Math.ceil(clip.duration*120);
    for(let i=0;i<=samples;i++){const t=clip.duration*i/samples;write(clip,t,fn(t,i/samples));}
  };
  const planted={front:{x:10,y:-7,angle:0},back:{x:-10,y:-7,angle:0}};
  const idle=make('idle','Ожидание',2.4);
  bake(idle,(_,phase)=>{const s=Math.sin(TAU*phase),body=-90+s*.8;return {hipX:s*.35,hipY:-78+s*.45,body,headWorld:-s*.4,feet:planted,
    arms:{front:{upper:85+s*1.4,elbow:-12-s*1.2},back:{upper:87+s,elbow:-14}},scarfWorld:85+Math.sin(TAU*phase-.4)*2};});
  setKey(idle,'eyes','attachment',0,'face','step',true);setKey(idle,'eyes','attachment',1.8,'blink','step',true);setKey(idle,'eyes','attachment',1.92,'face','step',true);

  for(const spec of [
    {id:'walk',name:'Ходьба',duration:1,stanceFraction:.62,halfStride:18,lift:14,armSwing:23,elbow:-18,lean:4},
    {id:'run',name:'Бег',duration:.64,stanceFraction:.38,halfStride:22,lift:26,armSwing:43,elbow:-65,lean:12}
  ]){
    const clip=make(spec.id,spec.name,spec.duration);
    clip.locomotion={stanceFraction:spec.stanceFraction,speed:2*spec.halfStride/(spec.stanceFraction*spec.duration),halfStride:spec.halfStride};
    bake(clip,(_,phase)=>{
      const front=cycleFoot(phase,spec),back=cycleFoot(phase+.5,spec),body=-90+spec.lean+Math.sin(TAU*phase*2)*.8;
      const hipY=spec.id==='walk'?-76+Math.cos(TAU*phase*2):-73-1.5*Math.cos(TAU*2*(phase-.44));
      return {hipX:0,hipY,body,headWorld:spec.lean*.15,feet:{front:{x:10+front.travel,y:front.y,angle:front.angle},back:{x:-10+back.travel,y:back.y,angle:back.angle}},
        arms:{front:{upper:90+spec.armSwing*front.travel/spec.halfStride,elbow:spec.elbow},back:{upper:90+spec.armSwing*back.travel/spec.halfStride,elbow:spec.elbow}},
        scarfWorld:(spec.id==='walk'?123:151)+Math.sin(TAU*phase-.7)*5};
    });
    clip.events=[{t:0,name:'footstep'},{t:spec.duration*.5,name:'footstep'}];
  }

  const jump=make('jump','Прыжок',1.1,false);
  // t, pelvis height, pelvis shift, torso, upper arm, elbow, tuck
  const jumpPoses=[[0,-78,0,-90,85,-12,0],[.10,-62,-4,-81,123,-35,0],[.20,-78,2,-86,65,-35,0],[.50,-76,0,-91,-35,-38,1],[.80,-78,1,-88,55,-35,0],[.90,-62,-3,-80,95,-35,0],[1.1,-78,0,-90,85,-12,0]];
  bake(jump,t=>{
    const airborne=t>.2&&t<.8,u=clamp((t-.2)/.6,0,1),height=airborne?4*42*u*(1-u):0,tuck=at(jumpPoses,t,6),body=at(jumpPoses,t,3);
    const feet={front:{x:10+8*tuck,y:-7-height-24*tuck,angle:-12*tuck},back:{x:-10-6*tuck,y:-7-height-16*tuck,angle:-19*tuck}};
    return {hipX:at(jumpPoses,t,2),hipY:at(jumpPoses,t,1)-height,body,headWorld:0,feet,height,
      arms:{front:{upper:at(jumpPoses,t,4),elbow:at(jumpPoses,t,5)},back:{upper:at(jumpPoses,t,4)+3,elbow:at(jumpPoses,t,5)-2}},scarfWorld:100+45*tuck};
  });
  jump.events=[{t:.2,name:'takeoff'},{t:.8,name:'land'}];

  const attack=make('attack','Атака',.8,false);
  // t, pelvis shift, pelvis height, torso, front upper arm, elbow, blade angle, back upper arm
  const attackPoses=[[0,0,-78,-90,85,-12,30,87],[.08,-2,-76,-92,125,-105,-75,100],[.18,-3,-75,-102,-20,-90,-100,125],[.29,6,-75,-80,50,-65,30,115],[.38,9,-74,-78,75,-40,45,105],[.52,3,-76,-87,100,-55,20,95],[.68,0,-78,-90,125,-105,-75,90],[.8,0,-78,-90,85,-12,30,87]];
  attackPoses[2].ease='easeIn';attackPoses[3].ease='easeOut';
  bake(attack,t=>{
    let x=30,lift=0,angle=0;
    if(t<.18){const u=t/.18;x=mix(10,30,smooth(u));lift=9*Math.sin(Math.PI*u)**2;angle=-12*Math.sin(Math.PI*u)**2;}
    if(t>.58){const u=(t-.58)/.22;x=mix(30,10,smooth(u));lift=6*Math.sin(Math.PI*u)**2;angle=-10*Math.sin(Math.PI*u)**2;}
    const body=at(attackPoses,t,3);
    return {hipX:at(attackPoses,t,1),hipY:at(attackPoses,t,2),body,headWorld:(body+90)*.2,feet:{front:{x,y:-7-lift,angle},back:planted.back},
      arms:{front:{upper:at(attackPoses,t,4),elbow:at(attackPoses,t,5)},back:{upper:at(attackPoses,t,7),elbow:-18}},bladeAngle:at(attackPoses,t,6),scarfWorld:95+(body+90)*1.2};
  });
  setKey(attack,'weapon','opacity',0,0,'step',true);setKey(attack,'weapon','opacity',.095,1,'step',true);setKey(attack,'weapon','opacity',.69,0,'step',true);
  attack.events=[{t:.29,name:'hit'}];
  project.motionProfile='courier-grounded-v1';
  return project;
}
