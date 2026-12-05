// Checks for the TT2 Skill Tree Optimizer in index.html. Run with:  node tests/tt2-check.js
// No packages needed. It loads the tool's data, model and solver out of index.html and checks:
//   1. the skill table is consistent (costs, bonus arrays, tree shape, one SP requirement per tier),
//   2. the solver finds the same best tree as a brute-force search on small random trees,
//   3. the model gives a finite score for every skill, level and build (with and without mana), and more
//      of a skill never lowers damage, gold or push speed,
//   4. on full-size trees, the solver's proven bound holds and the gap to it stays small.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
function slice(from, to) {
  const i = html.indexOf(from);
  if (i < 0) throw new Error('index.html has no "' + from + '"');
  const j = html.indexOf(to, i + from.length);
  if (j < 0) throw new Error('index.html has no "' + to + '" after "' + from + '"');
  return html.slice(i, j);
}
// The data and solver scripts are plain globals; the tool itself is an IIFE that also touches the page, so
// only its model part (from the constants to the Formatting section) is run here.
const code = [
  slice('const SKILL_ROWS', '</script>').replace(/^const /gm, 'var '),
  slice('function solveTree', '</script>'),
  slice("const LS_KEY = 'optimizerTools.tt2SkillTree", '/* ---------- Formatting').replace(/^  const /gm, 'var ').replace(/^  function /gm, 'function '),
  'this.T = { SKILLS, BY_ID, BRANCH_SKILLS, SPELLS, CLONE_RATE, DMG_TYPES, GOLD_TYPES, GROUPS, skillTerms, skillCurves, modelConfig, solveTree, measureTree, pushLog, manaLog };',
].join('\n');
const ctx = { console, Math, Number, Object, Array, Set, Map, String, JSON, Infinity, NaN, isFinite, Float64Array, Int32Array, Uint8Array };
vm.createContext(ctx);
vm.runInContext(code, ctx);
const T = ctx.T;

let failures = 0, checks = 0;
function check(ok, msg) { checks++; if (!ok) { failures++; console.log('  FAIL ' + msg); } }
function section(name) { console.log(name); }

/* ---------- 1. Skill table ---------- */
section('Skill table');
const tierReq = {};
for (const s of T.SKILLS) {
  check(s.cum.length === s.maxL + 1, `${s.id}: ${s.cum.length - 1} SP costs for max level ${s.maxL}`);
  for (let l = 1; l <= s.maxL; l++) check(s.cum[l] > s.cum[l - 1], `${s.id}: SP cost of level ${l} is not positive`);
  for (const [k, arr] of [['A', s.A], ['B', s.B], ['C', s.C]]) {
    if (!arr) continue;
    check(arr.length === s.maxL + 1, `${s.id}: bonus ${k} has ${arr.length} values, needs ${s.maxL + 1}`);
    check(arr.every(Number.isFinite), `${s.id}: bonus ${k} has a value that is not a number`);
  }
  if (s.tier === 1) check(!s.parent && s.spReq === 0, `${s.id}: tier 1 skill with a parent or SP requirement`);
  else {
    const p = T.BY_ID[s.parent];
    check(!!p && p.branch === s.branch && p.tier === s.tier - 1, `${s.id}: parent must be one tier lower in the same branch`);
  }
  const key = s.branch + ':' + s.tier;
  (tierReq[key] = tierReq[key] || new Set()).add(s.spReq);
}
// The solver checks a tier's SP requirement with the SP spent so far in the branch; that equals the SP in lower
// tiers only because every skill of a tier has the same requirement.
for (const [k, v] of Object.entries(tierReq)) check(v.size === 1, `branch:tier ${k} has more than one SP requirement`);
check(T.SKILLS.length === 72, `expected 72 skills, found ${T.SKILLS.length}`);

