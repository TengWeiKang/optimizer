'use strict';

/* =====================================================================
   Target Optimizer: page
   ===================================================================== */
(function () {
  const LS_KEY = 'optimizerTools.target.v1';
  const DEFAULT_VALUES = [6000000, 1000000, 550000, 400000, 250000, 120000, 40000, 8000];
  const MAX_VALUE = 1e10, MAX_TARGET = 1e11, MAX_QTY = 1e6, MAX_PCT = 1000;
  const DP_LIMIT = 1e7, TIME_LIMIT = 6000;
  const $ = (id) => document.getElementById(id);
  const el = {
    target: $('tgTarget'), targetEcho: $('tgTargetEcho'),
    priority: $('tgPriority'), priorityEcho: $('tgPriorityEcho'),
    global: $('tgGlobal'), boost: $('tgBoost'), formula: $('tgFormula'),
    body: $('tgBody'), total: $('tgTotal'), add: $('tgAdd'), reset: $('tgReset'),
    result: $('tgResult'), busy: $('tgBusy'), busyText: $('tgBusyText'),
    plan: $('tgPlan'), live: $('tgLive'),
    peek: $('tgPeek'), peekHead: $('tgPeekHead'), peekText: $('tgPeekText'), peekGo: $('tgPeekGo'),
    toast: $('tgToast'), toastText: $('tgToastText'), toastUndo: $('tgToastUndo')
  };

  let uid = 0;
  const newItem = (value, qty, boost) => ({ id: ++uid, value: value, qty: qty || 0, boost: boost !== false });
  const defaults = () => DEFAULT_VALUES.map(v => newItem(v, 0, true));
  const S = {
    target: null,
    priority: 'waste',
    global: { value: 13, custom: false },
    boost: { value: 50, custom: false },
    items: defaults()
  };

  /* ---------- helpers ---------- */
  // Fixed en-US grouping so formatted numbers in inputs parse back the same way.
  const fmt = (x) => Number(x).toLocaleString('en-US', { maximumFractionDigits: 2 });
  const fmtFactor = (x) => Number(x).toLocaleString('en-US', { maximumFractionDigits: 6 });
  const fmtTime = (ms) => ms < 1000 ? Math.max(1, Math.round(ms)) + ' ms' : (ms / 1000).toFixed(1) + ' s';
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const gcd = (a, b) => { while (b) { const t = a % b; a = b; b = t; } return a; };
  const ceilDivBig = (a, b) => (a + b - 1n) / b;
  const bp = (pct) => Math.round(pct * 100); // percent -> basis points
  const smooth = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  function markBad(input, bad) {
    input.classList.toggle('invalid', bad);
    if (bad) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
  }

  // Accepts "6,000,000", "6000000", "1.5m", "250k", "2b", "1e6".
  function parseAmount(str) {
    const s = String(str == null ? '' : str).trim().toLowerCase().replace(/[\s,_]/g, '');
    const m = s.match(/^(\d*\.?\d+(?:e[+-]?\d+)?)([kmbt]?)$/);
    if (!m) return NaN;
    return Number(m[1]) * { '': 1, k: 1e3, m: 1e6, b: 1e9, t: 1e12 }[m[2]];
  }
  function parsePct(str) {
    const s = String(str).replace('%', '').trim().replace(',', '.');
    if (!/^\d*\.?\d+$/.test(s)) return NaN;
    const p = Number(s);
    return p >= 0 && p <= MAX_PCT ? Math.round(p * 100) / 100 : NaN;
  }

  function factors() {
    const A = 10000 + bp(S.global.value);
    const B = 10000 + bp(S.boost.value);
    return { A, B, fOff: A / 10000, fOn: (A * B) / 1e8 };
  }
  const effective = (it, F) => it.value * (it.boost ? F.fOn : F.fOff);

  /* ---------- persistence ---------- */
  function save() {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify({
        target: S.target, priority: S.priority, global: S.global, boost: S.boost,
        items: S.items.map(it => ({ value: it.value, qty: it.qty, boost: it.boost }))
      }));
    } catch (e) { /* storage unavailable */ }
  }
  function load() {
    try {
      const d = JSON.parse(localStorage.getItem(LS_KEY) || 'null');
      if (!d) return;
      if (Number.isInteger(d.target) && d.target > 0 && d.target <= MAX_TARGET) S.target = d.target;
      if (d.priority === 'waste' || d.priority === 'count') S.priority = d.priority;
      for (const k of ['global', 'boost']) {
        const v = d[k] && d[k].value;
        if (typeof v === 'number' && v >= 0 && v <= MAX_PCT) S[k] = { value: Math.round(v * 100) / 100, custom: !!d[k].custom };
      }
      if (Array.isArray(d.items)) {
        S.items = d.items
          .filter(it => it && (it.value === null || (Number.isInteger(it.value) && it.value > 0 && it.value <= MAX_VALUE)))
          .map(it => newItem(it.value, Number.isInteger(it.qty) && it.qty >= 0 && it.qty <= MAX_QTY ? it.qty : 0, it.boost !== false));
      }
    } catch (e) { /* ignore broken data */ }
  }

  /* ---------- settings ---------- */
  function setupPct(root, key) {
    const input = root.querySelector('.custom input');
    const echo = $(root.id + 'Echo');
    const flag = (bad) => {
      markBad(input, bad);
      echo.textContent = bad ? `Enter a number from 0 to ${fmt(MAX_PCT)}.` : '';
    };
    root.querySelectorAll('button[data-v]').forEach(b => b.addEventListener('click', () => {
      S[key] = { value: +b.dataset.v, custom: false };
      input.value = '';
      flag(false);
      renderPct(root, key);
      updateComputed();
      changed();
    }));
    input.addEventListener('input', () => {
      if (input.value.trim() === '') { flag(false); return; }
      const p = parsePct(input.value);
      flag(isNaN(p));
      if (isNaN(p)) return;
      S[key] = { value: p, custom: true };
      renderPct(root, key);
      updateComputed();
      changed();
    });
    input.addEventListener('blur', () => { flag(false); renderPct(root, key); });
  }
  function renderPct(root, key) {
    const st = S[key];
    const presets = Array.from(root.querySelectorAll('button[data-v]'));
    if (!st.custom && !presets.some(b => +b.dataset.v === st.value)) st.custom = true;
    presets.forEach(b => {
      const on = !st.custom && +b.dataset.v === st.value;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    const wrap = root.querySelector('.custom');
    const input = wrap.querySelector('input');
    wrap.classList.toggle('on', st.custom);
    if (document.activeElement !== input) input.value = st.custom ? st.value : '';
  }

  function renderPriority() {
    el.priority.querySelectorAll('button').forEach(b => {
      const on = b.dataset.v === S.priority;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    el.priorityEcho.textContent = S.priority === 'waste'
      ? 'Smallest overshoot first, then fewest items.'
      : 'Fewest items first, then smallest overshoot.';
  }
  el.priority.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
    S.priority = b.dataset.v;
    renderPriority();
    changed();
  }));

  function renderFormula() {
    const F = factors();
    el.formula.innerHTML =
      `Every item counts as value × (1 + ${fmt(S.global.value)}%) = <b>value × ${fmtFactor(F.fOff)}</b>. ` +
      `With Boost on: value × (1 + ${fmt(S.global.value)}%) × (1 + ${fmt(S.boost.value)}%) = <b>value × ${fmtFactor(F.fOn)}</b>.`;
  }

  function setTargetEcho() {
    const raw = el.target.value.trim();
    markBad(el.target, false);
    el.targetEcho.classList.remove('err');
    if (!raw) { el.targetEcho.textContent = 'You can type 1.5m, 250k or 2b.'; return; }
    if (!S.target) {
      markBad(el.target, true);
      el.targetEcho.classList.add('err');
      el.targetEcho.textContent = `Enter a whole number from 1 to ${fmt(MAX_TARGET)}, like 25,000,000 or 25m.`;
      return;
    }
    el.targetEcho.textContent = '= ' + fmt(S.target);
  }
  el.target.addEventListener('input', () => {
    const v = Math.round(parseAmount(el.target.value));
    S.target = v >= 1 && v <= MAX_TARGET ? v : null;
    setTargetEcho();
    changed();
  });
  el.target.addEventListener('blur', () => { if (S.target) el.target.value = fmt(S.target); });

  /* ---------- items table ---------- */
  const X_ICON = '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M3 3l8 8M11 3l-8 8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';

  function sortItems() {
    S.items.sort((a, b) => (b.value == null ? -1 : b.value) - (a.value == null ? -1 : a.value));
  }

  function renderTable() {
    const active = document.activeElement;
    let focus = null;
    if (active && active.dataset && active.dataset.f && el.body.contains(active)) {
      focus = { id: active.closest('tr').dataset.id, f: active.dataset.f };
      try { focus.sel = [active.selectionStart, active.selectionEnd]; } catch (e) { /* not a text input */ }
    }
    sortItems();
    el.body.innerHTML = S.items.map(it => `
      <tr data-id="${it.id}">
        <td><input class="cell-input val" data-f="value" type="text" inputmode="decimal" enterkeyhint="next" autocomplete="off" aria-label="Item value" placeholder="Value" value="${it.value != null ? esc(fmt(it.value)) : ''}"></td>
        <td><input class="cell-input qty" data-f="qty" type="number" inputmode="numeric" enterkeyhint="next" min="0" max="${MAX_QTY}" step="1" aria-label="Quantity" value="${it.qty}"></td>
        <td class="c"><label class="switch" title="Boost on / off"><input type="checkbox" role="switch" data-f="boost" aria-label="Boost"${it.boost ? ' checked' : ''}><span></span></label></td>
        <td class="calc eff"></td>
        <td class="calc avail"></td>
        <td class="c"><button type="button" class="icon-btn" data-f="del" aria-label="Remove item" title="Remove item">${X_ICON}</button></td>
      </tr>`).join('');
    if (focus) {
      const t = el.body.querySelector(`tr[data-id="${focus.id}"] [data-f="${focus.f}"]`);
      if (t) {
        t.focus();
        if (t.type === 'number') t.select();
        else if (focus.sel && focus.sel[0] != null) { try { t.setSelectionRange(focus.sel[0], focus.sel[1]); } catch (e) { /* ignore */ } }
      }
    }
    updateComputed();
  }

  function updateComputed() {
    const F = factors();
    let total = 0;
    el.body.querySelectorAll('tr').forEach(tr => {
      const it = S.items.find(x => x.id === +tr.dataset.id);
      if (!it) return;
      const eff = it.value ? effective(it, F) : null;
      const avail = eff != null ? eff * it.qty : 0;
      total += avail;
      const f = (name) => tr.querySelector(`[data-f="${name}"]`);
      const name = it.value ? fmt(it.value) : 'new item';
      f('qty').setAttribute('aria-label', 'Quantity of ' + name);
      f('boost').setAttribute('aria-label', 'Boost for ' + name);
      f('del').setAttribute('aria-label', 'Remove ' + name);
      const bad = f('value').classList.contains('invalid') ? 'Check the value' : f('qty').classList.contains('invalid') ? 'Check the quantity' : '';
      const effCell = tr.querySelector('.eff');
      effCell.classList.toggle('bad', !!bad);
      effCell.textContent = bad || (eff != null ? fmt(eff) : '—');
      tr.querySelector('.avail').textContent = eff != null ? fmt(avail) : '—';
      tr.classList.toggle('zero', !it.qty);
    });
    el.total.textContent = fmt(total);
    renderFormula();
  }

  const itemOf = (node) => S.items.find(x => x.id === +node.closest('tr').dataset.id);

  el.body.addEventListener('input', e => {
    const t = e.target, it = itemOf(t);
    if (!it) return;
    if (t.dataset.f === 'value') {
      const raw = t.value.trim();
      const v = Math.round(parseAmount(raw));
      const ok = v >= 1 && v <= MAX_VALUE;
      markBad(t, raw !== '' && !ok);
      it.value = ok ? v : null;
    } else if (t.dataset.f === 'qty') {
      const raw = t.value.trim();
      const n = raw === '' ? 0 : Number(raw);
      const ok = Number.isInteger(n) && n >= 0 && n <= MAX_QTY;
      markBad(t, !ok);
      it.qty = ok ? n : 0;
    } else return;
    updateComputed();
    changed();
  });
  el.body.addEventListener('change', e => {
    const t = e.target, it = itemOf(t);
    if (!it) return;
    if (t.dataset.f === 'boost') { it.boost = t.checked; updateComputed(); changed(); }
    else if (t.dataset.f === 'value') {
      if (it.value != null) t.value = fmt(it.value);
      save();
      // Re-sort once focus has settled on its next target, so Tab / click keep working.
      setTimeout(() => {
        const before = S.items.map(x => x.id).join();
        sortItems();
        if (S.items.map(x => x.id).join() !== before) renderTable();
      }, 0);
    }
    else if (t.dataset.f === 'qty' && !t.classList.contains('invalid')) t.value = it.qty;
  });
  // Select the whole quantity on focus so typing replaces it.
  el.body.addEventListener('focusin', e => {
    if (e.target.dataset && e.target.dataset.f === 'qty') setTimeout(() => { try { e.target.select(); } catch (err) { /* ignore */ } }, 0);
  });
  // Enter goes from a value to its quantity, and from a quantity to the next one down.
  el.body.addEventListener('keydown', e => {
    const f = e.target.dataset.f;
    if (e.key !== 'Enter' || (f !== 'value' && f !== 'qty')) return;
    e.preventDefault();
    const row = e.target.closest('tr');
    const to = f === 'value' ? row : row.nextElementSibling;
    if (to) to.querySelector('[data-f="qty"]').focus(); else e.target.blur();
  });
  el.body.addEventListener('click', e => {
    const b = e.target.closest('[data-f="del"]');
    if (!b) return;
    const it = itemOf(b), at = S.items.indexOf(it);
    S.items = S.items.filter(x => x !== it);
    renderTable();
    changed();
    // The pressed button is gone: move on to the next row's.
    const rest = el.body.querySelectorAll('[data-f="del"]');
    (rest[Math.min(at, rest.length - 1)] || el.add).focus();
    offerUndo(it.value ? `Removed ${fmt(it.value)}.` : 'Removed the empty item.', () => { S.items.push(it); });
  });

  /* ---------- undo message ---------- */
  let toastTimer = 0, undoFn = null;
  function offerUndo(text, fn) {
    undoFn = fn;
    el.toast.hidden = false;
    el.toastText.textContent = text;
    armToast();
  }
  function armToast() { clearTimeout(toastTimer); toastTimer = setTimeout(hideToast, 10000); }
  function hideToast() { clearTimeout(toastTimer); el.toast.hidden = true; undoFn = null; }
  // Stays while you point at it or have it focused.
  ['pointerenter', 'focusin'].forEach(t => el.toast.addEventListener(t, () => clearTimeout(toastTimer)));
  ['pointerleave', 'focusout'].forEach(t => el.toast.addEventListener(t, armToast));
  el.toastUndo.addEventListener('click', () => {
    const fn = undoFn;
    hideToast();
    if (!fn) return;
    fn();
    renderTable();
    changed();
    el.add.focus({ preventScroll: true });
    say('Undone.');
  });

  el.add.addEventListener('click', () => {
    const it = newItem(null, 0, true);
    S.items.push(it);
    renderTable();
    const input = el.body.querySelector(`tr[data-id="${it.id}"] [data-f="value"]`);
    if (input) input.focus();
  });
  el.reset.addEventListener('click', () => {
    const before = S.items;
    S.items = defaults();
    renderTable();
    changed();
    offerUndo('Item list reset to the 8 defaults.', () => { S.items = before; });
  });

  /* ---------- solving ---------- */
  let worker = null, workerURL = null, pending = null, jobId = 0, timer = 0, busyTimer = 0;

  function changed() {
    save();
    clearTimeout(timer);
    timer = setTimeout(solveNow, 160);
  }

  function makeWorker() {
    if (!workerURL) {
      const src = "'use strict';\n" +
        'const TargetEngine = ' + TargetEngine.toString() + ';\n' +
        'const runTarget = ' + runTarget.toString() + ';\n' +
        'self.onmessage = function (e) { const d = e.data; runTarget(d, function (m) { m.id = d.id; self.postMessage(m); }); };';
      workerURL = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    }
    const w = new Worker(workerURL);
    w.onmessage = e => onMessage(e.data);
    w.onerror = e => {
      if (e.preventDefault) e.preventDefault();
      if (worker) worker.terminate();
      worker = null; pending = null; setBusy(false);
      el.result.innerHTML = `<p class="res-empty">The optimizer crashed${e.message ? ': ' + esc(e.message) : ''}.</p>`;
    };
    return w;
  }

  // One short spoken sentence once typing pauses, instead of reading out the whole plan on every key.
  let sayTimer = 0;
  function say(msg) {
    clearTimeout(sayTimer);
    sayTimer = setTimeout(() => { el.live.textContent = msg; }, 900);
  }

  function setBusy(on) {
    el.plan.setAttribute('aria-busy', String(on));
    clearTimeout(busyTimer);
    if (on) busyTimer = setTimeout(() => { el.busy.hidden = false; el.busyText.textContent = 'Calculating…'; }, 150);
    else el.busy.hidden = true;
  }

  /* the bar at the bottom of narrow screens, shown while the plan is off screen */
  let peekReady = false, planSeen = false;
  function showPeek(head, text, cls) {
    peekReady = !!head;
    el.peekHead.textContent = head;
    el.peekHead.className = cls || '';
    el.peekText.textContent = text;
    el.peek.hidden = !peekReady || planSeen;
  }
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(es => {
      planSeen = es[es.length - 1].isIntersecting;
      el.peek.hidden = !peekReady || planSeen;
    }, { rootMargin: '-56px 0px -120px 0px' }).observe(el.plan);
  }
  el.peekGo.addEventListener('click', () => el.plan.scrollIntoView({ behavior: smooth(), block: 'start' }));

  const DOT = '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="9" cy="9" r="7.2"/></svg>';
  const TICK = '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="8" fill="currentColor"/><path d="m5.4 9.3 2.4 2.4 4.8-5" fill="none" stroke="var(--surface)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  // What is still missing before there can be a plan. Each open step jumps to its field.
  function showEmpty() {
    const step = (ok, id, todo, did) => ok
      ? `<li class="ok">${TICK}<span>${did}</span></li>`
      : `<li>${DOT}<button type="button" class="link" data-go="${id}">${todo}</button></li>`;
    if (pending && worker) { worker.terminate(); worker = null; }
    pending = null;
    setBusy(false);
    showPeek('', '');
    say('');
    el.result.innerHTML = `<div class="res-head"><h2>Best plan</h2></div>
      <p class="res-empty">Your plan appears here once you:</p>
      <ul class="todo">
        ${step(!!S.target, 'target', 'Enter a target value', 'Target value entered')}
        ${step(S.items.some(it => it.value > 0 && it.qty > 0), 'qty', 'Enter how many items you have', 'Quantities entered')}
      </ul>`;
  }
  el.result.addEventListener('click', e => {
    const b = e.target.closest('[data-go]');
    if (!b) return;
    const to = b.dataset.go === 'target' ? el.target : el.body.querySelector('[data-f="qty"]') || el.add;
    to.focus({ preventScroll: true });
    to.scrollIntoView({ behavior: smooth(), block: 'center' });
  });

  function solveNow() {
    const T = S.target;
    if (!T) return showEmpty();
    const used = S.items.filter(it => it.value > 0 && it.qty > 0).map(it => ({ ...it }));
    if (!used.length) return showEmpty();
    const F = factors();
    const needRaw = Number(ceilDivBig(BigInt(T) * 100000000n, BigInt(F.A)));
    const job = {
      id: ++jobId,
      items: used.map(it => ({ v: it.value, q: it.qty, on: it.boost })),
      mulOn: F.B, mulOff: 10000, needRaw,
      mode: S.priority, dpLimit: DP_LIMIT, timeLimit: TIME_LIMIT
    };
    if (pending && worker) { worker.terminate(); worker = null; } // drop the outdated job
    pending = { job, used, F, T, mode: S.priority };
    setBusy(true);
    try {
      if (!worker) worker = makeWorker();
      worker.postMessage(job);
    } catch (err) {
      worker = null; // background workers unavailable: solve on the page
      runTarget(job, m => { m.id = job.id; onMessage(m); });
    }
  }

  function onMessage(m) {
    if (!pending || m.id !== pending.job.id) return;
    if (m.type === 'progress') {
      el.busy.hidden = false;
      el.busyText.textContent = (m.phase === 'search' ? 'Searching… ' : 'Calculating… ') + fmtTime(m.ms);
      return;
    }
    const ctx = pending;
    pending = null;
    setBusy(false);
    renderResult(ctx, m);
  }

  function renderResult(ctx, m) {
    const { used, F, T } = ctx;
    const A = BigInt(F.A);
    const mulOf = (it) => BigInt(it.boost ? F.B : 10000);
    const effOf = (it) => effective(it, F);
    const counts = m.status === 'short' ? used.map(it => it.qty) : m.counts;

    let X = 0n, nUsed = 0, owned = 0;
    used.forEach((it, i) => { X += BigInt(counts[i]) * BigInt(it.value) * mulOf(it); nUsed += counts[i]; owned += it.qty; });
    const scaled = X * A;                       // reached value × 10^8
    const reached = Number(scaled) / 1e8;
    const diffBig = scaled - BigInt(T) * 100000000n;
    const diff = Number(diffBig) / 1e8;         // waste (>= 0) or shortfall (< 0)

    let badge, cls, note;
    if (m.status === 'short') {
      cls = 'err'; badge = 'Not enough items';
      note = 'Even using every item you have, the total falls short of the target. Add more items or quantity.';
    } else if (diffBig === 0n) {
      cls = 'ok'; badge = '✓ Exact match';
      note = ctx.mode === 'count'
        ? 'No waste. No combination reaches the target with fewer items.'
        : 'No waste, using the fewest items that hit the target exactly.';
    } else if (m.proven) {
      cls = 'ok'; badge = '✓ Best possible';
      note = ctx.mode === 'count'
        ? 'Proven best: no combination uses fewer items, and none with this many items wastes less.'
        : 'Proven best: no combination of your items wastes less, and none with this waste uses fewer items.';
    } else {
      cls = 'warn'; badge = 'Best found';
      note = 'The search hit its time limit on these very fine-grained values, so a slightly better combination may exist.';
    }

    const pct = T ? Math.abs(diff) / T * 100 : 0;
    const pctTxt = pct === 0 ? '0%' : pct < 0.01 ? '< 0.01%' : pct.toLocaleString(undefined, { maximumFractionDigits: 2 }) + '%';
    const tiles = m.status === 'short'
      ? `<div class="tile"><span>Target</span><b>${fmt(T)}</b></div>
         <div class="tile bad"><span>Available</span><b>${fmt(reached)}</b></div>
         <div class="tile bad"><span>Short by</span><b>${fmt(-diff)}</b><small>${pctTxt} of target</small></div>
         <div class="tile"><span>Items</span><b>${nUsed.toLocaleString()}</b><small>all you have</small></div>`
      : `<div class="tile"><span>Target</span><b>${fmt(T)}</b></div>
         <div class="tile good"><span>Reached</span><b>${fmt(reached)}</b></div>
         <div class="tile${diffBig === 0n ? ' good' : ''}"><span>Waste</span><b>${fmt(diff)}</b><small>${pctTxt} of target</small></div>
         <div class="tile"><span>Items used</span><b>${nUsed.toLocaleString()}</b><small>of ${owned.toLocaleString()} owned</small></div>`;

    const items = nUsed.toLocaleString() + (nUsed === 1 ? ' item' : ' items');
    const head = badge.replace('✓ ', '');
    const sum = m.status === 'short' ? 'Short by ' + fmt(-diff) : (diffBig === 0n ? 'No waste' : 'Waste ' + fmt(diff)) + ' · ' + items;
    showPeek(head, sum, cls);
    say(`${head}. ${sum.replace(' · ', ', ')}.`);

    const rows = used.map((it, i) => ({ it, c: counts[i] })).filter(r => r.c > 0)
      .sort((a, b) => b.it.value - a.it.value)
      .map(({ it, c }) => `
        <li>
          <span class="n">× ${c.toLocaleString()}</span>
          <span class="v">${fmt(it.value)}${it.boost ? '<span class="tag">Boost</span>' : ''}</span>
          <span class="t">${fmt(effOf(it) * c)}</span>
          <span class="sub2">counts as ${fmt(effOf(it))} each · ${(it.qty - c).toLocaleString()} of ${it.qty.toLocaleString()} left</span>
        </li>`).join('');

    el.result.innerHTML = `
      <div class="res-head"><h2>Best plan</h2><span class="badge ${cls}">${badge}</span></div>
      <div class="tiles">${tiles}</div>
      <p class="plan-title">${m.status === 'short' ? 'Everything you have' : 'Use these items'}</p>
      <ul class="plan">${rows || '<li><span class="res-empty">No items needed.</span></li>'}</ul>
      <p class="res-note">${note}${m.ms != null ? ' · ' + fmtTime(m.ms) : ''}</p>`;
  }

  /* ---------- init ---------- */
  load();
  setupPct(el.global, 'global');
  setupPct(el.boost, 'boost');
  renderPct(el.global, 'global');
  renderPct(el.boost, 'boost');
  renderPriority();
  if (S.target) el.target.value = fmt(S.target);
  setTargetEcho();
  renderTable();
  solveNow();
})();
