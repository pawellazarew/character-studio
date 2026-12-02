export const CHANNELS = ['x', 'y', 'rotation', 'scaleX', 'scaleY'];
export const EASINGS = ['smooth', 'linear', 'easeIn', 'easeOut', 'step'];
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function ease(t, kind = 'linear') {
  t = clamp(t, 0, 1);
  if (kind === 'step') return 0;
  if (kind === 'smooth') return t * t * (3 - 2 * t);
  if (kind === 'easeIn') return t * t;
  if (kind === 'easeOut') return 1 - (1 - t) ** 2;
  if (Array.isArray(kind)) {
    const [x1, y1, x2, y2] = kind;
    const bez = (u, a, b) => 3 * (1 - u) ** 2 * u * a + 3 * (1 - u) * u * u * b + u ** 3;
    let lo = 0, hi = 1;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (bez(mid, x1, x2) < t) lo = mid; else hi = mid;
    }
    return bez((lo + hi) / 2, y1, y2);
  }
  return t;
}

export function sample(keys, time, fallback, discrete = false) {
  if (!keys?.length) return fallback;
  if (time <= keys[0].t) return keys[0].v;
  if (time >= keys.at(-1).t) return keys.at(-1).v;
  let lo = 0, hi = keys.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (keys[mid].t <= time) lo = mid; else hi = mid;
  }
  const a = keys[lo], b = keys[hi];
  if (discrete || typeof a.v !== 'number' || a.ease === 'step') return a.v;
  return a.v + (b.v - a.v) * ease((time - a.t) / (b.t - a.t), a.ease);
}

export function multiply(a, b) {
  return [a[0]*b[0]+a[2]*b[1], a[1]*b[0]+a[3]*b[1],
    a[0]*b[2]+a[2]*b[3], a[1]*b[2]+a[3]*b[3],
    a[0]*b[4]+a[2]*b[5]+a[4], a[1]*b[4]+a[3]*b[5]+a[5]];
}
export function matrix(p) {
  const r = p.rotation * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
  return [c*p.scaleX, s*p.scaleX, -s*p.scaleY, c*p.scaleY, p.x, p.y];
}
export function point(m, x = 0, y = 0) { return {x:m[0]*x+m[2]*y+m[4], y:m[1]*x+m[3]*y+m[5]}; }
export function inversePoint(m, x, y) {
  const d = m[0]*m[3]-m[1]*m[2];
  if (Math.abs(d) < 1e-9) return {x:0,y:0};
  return {x:(m[3]*(x-m[4])-m[2]*(y-m[5]))/d, y:(-m[1]*(x-m[4])+m[0]*(y-m[5]))/d};
}

export function clipTime(clip, time, wrap = true) {
  if (clip.loop && wrap) return ((time % clip.duration) + clip.duration) % clip.duration;
  return clamp(time, 0, clip.duration);
}

export function poseAt(project, animationId, time, {wrap = true, rest = false} = {}) {
  const clip = project.animations.find(a => a.id === animationId) || project.animations[0];
  const t = rest ? 0 : clipTime(clip, time, wrap);
  const bones = {}, slots = {};
  const byId = new Map(project.bones.map(b => [b.id,b]));
  function solve(id) {
    if (bones[id]) return bones[id];
    const bone = byId.get(id), tracks = rest ? {} : clip.bones?.[id] || {};
    const local = Object.fromEntries(CHANNELS.map(ch => [ch,sample(tracks[ch],t,bone[ch] ?? (ch.startsWith('scale') ? 1 : 0))]));
    const m = matrix(local), world = bone.parent ? multiply(solve(bone.parent).world,m) : m;
    return bones[id] = {local,world,origin:point(world),end:point(world,bone.length || 0,0)};
  }
  for (const bone of project.bones) solve(bone.id);
  for (const slot of project.slots) {
    const tracks = rest ? {} : clip.slots?.[slot.id] || {};
    slots[slot.id] = {attachment:sample(tracks.attachment,t,slot.attachment,true), opacity:sample(tracks.opacity,t,slot.opacity ?? 1)};
  }
  return {bones,slots,time:t,clip};
}

export function setKey(clip, boneId, channel, time, value, easing = 'smooth', slot = false) {
  const group = slot ? (clip.slots ||= {}) : (clip.bones ||= {});
  const track = (group[boneId] ||= {});
  const keys = (track[channel] ||= []);
  const t = Math.round(clamp(time,0,clip.duration)*100000)/100000;
  const existing = keys.find(k => Math.abs(k.t-t)<0.00001);
  if (existing) { existing.v = value; existing.ease = easing; }
  else keys.push({t,v:value,ease:easing});
  keys.sort((a,b)=>a.t-b.t);
}

export function keyTimes(clip, boneId) {
  return [...new Set(Object.values(clip.bones?.[boneId] || {}).flatMap(keys=>keys.map(k=>k.t)))].sort((a,b)=>a-b);
}

export function exportTimes(clip, fps) {
  const count = Math.max(1,Math.ceil(clip.duration * fps - 1e-9));
  return Array.from({length:count}, (_,i) => clip.loop ? i/fps : count === 1 ? clip.duration : i*clip.duration/(count-1));
}