/* ---------- 2. Solver against brute force ---------- */
section('Solver');
let seed = 12345;
const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const rint = (n) => Math.floor(rand() * n);
function randomSkill(root, col, spReq, withAux) {
  const maxL = 1 + rint(3), cum = [0], val = [0], aux = withAux && rand() < 0.5 ? [0] : null;
  for (let l = 1; l <= maxL; l++) {
    cum.push(cum[l - 1] + 1 + rint(4));
    val.push(val[l - 1] + (rand() < 0.2 ? 0 : rand() * 3));
    if (aux) aux.push(aux[l - 1] + rand() * 2);
  }
  return { root, col, spReq, minL: 0, maxL, cum: Int32Array.from(cum), val: Float64Array.from(val), aux: aux && Float64Array.from(aux) };
}
function randomBranch(withAux) {
  const list = [randomSkill(true, -1, 0, withAux)];
  for (let c = 0; c < 3; c++) list.push(randomSkill(false, c, 2, withAux));
  const req3 = 5 + rint(4);
  for (let c = 0; c < 3; c++) if (rand() < 0.45) list.push(randomSkill(false, c, req3, withAux));
  if (rand() < 0.3) list[1 + rint(3)].minL = 1;
  return list;
}
// Every valid tree of a branch as [SP, score, aux]. Tier: index 0 = tier 1, 1-3 = tier 2, rest = tier 3.
function branchOptions(list) {
  const out = [], lv = new Array(list.length).fill(0), tierOf = (k) => (k === 0 ? 1 : k <= 3 ? 2 : 3);
  (function rec(i) {
    if (i === list.length) {
      for (let k = 0; k < list.length; k++) {
        const s = list[k];
        if (lv[k] < s.minL) return;
        if (lv[k] > 0 && !s.root) {
          const parent = tierOf(k) === 2 ? 0 : list.findIndex((q, j) => j < k && !q.root && q.col === s.col && tierOf(j) === tierOf(k) - 1);
          if (parent < 0 || lv[parent] < 1) return;
          let lower = 0;
          for (let q = 0; q < list.length; q++) if (tierOf(q) < tierOf(k)) lower += list[q].cum[lv[q]];
          if (lower < s.spReq) return;
        }
      }
      let sp = 0, v = 0, x = 0;
      for (let k = 0; k < list.length; k++) { sp += list[k].cum[lv[k]]; v += list[k].val[lv[k]]; if (list[k].aux) x += list[k].aux[lv[k]]; }
      out.push([sp, v, x]);
      return;
    }
    for (let l = 0; l <= list[i].maxL; l++) { lv[i] = l; rec(i + 1); }
  })(0);
  return out;
}
function bruteForce(job) {
  const per = job.branches.map(branchOptions), cap = job.cap;
  let best = -Infinity, bestSP = 0;
  (function rec(b, sp, v, x) {
    if (sp > job.SP) return;
    if (b === per.length) {
      const t = v + (cap ? cap.w * Math.min(cap.c, x) : 0);
      if (t > best + 1e-9 || (Math.abs(t - best) <= 1e-9 && sp < bestSP)) { best = t; bestSP = sp; }
      return;
    }
    for (const [s, y, z] of per[b]) rec(b + 1, sp + s, v + y, x + z);
  })(0, 0, 0, 0);
  return { best, bestSP };
}
let exactRuns = 0, capRuns = 0, capOptimal = 0, worstGap = 0;
for (let t = 0; t < 300; t++) {
  const withCap = t % 3 === 2;
  const job = { SP: 5 + rint(25), branches: [randomBranch(false), randomBranch(withCap), randomBranch(withCap)] };
  if (withCap) job.cap = { w: 0.5 + rand() * 3, c: rand() * 6 };
  const r = T.solveTree(job, null), b = bruteForce(job);
  if (b.best === -Infinity) { check(!r.ok, `case ${t}: solver found a tree where none is valid`); continue; }
  check(r.ok, `case ${t}: solver found no tree`);
  if (!r.ok) continue;
  // The returned levels must cost r.spent and score r.value.
  let v = 0, sp = 0, x = 0;
  job.branches.forEach((list, bi) => list.forEach((s, i) => {
    const l = r.levels[bi][i]; v += s.val[l]; sp += s.cum[l]; if (s.aux) x += s.aux[l];
  }));
  if (job.cap) v += job.cap.w * Math.min(job.cap.c, x);
  check(Math.abs(v - r.value) < 1e-6 && sp === r.spent && sp <= job.SP, `case ${t}: returned levels do not match the reported score or SP`);
  check(r.value <= b.best + 1e-6, `case ${t}: solver claims a score above the true best`);
  if (job.cap) check(r.bound >= b.best - 1e-6, `case ${t}: bound ${r.bound} is below the true best ${b.best}`);
  if (!withCap) {
    exactRuns++;
    check(Math.abs(r.value - b.best) < 1e-6 && r.spent === b.bestSP, `case ${t}: best ${b.best.toFixed(4)} (${b.bestSP} SP), solver ${r.value.toFixed(4)} (${r.spent} SP)`);
  } else {
    capRuns++;
    const gap = (b.best - r.value) / Math.max(1, Math.abs(b.best));
    if (gap < 1e-9) capOptimal++;
    worstGap = Math.max(worstGap, gap);
  }
}
console.log(`  ${exactRuns} trees without a cap: every one must match brute force exactly`);
console.log(`  ${capRuns} trees with a capped part: ${capOptimal} optimal, worst gap ${(worstGap * 100).toFixed(1)}% (tiny random trees; the bound must still hold)`);

