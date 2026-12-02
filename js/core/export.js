import {exportTimes} from './animation.js';
import {assertProject} from './model.js';
import {prepareImages,renderFrame} from './renderer.js';
import {zipFiles} from './zip.js';
export const png=canvas=>new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('Не удалось записать PNG.')),'image/png'));
const json=v=>JSON.stringify(v,null,2)+'\n';

export function planAtlas(project,clip,{fps=24,scale=1,columns=8,padding=2}={}) {
  const width=Math.round(project.canvas.width*scale),height=Math.round(project.canvas.height*scale),times=exportTimes(clip,fps);
  if(!Number.isInteger(fps)||fps<1||fps>60||![.25,.5,1,2,3,4].includes(scale))throw new Error('Неверные FPS или масштаб экспорта.');
  const cols=Math.max(1,Math.min(columns,times.length)),rows=Math.ceil(times.length/cols);
  const sheetWidth=cols*(width+padding*2),sheetHeight=rows*(height+padding*2);
  if(width>2048 || height>2048 || sheetWidth>8192 || sheetHeight>8192 || times.length>2000)throw new Error(`Атлас «${clip.name}» слишком большой. Уменьши масштаб или FPS (максимум листа 8192 px).`);
  return {width,height,times,cols,rows,sheetWidth,sheetHeight,padding};
}

export function godotResources(manifest) {
  const textures=manifest.animations.map((a,i)=>`[ext_resource type="Texture2D" path="../${a.atlas}" id="${i+1}_texture"]`).join('\n');
  let id=0;
  const subs=[],clips=[];
  for(let a=0;a<manifest.animations.length;a++){
    const clip=manifest.animations[a],frames=[];
    for(const f of clip.frames){
      const key=`Atlas_${++id}`;
      subs.push(`[sub_resource type="AtlasTexture" id="${key}"]\natlas = ExtResource("${a+1}_texture")\nregion = Rect2(${f.x}, ${f.y}, ${f.w}, ${f.h})`);
      frames.push(`{\n"duration": 1.0,\n"texture": SubResource("${key}")\n}`);
    }
    clips.push(`{\n"frames": [${frames.join(', ')}],\n"loop": ${clip.loop},\n"name": &${JSON.stringify(clip.id)},\n"speed": ${clip.fps}.0\n}`);
  }
  const tres=`[gd_resource type="SpriteFrames" load_steps=${1+manifest.animations.length+id} format=3]\n\n${textures}\n\n${subs.join('\n\n')}\n\n[resource]\nanimations = [${clips.join(',\n')}]\n`;
  const offsetX=manifest.frameSize.width*(.5-manifest.pivot.x),offsetY=manifest.frameSize.height*(.5-manifest.pivot.y);
  const tscn=`[gd_scene load_steps=2 format=3]\n\n[ext_resource type="SpriteFrames" path="./character.tres" id="1_frames"]\n\n[node name="Character" type="AnimatedSprite2D"]\ntexture_filter = ${manifest.pixelArt?1:2}\nsprite_frames = ExtResource("1_frames")\nanimation = &${JSON.stringify(manifest.animations[0].id)}\nautoplay = ${JSON.stringify(manifest.animations[0].id)}\noffset = Vector2(${offsetX}, ${offsetY})\n`;
  return {tres,tscn};
}

