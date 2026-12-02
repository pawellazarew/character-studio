import {poseAt,point,inversePoint,setKey,keyTimes,clamp} from '../core/animation.js';
import {drawCharacter,drawBones} from '../core/renderer.js';

export function createViewport(app){
  const {state,$}=app,canvas=$('#stage'),timeline=$('#timeline-canvas');
  let dirty=true,transform={x:0,y:0,scale:1},stageDrag=null,keyDrag=null;
  const rowHeight=25,ruler=27,labelWidth=151;
  const measure=()=>{const rect=canvas.getBoundingClientRect(),p=state.project;return {width:rect.width,height:rect.height,scale:state.zoom??Math.max(.2,Math.min((rect.width-100)/p.canvas.width,(rect.height-90)/p.canvas.height,2.5))};};
  function sizeCanvas(c,w,h){const dpr=Math.min(devicePixelRatio||1,2),pw=Math.max(1,Math.round(w*dpr)),ph=Math.max(1,Math.round(h*dpr));if(c.width!==pw||c.height!==ph){c.width=pw;c.height=ph;}const ctx=c.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);return ctx;}
  function drawStage(){
    if(state.tab!=='stage')return;
    const p=state.project,{width,height,scale}=measure();if(!width||!height)return;
    const ctx=sizeCanvas(canvas,width,height);ctx.clearRect(0,0,width,height);ctx.imageSmoothingEnabled=!p.pixelArt;
    const x=(width-p.canvas.width*scale)/2,y=(height-p.canvas.height*scale)/2-3;transform={x,y,scale};
    ctx.fillStyle='#f7f3e991';ctx.strokeStyle='#c7cbb951';ctx.lineWidth=1;
    ctx.beginPath();ctx.roundRect(x,y,p.canvas.width*scale,p.canvas.height*scale,9);ctx.fill();ctx.stroke();
    ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);
    const floor=p.canvas.height*p.canvas.pivotY;
    ctx.strokeStyle='#c4c9b5';ctx.lineWidth=1/scale;ctx.beginPath();ctx.moveTo(p.canvas.width*.12,floor+.5);ctx.lineTo(p.canvas.width*.88,floor+.5);ctx.stroke();
    if(state.onion&&state.mode!=='rig'){
      ctx.save();ctx.globalAlpha=.16;drawCharacter(ctx,p,app.clip.id,Math.max(0,state.time-2/(app.clip.fps||24)),{wrap:false,silhouette:true});ctx.globalAlpha=.1;drawCharacter(ctx,p,app.clip.id,Math.min(app.clip.duration,state.time+2/(app.clip.fps||24)),{wrap:false,silhouette:true});ctx.restore();
    }
    const pose=drawCharacter(ctx,p,app.clip.id,state.time,{wrap:false,rest:state.mode==='rig',silhouette:state.silhouette});
    if(state.bones)drawBones(ctx,p,pose,app.bone.id,scale);
    const hasArt=p.slots.some(s=>s.visible!==false && (p.attachments[s.attachment]?.kind==='image'||p.attachments[s.attachment]?.shapes?.length));
    if(!hasArt){ctx.fillStyle='#6b7f60';ctx.font='11px sans-serif';ctx.textAlign='center';ctx.fillText('Здесь появится твой персонаж',p.canvas.width/2,p.canvas.height/2-10);ctx.font='8px sans-serif';ctx.fillText('Передай задание агенту и сохрани результат в library/',p.canvas.width/2,p.canvas.height/2+8);}
    ctx.restore();
    ctx.fillStyle='#8a947d';ctx.font='8px monospace';ctx.textAlign='center';ctx.fillText(`${app.clip.id.toUpperCase()} / ${Math.round(scale*100)}%`,width/2,Math.min(height-72,y+p.canvas.height*scale+16));
  }
  function timelineMetrics(){const w=timeline.parentElement.clientWidth;return {w,start:labelWidth,end:w-16,span:w-labelWidth-16};}
  function drawTimeline(){
    const p=state.project,clip=app.clip,{w,start,end,span}=timelineMetrics(),h=ruler+p.bones.length*rowHeight;
    timeline.style.height=`${h}px`;const ctx=sizeCanvas(timeline,w,h);ctx.clearRect(0,0,w,h);
    ctx.fillStyle='#222b26';ctx.fillRect(0,0,w,h);ctx.fillStyle='#26322a';ctx.fillRect(0,0,start,h);
    ctx.font='8px monospace';ctx.fillStyle='#8d9d88';ctx.textAlign='left';ctx.fillText('СУСТАВ / ПОЗА',13,17);
    const intervals=Math.max(2,Math.min(8,Math.floor(span/65)));
    for(let i=0;i<=intervals;i++){
      const x=start+span*i/intervals;ctx.strokeStyle='#344234';ctx.beginPath();ctx.moveTo(x,ruler);ctx.lineTo(x,h);ctx.stroke();ctx.fillStyle='#7e927a';ctx.fillText(`${(clip.duration*i/intervals).toFixed(2)}`,Math.min(x+4,w-29),17);
    }
    for(let i=0;i<p.bones.length;i++){
      const b=p.bones[i],y=ruler+i*rowHeight,selected=b.id===app.bone.id;
      if(selected){ctx.fillStyle='#42513960';ctx.fillRect(0,y,w,rowHeight);}
      ctx.strokeStyle='#32402f';ctx.beginPath();ctx.moveTo(0,y+rowHeight);ctx.lineTo(w,y+rowHeight);ctx.stroke();
      ctx.font='9px sans-serif';ctx.fillStyle=selected?'#e8bd74':'#a5b69d';ctx.fillText((b.name||b.id).slice(0,22),12,y+16);
      const times=keyTimes(clip,b.id);
      if(times.length>1){ctx.strokeStyle='#65714b';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(start+times[0]/clip.duration*span,y+12);ctx.lineTo(start+times.at(-1)/clip.duration*span,y+12);ctx.stroke();ctx.lineWidth=1;}
      for(const t of times){const x=start+t/clip.duration*span,keySelected=state.selectedKey?.boneId===b.id&&Math.abs(state.selectedKey.time-t)<1e-4;
        ctx.save();ctx.translate(x,y+12);ctx.rotate(Math.PI/4);ctx.fillStyle=keySelected?'#ffe4aa':selected?'#e7b567':'#94a47b';ctx.fillRect(-3,-3,6,6);ctx.restore();
      }
    }
    const x=start+state.time/clip.duration*span;ctx.strokeStyle='#e8b568';ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke();ctx.fillStyle='#e8b568';ctx.beginPath();ctx.moveTo(x-4,0);ctx.lineTo(x+4,0);ctx.lineTo(x,6);ctx.closePath();ctx.fill();
  }
  const invalidate=()=>{dirty=true;};
  new ResizeObserver(invalidate).observe(canvas.parentElement);new ResizeObserver(invalidate).observe(timeline.parentElement);
  function stagePoint(e){const r=canvas.getBoundingClientRect();return{x:(e.clientX-r.left-transform.x)/transform.scale,y:(e.clientY-r.top-transform.y)/transform.scale};}
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0||!state.bones||!state.project)return;
    const pt=stagePoint(e),pose=poseAt(state.project,app.clip.id,state.time,{wrap:false,rest:state.mode==='rig'}),candidates=[];
    for(const b of state.project.bones){const bpose=pose.bones[b.id];for(const [kind,p] of [['origin',bpose.origin],['end',bpose.end]])candidates.push({id:b.id,kind,d:Math.hypot(p.x-pt.x,p.y-pt.y)});}
    const hit=candidates.sort((a,b)=>a.d-b.d)[0];if(!hit||hit.d>13/transform.scale)return;
    app.selectBone(hit.id);state.playing=false;
    if(state.mode==='animate'&&!state.autoKey){app.toast('Включи «Автоключ» или режим «Скелет», чтобы двигать суставы.');return;}
    const local=pose.bones[hit.id].local;stageDrag={id:hit.id,kind:app.bone.length>0&&hit.kind==='end'?'rotate':'move',start:pt,local:{...local},parent:app.bone.parent?pose.bones[app.bone.parent].world:[1,0,0,1,0,0],started:false};
    canvas.setPointerCapture(e.pointerId);invalidate();
  });
  canvas.addEventListener('pointermove',e=>{
    if(!stageDrag)return;const d=stageDrag,pt=stagePoint(e),b=app.bone;
    if(!d.started&&Math.hypot(pt.x-d.start.x,pt.y-d.start.y)<1/transform.scale)return;
    if(!d.started){app.begin();d.started=true;}
    const target=inversePoint(d.parent,pt.x,pt.y),start=inversePoint(d.parent,d.start.x,d.start.y),updates={};
    if(d.kind==='rotate'){
      let angle=Math.atan2(target.y-d.local.y,target.x-d.local.x)*180/Math.PI;
      while(angle-d.local.rotation>180)angle-=360;while(angle-d.local.rotation< -180)angle+=360;updates.rotation=angle;
    }else{updates.x=d.local.x+target.x-start.x;updates.y=d.local.y+target.y-start.y;}
    for(const [ch,v] of Object.entries(updates)){if(state.mode==='rig')b[ch]=v;else setKey(app.clip,b.id,ch,state.time,v,state.easing);}
    app.changed(false,false);
  });
  function endStage(){if(stageDrag?.started)app.persist();stageDrag=null;}
  canvas.addEventListener('pointerup',endStage);canvas.addEventListener('pointercancel',endStage);
  canvas.addEventListener('dblclick',()=>{state.zoom=null;invalidate();});
  canvas.addEventListener('wheel',e=>{e.preventDefault();state.zoom=clamp(transform.scale*Math.exp(-e.deltaY*.001),.15,8);invalidate();},{passive:false});

  function tlPoint(e){const r=timeline.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top};}
  timeline.addEventListener('pointerdown',e=>{
    if(e.button!==0||!state.project)return;const pt=tlPoint(e),m=timelineMetrics(),row=Math.floor((pt.y-ruler)/rowHeight),b=state.project.bones[row];
    if(b)app.selectBone(b.id);
    if(pt.x<m.start)return;
    const raw=clamp((pt.x-m.start)/m.span*app.clip.duration,0,app.clip.duration),snap=clamp(Math.round(raw*(app.clip.fps||24))/(app.clip.fps||24),0,app.clip.duration);
    const hit=b?keyTimes(app.clip,b.id).find(t=>Math.abs(m.start+t/app.clip.duration*m.span-pt.x)<7):null;
    app.setTime(hit??snap);
    if(hit!=null){state.selectedKey={boneId:b.id,time:hit};keyDrag={boneId:b.id,time:hit,startX:pt.x,original:structuredClone(app.clip.bones[b.id]),started:false};
      const first=Object.values(app.clip.bones[b.id]).flat().find(k=>Math.abs(k.t-hit)<1e-5);if(first&&typeof first.ease==='string')state.easing=first.ease;
    }else{state.selectedKey=null;keyDrag={scrub:true};}
    timeline.setPointerCapture(e.pointerId);invalidate();
  });
  timeline.addEventListener('pointermove',e=>{
    if(!keyDrag)return;const pt=tlPoint(e),m=timelineMetrics(),raw=clamp((pt.x-m.start)/m.span*app.clip.duration,0,app.clip.duration),t=clamp(Math.round(raw*(app.clip.fps||24))/(app.clip.fps||24),0,app.clip.duration);
    if(keyDrag.scrub){app.setTime(t);return;}
    if(!keyDrag.started&&Math.abs(pt.x-keyDrag.startX)<3)return;
    if(!keyDrag.started){app.begin();keyDrag.started=true;}
    const tracks=structuredClone(keyDrag.original);
    for(const [ch,keys] of Object.entries(tracks)){
      const moving=keys.find(k=>Math.abs(k.t-keyDrag.time)<1e-5);if(!moving)continue;
      tracks[ch]=keys.filter(k=>k===moving||Math.abs(k.t-t)>1e-5);moving.t=t;tracks[ch].sort((a,b)=>a.t-b.t);
    }
    app.clip.bones[keyDrag.boneId]=tracks;state.time=t;state.selectedKey={boneId:keyDrag.boneId,time:t};app.changed(false,false);
  });
  function endKey(){if(keyDrag?.started)app.persist();keyDrag=null;}
  timeline.addEventListener('pointerup',endKey);timeline.addEventListener('pointercancel',endKey);
  timeline.addEventListener('dblclick',e=>{const m=timelineMetrics(),pt=tlPoint(e);if(pt.x>=m.start)app.recordPose();});
  return {invalidate,draw(){if(!dirty||!state.project)return;dirty=false;drawStage();drawTimeline();}};
}
