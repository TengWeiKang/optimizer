'use strict';

/* =====================================================================
   Target engine (runs in a Web Worker).
   Each item has a base value v, quantity q and a Boost flag. With the
   bonuses as integers (mulOn = 10000 + boost basis points, mulOff = 10000),
   an item contributes v * mul to an integer score X, and the target is
   met when X >= needRaw. Boosted and non-boosted items form two classes;
   each class is solved exactly with a bounded-knapsack DP over its base
   values, and the two are combined. Very fine-grained inputs fall back to
   branch and bound with a time limit.
   ===================================================================== */
function TargetEngine() {
  const INF = 0x3fffffff;
  const gcd = (a, b) => { while (b) { const t = a % b; a = b; b = t; } return a; };
  const ceilDivN = (a, b) => {
    let x = Math.ceil(a / b);
    while (x > 0 && (x - 1) * b >= a) x--;
    while (x * b < a) x++;
    return x;
  };

  // next[s] = min over c in [0, q] of prev[s - c*w] + c   (sliding-window minimum per residue)
  function addLayer(prev, w, q, S) {
    const next = new Int32Array(S);
    if (q <= 0) { next.set(prev); return next; }
    const len = Math.floor((S - 1) / w) + 2;
    const dqI = new Int32Array(len), dqK = new Int32Array(len);
    const R = Math.min(w, S);
    for (let r = 0; r < R; r++) {
      let head = 0, tail = 0;
      for (let j = 0, s = r; s < S; j++, s += w) {
        const pv = prev[s];
        if (pv < INF) {
          const key = pv - j;
          while (tail > head && dqK[tail - 1] >= key) tail--;
          dqI[tail] = j; dqK[tail] = key; tail++;
        }
        while (tail > head && dqI[head] < j - q) head++;
        next[s] = tail > head ? dqK[head] + j : INF;
      }
    }
    return next;
  }

  // Minimum item count for every exact sum 0..S-1, with a way to rebuild the counts.
  function buildDP(w, q, S, tick) {
    const n = w.length;
    const store = (n + 1) * S <= 2e7;
    const base = new Int32Array(S).fill(INF);
    base[0] = 0;
    const layers = store ? [base] : null;
    let cur = base;
    for (let i = 0; i < n; i++) {
      cur = addLayer(cur, w[i], q[i], S);
      if (store) layers.push(cur);
      if (tick) tick({ phase: 'exact' });
    }
    const final = cur;
    function recon(s) {
      const counts = new Array(n).fill(0);
      let t = final[s];
      for (let i = n - 1; i >= 0; i--) {
        let prev = base;
        if (store) prev = layers[i];
        else for (let k = 0; k < i; k++) prev = addLayer(prev, w[k], q[k], S);
        const cmax = Math.min(q[i], Math.floor(s / w[i]));
        let c = 0;
        for (; c <= cmax; c++) { const p = prev[s - c * w[i]]; if (p < INF && p + c === t) break; }
        counts[i] = c; s -= c * w[i]; t -= c;
      }
      return counts;
    }
    return { final, recon };
  }

  // Branch and bound over integer weights (fallback for very fine-grained values).
  function bnb(w, q, need, mode, timeLimit, tick) {
    const n = w.length;
    const ord = w.map((_, i) => i).sort((a, b) => w[b] - w[a]);
    const W = ord.map(i => w[i]), Q = ord.map(i => q[i]);
    const suf = new Array(n + 1).fill(0), G = new Array(n + 1).fill(0);
    for (let i = n - 1; i >= 0; i--) { suf[i] = suf[i + 1] + W[i] * Q[i]; G[i] = gcd(W[i], G[i + 1]); }
    const cur = new Array(n).fill(0);
    const t0 = Date.now();
    let best = null, nodes = 0, aborted = false;
    const better = (waste, cnt) => !best || (mode === 'count'
      ? (cnt < best.cnt || (cnt === best.cnt && waste < best.waste))
      : (waste < best.waste || (waste === best.waste && cnt < best.cnt)));
    function dfs(i, r, cnt) {
      if ((++nodes & 0xffff) === 0) {
        if (Date.now() - t0 > timeLimit) aborted = true;
        if (tick) tick({ phase: 'search', nodes });
      }
      if (aborted) return;
      if (r <= 0) { if (better(-r, cnt)) best = { waste: -r, cnt, counts: cur.slice() }; return; }
      if (i >= n || suf[i] < r) return;
      const wi = W[i];
      if (best) {
        const g = G[i];
        const lbW = Math.ceil(r / g) * g - r;
        const lbC = cnt + Math.ceil(r / wi);
        if (mode === 'count') { if (lbC > best.cnt || (lbC === best.cnt && lbW >= best.waste)) return; }
        else if (lbW > best.waste || (lbW === best.waste && lbC >= best.cnt)) return;
      }
      const cmax = Math.min(Q[i], Math.ceil(r / wi));
      for (let c = cmax; c >= 0; c--) {
        cur[i] = c;
        dfs(i + 1, r - c * wi, cnt + c);
        if (aborted) break;
      }
      cur[i] = 0;
    }
    dfs(0, need, 0);
    const counts = new Array(n).fill(0);
    if (best) ord.forEach((orig, k) => { counts[orig] = best.counts[k]; });
    return { counts: best ? counts : null, proven: !aborted };
  }

  function solve(job, tick) {
    const items = job.items, n = items.length, need = job.needRaw;
    const mul = [job.mulOn, job.mulOff];
    const cls = [[], []];
    let total = 0;
    items.forEach((it, i) => {
      if (it.q > 0 && it.v > 0) { cls[it.on ? 0 : 1].push(i); total += it.v * mul[it.on ? 0 : 1] * it.q; }
    });
    if (total < need) return { status: 'short' };

    const parts = cls.map((idx, c) => {
      let u = 0;
      for (const i of idx) u = gcd(u, items[i].v);
      if (!u) return { idx, w: [], q: [], P: mul[c], S: 1 };
      const w = idx.map(i => items[i].v / u), q = idx.map(i => items[i].q);
      const P = mul[c] * u; // score of one unit in this class
      let tot = 0, maxW = 0;
      w.forEach((x, k) => { tot += x * q[k]; if (x > maxW) maxW = x; });
      return { idx, w, q, P, S: Math.min(tot + 1, ceilDivN(need, P) + maxW) };
    });

    const counts = new Array(n).fill(0);
    if (parts[0].S <= job.dpLimit && parts[1].S <= job.dpLimit) {
      const A = parts[0], B = parts[1];
      const dA = buildDP(A.w, A.q, A.S, tick), dB = buildDP(B.w, B.q, B.S, tick);
      const cA = dA.final, cB = dB.final, SB = B.S;
      // pick[x] = best reachable b >= x (smallest b; in "count" mode fewest items, then smallest b)
      const pick = new Int32Array(SB + 1);
      pick[SB] = -1;
      for (let b = SB - 1; b >= 0; b--) {
        const nb = pick[b + 1];
        if (job.mode === 'count') pick[b] = (cB[b] < INF && (nb < 0 || cB[b] <= cB[nb])) ? b : nb;
        else pick[b] = cB[b] < INF ? b : nb;
      }
      let best = null;
      for (let a = 0; a < A.S; a++) {
        if (cA[a] >= INF) continue;
        const rem = need - A.P * a;
        const x = rem <= 0 ? 0 : ceilDivN(rem, B.P);
        if (x >= SB) continue;
        const b = pick[x];
        if (b < 0) continue;
        const waste = A.P * a + B.P * b - need, cnt = cA[a] + cB[b];
        const better = !best || (job.mode === 'count'
          ? (cnt < best.cnt || (cnt === best.cnt && waste < best.waste))
          : (waste < best.waste || (waste === best.waste && cnt < best.cnt)));
        if (better) best = { a, b, cnt, waste };
      }
      if (!best) return { status: 'short' };
      const ca = dA.recon(best.a), cb = dB.recon(best.b);
      A.idx.forEach((i, k) => { counts[i] = ca[k]; });
      B.idx.forEach((i, k) => { counts[i] = cb[k]; });
      return { status: 'ok', counts, proven: true, method: 'exact' };
    }

    const idx = cls[0].concat(cls[1]);
    const r = bnb(idx.map(i => items[i].v * mul[items[i].on ? 0 : 1]), idx.map(i => items[i].q), need, job.mode, job.timeLimit, tick);
    if (!r.counts) return { status: 'short' };
    idx.forEach((i, k) => { counts[i] = r.counts[k]; });
    return { status: 'ok', counts, proven: r.proven, method: 'search' };
  }

  return { solve };
}

function runTarget(job, post) {
  const t0 = Date.now();
  let last = 0;
  const tick = (o) => {
    const now = Date.now();
    if (now - last < 150) return;
    last = now; o.type = 'progress'; o.ms = now - t0; post(o);
  };
  const r = TargetEngine().solve(job, tick);
  r.type = 'done'; r.ms = Date.now() - t0;
  post(r);
}