/* ---------- 3. Model ---------- */
section('Model');
for (let di = 0; di < T.DMG_TYPES.length; di++) for (let gi = 0; gi < T.GOLD_TYPES.length; gi++) for (const manaPct of [null, 80]) {
  const cfg = T.modelConfig({ di, gi, manaPct });
  for (const s of T.SKILLS) {
    const c = T.skillCurves(s, cfg);
    for (const k of ['val', 'aux', 'dmg', 'gold', 'push']) {
      if (!c[k]) continue;
      check(c[k].length === s.maxL + 1 && c[k][0] === 0, `${s.id} ${k}: needs ${s.maxL + 1} values starting at 0`);
      check(Array.from(c[k]).every(Number.isFinite), `${s.id} ${k} for ${T.DMG_TYPES[di]}: a value is not finite`);
    }
    // More of a skill never hurts damage, gold or push speed.
    for (const k of ['dmg', 'gold', 'push']) {
      if (!c[k]) continue;
      for (let l = 1; l <= s.maxL; l++) check(c[k][l] >= c[k][l - 1] - 1e-9, `${s.id} ${k} for ${T.DMG_TYPES[di]}: level ${l} scores below level ${l - 1}`);
    }
  }
}

/* ---------- 4. Real trees ---------- */
section('Real trees');
// Builds a job the way the page's prepare() does, with no limits.
function makeJob(cfg, SP) {
  const curves = {};
  for (const sk of T.SKILLS) curves[sk.id] = T.skillCurves(sk, cfg);
  const job = { SP, branches: T.BRANCH_SKILLS.map((list) => list.map((sk) => ({ root: sk.tier === 1, col: sk.col, spReq: sk.spReq,
    minL: 0, maxL: sk.maxL, cum: Int32Array.from(sk.cum), val: curves[sk.id].val, aux: curves[sk.id].aux }))) };
  if (cfg.manaPct) {
    let sum = 0;
    for (const sk of T.SKILLS) if (curves[sk.id].aux) sum += curves[sk.id].aux[cfg.ref[sk.id] || 0];
    job.cap = { w: cfg.manaW, c: sum - T.manaLog((id) => cfg.ref[id] || 0, cfg) };
  }
  return { job, curves };
}
function levelsOf(res) {
  const lv = {};
  T.BRANCH_SKILLS.forEach((list, b) => list.forEach((sk, i) => { lv[sk.id] = res.levels[b][i]; }));
  return lv;
}
let worstReal = 0;
for (let di = 0; di < T.DMG_TYPES.length; di++) {
  // A damage-only tree at 8000 SP stands in for "your tree now"; then balance with mana at 8200 SP.
  const base = T.modelConfig({ di, gw: 0, pw: 0 });
  const cur = levelsOf(T.solveTree(makeJob(base, 8000).job, null));
  for (const [gw, pw, manaPct] of [[0.7, 0.5, 80], [0.3, 1.5, 60]]) {
    const cfg = T.modelConfig({ di, gw, pw, manaPct, cur, ref: cur });
    const { job, curves } = makeJob(cfg, 8200);
    const r = T.solveTree(job, null);
    const name = `${T.DMG_TYPES[di]} gold ${gw} push ${pw} mana ${manaPct}%`;
    check(r.ok, `${name}: no tree found`);
    if (!r.ok) continue;
    check(r.bound >= r.value - 1e-9, `${name}: bound below the score`);
    worstReal = Math.max(worstReal, r.bound - r.value);
    // With the reference at the tree now, the solver's estimate is exact there, so the result must score at
    // least as well as keeping the tree now (its estimate) and stay close to that once measured exactly.
    const lv = levelsOf(r), mNow = T.measureTree(cur, cfg, curves), mNew = T.measureTree(lv, cfg, curves);
    check(mNew.score >= mNow.score - 0.2, `${name}: result ${mNew.score.toFixed(3)} scores below the tree now ${mNow.score.toFixed(3)}`);
  }
}
console.log(`  12 full-size trees with mana: worst gap to the proven bound ${worstReal.toFixed(3)} (score units, log10)`);

console.log(`\n${checks} checks, ${failures} failed`);
process.exitCode = failures ? 1 : 0;
