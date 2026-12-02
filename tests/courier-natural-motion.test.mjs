import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createDemo} from '../js/core/demo.js';
import {poseAt,point} from '../js/core/animation.js';

function sole(pose,side){
  const foot=pose.bones[`foot-${side}`];
  return foot ? {heel:point(foot.world,-10,7),toe:point(foot.world,24,7)}
    : {heel:point(pose.bones[`shin-${side}`].world,40,10),toe:point(pose.bones[`shin-${side}`].world,40,-24)};
}
const center=f=>({x:(f.heel.x+f.toe.x)/2,y:(f.heel.y+f.toe.y)/2});
const floor=p=>p.canvas.height*p.canvas.pivotY;

for(const [fixture,load] of Object.entries({template:createDemo,'shipped project':()=>JSON.parse(readFileSync(new URL('../library/miko-courier.json',import.meta.url),'utf8'))})){
test(`${fixture}: idle breathes while both soles stay on the floor`,()=>{
  const p=load(),clip=p.animations.find(a=>a.id==='idle');
  for(let i=0;i<=120;i++)for(const side of ['front','back']){
    const f=sole(poseAt(p,'idle',clip.duration*i/120,{wrap:false}),side);
    for(const q of [f.heel,f.toe])assert.ok(Math.abs(q.y-floor(p))<=.25,`idle ${side}: sole ${q.y.toFixed(2)} vs floor ${floor(p)}`);
  }
});

for(const id of ['walk','run']){
  test(`${fixture} ${id}: planted feet stay flat and grounded during stance`,()=>{
    const p=load(),a=p.animations.find(a=>a.id===id),duty=a.locomotion?.stanceFraction??(id==='walk'?.62:.38);
    for(const side of ['front','back'])for(let i=0;i<=80;i++){
      const phase=.02+(duty-.04)*i/80,offset=side==='front'?0:.5,time=((phase-offset+1)%1)*a.duration;
      const f=sole(poseAt(p,id,time,{wrap:false}),side);
      for(const q of [f.heel,f.toe])assert.ok(Math.abs(q.y-floor(p))<=.25,`${id} ${side} phase=${phase.toFixed(3)} sole=${q.y.toFixed(2)}`);
    }
  });
  test(`${fixture} ${id}: arms oppose the legs instead of swinging on the same side`,()=>{
    const p=load(),a=p.animations.find(a=>a.id===id);let checked=0;
    for(let i=0;i<96;i++){
      const pose=poseAt(p,id,a.duration*i/96,{wrap:false});
      const feet=['front','back'].map(side=>center(sole(pose,side)).x-pose.bones[`leg-${side}`].origin.x);
      const hands=['front','back'].map(side=>pose.bones[`hand-${side}`].end.x-pose.bones[`arm-${side}`].origin.x);
      const legDifference=feet[0]-feet[1],armDifference=hands[0]-hands[1];
      if(Math.abs(legDifference)<4||Math.abs(armDifference)<3)continue;
      checked++;assert.ok(legDifference*armDifference<0,`${id} t=${(a.duration*i/96).toFixed(3)}: same-side arm and leg swing`);
    }
    assert.ok(checked>20,'The test must observe actual arm and leg movement.');
  });
}

test(`${fixture}: attack transfers weight without sliding the supporting back foot`,()=>{
  const p=load(),a=p.animations.find(a=>a.id==='attack'),start=center(sole(poseAt(p,'attack',0,{wrap:false}),'back'));
  const hipXs=[];
  for(let i=0;i<=120;i++){
    const pose=poseAt(p,'attack',a.duration*i/120,{wrap:false}),f=sole(pose,'back'),c=center(f);
    assert.ok(Math.hypot(c.x-start.x,c.y-start.y)<=.25,`attack: rear foot slides ${Math.hypot(c.x-start.x,c.y-start.y).toFixed(2)} px`);
    hipXs.push(pose.bones.hips.origin.x);
  }
  assert.ok(Math.max(...hipXs)-Math.min(...hipXs)>4,'The body should actually transfer weight.');
});

test(`${fixture}: jump keeps both feet grounded during anticipation and landing absorption`,()=>{
  const p=load();
  for(const [start,end] of [[0,.18],[.82,1.1]])for(let i=0;i<=60;i++)for(const side of ['front','back']){
    const time=start+(end-start)*i/60,f=sole(poseAt(p,'jump',time,{wrap:false}),side);
    for(const q of [f.heel,f.toe])assert.ok(Math.abs(q.y-floor(p))<=.25,`jump t=${time.toFixed(3)} ${side}: support foot at ${q.y.toFixed(2)}`);
  }
});

for(const id of ['walk','run'])test(`${fixture} ${id}: stance cancels actor movement without foot sliding`,()=>{
  const p=load(),a=p.animations.find(a=>a.id===id),{stanceFraction,speed}=a.locomotion;
  for(const side of ['front','back']){
    let min=Infinity,max=-Infinity;
    for(let i=0;i<=80;i++){
      const phase=.02+(stanceFraction-.04)*i/80,offset=side==='front'?0:.5,time=((phase-offset+1)%1)*a.duration;
      const foot=center(sole(poseAt(p,id,time,{wrap:false}),side)),world=foot.x+speed*phase*a.duration;
      min=Math.min(min,world);max=Math.max(max,world);
    }
    assert.ok(max-min<.25,`${id} ${side}: planted foot slides ${(max-min).toFixed(3)} px in world space`);
  }
});

test(`${fixture}: elbows and knees stay within human bending directions`,()=>{
  const p=load();
  for(const a of p.animations)for(let i=0;i<=120;i++){
    const pose=poseAt(p,a.id,a.duration*i/120,{wrap:false});
    for(const side of ['front','back']){
      const elbow=pose.bones[`hand-${side}`].local.rotation,knee=pose.bones[`shin-${side}`].local.rotation;
      assert.ok(elbow>=-145&&elbow<=0,`${a.id}: elbow hyperextends at ${elbow}`);
      assert.ok(knee>=0&&knee<=135,`${a.id}: knee hyperextends at ${knee}`);
    }
  }
});

test(`${fixture}: loop end poses join without a position or rotation jump`,()=>{
  const p=load();
  for(const a of p.animations.filter(a=>a.loop)){
    const start=poseAt(p,a.id,0,{wrap:false}),end=poseAt(p,a.id,a.duration,{wrap:false});
    for(const b of p.bones)for(let i=0;i<6;i++)assert.ok(Math.abs(start.bones[b.id].world[i]-end.bones[b.id].world[i])<1e-6,`${a.id}: seam on ${b.id}`);
  }
});

test(`${fixture}: visible weapon grip remains in the hand throughout the attack`,()=>{
  const p=load(),a=p.animations.find(a=>a.id==='attack'),grip=p.attachments.sword.shapes.at(-1);let checked=0;
  for(let i=0;i<=120;i++){
    const pose=poseAt(p,'attack',a.duration*i/120,{wrap:false});if(pose.slots.weapon.opacity<.5)continue;
    const actual=point(pose.bones.weapon.world,grip.x+grip.width/2,grip.y+grip.height/2),hand=pose.bones['hand-front'].end;
    assert.ok(Math.hypot(actual.x-hand.x,actual.y-hand.y)<.1,'Weapon slips out of the hand');checked++;
  }
  assert.ok(checked>40);
});
}
