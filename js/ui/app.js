import {CHANNELS,EASINGS,poseAt,setKey,clamp,keyTimes} from '../core/animation.js';
import {assertProject,clone,newId} from '../core/model.js';
import {prepareImages,renderFrame} from '../core/renderer.js';
import {buildExport} from '../core/export.js';
import {createViewport} from './viewport.js';
import {createDialogs} from './dialogs.js';

const $=selector=>document.querySelector(selector);
export const escapeHtml=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const stages={brief:'Бриф',variants:'Варианты',rig:'Части и суставы',animation:'Анимация',review:'Проверка',export:'Экспорт'};
const state={project:null,revision:null,savedJSON:'',dirty:false,library:[],clipId:'idle',boneId:'body',slotId:null,time:0,playing:true,speed:1,mode:'animate',autoKey:true,bones:true,onion:false,silhouette:false,tab:'stage',zoom:null,history:[],future:[],easing:'smooth',selectedKey:null,externalRevision:null,saving:false,root:'',libraryPath:'',ready:false};
let toastTimer,pollBusy=false,draftWarning=false,loadSerial=0;
const app={state,$,esc:escapeHtml,stages,
  get clip(){return state.project?.animations.find(a=>a.id===state.clipId)||state.project?.animations[0];},
  get bone(){return state.project?.bones.find(b=>b.id===state.boneId)||state.project?.bones[0];},
  get slot(){const slots=state.project?.slots.filter(s=>s.bone===app.bone.id)||[];return slots.find(s=>s.id===state.slotId)||slots.find(s=>s.id==='coat')||slots[0];},
  toast(message){$('#toast').textContent=message;$('#toast').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('visible'),4500);},
  begin(){state.history.push(JSON.stringify(state.project));if(state.history.length>60)state.history.shift();state.future=[];},
  persist(){
    if(!state.project)return;
    try{localStorage.setItem('character-studio:selected',state.project.id);if(state.dirty)localStorage.setItem(`character-studio:draft:${state.project.id}`,JSON.stringify({project:state.project,revision:state.revision}));else localStorage.removeItem(`character-studio:draft:${state.project.id}`);}
    catch{if(!draftWarning){draftWarning=true;app.toast('В браузере не осталось места для черновика. Сохрани проект на диск кнопкой «Сохранить».');}}
  },
  changed(refresh=true,persist=true){state.dirty=true;renderChrome();if(refresh)renderInspector();if(persist)app.persist();viewport.invalidate();},
  setTime(t){state.playing=false;state.time=clamp(t,0,app.clip.duration);renderChrome();updateInspectorValues();viewport.invalidate();},
  selectBone(id){state.boneId=id;state.slotId=null;renderTree();renderInspector();viewport.invalidate();},
  selectClip(id){state.clipId=id;state.time=0;state.selectedKey=null;renderClips();renderChrome();renderInspector();viewport.invalidate();renderSheet();},
  setTab(tab){state.tab=tab;document.querySelectorAll('[data-tab]').forEach(b=>{b.classList.toggle('active',b.dataset.tab===tab);b.setAttribute('aria-selected',b.dataset.tab===tab);});['stage','poses','atlas'].forEach(t=>$(`#${t}-view`).hidden=t!==tab);renderSheet();viewport.invalidate();},
  mutateBone(channel,value){
    if(!Number.isFinite(value))return;
    const limits={x:[-10000,10000],y:[-10000,10000],rotation:[-3600,3600],scaleX:[-20,20],scaleY:[-20,20],length:[0,2000]};
    value=clamp(value,...limits[channel]);
    if(state.mode==='animate' && !state.autoKey && channel!=='length'){app.toast('Включи «Автоключ» для правки позы или перейди в режим «Скелет».');renderInspector();return;}
    app.begin();state.playing=false;
    if(state.mode==='rig'||channel==='length')app.bone[channel]=value;
    else setKey(app.clip,app.bone.id,channel,state.time,value,state.easing);
    app.changed();
  },
  recordPose(){app.begin();const pose=poseAt(state.project,app.clip.id,state.time,{wrap:false});for(const b of state.project.bones)for(const ch of CHANNELS)setKey(app.clip,b.id,ch,state.time,pose.bones[b.id].local[ch],state.easing);app.changed();app.toast('Поза записана для всех суставов.');},
  async save(){
    if(!state.project||state.saving)return false;
    const saveId=state.project.id;
    let data;try{assertProject(state.project);data=JSON.stringify(state.project);}catch(e){app.toast(e.message);return false;}
    state.saving=true;renderChrome();
    try{
      const res=await fetch(`/api/projects/${saveId}`,{method:'PUT',headers:{'Content-Type':'application/json',...(state.revision?{'If-Match':state.revision}:{'If-None-Match':'*'})},body:data});
      const result=await res.json();if(!res.ok){if(res.status===409){state.externalRevision=result.revision||'changed';renderChrome();}throw new Error(result.error);}
      if(state.project.id===saveId){state.revision=result.revision;state.savedJSON=data;state.dirty=JSON.stringify(state.project)!==data;state.externalRevision=null;app.persist();}await refreshLibrary();app.toast('Проект сохранён в library/.');return true;
    }catch(e){app.toast(e.message);return false;}finally{state.saving=false;renderChrome();}
  },
  async openDocument(project,revision=null){
    assertProject(project);await prepareImages(project);if(state.project)app.persist();
    state.project=project;state.revision=revision;state.savedJSON=revision?JSON.stringify(project):'';state.dirty=!revision;state.history=[];state.future=[];state.externalRevision=null;state.clipId=project.animations[0].id;state.boneId=project.bones.find(b=>b.id==='body')?.id||project.bones[0].id;state.time=0;state.selectedKey=null;state.zoom=null;
    renderAll();app.persist();
  },
  async saveCopy(){const p=clone(state.project);p.id=newId('character');p.name+=' · копия';await app.openDocument(p);await app.save();},
  download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);},
  reloadDisk:()=>selectProject(state.project.id,{force:true}),
  buildExport,
};
const viewport=createViewport(app),dialogs=createDialogs(app);

