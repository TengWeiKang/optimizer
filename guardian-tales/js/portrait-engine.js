'use strict';

/* =====================================================================
   Moving portraits: reads a skeleton file and draws it with WebGL.
   GTPortrait.Portrait     draws one portrait on a canvas
   GTPortrait.readSkeleton the bones, parts and movement of a portrait
   GTPortrait.readAtlas    where each part sits on the picture sheet
   ===================================================================== */
window.GTPortrait = (() => {
// Reads a skeleton file (binary, version 3.8) and its picture sheet list. Lengths stay in the file's own units.
function readSkeleton(buf) {
  const D = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), T = new TextDecoder(); let p = 0, S = [];
  const byte = () => D.getUint8(p++), bool = () => byte() !== 0, f = () => { const v = D.getFloat32(p); p += 4; return v; }, i32 = () => { const v = D.getInt32(p); p += 4; return v; };
  const n = () => { let r = 0, s = 0, b; do { b = byte(); r |= (b & 127) << s; s += 7; } while (b & 128 && s < 35); return r; }, sn = () => { const r = n(); return r >>> 1 ^ -(r & 1); };
  const str = () => { let c = n(); if (!c) return null; c--; const v = T.decode(buf.subarray(p, p + c)); p += c; return v; }, ref = () => { const i = n(); return i ? S[i - 1] : null; };
  const many = fn => { const c = n(), a = []; for (let i = 0; i < c; i++) a.push(fn(i)); return a; }, floats = c => { const a = new Float32Array(c); for (let i = 0; i < c; i++) a[i] = f(); return a; }, shorts = () => { const c = n(), a = new Uint16Array(c); for (let i = 0; i < c; i++) { a[i] = D.getUint16(p); p += 2; } return a; };
  const color = () => { const a = [byte() / 255, byte() / 255, byte() / 255, byte() / 255]; return a; };
  const verts = c => { if (!bool()) return { v: floats(c * 2), b: null }; const v = [], b = []; for (let i = 0; i < c; i++) { const k = n(); b.push(k); for (let j = 0; j < k; j++) { b.push(n()); v.push(f(), f(), f()); } } return { v: new Float32Array(v), b: new Uint16Array(b) }; };
  const out = { hash: str(), version: str(), x: f(), y: f(), w: f(), h: f() }, extra = bool(); if (!/^3\.8/.test(out.version)) throw Error("version " + out.version); if (extra) { f(); str(); str(); }
  S = many(str);
  out.bones = many(i => { const b = { name: str(), parent: i ? n() : -1, r: f(), x: f(), y: f(), sx: f(), sy: f(), hx: f(), hy: f(), len: f(), mode: n(), skin: bool() }; if (extra) i32(); return b; });
  out.slots = many(() => { const s = { name: str(), bone: n(), color: color() }; i32(); s.att = ref(); s.blend = n(); return s; });
  out.ik = many(() => ({ name: str(), order: n(), skin: bool(), bones: many(n), target: n(), mix: f(), soft: f(), bend: D.getInt8(p++), compress: bool(), stretch: bool(), uniform: bool() }));
  out.tc = many(() => ({ name: str(), order: n(), skin: bool(), bones: many(n), target: n(), local: bool(), relative: bool(), oR: f(), oX: f(), oY: f(), oSX: f(), oSY: f(), oHY: f(), mR: f(), mT: f(), mS: f(), mH: f() }));
  out.pc = many(() => ({ name: str(), order: n(), skin: bool(), bones: many(n), target: n(), posMode: n(), spaceMode: n(), rotMode: n(), oR: f(), pos: f(), space: f(), mR: f(), mT: f() }));
  const attach = key => {
    const a = { name: ref() ?? key }, t = a.type = byte();
    if (t === 0) { a.path = ref() ?? a.name; Object.assign(a, { r: f(), x: f(), y: f(), sx: f(), sy: f(), w: f(), h: f(), color: color() }); }
    else if (t === 1) { a.n = n(); Object.assign(a, verts(a.n)); if (extra) i32(); }
    else if (t === 2) { a.path = ref() ?? a.name; a.color = color(); a.n = n(); a.uv = floats(a.n * 2); a.tri = shorts(); Object.assign(a, verts(a.n)); n(); if (extra) { shorts(); f(); f(); } }
    else if (t === 3) { a.path = ref() ?? a.name; a.color = color(); a.skin = ref(); a.parent = ref(); a.inherit = bool(); if (extra) { f(); f(); } }
    else if (t === 4) { a.closed = bool(); a.constant = bool(); a.n = n(); Object.assign(a, verts(a.n)); a.lengths = floats(a.n / 3 | 0); if (extra) i32(); }
    else if (t === 5) { f(); f(); f(); if (extra) i32(); }
    else if (t === 6) { a.end = n(); a.n = n(); Object.assign(a, verts(a.n)); if (extra) i32(); }
    else throw Error("attachment type " + t);
    return a;
  };
  const skin = first => { const k = { name: "default", bones: [], att: [] }; if (!first) { k.name = ref(); k.bones = many(n); many(n); many(n); many(n); } const c = n(); if (first && !c) return null; for (let i = 0; i < c; i++) { const s = n(), m = k.att[s] ??= {}; many(() => { const key = ref(); m[key] = attach(key); }); } return k; };
  const base = skin(true); out.skins = base ? [base] : []; out.skins.push(...many(() => skin(false)));
  for (const k of out.skins) k.att.forEach((m, slot) => { for (const a of Object.values(m)) if (a.type === 3) { const src = (a.skin === null ? base : out.skins.find(x => x.name === a.skin)).att[slot][a.parent]; Object.assign(a, { n: src.n, uv: src.uv, tri: src.tri, v: src.v, b: src.b, deform: a.inherit ? src : a }); } });
  many(() => { ref(); sn(); f(); str(); if (str() !== null) { f(); f(); } });
  // Frames: t = times, v = values (size per frame), c = curve per frame (0 straight, 1 stepped, or a table)
  const curve = () => { const t = byte(); if (t < 2) return t; const a = f(), b = f(), c = f(), d = f(), q = new Float32Array(18); let tx = (-a * 2 + c) * .03, ty = (-b * 2 + d) * .03, d3x = ((a - c) * 3 + 1) * .006, d3y = ((b - d) * 3 + 1) * .006, d2x = tx * 2 + d3x, d2y = ty * 2 + d3y, dx = a * .3 + tx + d3x * .16666667, dy = b * .3 + ty + d3y * .16666667, x = dx, y = dy;
    for (let i = 0; i < 18; i += 2) { q[i] = x; q[i + 1] = y; dx += d2x; dy += d2y; d2x += d3x; d2y += d3y; x += dx; y += dy; } return q; };
  const frames = (size, read, curved = true) => { const c = n(), o = { t: new Float32Array(c), v: size ? new Float32Array(c * size) : [], c: [], size }; for (let i = 0; i < c; i++) { o.t[i] = f(); read(o.v, i * (size || 1)); if (curved && i < c - 1) o.c.push(curve()); } return o; };
  const fl = k => (v, i) => { for (let j = 0; j < k; j++) v[i + j] = f(); };
  out.cut = p; out.anims = many(() => {
    const from = p, a = { name: str(), lines: [], end: 0 }, add = (kind, i, fr, more) => { a.lines.push({ kind, i, ...fr, ...more }); if (fr.t.length) a.end = Math.max(a.end, fr.t[fr.t.length - 1]); }, loop = fn => many(() => { const i = n(); many(() => fn(i)); });
    loop(i => { const t = byte(); t === 0 ? add("att", i, frames(0, (v, k) => { v[k] = ref(); }, false)) : t === 1 ? add("color", i, frames(4, (v, k) => v.set(color(), k))) : add("color", i, frames(4, (v, k) => { v.set(color(), k); i32(); })); });
    loop(i => { const t = byte(); t === 0 ? add("rot", i, frames(1, fl(1))) : add(["", "move", "scale", "shear"][t], i, frames(2, fl(2))); });
    many(() => add("ik", n(), frames(5, (v, i) => { v[i] = f(); v[i + 1] = f(); v[i + 2] = D.getInt8(p++); v[i + 3] = byte(); v[i + 4] = byte(); })));
    many(() => add("tc", n(), frames(4, fl(4))));
    loop(i => { const t = byte(); add(["ppos", "pspace", "pmix"][t], i, frames(t === 2 ? 2 : 1, fl(t === 2 ? 2 : 1))); });
    many(() => { const k = out.skins[n()]; many(() => { const s = n(); many(() => { const at = k.att[s][ref()], wt = !!at.b, len = wt ? at.v.length / 3 * 2 : at.v.length; add("deform", s, frames(0, (v, i) => { let e = n(); if (!e) { v[i] = wt ? null : at.v; return; } const st = n(), q = wt ? new Float32Array(len) : at.v.slice(); e += st; for (let j = st; j < e; j++) q[j] += f(); v[i] = q; }), { at, len }); }); }); });
    { const c = n(); if (c) { const o = { t: new Float32Array(c), v: [] }, all = out.slots.length; for (let i = 0; i < c; i++) { o.t[i] = f(); const k = n(), order = new Int32Array(all).fill(-1), rest = []; let at = 0; for (let j = 0; j < k; j++) { const s = n(); while (at !== s) rest.push(at++); order[at + n()] = at++; } while (at < all) rest.push(at++); for (let j = all - 1; j >= 0; j--) if (order[j] < 0) order[j] = rest.pop(); o.v.push(k ? order : null); } add("order", 0, o); } }
    { const c = n(); for (let i = 0; i < c; i++) { a.end = Math.max(a.end, f()); n(); sn(); f(); if (bool()) str(); } }
    a.from = from; a.to = p; return a;
  });
  out.left = buf.length - p; return out;
}
function readAtlas(text) {
  const pages = [], R = {}; let page = null, r = null;
  for (const l of text.split(/\r?\n/)) {
    if (!l.trim()) { page = null; continue; }
    const m = l.match(/^\s*(\w+):\s*(.*)$/), v = m && m[2].split(",").map(x => +x);
    if (!m) { page ? (r = R[l.trim()] ??= { page: pages.length - 1 }) : (pages.push(page = { name: l.trim() }), r = null); }
    else if (!r) { if (m[1] === "size") [page.w, page.h] = v; }
    else if (m[1] === "rotate") r.rot = m[2] === "true" ? 90 : m[2] === "false" ? 0 : +m[2]; else if (m[1] === "xy") [r.x, r.y] = v; else if (m[1] === "size") [r.w, r.h] = v; else if (m[1] === "orig") [r.ow, r.oh] = v; else if (m[1] === "offset") [r.ox, r.oy] = v;
  }
  return { pages, R };
}
// Works out where every part of a portrait is at a moment in time. Written for this page from the file format; lengths in file units, y up.
const RAD = Math.PI / 180, DEG = 180 / Math.PI, { sin, cos, atan2, sqrt, abs, acos, min, max, PI } = Math;
const turn = r => { r %= 360; return r > 180 ? r - 360 : r < -180 ? r + 360 : r; }, half = r => r > PI ? r - 2 * PI : r < -PI ? r + 2 * PI : r, over = d => d ? 1 / d : 0;  // over: a part shrunk to nothing has no way back, use 0
class Pose {
  constructor(data, skinName) {
    this.data = data; this.skin = data.skins.find(s => s.name === skinName) || data.skins[0]; this.base = data.skins.find(s => s.name === "default");
    this.bones = data.bones.map((d, i) => ({ d, i, p: null, kids: [] })); this.bones.forEach(b => { if (b.d.parent >= 0) { b.p = this.bones[b.d.parent]; b.p.kids.push(b); } });
    this.slots = data.slots.map((d, i) => ({ d, i, bone: this.bones[d.bone], color: [1, 1, 1, 1], att: null, deform: null }));
    const link = c => ({ d: c, bones: c.bones.map(i => this.bones[i]) }); this.ik = data.ik.map(c => ({ ...link(c), target: this.bones[c.target] })); this.tc = data.tc.map(c => ({ ...link(c), target: this.bones[c.target] })); this.pc = data.pc.map(c => ({ ...link(c), target: this.slots[c.target] }));
    this.setup(); this.plan();
  }
  find(slot, name) { return name === null ? null : this.skin?.att[slot]?.[name] ?? this.base?.att[slot]?.[name] ?? null; }
  setup() {
    for (const b of this.bones) { const d = b.d; b.x = d.x; b.y = d.y; b.r = d.r; b.sx = d.sx; b.sy = d.sy; b.hx = d.hx; b.hy = d.hy; }
    for (const s of this.slots) { s.color[0] = s.d.color[0]; s.color[1] = s.d.color[1]; s.color[2] = s.d.color[2]; s.color[3] = s.d.color[3]; s.att = this.find(s.i, s.d.att); s.deform = null; }
    for (const c of this.ik) { c.mix = c.d.mix; c.soft = c.d.soft; c.bend = c.d.bend; c.compress = c.d.compress; c.stretch = c.d.stretch; } for (const c of this.tc) { c.mR = c.d.mR; c.mT = c.d.mT; c.mS = c.d.mS; c.mH = c.d.mH; }
    for (const c of this.pc) { c.pos = c.d.pos; c.space = c.d.space; c.mR = c.d.mR; c.mT = c.d.mT; } this.order = null;
  }
  // The order in which bones and constraints have to be worked out
  plan() {
    const list = this.steps = [], redo = this.redo = [], done = new Set(), has = b => list.includes(b); for (const b of this.bones) b.sorted = false;
    const bone = b => { if (b.sorted) return; if (b.p) bone(b.p); b.sorted = true; list.push(b); }, reset = kids => { for (const b of kids) { if (b.sorted) reset(b.kids); b.sorted = false; } };
    const pathBones = (att, sb) => { if (att?.type !== 4) return; if (!att.b) return bone(sb); for (let i = 0; i < att.b.length;) { const n = att.b[i++]; for (let j = 0; j < n; j++) bone(this.bones[att.b[i++]]); } };
    const total = this.ik.length + this.tc.length + this.pc.length;
    for (let o = 0; o < total; o++) {
      let c = this.ik.find(c => c.d.order === o && !done.has(c));
      if (c) { done.add(c); c.kind = "ik"; bone(c.target); bone(c.bones[0]); const last = c.bones.at(-1); if (c.bones.length > 1 && !has(last)) redo.push(last); list.push(c); reset(c.bones[0].kids); last.sorted = true; continue; }
      if (c = this.tc.find(c => c.d.order === o && !done.has(c))) { done.add(c); c.kind = "tc"; bone(c.target); for (const b of c.bones) if (c.d.local) { if (b.p) bone(b.p); if (!has(b)) redo.push(b); } else bone(b); list.push(c); for (const b of c.bones) reset(b.kids); for (const b of c.bones) b.sorted = true; continue; }
      if (c = this.pc.find(c => c.d.order === o && !done.has(c))) { done.add(c); c.kind = "pc"; const s = c.target; for (const k of this.data.skins) for (const a of Object.values(k.att[s.i] || {})) pathBones(a, s.bone); pathBones(s.att, s.bone); for (const b of c.bones) bone(b); list.push(c); for (const b of c.bones) reset(b.kids); for (const b of c.bones) b.sorted = true; }
    }
    for (const b of this.bones) bone(b);
  }
  at(anim, time) {
    this.setup();
    for (const l of anim.lines) {
      const T = l.t; if (time < T[0]) continue; let i = 0, hi = T.length - 1; while (i < hi) { const m = i + hi + 1 >> 1; T[m] <= time ? i = m : hi = m - 1; }
      const last = i === T.length - 1;
      if (l.kind === "att") { const s = this.slots[l.i]; s.att = this.find(l.i, l.v[i]); s.deform = null; continue; } if (l.kind === "order") { this.order = l.v[i]; continue; }
      let k = 0; if (!last) { k = (time - T[i]) / (T[i + 1] - T[i]); const c = l.c[i]; if (c === 1) k = 0; else if (c) k = bend(c, k); }
      const v = l.v, n = l.size, mix = j => { const a = v[i * n + j]; return last ? a : a + (v[i * n + n + j] - a) * k; };
      if (l.kind === "deform") { const s = this.slots[l.i], a = s.att; if (!a || (a.deform || a) !== l.at) continue; const A = v[i], B = last ? A : v[i + 1]; if (!A && !B) { s.deform = null; continue; } const q = s.room?.length === l.len ? s.room : s.room = new Float32Array(l.len); for (let j = 0; j < l.len; j++) { const x = A ? A[j] : 0; q[j] = x + ((B ? B[j] : 0) - x) * k; } s.deform = q; continue; }
      switch (l.kind) {
        case "rot": { const b = this.bones[l.i], a = v[i]; b.r = b.d.r + turn(last ? a : a + turn(v[i + 1] - a) * k); break; }
        case "move": { const b = this.bones[l.i]; b.x = b.d.x + mix(0); b.y = b.d.y + mix(1); break; } case "scale": { const b = this.bones[l.i]; b.sx = b.d.sx * mix(0); b.sy = b.d.sy * mix(1); break; } case "shear": { const b = this.bones[l.i]; b.hx = b.d.hx + mix(0); b.hy = b.d.hy + mix(1); break; }
        case "color": { const c = this.slots[l.i].color; for (let j = 0; j < 4; j++) c[j] = mix(j); break; }
        case "ik": { const c = this.ik[l.i]; c.mix = mix(0); c.soft = mix(1); c.bend = v[i * n + 2]; c.compress = !!v[i * n + 3]; c.stretch = !!v[i * n + 4]; break; } case "tc": { const c = this.tc[l.i]; c.mR = mix(0); c.mT = mix(1); c.mS = mix(2); c.mH = mix(3); break; }
        case "ppos": this.pc[l.i].pos = mix(0); break; case "pspace": this.pc[l.i].space = mix(0); break; case "pmix": this.pc[l.i].mR = mix(0); this.pc[l.i].mT = mix(1);
      }
    }
    for (const b of this.redo) { b.ax = b.x; b.ay = b.y; b.ar = b.r; b.asx = b.sx; b.asy = b.sy; b.ahx = b.hx; b.ahy = b.hy; b.ok = true; }
    for (const s of this.steps) s.kind === "ik" ? s.bones.length > 1 ? ik2(s.bones[0], s.bones[1], s.target.wx, s.target.wy, s.bend, s.stretch, s.soft, s.mix) : ik1(s.bones[0], s.target.wx, s.target.wy, s.compress, s.stretch, s.d.uniform, s.mix) : s.kind === "tc" ? follow(s) : s.kind === "pc" ? this.path(s) : place(s, s.x, s.y, s.r, s.sx, s.sy, s.hx, s.hy);
  }
  // Corner positions of a shape; start and count are in numbers, two per corner
  shape(slot, a, start = 0, count = a.n * 2, out = new Float32Array(count), o = 0) {
    const D = slot.deform && (a.deform || a) === (slot.att?.deform || slot.att) ? slot.deform : null, B = this.bones;
    if (!a.b) { const v = D || a.v, b = slot.bone; for (let i = start, e = start + count; i < e; i += 2) { const x = v[i], y = v[i + 1]; out[o++] = x * b.a + y * b.b + b.wx; out[o++] = x * b.c + y * b.d2 + b.wy; } return out; }
    let v = 0, w = 0, f = 0; for (let i = 0; i < start; i += 2) { const n = a.b[v]; v += n + 1; w += n; } f = w * 2; w *= 3;
    for (let i = 0; i < count; i += 2) { let x = 0, y = 0, n = a.b[v++]; while (n--) { const b = B[a.b[v++]], px = a.v[w] + (D ? D[f] : 0), py = a.v[w + 1] + (D ? D[f + 1] : 0), g = a.v[w + 2]; x += (px * b.a + py * b.b + b.wx) * g; y += (px * b.c + py * b.d2 + b.wy) * g; w += 3; f += 2; } out[o++] = x; out[o++] = y; }
    return out;
  }
  path(c) {
    const att = c.target.att; if (att?.type !== 4) return; const { mR, mT, bones, d } = c; if (!(mT > 0) && !(mR > 0)) return;
    const tangents = d.rotMode === 0, scale = d.rotMode === 2, pct = d.spaceMode === 2, n = bones.length, count = tangents ? n : n + 1, spaces = new Float64Array(count), lens = scale ? new Float64Array(n) : null;
    if (scale || !pct) for (let i = 0; i < count - 1; i++) { const b = bones[i], L = b.d.len; if (L < 1e-5) { spaces[i + 1] = 0; continue; } const len = sqrt((L * b.a) ** 2 + (L * b.c) ** 2); if (scale) lens[i] = len; spaces[i + 1] = pct ? c.space : (d.spaceMode === 0 ? L + c.space : c.space) * len / L; } else for (let i = 1; i < count; i++) spaces[i] = c.space;
    const P = this.along(att, c.target, c.pos, spaces, tangents, d.posMode === 1, pct); let bx = P[0], by = P[1], off = d.oR, tip = false;
    if (off === 0) tip = d.rotMode === 1; else { const p = c.target.bone; off *= p.a * p.d2 - p.b * p.c > 0 ? RAD : -RAD; }
    for (let i = 0, p = 3; i < n; i++, p += 3) {
      const b = bones[i]; b.wx += (bx - b.wx) * mT; b.wy += (by - b.wy) * mT; const x = P[p], y = P[p + 1], dx = x - bx, dy = y - by; if (scale && lens[i]) { const s = (sqrt(dx * dx + dy * dy) / lens[i] - 1) * mR + 1; b.a *= s; b.c *= s; } bx = x; by = y;
      if (mR > 0) { const B = [b.a, b.b, b.c, b.d2]; let r = (tangents ? P[p - 1] : spaces[i + 1] === 0 ? P[p + 2] : atan2(dy, dx)) - atan2(b.c, b.a); if (tip) { const C = cos(r), S = sin(r), L = b.d.len; bx += (L * (C * B[0] - S * B[2]) - dx) * mR; by += (L * (S * B[0] + C * B[2]) - dy) * mR; } else r += off; spin(b, half(r) * mR); }
      b.ok = false;
    }
  }
  along(path, slot, position, spaces, tangents, pctPos, pctSpace) {
    const out = new Float64Array(spaces.length * 3 + 2), closed = path.closed; let len = path.n * 2, curves = len / 6, total, prev = -1;
    const before = (p, w, i, o) => { const r = atan2(w[i + 3] - w[i + 1], w[i + 2] - w[i]); out[o] = w[i] + p * cos(r); out[o + 1] = w[i + 1] + p * sin(r); out[o + 2] = r; }, after = (p, w, i, o) => { const x = w[i + 2], y = w[i + 3], r = atan2(y - w[i + 1], x - w[i]); out[o] = x + p * cos(r); out[o + 1] = y + p * sin(r); out[o + 2] = r; };
    const point = (p, w, j, o, tan) => { const x1 = w[j], y1 = w[j + 1], a = w[j + 2], b = w[j + 3], c = w[j + 4], d = w[j + 5], x2 = w[j + 6], y2 = w[j + 7]; if (p === 0 || isNaN(p)) { out[o] = x1; out[o + 1] = y1; out[o + 2] = atan2(b - y1, a - x1); return; }
      const u = 1 - p, k0 = u * u * u, k1 = 3 * u * u * p, k2 = 3 * u * p * p, k3 = p * p * p, x = x1 * k0 + a * k1 + c * k2 + x2 * k3, y = y1 * k0 + b * k1 + d * k2 + y2 * k3; out[o] = x; out[o + 1] = y; if (tan) out[o + 2] = p < .001 ? atan2(b - y1, a - x1) : atan2(y - (y1 * u * u + b * u * p * 2 + d * p * p), x - (x1 * u * u + a * u * p * 2 + c * p * p)); };
    const where = (p, L) => { let i = 0; while (i < L.length - 1 && p > L[i]) i++; const a = i ? L[i - 1] : 0; return [i, (p - a) / (L[i] - a)]; };
    if (!path.constant) {
      const L = path.lengths; curves -= closed ? 1 : 2; total = L[curves]; if (pctPos) position *= total; if (pctSpace) for (let i = 1; i < spaces.length; i++) spaces[i] *= total; const w = new Float32Array(8), table = L.subarray(0, curves + 1);
      for (let i = 0, o = 0; i < spaces.length; i++, o += 3) { position += spaces[i]; let p = position; if (closed) { p %= total; if (p < 0) p += total; } else if (p < 0) { this.shape(slot, path, 2, 4, w, 0); prev = -1; before(p, w, 0, o); continue; } else if (p > total) { this.shape(slot, path, len - 6, 4, w, 0); prev = -1; after(p - total, w, 0, o); continue; }
        const [k, q] = where(p, table); if (k !== prev) { prev = k; if (closed && k === curves) { this.shape(slot, path, len - 4, 4, w, 0); this.shape(slot, path, 0, 4, w, 4); } else this.shape(slot, path, k * 6 + 2, 8, w, 0); } point(q, w, 0, o, tangents || i > 0 && spaces[i] === 0); }
      return out;
    }
    let w; if (closed) { len += 2; w = new Float32Array(len); this.shape(slot, path, 2, len - 4, w, 0); this.shape(slot, path, 0, 2, w, len - 4); w[len - 2] = w[0]; w[len - 1] = w[1]; } else { curves--; len -= 4; w = new Float32Array(len); this.shape(slot, path, 2, len, w, 0); }
    const steps = (j, n) => { const h = 1 / n, x1 = w[j], y1 = w[j + 1], a = w[j + 2], b = w[j + 3], c = w[j + 4], d = w[j + 5], x2 = w[j + 6], y2 = w[j + 7], q = []; let sum = 0, X = x1, Y = y1; for (let i = 1; i <= n; i++) { const p = i * h, u = 1 - p, k0 = u * u * u, k1 = 3 * u * u * p, k2 = 3 * u * p * p, k3 = p * p * p, x = x1 * k0 + a * k1 + c * k2 + x2 * k3, y = y1 * k0 + b * k1 + d * k2 + y2 * k3; sum += sqrt((x - X) ** 2 + (y - Y) ** 2); q.push(sum); X = x; Y = y; } return q; };
    const L = []; total = 0; for (let i = 0; i < curves; i++) { total += steps(i * 6, 4)[3]; L.push(total); } position *= pctPos ? total : total / path.lengths[curves - 1]; if (pctSpace) for (let i = 1; i < spaces.length; i++) spaces[i] *= total; let seg;
    for (let i = 0, o = 0; i < spaces.length; i++, o += 3) { position += spaces[i]; let p = position; if (closed) { p %= total; if (p < 0) p += total; } else if (p < 0) { before(p, w, 0, o); continue; } else if (p > total) { after(p - total, w, len - 4, o); continue; }
      const [k, q] = where(p, L); if (k !== prev) { prev = k; seg = steps(k * 6, 10); } const [s, t] = where(q * seg[9], seg); point((s + t) * .1, w, k * 6, o, tangents || i > 0 && spaces[i] === 0); }
    return out;
  }
}
function bend(q, k) { let x = 0, y = 0; for (let i = 0; i < 18; i += 2) { const X = q[i], Y = q[i + 1]; if (X >= k) return y + (Y - y) * (k - x) / (X - x); x = X; y = Y; } return y + (1 - y) * (k - x) / (1 - x); }
function place(b, x, y, r, sx, sy, hx, hy) {
  b.ax = x; b.ay = y; b.ar = r; b.asx = sx; b.asy = sy; b.ahx = hx; b.ahy = hy; b.ok = true; const p = b.p, c1 = q => cos(q * RAD), s1 = q => sin(q * RAD);
  if (!p) { b.a = c1(r + hx) * sx; b.b = c1(r + 90 + hy) * sy; b.c = s1(r + hx) * sx; b.d2 = s1(r + 90 + hy) * sy; b.wx = x; b.wy = y; return; }
  let pa = p.a, pb = p.b, pc = p.c, pd = p.d2, a, d, c, e; b.wx = pa * x + pb * y + p.wx; b.wy = pc * x + pd * y + p.wy;
  switch (b.d.mode) {
    case 0: a = c1(r + hx) * sx; d = c1(r + 90 + hy) * sy; c = s1(r + hx) * sx; e = s1(r + 90 + hy) * sy; break;
    case 1: b.a = c1(r + hx) * sx; b.b = c1(r + 90 + hy) * sy; b.c = s1(r + hx) * sx; b.d2 = s1(r + 90 + hy) * sy; return;
    case 2: { let s = pa * pa + pc * pc, q; if (s > .0001) { s = abs(pa * pd - pb * pc) / s; pb = pc * s; pd = pa * s; q = atan2(pc, pa) * DEG; } else { pa = pc = 0; q = 90 - atan2(pd, pb) * DEG; } const u = r + hx - q, v = r + hy - q + 90; a = c1(u) * sx; d = c1(v) * sy; c = s1(u) * sx; e = s1(v) * sy; b.a = pa * a - pb * c; b.b = pa * d - pb * e; b.c = pc * a + pd * c; b.d2 = pc * d + pd * e; return; }
    default: { const C = c1(r), S = s1(r); let za = pa * C + pb * S, zc = pc * C + pd * S, s = sqrt(za * za + zc * zc); if (s > 1e-5) s = 1 / s; za *= s; zc *= s; s = sqrt(za * za + zc * zc); if (b.d.mode === 3 && pa * pd - pb * pc < 0) s = -s; const q = PI / 2 + atan2(zc, za), zb = cos(q) * s, zd = sin(q) * s; a = c1(hx) * sx; d = c1(90 + hy) * sy; c = s1(hx) * sx; e = s1(90 + hy) * sy; pa = za; pb = zb; pc = zc; pd = zd; }
  }
  b.a = pa * a + pb * c; b.b = pa * d + pb * e; b.c = pc * a + pd * c; b.d2 = pc * d + pd * e;
}
function local(b) {  // Works back from the world position after a constraint moved a bone
  b.ok = true; const p = b.p, { a, b: q, c, d2: d } = b; if (!p) { b.ax = b.wx; b.ay = b.wy; b.ar = atan2(c, a) * DEG; b.asx = sqrt(a * a + c * c); b.asy = sqrt(q * q + d * d); b.ahx = 0; b.ahy = atan2(a * q + c * d, a * d - q * c) * DEG; return; }
  const I = over(p.a * p.d2 - p.b * p.c), dx = b.wx - p.wx, dy = b.wy - p.wy; b.ax = (dx * p.d2 - dy * p.b) * I; b.ay = (dy * p.a - dx * p.c) * I; const ia = I * p.d2, id = I * p.a, ib = I * p.b, ic = I * p.c, ra = ia * a - ib * c, rb = ia * q - ib * d, rc = id * c - ic * a, rd = id * d - ic * q;
  b.ahx = 0; b.asx = sqrt(ra * ra + rc * rc); if (b.asx > .0001) { const det = ra * rd - rb * rc; b.asy = det / b.asx; b.ahy = atan2(ra * rb + rc * rd, det) * DEG; b.ar = atan2(rc, ra) * DEG; } else { b.asx = 0; b.asy = sqrt(rb * rb + rd * rd); b.ahy = 0; b.ar = 90 - atan2(rd, rb) * DEG; }
}
function spin(b, r) { const C = cos(r), S = sin(r), { a, b: q, c, d2: d } = b; b.a = C * a - S * c; b.b = C * q - S * d; b.c = S * a + C * c; b.d2 = S * q + C * d; }
function ik1(b, X, Y, compress, stretch, uniform, mix) {
  if (!b.ok) local(b); const p = b.p; let pb = p.b, pd = p.d2, r = -b.ahx - b.ar, tx, ty; const pa = p.a, pc = p.c;
  if (b.d.mode === 1) { tx = X - b.wx; ty = Y - b.wy; } else { if (b.d.mode === 2) { const s = abs(pa * pd - pb * pc) * over(pa * pa + pc * pc); pb = -pc * s; pd = pa * s; r += atan2(pc, pa) * DEG; } const x = X - p.wx, y = Y - p.wy, d = over(pa * pd - pb * pc); tx = (x * pd - y * pb) * d - b.ax; ty = (y * pa - x * pc) * d - b.ay; }
  r += atan2(ty, tx) * DEG; if (b.asx < 0) r += 180; if (r > 180) r -= 360; else if (r < -180) r += 360; let sx = b.asx, sy = b.asy;
  if (compress || stretch) { if (b.d.mode > 2) { tx = X - b.wx; ty = Y - b.wy; } const L = b.d.len * sx, dd = sqrt(tx * tx + ty * ty); if ((compress && dd < L || stretch && dd > L) && L > .0001) { const s = (dd / L - 1) * mix + 1; sx *= s; if (uniform) sy *= s; } }
  place(b, b.ax, b.ay, b.ar + r * mix, sx, sy, b.ahx, b.ahy);
}
function ik2(p, c, X, Y, dir, stretch, soft, mix) {
  if (!mix) return place(c, c.x, c.y, c.r, c.sx, c.sy, c.hx, c.hy); if (!p.ok) local(p); if (!c.ok) local(c);
  const px = p.ax, py = p.ay; let psx = p.asx, sx = psx, psy = p.asy, csx = c.asx, o1 = 0, o2 = 0, s2 = 1; if (psx < 0) { psx = -psx; o1 = 180; s2 = -1; } if (psy < 0) { psy = -psy; s2 = -s2; } if (csx < 0) { csx = -csx; o2 = 180; }
  const cx = c.ax, u = abs(psx - psy) <= .0001, cy = u ? c.ay : 0, wx = p.a * cx + p.b * cy + p.wx, wy = p.c * cx + p.d2 * cy + p.wy, g = p.p, I = over(g.a * g.d2 - g.b * g.c); let x = wx - g.wx, y = wy - g.wy;
  const dx = (x * g.d2 - y * g.b) * I - px, dy = (y * g.a - x * g.c) * I - py, l1 = sqrt(dx * dx + dy * dy); let l2 = c.d.len * csx, a1, a2; if (l1 < .0001) { ik1(p, X, Y, false, stretch, false, mix); return place(c, cx, cy, 0, c.asx, c.asy, c.ahx, c.ahy); }
  x = X - g.wx; y = Y - g.wy; let tx = (x * g.d2 - y * g.b) * I - px, ty = (y * g.a - x * g.c) * I - py, dd = tx * tx + ty * ty;
  if (soft) { soft *= psx * (csx + 1) / 2; const td = sqrt(dd), sd = td - l1 - l2 * psx + soft; if (sd > 0) { let q = min(1, sd / (soft * 2)) - 1; q = (sd - soft * (1 - q * q)) / td; tx -= q * tx; ty -= q * ty; dd = tx * tx + ty * ty; } }
  if (u) { l2 *= psx; let k = (dd - l1 * l1 - l2 * l2) / (2 * l1 * l2); if (k < -1) k = -1; else if (k > 1) { k = 1; if (stretch) sx *= (sqrt(dd) / (l1 + l2) - 1) * mix + 1; } a2 = acos(k) * dir; const a = l1 + l2 * k, b = l2 * sin(a2); a1 = atan2(ty * a - tx * b, tx * a + ty * b); }
  else out: {
    const a = psx * l2, b = psy * l2, aa = a * a, bb = b * b, ta = atan2(ty, tx), k = bb * l1 * l1 + aa * dd - aa * bb, k1 = -2 * bb * l1, k2 = bb - aa, D = k1 * k1 - 4 * k2 * k;
    if (D >= 0) { let q = sqrt(D); if (k1 < 0) q = -q; q = -(k1 + q) / 2; const r0 = q / k2, r1 = k / q, r = abs(r0) < abs(r1) ? r0 : r1; if (r * r <= dd) { y = sqrt(dd - r * r) * dir; a1 = ta - atan2(y, r); a2 = atan2(y / psy, (r - l1) / psx); break out; } }
    let mA = PI, mX = l1 - a, mD = mX * mX, mY = 0, MA = 0, MX = l1 + a, MD = MX * MX, MY = 0, q = -a * l1 / (aa - bb); if (q >= -1 && q <= 1) { q = acos(q); x = a * cos(q) + l1; y = b * sin(q); const d = x * x + y * y; if (d < mD) { mA = q; mD = d; mX = x; mY = y; } if (d > MD) { MA = q; MD = d; MX = x; MY = y; } }
    if (dd <= (mD + MD) / 2) { a1 = ta - atan2(mY * dir, mX); a2 = mA * dir; } else { a1 = ta - atan2(MY * dir, MX); a2 = MA * dir; }
  }
  const os = atan2(cy, cx) * s2, wrap = r => r > 180 ? r - 360 : r < -180 ? r + 360 : r; place(p, px, py, p.ar + wrap((a1 - os) * DEG + o1 - p.ar) * mix, sx, p.asy, 0, 0); place(c, cx, cy, c.ar + wrap(((a2 + os) * DEG - c.ahx) * s2 + o2 - c.ar) * mix, c.asx, c.asy, c.ahx, c.ahy);
}
function follow(c) {
  const { d, target: t, mR, mT, mS, mH } = c; if (!d.local && !mR && !mT && !mS && !mH) return;  // the "local" kind also places its bones, so it always has to run
  if (d.local) {
    if (!t.ok) local(t);
    for (const b of c.bones) {
      if (!b.ok) local(b); let r = b.ar, x = b.ax, y = b.ay, sx = b.asx, sy = b.asy, hy = b.ahy;
      if (d.relative) { r += (t.ar + d.oR) * mR; x += (t.ax + d.oX) * mT; y += (t.ay + d.oY) * mT; sx *= (t.asx - 1 + d.oSX) * mS + 1; sy *= (t.asy - 1 + d.oSY) * mS + 1; hy += (t.ahy + d.oHY) * mH; }
      else { if (mR) r += turn(t.ar - r + d.oR) * mR; if (mT) { x += (t.ax - x + d.oX) * mT; y += (t.ay - y + d.oY) * mT; } if (mS) { if (sx > 1e-5) sx = (sx + (t.asx - sx + d.oSX) * mS) / sx; if (sy > 1e-5) sy = (sy + (t.asy - sy + d.oSY) * mS) / sy; } if (mH) hy += turn(t.ahy - hy + d.oHY) * mH; }
      place(b, x, y, r, sx, sy, b.ahx, hy);
    }
    return;
  }
  const { a: ta, b: tb, c: tc, d2: td } = t, k = ta * td - tb * tc > 0 ? RAD : -RAD, oR = d.oR * k, oH = d.oHY * k, X = d.oX * ta + d.oY * tb + t.wx, Y = d.oX * tc + d.oY * td + t.wy, L1 = sqrt(ta * ta + tc * tc), L2 = sqrt(tb * tb + td * td);
  for (const b of c.bones) {
    if (mR) spin(b, half(atan2(tc, ta) + oR - (d.relative ? 0 : atan2(b.c, b.a))) * mR);
    if (mT) { if (d.relative) { b.wx += X * mT; b.wy += Y * mT; } else { b.wx += (X - b.wx) * mT; b.wy += (Y - b.wy) * mT; } }
    if (mS > 0) { const f = (s, ts, o) => d.relative ? (ts - 1 + o) * mS + 1 : s > 1e-5 ? (s + (ts - s + o) * mS) / s : s; let s = f(sqrt(b.a * b.a + b.c * b.c), L1, d.oSX); b.a *= s; b.c *= s; s = f(sqrt(b.b * b.b + b.d2 * b.d2), L2, d.oSY); b.b *= s; b.d2 *= s; }
    if (mH > 0) { const by = atan2(b.d2, b.b), s = sqrt(b.b * b.b + b.d2 * b.d2), r = d.relative ? by + (half(atan2(td, tb) - atan2(tc, ta)) - PI / 2 + oH) * mH : by + (half(atan2(td, tb) - atan2(tc, ta) - (by - atan2(b.c, b.a))) + oH) * mH; b.b = cos(r) * s; b.d2 = sin(r) * s; }
    b.ok = false;
  }
}
// Draws a portrait: the background, then every slot in order. The frame is the game's own background shape at the size its full view uses,
// and the hero stands 8 units above the middle, plus the hero's own offset (measured from the game's screen).
const FRAME = [-14.67984, -22.72224, 14.63784, 22.59572], LIFT = 8;
class Portrait {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext("webgl2", { alpha: false, antialias: true, stencil: true, preserveDrawingBuffer: true }); if (!gl) throw Error("no webgl"); this.canvas = canvas; this.V = []; this.I = [];
    const make = (t, s) => { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(h)); return h; }, pr = gl.createProgram();
    gl.attachShader(pr, make(gl.VERTEX_SHADER, "attribute vec2 p,t;attribute vec4 c;uniform vec4 v;varying vec2 u;varying vec4 k;void main(){u=t;k=c;gl_Position=vec4(p*v.xy+v.zw,0,1);}")); gl.attachShader(pr, make(gl.FRAGMENT_SHADER, "precision mediump float;varying vec2 u;varying vec4 k;uniform sampler2D s;void main(){gl_FragColor=texture2D(s,u)*k;}")); gl.linkProgram(pr); gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); ["p", "t", "c"].forEach((n, i) => { const l = gl.getAttribLocation(pr, n); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, i === 2 ? 4 : 2, gl.FLOAT, false, 32, i * 8); }); this.view = gl.getUniformLocation(pr, "v");
    gl.enable(gl.BLEND);
  }
  load(skel, atlas, place, sheet, back) {
    const { gl } = this; [this.scale, this.dx, this.dy] = place; this.atlas = atlas; this.pose = new Pose(skel, "default"); this.anim = skel.anims[0]; this.uv = new Map(); if (this.sheet) { gl.deleteTexture(this.sheet); gl.deleteTexture(this.back); }
    const tex = im => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
    this.sheet = tex(sheet); this.back = tex(back);
  }
  // Where a shape's corners sit on the picture sheet; parts can be stored turned and with their empty edges cut off
  uvs(a) {
    let q = this.uv.get(a); if (q !== undefined) return q; const r = this.atlas.R[a.path], pg = r && this.atlas.pages[r.page]; if (!r) { this.uv.set(a, null); return null; }
    const src = a.type === 0 ? null : a.uv, n = src ? src.length : 8, box = [0, r.h, 0, 0, r.w, 0, r.w, r.h]; q = new Float32Array(n);
    for (let i = 0; i < n; i += 2) { const x = src ? src[i] * r.ow - r.ox : box[i], y = src ? src[i + 1] * r.oh - (r.oh - r.oy - r.h) : box[i + 1], [u, v] = r.rot === 90 ? [y, r.w - x] : r.rot === 180 ? [r.w - x, r.h - y] : r.rot === 270 ? [r.h - y, x] : [x, y]; q[i] = (r.x + u) / pg.w; q[i + 1] = (r.y + v) / pg.h; }
    if (!src) { const kx = a.w / r.ow * a.sx, ky = a.h / r.oh * a.sy, x = -a.w / 2 * a.sx + r.ox * kx, y = -a.h / 2 * a.sy + r.oy * ky, X = x + r.w * kx, Y = y + r.h * ky, c = Math.cos(a.r * RAD), s = Math.sin(a.r * RAD); a.box = [[x, y], [x, Y], [X, Y], [X, y]].flatMap(([p, q]) => [p * c - q * s + a.x, q * c + p * s + a.y]); }
    this.uv.set(a, q); return q;
  }
  flush() { const { gl, V, I } = this; if (!I.length) return; gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(V), gl.STREAM_DRAW); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(I), gl.STREAM_DRAW); gl.drawElements(gl.TRIANGLES, I.length, gl.UNSIGNED_SHORT, 0); V.length = I.length = 0; }
  put(xy, uv, tri, c) { const { V, I } = this; if (V.length / 8 + xy.length / 2 > 65000) this.flush(); const o = V.length / 8; for (let i = 0; i < xy.length; i += 2) V.push(xy[i], xy[i + 1], uv ? uv[i] : 0, uv ? uv[i + 1] : 0, c[0], c[1], c[2], c[3]); for (let i = 0; i < tri.length; i++) I.push(tri[i] + o); }
  draw(time) {
    const { gl, canvas, pose, scale } = this, [x0, y0, x1, y1] = FRAME, sx = 2 / (x1 - x0), sy = 2 / (y1 - y0), quad = [0, 1, 2, 0, 2, 3]; gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.STENCIL_BUFFER_BIT); gl.disable(gl.STENCIL_TEST);
    gl.uniform4f(this.view, sx, sy, -(x0 + x1) / 2 * sx, -(y0 + y1) / 2 * sy); gl.blendFunc(gl.ONE, gl.ZERO); gl.bindTexture(gl.TEXTURE_2D, this.back); this.put([x0, y0, x0, y1, x1, y1, x1, y0], [0, 1, 0, 0, 1, 0, 1, 1], quad, [1, 1, 1, 1]); this.flush();
    gl.uniform4f(this.view, sx * scale, sy * scale, (this.dx - (x0 + x1) / 2) * sx, (LIFT + this.dy - (y0 + y1) / 2) * sy); gl.bindTexture(gl.TEXTURE_2D, this.sheet); pose.at(this.anim, this.anim.end ? time % this.anim.end : 0);
    const modes = [[gl.ONE, gl.ONE_MINUS_SRC_ALPHA], [gl.ONE, gl.ONE], [gl.DST_COLOR, gl.ONE_MINUS_SRC_ALPHA], [gl.ONE, gl.ONE_MINUS_SRC_COLOR]]; let mode = -1, until = -1;
    for (let i = 0; i < pose.slots.length; i++) {
      const s = pose.slots[pose.order ? pose.order[i] : i], a = s.att;
      if (a?.type === 6) { if (until < 0) { this.flush(); const xy = pose.shape(s, a), tri = []; for (let j = 1; j < a.n - 1; j++) tri.push(0, j, j + 1); gl.clear(gl.STENCIL_BUFFER_BIT); gl.enable(gl.STENCIL_TEST); gl.colorMask(false, false, false, false); gl.stencilFunc(gl.ALWAYS, 0, 1); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INVERT); this.put(xy, null, tri, [0, 0, 0, 0]); this.flush(); gl.colorMask(true, true, true, true); gl.stencilFunc(gl.EQUAL, 1, 1); gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP); until = a.end; } }
      else if (a && a.type !== 1 && a.type < 4) {
        const alpha = s.color[3] * a.color[3], uv = alpha > 0 && this.uvs(a); if (uv) { if (s.d.blend !== mode) { this.flush(); gl.blendFunc(...modes[mode = s.d.blend]); } const c = [0, 1, 2].map(j => s.color[j] * a.color[j] * alpha); c.push(alpha);
          if (a.type === 0) { const b = s.bone, xy = []; for (let j = 0; j < 8; j += 2) xy.push(a.box[j] * b.a + a.box[j + 1] * b.b + b.wx, a.box[j] * b.c + a.box[j + 1] * b.d2 + b.wy); this.put(xy, uv, quad, c); } else this.put(pose.shape(s, a), uv, a.tri, c); }
      }
      if (until === s.i) { this.flush(); gl.disable(gl.STENCIL_TEST); until = -1; }
    }
    this.flush();
  }
}
return { Portrait, readSkeleton, readAtlas };
})();
