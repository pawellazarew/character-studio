import {CHANNELS, EASINGS} from './animation.js';
export const FORMAT = 'character-studio';
export const VERSION = 1;
const idPattern = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/;
export const validId = id => typeof id === 'string' && idPattern.test(id) && !['constructor','prototype','__proto__'].includes(id);
const finite = n => typeof n === 'number' && Number.isFinite(n);
const plain = o => o && typeof o === 'object' && !Array.isArray(o);
export const clone = o => structuredClone(o);
export function newId(prefix='item') { return `${prefix}-${globalThis.crypto.randomUUID().slice(0,8)}`; }

export function validateProject(p) {
  const errors = [];
  const check = (ok,msg) => { if (!ok) errors.push(msg); };
  if (!plain(p)) return {valid:false,errors:['Ожидался объект проекта.']};
  check(p.format === FORMAT && p.version === VERSION,'Неизвестный формат или версия проекта.');
  check(validId(p.id),'id: латинские буквы, цифры, _ и -, максимум 80 символов.');
  check(typeof p.name === 'string' && p.name.trim().length > 0 && p.name.length <= 200,'Нужно название до 200 символов.');
  check(p.canvas && Number.isInteger(p.canvas.width) && p.canvas.width >= 16 && p.canvas.width <= 1024 && Number.isInteger(p.canvas.height) && p.canvas.height >= 16 && p.canvas.height <= 1024,'Размер кадра должен быть 16–1024 px.');
  check(p.canvas && finite(p.canvas.pivotX) && p.canvas.pivotX>=0 && p.canvas.pivotX<=1 && finite(p.canvas.pivotY) && p.canvas.pivotY>=0 && p.canvas.pivotY<=1,'Pivot должен быть в диапазоне 0–1 (от левого верхнего угла).');
  for (const [key,max] of [['bones',256],['slots',512],['animations',64]]) {
    check(Array.isArray(p[key]) && p[key].length>0 && p[key].length<=max,`${key}: нужен массив, 1–${max} элементов.`);
  }
  check(plain(p.attachments) && Object.keys(p.attachments).length<=512,'attachments: максимум 512 вложений.');
  if (errors.length) return {valid:false,errors};
  const ids = (items,group) => {
    const set = new Set();
    for (const item of items) {
      check(plain(item) && validId(item.id) && !set.has(item.id),`${group}: некорректный или повторный id.`);
      set.add(item?.id);
    }
    return set;
  };
  const boneIds=ids(p.bones,'bones'), slotIds=ids(p.slots,'slots'); ids(p.animations,'animations');
  if (errors.length) return {valid:false,errors};
  check(p.bones.filter(b=>!b.parent).length === 1,'Нужна ровно одна корневая кость.');
  const boneMap=new Map(p.bones.map(b=>[b.id,b]));
  for (const b of p.bones) {
    check(b.length>=0,`Кость ${b.id}: длина должна быть неотрицательной.`);
    check(!b.parent || boneIds.has(b.parent),`Кость ${b.id}: неизвестный parent.`);
    for (const ch of [...CHANNELS,'length']) check(finite(b[ch]) && Math.abs(b[ch])<=100000,`Кость ${b.id}: неверное ${ch}.`);
    const seen=new Set([b.id]); let parent=b.parent;
    while(parent && boneMap.has(parent)) {
      if(seen.has(parent)) { errors.push(`Цикл в иерархии ${b.id}.`); break; }
      seen.add(parent); parent=boneMap.get(parent).parent;
    }
  }
  for (const [id,a] of Object.entries(p.attachments)) {
    check(validId(id) && plain(a),`Некорректное вложение ${id}.`);
    if(!plain(a)) continue;
    check(['vector','image'].includes(a.kind),`${id}: kind должен быть vector или image.`);
    for(const field of ['x','y','width','height']) if(a[field]!=null) check(finite(a[field]) && Math.abs(a[field])<=100000,`${id}: неверное ${field}.`);
    if(a.kind==='image') check(typeof a.src==='string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(a.src) && a.src.length<12*1024*1024,`${id}: нужен встроенный PNG/JPEG/WebP до 9 MB.`);
    if(a.kind==='vector') {
      check(Array.isArray(a.shapes) && a.shapes.length<=256,`${id}: неверный shapes.`);
      if(!Array.isArray(a.shapes))continue;
      for(const s of a.shapes) {
        if(!plain(s)){errors.push(`${id}: фигура должна быть объектом.`);continue;}
        check(plain(s) && ['path','ellipse','rect'].includes(s.type),`${id}: неверная фигура.`);
        for(const f of ['x','y','width','height','rx','ry','lineWidth','radius','opacity']) if(s[f]!=null) check(finite(s[f]) && Math.abs(s[f])<=100000,`${id}: неверное ${f} фигуры.`);
        if(s.type==='ellipse')check(finite(s.rx??s.width/2)&&finite(s.ry??s.height/2)&&(s.rx??s.width/2)>=0&&(s.ry??s.height/2)>=0,`${id}: нужны радиусы ellipse.`);
        if(s.type==='rect')check(finite(s.width)&&finite(s.height),`${id}: нужны размеры rect.`);
        if(s.type==='path') {
          check(Array.isArray(s.commands) && s.commands.length<=4000,`${id}: неверный path.`);
          if(!Array.isArray(s.commands))continue;
          for(const cmd of s.commands) {
            if(!Array.isArray(cmd)){errors.push(`${id}: команда должна быть массивом.`);continue;}
            const count={M:2,L:2,Q:4,C:6,Z:0}[cmd[0]];
            check(count!=null && cmd.length===count+1 && cmd.slice(1).every(n=>finite(n)&&Math.abs(n)<=100000),`${id}: неверная команда path.`);
          }
        }
      }
    }
  }
  for(const s of p.slots) {
    check(boneIds.has(s.bone),`${s.id}: неизвестная кость.`);
    check(Object.hasOwn(p.attachments,s.attachment),`${s.id}: неизвестное вложение.`);
    check(finite(s.z) && (!('opacity' in s) || (finite(s.opacity)&&s.opacity>=0&&s.opacity<=1)),`${s.id}: неверные z/opacity.`);
  }
  for(const a of p.animations) {
    check(typeof a.name==='string' && a.name.length<=200,`${a.id}: неверное название.`);
    check(finite(a.duration) && a.duration>=0.05 && a.duration<=60,`${a.id}: длительность 0.05–60 секунд.`);
    check(typeof a.loop==='boolean',`${a.id}: loop должен быть boolean.`);
    if(a.fps!=null) check(Number.isInteger(a.fps)&&a.fps>=1&&a.fps<=60,`${a.id}: fps 1–60.`);
    for(const group of ['bones','slots']) {
      if(a[group]!=null && !plain(a[group])) {errors.push(`${a.id}.${group}: нужен объект.`);continue;}
      for(const [target,tracks] of Object.entries(a[group] || {})) {
        check((group==='bones'?boneIds:slotIds).has(target),`${a.id}: неизвестная цель ${target}.`);
        if(!plain(tracks)) {errors.push(`${a.id}.${target}: нужны треки.`);continue;}
        for(const [ch,keys] of Object.entries(tracks)) {
          check((group==='bones'?CHANNELS:['opacity','attachment']).includes(ch),`${a.id}: неизвестный канал ${ch}.`);
          if(!Array.isArray(keys)||keys.length>4000) {errors.push(`${a.id}.${ch}: неверный массив ключей.`);continue;}
          let previous=-1;
          for(const k of keys) {
            check(plain(k) && finite(k.t) && k.t>=0 && k.t<=a.duration+1e-5 && k.t>previous,`${a.id}.${target}.${ch}: ключи должны идти по возрастанию, внутри клипа.`);
            previous=k?.t;
            check(ch==='attachment' ? Object.hasOwn(p.attachments,k?.v) : finite(k?.v)&&Math.abs(k.v)<=100000,`${a.id}.${ch}: неверное значение ключа.`);
            if(k?.ease!=null) check(EASINGS.includes(k.ease) || (Array.isArray(k.ease)&&k.ease.length===4&&k.ease.every(finite)&&k.ease[0]>=0&&k.ease[0]<=1&&k.ease[2]>=0&&k.ease[2]<=1),`${a.id}.${ch}: неверный easing.`);
          }
        }
      }
    }
    if(a.events!=null&&!Array.isArray(a.events)){errors.push(`${a.id}: events должен быть массивом.`);continue;}
    for(const e of a.events || []) check(finite(e.t)&&e.t>=0&&e.t<=a.duration&&typeof e.name==='string',`${a.id}: неверное событие.`);
  }
  return {valid:errors.length===0,errors:[...new Set(errors)].slice(0,30)};
}

export function assertProject(p) {
  const result=validateProject(p);
  if(!result.valid) throw new Error(result.errors.join('\n'));
  return p;
}