function renderProjects(){
  const items=[...state.library];
  if(state.project&&!items.some(p=>p.id===state.project.id))items.unshift({id:state.project.id,name:state.project.name,clips:state.project.animations.length,stage:'brief'});
  $('#project-list').innerHTML=items.map(p=>`<button class="project-item ${p.id===state.project?.id?'active':''}" data-project="${escapeHtml(p.id)}"><span class="project-avatar">${escapeHtml(p.name.slice(0,1))}</span><span><strong>${escapeHtml(p.id===state.project?.id?state.project.name:p.name)}</strong><small>${p.clips} ДВИЖЕНИЙ · ${escapeHtml(stages[p.stage]||'Анимация').toUpperCase()}</small></span></button>`).join('');
}
function renderClips(){if(!state.project)return;$('#clip-list').innerHTML=state.project.animations.map((a,i)=>`<button class="clip-item ${a.id===app.clip.id?'active':''}" data-clip="${a.id}"><span class="clip-number">${String(i+1).padStart(2,'0')}</span><strong>${escapeHtml(a.name)}</strong><span class="clip-meta">${a.duration.toFixed(2)}s <span>${a.loop?'↻':'→'}</span></span></button>`).join('');}
function renderTree(){
  if(!state.project)return;
  const bones=state.project.bones,depth=id=>{let d=0,b=bones.find(b=>b.id===id);while(b?.parent){d++;b=bones.find(x=>x.id===b.parent);}return d;};
  const ordered=[];function append(parent){for(const b of bones.filter(b=>b.parent===parent)){ordered.push(b);append(b.id);}}append(null);
  // null and an omitted root parent are equivalent in the format.
  if(!ordered.length){const root=bones.find(b=>!b.parent);if(root){ordered.push(root);append(root.id);}}
  $('#bone-tree').innerHTML=ordered.map(b=>`<button class="bone-row ${b.id===app.bone.id?'active':''}" data-bone="${b.id}" style="padding-left:${8+depth(b.id)*11}px"><span>${b.parent?'◇':'⊕'}</span>${escapeHtml(b.name||b.id)}</button>`).join('');
}
function renderChrome(){
  if(!state.project)return;
  $('#project-name').textContent=state.project.name;
  $('#save-status').textContent=state.saving?'Сохраняем…':state.externalRevision?'Есть изменения агента':state.dirty?'● Есть правки · черновик в браузере':'✓ Сохранено на диске';
  $('#save-status').classList.toggle('dirty',state.dirty||!!state.externalRevision);
  $('#save-button').disabled=state.saving;$('#conflict-banner').hidden=!state.externalRevision;
  $('#play-button').textContent=state.playing?'Ⅱ':'▶';$('#play-button').setAttribute('aria-label',state.playing?'Пауза':'Воспроизвести');
  $('#loop-toggle').classList.toggle('active',app.clip.loop);$('#loop-toggle').setAttribute('aria-pressed',app.clip.loop);
  $('#undo-button').disabled=!state.history.length;$('#redo-button').disabled=!state.future.length;
  $('#animate-mode').classList.toggle('active',state.mode==='animate');$('#rig-mode').classList.toggle('active',state.mode==='rig');
  for(const [id,key] of [['bones-toggle','bones'],['onion-toggle','onion'],['silhouette-toggle','silhouette'],['auto-key','autoKey']]){$(`#${id}`).classList.toggle('active',state[key]);$(`#${id}`).setAttribute('aria-pressed',state[key]);}
  if(document.activeElement!==$('#duration'))$('#duration').value=app.clip.duration;
  if(document.activeElement!==$('#clip-fps'))$('#clip-fps').value=app.clip.fps||24;
  $('#stage-size').textContent=`${state.project.canvas.width} × ${state.project.canvas.height} · ${state.project.pixelArt?'PIXEL':'RGBA'}`;
  $('#timeline-summary').textContent=`${state.project.bones.length} СУСТАВОВ · ${Object.values(app.clip.bones||{}).reduce((n,t)=>n+Object.values(t).reduce((s,k)=>s+k.length,0),0)} КЛЮЧЕЙ`;
  $('#project-details').textContent=`${state.project.id} · ${state.project.animations.length} анимаций · ${state.mode==='rig'?'РЕЖИМ СКЕЛЕТА':'РЕЖИМ АНИМАЦИИ'}`;
}
function renderInspector(){
  if(!state.project)return;
  const b=app.bone,slot=app.slot,pose=poseAt(state.project,app.clip.id,state.time,{wrap:false,rest:state.mode==='rig'}),local=pose.bones[b.id].local;
  const field=(ch,label,unit,step=1)=>`<label class="field">${label}<div class="field-value"><input class="has-unit" type="number" data-channel="${ch}" step="${step}" value="${(ch==='length'?b.length:local[ch]).toFixed(ch.startsWith('scale')?2:1)}" aria-label="${label}"><span>${unit}</span></div></label>`;
  $('#inspector').innerHTML=`<div class="eyebrow">ВЫБРАННЫЙ СУСТАВ</div><h2 class="bone-title">${escapeHtml(b.name||b.id)}</h2><div class="bone-subtitle">${escapeHtml(b.id)} · ${state.mode==='rig'?'исходное положение':'поза в текущем кадре'}</div><div class="field-grid">${field('x','Позиция X','px')}${field('y','Позиция Y','px')}${field('rotation','Поворот','°')}${field('length','Длина','px')}${field('scaleX','Масштаб X','×',.05)}${field('scaleY','Масштаб Y','×',.05)}</div><section class="inspector-section"><div class="inspector-label">ДВИЖЕНИЕ МЕЖДУ ПОЗАМИ</div><select id="easing" aria-label="Переход между позами">${[['smooth','Плавно'],['linear','Равномерно'],['easeIn','Ускорение'],['easeOut','Замедление'],['step','Без промежуточных поз']].map(([v,n])=>`<option value="${v}" ${state.easing===v?'selected':''}>${n}</option>`).join('')}</select><div class="key-hint">${state.mode==='rig'?'Меняется исходное положение для всех движений.':'Изменения записываются в текущем кадре.'}</div><button class="button" id="delete-key">Удалить ключ в этом кадре</button></section><section class="inspector-section"><div class="inspector-label">ЧАСТЬ ПЕРСОНАЖА</div><label class="field" style="margin-bottom:10px">Слой<select id="part-select" aria-label="Слой на выбранном суставе">${state.project.slots.filter(s=>s.bone===b.id).map(s=>`<option value="${s.id}" ${slot?.id===s.id?'selected':''}>${escapeHtml(s.name||s.id)}</option>`).join('')}</select></label>${slot?`<label class="field">Изображение<select id="attachment-select" aria-label="Изображение части">${Object.keys(state.project.attachments).map(id=>`<option value="${id}" ${pose.slots[slot.id].attachment===id?'selected':''}>${escapeHtml(id)}</option>`).join('')}</select></label><label class="field" style="margin-top:10px">Прозрачность<input type="number" id="slot-opacity" min="0" max="1" step="0.05" value="${pose.slots[slot.id].opacity}" aria-label="Прозрачность части"></label>`:'<div class="key-hint">К этой кости ещё не привязано изображение.</div>'}<button class="button" id="attach-image">↥ Импорт PNG / кадров</button>${slot&&state.project.attachments[pose.slots[slot.id].attachment]?.kind==='image'?imageFields(state.project.attachments[pose.slots[slot.id].attachment]):''}</section><section class="inspector-section"><button class="button" id="rename-bone">Переименовать сустав</button>${b.parent?'<button class="button danger" id="remove-bone">Удалить ветку</button>':''}</section>`;
}
function imageFields(a){return `<div class="field-grid" style="margin-top:12px">${[['x','Сдвиг X'],['y','Сдвиг Y'],['width','Ширина'],['height','Высота']].map(([key,label])=>`<label class="field">${label}<input type="number" data-image-field="${key}" value="${a[key]||0}" step="1"></label>`).join('')}</div>`;}
function updateInspectorValues(){
  if(!state.project)return;
  const pose=poseAt(state.project,app.clip.id,state.time,{wrap:false,rest:state.mode==='rig'});
  for(const input of document.querySelectorAll('[data-channel]'))if(input!==document.activeElement){const ch=input.dataset.channel;input.value=(ch==='length'?app.bone.length:pose.bones[app.bone.id].local[ch]).toFixed(ch.startsWith('scale')?2:1);}
  const slot=app.slot;
  if(slot&&$('#attachment-select')&&document.activeElement!==$('#attachment-select'))$('#attachment-select').value=pose.slots[slot.id].attachment;
  if(slot&&$('#slot-opacity')&&document.activeElement!==$('#slot-opacity'))$('#slot-opacity').value=Number(pose.slots[slot.id].opacity.toFixed(2));
}
function renderAll(){renderProjects();renderClips();renderTree();renderChrome();renderInspector();viewport.invalidate();renderSheet();}
function renderSheet(){
  if(!state.project||state.tab==='stage')return;
  const p=state.project,a=app.clip;
  if(state.tab==='poses'){
    const times=[...new Set(p.bones.flatMap(b=>keyTimes(a,b.id)))].filter(t=>t<a.duration-1e-5);
    const display=times.length?times:Array.from({length:8},(_,i)=>a.duration*i/8);
    $('#pose-grid').replaceChildren();
    for(const t of display.slice(0,64)){
      const button=document.createElement('button');button.className='pose-card';button.setAttribute('aria-label',`Открыть позу ${t.toFixed(2)} секунды`);
      const canvas=renderFrame(p,a.id,t);button.append(canvas);const caption=document.createElement('span');caption.textContent=`${t.toFixed(2)} s · ${Math.round(t*(a.fps||24))} f`;button.append(caption);button.onclick=()=>{app.setTime(t);app.setTab('stage');};$('#pose-grid').append(button);
    }
  }else{
    // A compact, clearly labelled proof sheet; final export uses the requested FPS.
    const count=Math.min(48,Math.max(1,Math.ceil(a.duration*12))),cols=Math.min(8,count),scale=.5;
    const canvas=document.createElement('canvas');canvas.width=cols*p.canvas.width*scale;canvas.height=Math.ceil(count/cols)*p.canvas.height*scale;
    const ctx=canvas.getContext('2d');ctx.imageSmoothingEnabled=!p.pixelArt;
    for(let i=0;i<count;i++){const t=a.loop?a.duration*i/count:count===1?a.duration:a.duration*i/(count-1);ctx.drawImage(renderFrame(p,a.id,t,{scale}),(i%cols)*p.canvas.width*scale,Math.floor(i/cols)*p.canvas.height*scale);}
    $('#atlas-preview').replaceChildren(canvas);$('#atlas-info').textContent=`Обзорный лист: ${count} кадров, ½ размера. Финальные FPS и размер задаются при экспорте.`;
  }
}
async function refreshLibrary(){const res=await fetch('/api/projects');if(!res.ok)throw new Error('Сервер недоступен.');state.library=await res.json();renderProjects();}
async function selectProject(id,{force=false,external=false}={}){
  const serial=++loadSerial;
  try{
    if(state.project)app.persist();
    const res=await fetch(`/api/projects/${id}`);if(!res.ok)throw new Error((await res.json()).error);const data=await res.json();assertProject(data.project);
    let candidate=data.project,draft=null;
    if(!force){try{draft=JSON.parse(localStorage.getItem(`character-studio:draft:${id}`));if(draft){assertProject(draft.project);candidate=draft.project;}}catch{draft=null;}}
    if(draft&&JSON.stringify(candidate)===JSON.stringify(data.project)){draft=null;candidate=data.project;}
    await prepareImages(candidate);if(serial!==loadSerial)return;
    const previousClip=state.clipId,previousTime=state.time;
    state.project=candidate;state.savedJSON=JSON.stringify(data.project);state.revision=draft?draft.revision:data.revision;state.dirty=JSON.stringify(candidate)!==state.savedJSON;
    state.externalRevision=draft&&draft.revision!==data.revision?data.revision:null;
    state.history=[];state.future=[];state.selectedKey=null;state.boneId=candidate.bones.some(b=>b.id===state.boneId)?state.boneId:candidate.bones[0].id;
    state.clipId=external&&candidate.animations.some(a=>a.id===previousClip)?previousClip:candidate.animations[0].id;
    state.time=external?clamp(previousTime,0,app.clip.duration):0;state.zoom=null;
    renderAll();app.persist();if(external)app.toast('Изменения агента загружены.');
  }catch(e){app.toast(e.message);}
}
function undo(redo=false){
  const source=redo?state.future:state.history,target=redo?state.history:state.future;if(!source.length)return;
  target.push(JSON.stringify(state.project));state.project=JSON.parse(source.pop());state.dirty=JSON.stringify(state.project)!==state.savedJSON;state.playing=false;
  state.clipId=state.project.animations.some(a=>a.id===state.clipId)?state.clipId:state.project.animations[0].id;
  state.boneId=state.project.bones.some(b=>b.id===state.boneId)?state.boneId:state.project.bones[0].id;state.time=clamp(state.time,0,app.clip.duration);state.selectedKey=null;
  app.persist();renderAll();
}
function changeSlot(channel,value){
  const slot=app.slot;if(!slot)return;
  if(state.mode==='animate'&&!state.autoKey){app.toast('Включи «Автоключ» или режим «Скелет».');renderInspector();return;}
  app.begin();state.playing=false;if(state.mode==='rig')slot[channel]=value;else setKey(app.clip,slot.id,channel,state.time,value,channel==='attachment'?'step':state.easing,true);app.changed();
}
async function importImages(files){
  if(!files.length)return;const imported=[];
  try{
    for(const file of [...files].sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}))){
      if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>9*1024*1024)throw new Error('Нужны PNG/JPEG/WebP до 9 MB каждый.');
      const src=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(file);});
      const img=new Image();await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject;img.src=src;});
      if(img.naturalWidth>8192||img.naturalHeight>8192)throw new Error('Размер изображения больше 8192 px.');
      imported.push({id:newId('image'),kind:'image',src,x:0,y:-img.naturalHeight/2,width:img.naturalWidth,height:img.naturalHeight});
    }
    app.begin();state.playing=false;let slot=app.slot;
    if(!slot){slot={id:newId('slot'),name:app.bone.name,bone:app.bone.id,attachment:imported[0].id,z:Math.max(...state.project.slots.map(s=>s.z))+1,opacity:1,visible:true};state.project.slots.push(slot);}
    for(const {id,...image} of imported)state.project.attachments[id]=image;
    slot.attachment=imported[0].id;state.slotId=slot.id;
    if(imported.length>1){const fps=app.clip.fps||24;app.clip.duration=Math.max(app.clip.duration,imported.length/fps);(app.clip.slots||={})[slot.id]||={};app.clip.slots[slot.id].attachment=[];for(let i=0;i<imported.length;i++)setKey(app.clip,slot.id,'attachment',i/fps,imported[i].id,'step',true);}
    else if(state.mode==='animate')setKey(app.clip,slot.id,'attachment',state.time,imported[0].id,'step',true);
    await prepareImages(state.project);app.changed();app.toast(imported.length>1?`Добавлено ${imported.length} кадров; частота ${app.clip.fps||24} FPS.`:'Изображение привязано к выбранному суставу.');
  }catch(e){app.toast(e.message||'Не удалось импортировать изображения.');}
}

