'use strict';

/* =====================================================================
   Solver engine. Runs inside a Web Worker (and on the page for replay).
   Board layout: Uint8Array, index = col * H + rowFromBottom,
   0 = empty, 1..36 = symbol 0-9, A-Z. Columns are always kept "settled"
   (tiles packed at the bottom).
   ===================================================================== */
function TileEngine() {
  const INF = 1e9;

  function create(W, H, minGroup, shift) {
    const N = W * H;
    const seen = new Int32Array(N);
    const stack = new Int32Array(N);
    const pack = new Uint16Array(Math.ceil(N / 2));
    const colMask = new Int32Array(37);
    const counts = new Int32Array(37);
    let stamp = 0;
    let lastTiles = 0;

    // Gravity (and optional left-shift of empty columns).
    function settle(b) {
      for (let c = 0; c < W; c++) {
        const base = c * H, end = base + H;
        let w = base;
        for (let i = base; i < end; i++) { const v = b[i]; if (v) b[w++] = v; }
        while (w < end) b[w++] = 0;
      }
      if (shift) {
        let wc = 0;
        for (let c = 0; c < W; c++) {
          if (!b[c * H]) continue;
          if (wc !== c) {
            const s = c * H, d = wc * H;
            for (let r = 0; r < H; r++) { b[d + r] = b[s + r]; b[s + r] = 0; }
          }
          wc++;
        }
      }
      return b;
    }

    function isEmpty(b) {
      for (let c = 0; c < W; c++) if (b[c * H]) return false;
      return true;
    }

    // Flood fill from `start` using the current stamp. Returns group size.
    function fill(b, start, cells) {
      const v = b[start];
      let sp = 0, n = 1;
      seen[start] = stamp; stack[sp++] = start;
      if (cells) cells.push(start);
      while (sp) {
        const j = stack[--sp];
        const c = (j / H) | 0, r = j - c * H;
        let k;
        if (r > 0)     { k = j - 1; if (b[k] === v && seen[k] !== stamp) { seen[k] = stamp; stack[sp++] = k; n++; if (cells) cells.push(k); } }
        if (r < H - 1) { k = j + 1; if (b[k] === v && seen[k] !== stamp) { seen[k] = stamp; stack[sp++] = k; n++; if (cells) cells.push(k); } }
        if (c > 0)     { k = j - H; if (b[k] === v && seen[k] !== stamp) { seen[k] = stamp; stack[sp++] = k; n++; if (cells) cells.push(k); } }
        if (c < W - 1) { k = j + H; if (b[k] === v && seen[k] !== stamp) { seen[k] = stamp; stack[sp++] = k; n++; if (cells) cells.push(k); } }
      }
      return n;
    }

    function flood(b, start) {
      stamp++;
      const cells = [];
      if (b[start]) fill(b, start, cells);
      return cells;
    }

    // All tappable groups (each is an array of cell indices).
    function groups(b) {
      stamp++;
      const out = [];
      for (let c = 0; c < W; c++) {
        const base = c * H;
        for (let r = 0; r < H; r++) {
          const i = base + r;
          if (!b[i]) break;
          if (seen[i] === stamp) continue;
          const cells = [];
          fill(b, i, cells);
          if (cells.length >= minGroup) out.push(cells);
        }
      }
      return out;
    }

    function countGroups(b) {
      stamp++;
      let n = 0;
      for (let c = 0; c < W; c++) {
        const base = c * H;
        for (let r = 0; r < H; r++) {
          const i = base + r;
          if (!b[i]) break;
          if (seen[i] !== stamp) { fill(b, i, null); n++; }
        }
      }
      return n;
    }

    // Admissible lower bound on the moves still needed.
    // Without column sliding, columns never move, so a group of digit k can only
    // span a contiguous run of columns that all contain k. Each such run needs
    // at least one tap of its own. With sliding, fall back to "one tap per digit".
    function lowerBound(b) {
      colMask.fill(0); counts.fill(0);
      let tiles = 0;
      for (let c = 0; c < W; c++) {
        const base = c * H, bit = 1 << c;
        for (let r = 0; r < H; r++) {
          const v = b[base + r];
          if (!v) break;
          colMask[v] |= bit; counts[v]++; tiles++;
        }
      }
      lastTiles = tiles;
      let h = 0;
      for (let k = 1; k <= 36; k++) {
        const m = colMask[k];
        if (!m) continue;
        if (counts[k] < minGroup) return INF; // these tiles can never be removed
        if (shift) h++;
        else { let s = m & ~(m << 1); while (s) { s &= s - 1; h++; } }
      }
      return h;
    }

    function apply(b, cells) {
      const nb = b.slice();
      for (let i = 0; i < cells.length; i++) nb[cells[i]] = 0;
      return settle(nb);
    }

    function key(b) {
      pack.fill(0);
      for (let i = 0; i < N; i++) { const v = b[i]; if (v) pack[i >> 1] |= v << ((i & 1) << 3); }
      return String.fromCharCode.apply(null, pack);
    }

    function unkey(k) {
      const b = new Uint8Array(N);
      for (let i = 0; i < N; i++) b[i] = (k.charCodeAt(i >> 1) >> ((i & 1) << 3)) & 255;
      return b;
    }

    // Beam search: fast, finds good (not necessarily optimal) solutions.
    // Only returns solutions strictly shorter than ubLen.
    function beam(root, width, ubLen, progress) {
      if (isEmpty(root)) return [];
      let level = [{ b: root, p: null, m: -1 }];
      const kept = new Set([key(root)]);
      for (let depth = 1; depth < ubLen; depth++) {
        const cand = [];
        const lvl = new Set();
        for (let li = 0; li < level.length; li++) {
          const node = level[li];
          const gs = groups(node.b);
          for (let gi = 0; gi < gs.length; gi++) {
            const cells = gs[gi];
            const nb = apply(node.b, cells);
            if (isEmpty(nb)) {
              const moves = [cells[0]];
              for (let x = node; x.p; x = x.p) moves.push(x.m);
              return moves.reverse();
            }
            const h = lowerBound(nb);
            if (h >= INF || depth + h >= ubLen) continue;
            const tiles = lastTiles;
            const k = key(nb);
            if (kept.has(k) || lvl.has(k)) continue;
            lvl.add(k);
            cand.push({ b: nb, p: node, m: cells[0], k: k, s: (countGroups(nb) + h) * 1024 + tiles });
          }
        }
        for (let li = 0; li < level.length; li++) level[li].b = null; // free memory
        if (!cand.length) return null;
        cand.sort((x, y) => x.s - y.s);
        if (cand.length > width) cand.length = width;
        for (let i = 0; i < cand.length; i++) { kept.add(cand[i].k); cand[i].k = null; }
        level = cand;
        if (progress) progress(depth, level.length);
      }
      return null;
    }

    // A* with a consistent heuristic: proves the minimum number of moves.
    // Looks only for solutions strictly shorter than ubLen.
    function astar(root, ubLen, limit, progress) {
      const h0 = lowerBound(root);
      if (h0 >= INF) return { moves: null, complete: true, lb: INF, expanded: 0, stored: 0 };
      if (h0 >= ubLen) return { moves: null, complete: true, lb: ubLen, expanded: 0, stored: 0 };
      if (limit > 4000000) limit = 4000000;
      const SH = 4194304; // 2^22, ids must stay below this
      const map = new Map();
      const keys = [];
      const par = new Int32Array(limit);
      const mv = new Int32Array(limit);
      const gArr = new Uint16Array(limit);
      const closed = new Uint8Array(limit);
      const heap = [];

      function push(v) {
        let i = heap.length;
        heap.push(v);
        while (i > 0) {
          const p = (i - 1) >> 1;
          if (heap[p] <= v) break;
          heap[i] = heap[p]; i = p;
        }
        heap[i] = v;
      }
      function pop() {
        const top = heap[0];
        const last = heap.pop();
        const n = heap.length;
        if (n > 0) {
          let i = 0;
          for (;;) {
            const l = 2 * i + 1;
            if (l >= n) break;
            const r = l + 1;
            const m = (r < n && heap[r] < heap[l]) ? r : l;
            if (heap[m] >= last) break;
            heap[i] = heap[m]; i = m;
          }
          heap[i] = last;
        }
        return top;
      }
      // Priority: lowest f first, then deepest g first, then id.
      const prio = (f, g, id) => (f * 1024 + (1023 - g)) * SH + id;

      const k0 = key(root);
      map.set(k0, 0); keys[0] = k0; par[0] = -1; mv[0] = -1; gArr[0] = 0;
      let count = 1, expanded = 0;
      push(prio(h0, 0, 0));

      while (heap.length) {
        const v = pop();
        const id = v % SH;
        const t = (v - id) / SH;
        const gInv = t % 1024;
        const g = 1023 - gInv;
        const f = (t - gInv) / 1024;
        if (closed[id] || g !== gArr[id]) continue; // stale entry
        closed[id] = 1;
        expanded++;
        if (progress && (expanded & 1023) === 0) progress(expanded, count, f);

        const b = unkey(keys[id]);
        const gs = groups(b);
        const ng = g + 1;
        for (let gi = 0; gi < gs.length; gi++) {
          const cells = gs[gi];
          const nb = apply(b, cells);
          if (isEmpty(nb)) {
            // h(b) >= 1, so ng <= f <= every open f: this is optimal.
            const moves = [cells[0]];
            for (let x = id; par[x] >= 0; x = par[x]) moves.push(mv[x]);
            return { moves: moves.reverse(), complete: true, lb: ng, expanded, stored: count };
          }
          const h = lowerBound(nb);
          if (h >= INF) continue;
          const nf = ng + h;
          if (nf >= ubLen) continue;
          const k = key(nb);
          let cid = map.get(k);
          if (cid === undefined) {
            if (count >= limit) return { moves: null, complete: false, lb: f, expanded, stored: count };
            cid = count++;
            map.set(k, cid); keys[cid] = k;
            par[cid] = id; mv[cid] = cells[0]; gArr[cid] = ng;
            push(prio(nf, ng, cid));
          } else if (!closed[cid] && ng < gArr[cid]) {
            par[cid] = id; mv[cid] = cells[0]; gArr[cid] = ng;
            push(prio(nf, ng, cid));
          }
        }
      }
      return { moves: null, complete: true, lb: ubLen, expanded, stored: count };
    }

    return { N, W, H, INF, settle, isEmpty, flood, groups, lowerBound, apply, key, beam, astar };
  }

  return { create };
}

