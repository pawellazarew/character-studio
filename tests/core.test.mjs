import test from 'node:test';
import assert from 'node:assert/strict';
import {sample,ease,poseAt,point,inversePoint,setKey,exportTimes} from '../js/core/animation.js';
import {createDemo} from '../js/core/demo.js';
import {validateProject,assertProject} from '../js/core/model.js';
import {planAtlas,godotResources} from '../js/core/export.js';
import {crc32,zipFiles} from '../js/core/zip.js';

test('numeric and discrete interpolation preserve exact key poses',()=>{
  const keys=[{t:0,v:0,ease:'linear'},{t:.5,v:12,ease:'step'},{t:1,v:40}];
  assert.equal(sample(keys,.25,99),6);assert.equal(sample(keys,.5,99),12);assert.equal(sample(keys,.99,99),12);assert.equal(sample(keys,1,99),40);
  assert.equal(sample([{t:0,v:'open'},{t:.2,v:'closed'}],.1,null,true),'open');assert.equal(sample([],1,7),7);
});
test('cubic bezier uses x to solve time, with linear endpoints',()=>{
  assert.ok(Math.abs(ease(.2,[0,0,1,1])-.2)<1e-6);assert.ok(ease(.25,[.42,0,1,1])<.25);assert.equal(ease(0,'smooth'),0);assert.equal(ease(1,'smooth'),1);
});
test('hierarchy works with children before parents and can invert a rotated scaled bone',()=>{
  const p=createDemo();const root=p.bones.find(b=>b.id==='root');root.x=100;root.y=200;p.bones.find(b=>b.id==='hips').y=-60;p.bones.find(b=>b.id==='head').x=40;p.bones.reverse();const pose=poseAt(p,'idle',0,{rest:true});
  assert.ok(Math.abs(pose.bones.head.origin.x-100)<1e-8);assert.ok(Math.abs(pose.bones.head.origin.y-100)<1e-8);
  const m=[0,2,-3,0,100,50],world=point(m,12,15),local=inversePoint(m,world.x,world.y);assert.deepEqual(local,{x:12,y:15});
});
test('sampling is independent from the order of playback and seeking',()=>{
  const p=createDemo(),before=JSON.stringify(p),a=poseAt(p,'run',.32);
  for(const t of [5,-5,.01,.6,.32,20])poseAt(p,'run',t);
  assert.deepEqual(poseAt(p,'run',.32),a);assert.equal(JSON.stringify(p),before);
});
test('looping and one-shot exports have matching durations and different terminal sampling',()=>{
  assert.deepEqual(exportTimes({duration:1,loop:true},4),[0,.25,.5,.75]);
  assert.deepEqual(exportTimes({duration:1,loop:false},4),[0,1/3,2/3,1]);
  assert.deepEqual(exportTimes({duration:.05,loop:false},1),[.05]);
  const p=createDemo();assert.deepEqual(poseAt(p,'walk',0).bones,poseAt(p,'walk',1).bones);
  assert.equal(poseAt(p,'jump',9).time,1.1);
});
test('key replacement is sorted and never creates a duplicate timestamp',()=>{
  const clip={duration:1,bones:{}};setKey(clip,'arm','rotation',.8,40);setKey(clip,'arm','rotation',.1,3);setKey(clip,'arm','rotation',.8,99);
  assert.deepEqual(clip.bones.arm.rotation.map(k=>[k.t,k.v]),[[.1,3],[.8,99]]);
});
test('all demo animations pass schema validation',()=>{assert.equal(validateProject(createDemo()).valid,true);});
test('schema rejects cyclic hierarchies, unknown targets, out of range keys and executable images',()=>{
  const mutations=[p=>p.bones[0].parent='head',p=>p.bones[1].parent='missing',p=>p.animations[0].bones.fake={},p=>p.animations[0].bones.hips.y[0].t=-1,p=>p.attachments.head={kind:'image',src:'https://example.com/tracking.png'},p=>p.attachments.head.shapes[0].commands=[['INJECT',0]],p=>p.id='../outside',p=>p.bones[1].id=p.bones[0].id];
  for(const mutate of mutations){const p=createDemo();mutate(p);assert.throws(()=>assertProject(p));}
});
test('malformed shapes and events report validation errors without crashing the validator',()=>{
  for(const mutate of [p=>p.attachments.head.shapes={},p=>p.attachments.head.shapes=[null],p=>p.attachments.head.shapes[0].commands={},p=>p.attachments.head.shapes[0].commands=[null],p=>p.animations[0].events={},p=>p.attachments.shadow.shapes=[{type:'ellipse',x:0,y:0}]]){
    const p=createDemo();mutate(p);assert.doesNotThrow(()=>validateProject(p));assert.equal(validateProject(p).valid,false);
  }
});
test('atlas bounds include fixed transparent padding and reject oversized exports',()=>{
  const p=createDemo(),a=p.animations[0],plan=planAtlas(p,a,{fps:8,scale:.5});assert.equal(plan.width,160);assert.equal(plan.sheetWidth,8*164);assert.equal(plan.rows,3);
  assert.throws(()=>planAtlas(p,{...a,duration:60},{fps:60,scale:4}));
});
test('Godot output preserves all animations and maps top-left pivot to offset',()=>{
  const {tres,tscn}=godotResources({pivot:{x:.5,y:.8},frameSize:{width:100,height:100},pixelArt:true,animations:[{id:'idle',fps:12,loop:true,atlas:'atlases/idle.png',frames:[{x:2,y:2,w:100,h:100}]},{id:'attack',fps:24,loop:false,atlas:'atlases/attack.png',frames:[{x:2,y:2,w:100,h:100}]}]});
  assert.match(tres,/load_steps=5/);assert.match(tres,/"name": &"attack"/);assert.match(tres,/"loop": false/);assert.match(tscn,/offset = Vector2\(0, -30/);assert.match(tscn,/texture_filter = 1/);
});
test('ZIP includes UTF-8 names and standard CRC32',async()=>{
  assert.equal(crc32(new TextEncoder().encode('123456789')),0xcbf43926);
  const blob=await zipFiles([{name:'поза.json',data:'{"ok":true}'}]);const bytes=new Uint8Array(await blob.arrayBuffer());const view=new DataView(bytes.buffer);
  assert.equal(view.getUint32(0,true),0x04034b50);assert.equal(view.getUint16(6,true),0x800);assert.equal(view.getUint32(bytes.length-22,true),0x06054b50);assert.equal(view.getUint16(bytes.length-14,true),1);
});