$('#project-list').onclick=e=>{const b=e.target.closest('[data-project]');if(b)selectProject(b.dataset.project);};
$('#clip-list').onclick=e=>{const b=e.target.closest('[data-clip]');if(b)app.selectClip(b.dataset.clip);};
$('#clip-list').ondblclick=e=>{const b=e.target.closest('[data-clip]');if(b)dialogs.clipSettings(b.dataset.clip);};
$('#bone-tree').onclick=e=>{const b=e.target.closest('[data-bone]');if(b)app.selectBone(b.dataset.bone);};
$('#inspector').addEventListener('change',e=>{
  const el=e.target;
  if(el.dataset.channel)app.mutateBone(el.dataset.channel,Number(el.value));
  if(el.id==='easing'){
    state.easing=el.value;const keys=Object.values(app.clip.bones?.[app.bone.id]||{}).flat().filter(k=>Math.abs(k.t-(state.selectedKey?.time??state.time))<1e-4);
    if(keys.length){app.begin();for(const k of keys)k.ease=el.value;app.changed(false);}
  }
  if(el.id==='part-select'){state.slotId=el.value;renderInspector();}
  if(el.id==='attachment-select')changeSlot('attachment',el.value);
  if(el.id==='slot-opacity')changeSlot('opacity',clamp(Number(el.value),0,1));
  if(el.dataset.imageField){const slot=app.slot,pose=poseAt(state.project,app.clip.id,state.time,{wrap:false,rest:state.mode==='rig'});const a=state.project.attachments[pose.slots[slot.id].attachment],value=Number(el.value);if(Number.isFinite(value)){app.begin();a[el.dataset.imageField]=clamp(value,-8192,8192);app.changed(false);}}
});
$('#inspector').addEventListener('click',e=>{
  const id=e.target.closest('button')?.id;
  if(id==='attach-image')$('#image-files').click();
  if(id==='rename-bone')dialogs.renameBone();
  if(id==='remove-bone'){
    app.begin();const removed=new Set([app.bone.id]);let old=0;while(old!==removed.size){old=removed.size;for(const b of state.project.bones)if(removed.has(b.parent))removed.add(b.id);}
    state.project.bones=state.project.bones.filter(b=>!removed.has(b.id));const slots=state.project.slots.filter(s=>removed.has(s.bone));state.project.slots=state.project.slots.filter(s=>!removed.has(s.bone));
    for(const a of state.project.animations){for(const b of removed)delete a.bones?.[b];for(const s of slots)delete a.slots?.[s.id];}
    if(!state.project.slots.length){state.project.attachments.placeholder={kind:'vector',shapes:[]};state.project.slots.push({id:'placeholder',bone:state.project.bones[0].id,attachment:'placeholder',z:0});}
    state.boneId=state.project.bones[0].id;app.changed();renderTree();app.toast(`Удалено суставов: ${removed.size}. Отмена — Ctrl/Cmd+Z.`);
  }
  if(id==='delete-key'){
    const time=state.selectedKey?.boneId===app.bone.id?state.selectedKey.time:state.time,tracks=app.clip.bones?.[app.bone.id];
    if(!tracks||!Object.values(tracks).some(keys=>keys.some(k=>Math.abs(k.t-time)<1e-4))){app.toast('В этом кадре нет ключа выбранного сустава.');return;}
    app.begin();for(const ch of Object.keys(tracks))tracks[ch]=tracks[ch].filter(k=>Math.abs(k.t-time)>1e-4);state.selectedKey=null;app.changed();
  }
});
$('#image-files').onchange=e=>{importImages(e.target.files);e.target.value='';};
$('#import-project').onclick=()=>$('#project-file').click();
$('#project-file').onchange=async e=>{try{const file=e.target.files[0];if(!file)return;if(file.size>48*1024*1024)throw new Error('Проект больше 48 MB.');const p=assertProject(JSON.parse(await file.text()));if(state.library.some(i=>i.id===p.id)){p.id=newId('import');p.name+=' · импорт';}await app.openDocument(p);app.toast('Проект открыт. Сохрани его в локальную библиотеку.');}catch(err){app.toast(err.message);}finally{e.target.value='';}};
$('#save-button').onclick=app.save;$('#save-copy').onclick=app.saveCopy;$('#reload-disk').onclick=app.reloadDisk;
$('#new-project').onclick=dialogs.newProject;$('#add-clip').onclick=()=>dialogs.clipSettings();$('#add-bone').onclick=dialogs.addBone;
$('#brief-button').onclick=dialogs.brief;$('#workflow-button').onclick=dialogs.workflow;$('#sources-button').onclick=dialogs.sources;$('#export-button').onclick=dialogs.export;
$('#project-name').ondblclick=dialogs.renameProject;
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>app.setTab(b.dataset.tab));
function playPause(){if(state.mode==='rig'){state.mode='animate';renderInspector();}if(state.time>=app.clip.duration)state.time=0;state.playing=!state.playing;renderChrome();viewport.invalidate();}
$('#play-button').onclick=playPause;$('#first-frame').onclick=()=>app.setTime(0);$('#prev-frame').onclick=()=>app.setTime(state.time-1/(app.clip.fps||24));$('#next-frame').onclick=()=>app.setTime(state.time+1/(app.clip.fps||24));
$('#loop-toggle').onclick=()=>{app.begin();app.clip.loop=!app.clip.loop;app.changed(false);renderClips();};
$('#speed').onchange=e=>state.speed=Number(e.target.value);$('#record-pose').onclick=app.recordPose;
$('#undo-button').onclick=()=>undo();$('#redo-button').onclick=()=>undo(true);
$('#duration').onchange=e=>{const duration=clamp(Number(e.target.value)||1,.05,60);app.begin();const ratio=duration/app.clip.duration;for(const group of ['bones','slots'])for(const tracks of Object.values(app.clip[group]||{}))for(const keys of Object.values(tracks))for(const k of keys)k.t=Math.min(duration,k.t*ratio);for(const ev of app.clip.events||[])ev.t*=ratio;app.clip.duration=duration;state.time=Math.min(state.time,duration);state.selectedKey=null;app.changed();renderClips();renderSheet();};
$('#clip-fps').onchange=e=>{app.begin();app.clip.fps=clamp(Math.round(Number(e.target.value)||24),1,60);app.changed(false);};
$('#animate-mode').onclick=()=>{state.mode='animate';renderChrome();renderInspector();viewport.invalidate();};$('#rig-mode').onclick=()=>{state.mode='rig';state.playing=false;renderChrome();renderInspector();viewport.invalidate();};
for(const [id,key] of [['bones-toggle','bones'],['onion-toggle','onion'],['silhouette-toggle','silhouette'],['auto-key','autoKey']])$(`#${id}`).onclick=()=>{state[key]=!state[key];renderChrome();viewport.invalidate();};
$('#fit-view').onclick=()=>{state.zoom=null;viewport.invalidate();};$('#real-size').onclick=()=>{state.zoom=1;viewport.invalidate();};$('#game-size').onclick=()=>{state.zoom=96/(state.project.canvas.height*.62);viewport.invalidate();};
document.addEventListener('keydown',e=>{
  if($('#dialog').open)return;
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();app.save();return;}
  if(['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName))return;
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();undo(e.shiftKey);return;}
  if(e.code==='Space'){e.preventDefault();playPause();}
  if(e.key==='ArrowLeft'){e.preventDefault();app.setTime(state.time-1/(app.clip.fps||24));}
  if(e.key==='ArrowRight'){e.preventDefault();app.setTime(state.time+1/(app.clip.fps||24));}
  if(e.key.toLowerCase()==='k'&&!e.ctrlKey&&!e.metaKey)app.recordPose();
});