/* Search driver: quick beam searches for an upper bound, then A* to prove
   (or improve) it. Posts {type:'progress'|'solution'|'done', ...}. */
function runSolver(ctx, root, opts, post) {
  const limit = opts.limit;
  const t0 = Date.now();
  let lastTick = 0;
  const tick = (o) => {
    const now = Date.now();
    if (now - lastTick < 120) return;
    lastTick = now;
    o.type = 'progress'; o.ms = now - t0;
    post(o);
  };
  const finish = (o) => { o.type = 'done'; o.ms = Date.now() - t0; post(o); };
  let best = null;
  const found = (moves) => {
    if (best && moves.length >= best.length) return;
    best = moves;
    post({ type: 'solution', moves: moves, ms: Date.now() - t0 });
  };
  const ub = () => (best ? best.length : ctx.INF);

  if (ctx.isEmpty(root)) { found([]); return finish({ proven: true, lb: 0 }); }
  const lb0 = ctx.lowerBound(root);
  if (lb0 >= ctx.INF) return finish({ unsolvable: true, proven: true, lb: null });

  for (const w of opts.widths) {
    post({ type: 'progress', phase: 'beam', width: w, ms: Date.now() - t0 });
    const m = ctx.beam(root, w, ub(), () => tick({ phase: 'beam', width: w }));
    if (m) found(m);
    if (best && best.length <= lb0) return finish({ proven: true, lb: best.length });
  }

  post({ type: 'progress', phase: 'astar', expanded: 0, bound: lb0, ms: Date.now() - t0 });
  const r = ctx.astar(root, ub(), limit, (expanded, stored, f) => tick({ phase: 'astar', expanded, stored, bound: f }));
  if (r.moves) found(r.moves);
  if (r.complete) {
    return finish({ proven: !!best, unsolvable: !best, lb: best ? best.length : null, expanded: r.expanded, stored: r.stored });
  }

  // Position limit reached: try wider beams to improve the best sequence.
  for (const w of opts.moreWidths) {
    if (best && best.length <= r.lb) break;
    post({ type: 'progress', phase: 'beam', width: w, ms: Date.now() - t0 });
    const m = ctx.beam(root, w, ub(), () => tick({ phase: 'beam', width: w }));
    if (m) found(m);
  }
  finish({ proven: !!best && best.length <= r.lb, lb: r.lb, limitHit: true, expanded: r.expanded, stored: r.stored });
}