export async function buildExport(project,{target='all',fps=24,scale=1,clipIds=null,signal,onProgress=()=>{}}={}) {
  assertProject(project);await prepareImages(project);
  const animations=project.animations.filter(a=>!clipIds || clipIds.includes(a.id));
  if(!animations.length)throw new Error('Выбери хотя бы одну анимацию.');
  const plans=animations.map(a=>planAtlas(project,a,{fps,scale})),files=[];
  const manifest={format:'character-studio-atlas',version:1,id:project.id,name:project.name,pixelArt:!!project.pixelArt,
    frameSize:{width:plans[0].width,height:plans[0].height},pivot:{x:project.canvas.pivotX,y:project.canvas.pivotY,origin:'top-left'},animations:[]};
  const unity={id:project.id,pixelsPerUnit:100,pivotX:project.canvas.pivotX,pivotY:1-project.canvas.pivotY,pixelArt:!!project.pixelArt,animations:[]};
  const total=plans.reduce((s,p)=>s+p.times.length,0);let done=0;
  for(let n=0;n<animations.length;n++){
    const clip=animations[n],plan=plans[n],sheet=document.createElement('canvas');sheet.width=plan.sheetWidth;sheet.height=plan.sheetHeight;
    const ctx=sheet.getContext('2d');ctx.imageSmoothingEnabled=!project.pixelArt;
    const data={id:clip.id,name:clip.name,fps,loop:clip.loop,sourceDuration:clip.duration,duration:plan.times.length/fps,atlas:`atlases/${clip.id}.png`,frameCount:plan.times.length,frames:[],events:clip.events||[]};
    const unityClip={id:clip.id,fps,loop:clip.loop,files:[]},phaserFrames={};
    for(let i=0;i<plan.times.length;i++){
      if(signal?.aborted)throw new DOMException('Экспорт отменён','AbortError');
      const frame=renderFrame(project,clip.id,plan.times[i],{scale});
      const x=(i%plan.cols)*(plan.width+4)+2,y=Math.floor(i/plan.cols)*(plan.height+4)+2;
      ctx.drawImage(frame,x,y);
      data.frames.push({x,y,w:plan.width,h:plan.height,duration:1/fps,sourceTime:plan.times[i]});
      phaserFrames[`${clip.id}/${String(i).padStart(4,'0')}`]={frame:{x,y,w:plan.width,h:plan.height},rotated:false,trimmed:false,spriteSourceSize:{x:0,y:0,w:plan.width,h:plan.height},sourceSize:{w:plan.width,h:plan.height},pivot:{x:project.canvas.pivotX,y:project.canvas.pivotY}};
      if(['all','unity'].includes(target)){
        const filename=`Frames/${clip.id}/frame_${String(i).padStart(4,'0')}.png`;
        files.push({name:`Unity/${filename}`,data:await png(frame)});unityClip.files.push(filename);
      }
      onProgress(++done/total,clip.name);
      if(i%4===0)await new Promise(r=>setTimeout(r,0));
    }
    files.push({name:data.atlas,data:await png(sheet)});
    files.push({name:`atlases/${clip.id}.json`,data:json({frames:phaserFrames,meta:{app:'Character Studio',version:'0.1.0',image:`${clip.id}.png`,format:'RGBA8888',size:{w:sheet.width,h:sheet.height},scale:String(scale)}})});
    manifest.animations.push(data);unity.animations.push(unityClip);
  }
  files.push({name:'manifest.json',data:json(manifest)},{name:`${project.id}.character.json`,data:json(project)});
  if(['all','godot'].includes(target)){
    const {tres,tscn}=godotResources(manifest);
    files.push({name:'Godot/character.tres',data:tres},{name:'Godot/character.tscn',data:tscn});
  }
  if(['all','unity'].includes(target)){
    const response=await fetch('/exporters/unity/CharacterStudioImporter.cs');if(!response.ok)throw new Error('Не найден импортёр Unity.');
    files.push({name:'Unity/Editor/CharacterStudioImporter.cs',data:await response.text()},{name:'Unity/character-studio.json',data:json(unity)});
  }
  const phaser=`// Сначала загрузите атласы в preload():\n${manifest.animations.map(a=>`this.load.atlas(${JSON.stringify(project.id+'-'+a.id)}, ${JSON.stringify(a.atlas)}, ${JSON.stringify('atlases/'+a.id+'.json')});`).join('\n')}\n\n// В create():\n${manifest.animations.map(a=>`this.anims.create({ key: ${JSON.stringify(project.id+'-'+a.id)}, frames: this.anims.generateFrameNames(${JSON.stringify(project.id+'-'+a.id)}, { prefix: ${JSON.stringify(a.id+'/')}, start: 0, end: ${a.frameCount-1}, zeroPad: 4 }), frameRate: ${a.fps}, repeat: ${a.loop?-1:0} });`).join('\n')}\n// sprite.setOrigin(${project.canvas.pivotX}, ${project.canvas.pivotY});\n`;
  files.push({name:'phaser-example.js',data:phaser});
  files.push({name:'README.txt',data:`${project.name} — Character Studio 0.1.0\n\nUnity 2022.3+ / Unity 6:\n1. Скопируйте папку Unity в Assets/CharacterStudio/${project.id}/.\n2. Дождитесь компиляции. Выберите character-studio.json внутри этой папки.\n3. Assets > Character Studio > Создать персонажа.\n4. Перетащите prefab из Generated в сцену; Animator содержит все клипы.\n\nGodot 4:\n1. Скопируйте ВЕСЬ архив в res://characters/${project.id}/, сохранив структуру папок.\n2. Перетащите Godot/character.tscn в сцену.\n3. $Character.play("walk") переключает движение. Опора в (0, 0).\n\nPhaser / другие движки:\nPNG + TexturePacker-совместимый JSON находятся в atlases/. См. phaser-example.js.\nmanifest.json содержит кадры, FPS, loop, pivot (от левого верхнего угла) и события.\nЧастота дискретная; последний кадр нециклического клипа включает конечную позу.\nСобытия находятся в исходном времени sourceDuration; движок вызывает их своим кодом.\n\nИсходный .character.json можно повторно открыть в студии.\nПолные книги и чужие изображения в пакет не включены.\n`});
  return {blob:await zipFiles(files),manifest,files};
}
