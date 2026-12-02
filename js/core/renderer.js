import {poseAt,point} from './animation.js';
const imageCache=new Map();
export async function prepareImages(project) {
  await Promise.all(Object.values(project.attachments).filter(a=>a.kind==='image').map(async a=>{
    if(imageCache.has(a.src)) return imageCache.get(a.src).ready;
    const img=new Image();
    const ready=new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(new Error('Не удалось прочитать изображение части персонажа.'));});
    imageCache.set(a.src,{img,ready});img.src=a.src;await ready;
  }));
  // Keep recent documents usable without an unbounded image history.
  if(imageCache.size>1024) for(const key of [...imageCache.keys()].slice(0,imageCache.size-1024)) imageCache.delete(key);
}
function drawShape(ctx,s,silhouette) {
  ctx.beginPath();
  if(s.type==='ellipse') ctx.ellipse(s.x||0,s.y||0,Math.abs(s.rx??s.width/2),Math.abs(s.ry??s.height/2),0,0,Math.PI*2);
  else if(s.type==='rect') ctx.roundRect(s.x||0,s.y||0,s.width,s.height,s.radius||0);
  else for(const [op,...a] of s.commands) {
    if(op==='M')ctx.moveTo(...a);if(op==='L')ctx.lineTo(...a);if(op==='Q')ctx.quadraticCurveTo(...a);if(op==='C')ctx.bezierCurveTo(...a);if(op==='Z')ctx.closePath();
  }
  ctx.lineJoin='round';ctx.lineCap='round';ctx.lineWidth=s.lineWidth??1;
  const alpha=ctx.globalAlpha;ctx.globalAlpha*=s.opacity??1;
  if(s.fill && s.fill!=='none') {ctx.fillStyle=silhouette?'#243037':s.fill;ctx.fill();}
  if(s.stroke && s.stroke!=='none') {ctx.strokeStyle=silhouette?'#243037':s.stroke;ctx.stroke();}
  ctx.globalAlpha=alpha;
}
export function drawCharacter(ctx,project,animationId,time,options={}) {
  const pose=poseAt(project,animationId,time,options);
  for(const slot of [...project.slots].sort((a,b)=>a.z-b.z)) {
    if(slot.visible===false)continue;
    const sample=pose.slots[slot.id],a=project.attachments[sample.attachment];
    if(!a || sample.opacity<=0)continue;
    ctx.save();ctx.transform(...pose.bones[slot.bone].world);ctx.globalAlpha*=sample.opacity;
    if(a.kind==='vector')for(const shape of a.shapes)drawShape(ctx,shape,options.silhouette);
    else {
      const img=imageCache.get(a.src)?.img;
      if(img?.complete) {
        if(options.silhouette) {
          const mask=document.createElement('canvas');mask.width=img.naturalWidth;mask.height=img.naturalHeight;
          const m=mask.getContext('2d');m.drawImage(img,0,0);m.globalCompositeOperation='source-in';m.fillStyle='#243037';m.fillRect(0,0,mask.width,mask.height);
          ctx.drawImage(mask,a.x||0,a.y||0,a.width||img.naturalWidth,a.height||img.naturalHeight);
        } else ctx.drawImage(img,a.x||0,a.y||0,a.width||img.naturalWidth,a.height||img.naturalHeight);
      }
    }
    ctx.restore();
  }
  return pose;
}
export function renderFrame(project,animationId,time,{scale=1,...options}={}) {
  const canvas=document.createElement('canvas');canvas.width=Math.round(project.canvas.width*scale);canvas.height=Math.round(project.canvas.height*scale);
  const ctx=canvas.getContext('2d');ctx.imageSmoothingEnabled=!project.pixelArt;ctx.scale(scale,scale);
  drawCharacter(ctx,project,animationId,time,{...options,wrap:false});return canvas;
}
export function drawBones(ctx,project,pose,selected,scale=1) {
  for(const b of project.bones) {
    const p=pose.bones[b.id],end=point(p.world,b.length,0),sel=b.id===selected;
    ctx.save();ctx.lineWidth=(sel?2:1)/scale;ctx.strokeStyle=sel?'#f6b755':'#178778';ctx.fillStyle=sel?'#f6b755':'#f5f1e8';
    ctx.beginPath();ctx.moveTo(p.origin.x,p.origin.y);ctx.lineTo(end.x,end.y);ctx.stroke();
    ctx.beginPath();ctx.arc(p.origin.x,p.origin.y,(sel?4.5:3)/scale,0,Math.PI*2);ctx.fill();ctx.stroke();
    if(sel){ctx.beginPath();ctx.arc(end.x,end.y,4/scale,0,Math.PI*2);ctx.fill();ctx.stroke();}
    ctx.restore();
  }
}