let last=performance.now(),lastUI=0;
function tick(now){
  const dt=Math.min((now-last)/1000,.1);last=now;
  if(state.project){
    if(state.playing&&state.mode==='animate'&&!document.hidden){state.time+=dt*state.speed;if(state.time>=app.clip.duration){if(app.clip.loop)state.time%=app.clip.duration;else{state.time=app.clip.duration;state.playing=false;renderChrome();}}viewport.invalidate();}
    if(now-lastUI>100){$('#time-output').textContent=`${state.time.toFixed(2)} s`;updateInspectorValues();lastUI=now;}
    viewport.draw();
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
async function poll(){
  if(pollBusy||state.saving||document.hidden||$('#dialog').open)return;pollBusy=true;
  try{
    await refreshLibrary();$('#server-status').innerHTML='<i></i> Локальная студия';
    const disk=state.library.find(p=>p.id===state.project?.id);
    if(disk&&disk.revision!==state.revision){if(state.dirty){state.externalRevision=disk.revision;renderChrome();}else await selectProject(disk.id,{force:true,external:true});}
  }catch{$('#server-status').textContent='○ Сервер недоступен';}finally{pollBusy=false;}
}
async function boot(){
  try{const info=await (await fetch('/api/info')).json();state.root=info.root;state.libraryPath=info.library;await refreshLibrary();let selected;try{selected=localStorage.getItem('character-studio:selected');}catch{}const first=state.library.find(p=>p.id===selected)||state.library[0];if(first)await selectProject(first.id);state.ready=!!state.project;setInterval(poll,1800);}
  catch(e){app.toast(`Не удалось открыть студию: ${e.message}`);$('#save-status').textContent='Запусти node server.mjs';}
}
// Public automation interface: no hidden LLM service; agents use the same project and renderer.
window.Studio={state,get project(){return state.project;},get clip(){return app.clip;},renderFrame,buildExport,openProject:id=>selectProject(id),setTime:app.setTime,save:app.save,validate:()=>assertProject(state.project)};
boot();
