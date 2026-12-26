'use strict';

/* =====================================================================
   Tile Clear Solver: page
   ===================================================================== */
(function () {
  const TOOL = 'tile-clear';
  const MAX_DIM = 30;
  const LS_KEY = 'puzzleTools.tileClear.v1';
  const EFFORT = { quick: 250000, standard: 1000000, thorough: 3000000 };
  const MORE_WIDTHS = { quick: [1024], standard: [1024, 4096], thorough: [1024, 4096, 16384] };
  const SYM = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'; // cell value v (0..35) shows as SYM[v]
  const $ = (id) => document.getElementById(id);

  // Colours for letter tiles (classes .t10 – .t35), spread around the colour wheel. Each one is made lighter
  // or darker until its letter reads clearly on it (contrast of at least 4.6 : 1).
  (function injectLetterColours() {
    const hslToRgb = (h, s, l) => {
      const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
      const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
      return [f(0), f(8), f(4)];
    };
    const lum = ([r, g, b]) => [r, g, b].map(c => c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))
      .reduce((acc, c, i) => acc + c * [0.2126, 0.7152, 0.0722][i], 0);
    const INK = lum([0x1b / 255, 0x1f / 255, 0x24 / 255]);
    const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    let css = '';
    for (let i = 0; i < 26; i++) {
      const h = (i * 137.508 + 15) % 360, s = 0.62;
      let l = i % 3 === 0 ? 0.40 : i % 3 === 1 ? 0.52 : 0.63;
      const dark = lum(hslToRgb(h, s, l)) > 0.2;   // dark letter on a light tile, or white on a dark one
      while (contrast(lum(hslToRgb(h, s, l)), dark ? INK : 1) < 4.6) l += dark ? 0.01 : -0.01;
      css += `.t${10 + i}{background:hsl(${h.toFixed(1)},${s * 100}%,${(l * 100).toFixed(0)}%);color:${dark ? '#1b1f24' : '#ffffff'}}`;
    }
    const st = document.createElement('style');
    st.textContent = css;
    document.head.append(st);
  })();

  const el = {
    cols: $('inCols'), rows: $('inRows'), btnNew: $('btnNew'),
    randColors: $('selRandColors'), btnRandom: $('btnRandom'), btnClear: $('btnClear'),
    palette: $('palette'), board: $('board'), boardWrap: $('boardWrap'), stats: $('boardStats'),
    advance: $('chkAdvance'), minGroup: $('selMinGroup'), shift: $('chkShift'), effort: $('selEffort'),
    btnSolve: $('btnSolve'), btnStop: $('btnStop'), status: $('status'),
    sol: $('solution'), solBadge: $('solBadge'), solText: $('solText'), solNotes: $('solNotes'),
    steps: $('steps'), btnCopy: $('btnCopy'), solTools: $('solTools'), view: $('solView'),
    player: $('player'), playN: $('playN'), playDo: $('playDo'), playLeft: $('playLeft'),
    playBoard: $('playBoard'), playBar: $('playBar'), playPrev: $('playPrev'), playNext: $('playNext'),
    mode: $('editMode'), brushInfo: $('brushInfo'), hint: $('editHint'), wideHint: $('wideHint'),
    btnUndo: $('btnUndo'), live: $('live')
  };
  el.advLabel = el.advance.closest('label');

  // Editor state: grid[row][col], row 0 = top, value -1 = empty.
  // mode: 'paint' (pick a brush, click/drag cells) or 'type' (select a cell, type its value).
  // brush: value painted in paint mode (0..35, or -1 = erase).
  // view: 'step' (one step at a time) or 'all' (a card for every step). letters: letter palette unfolded.
  const S = {
    W: 6, H: 6, grid: [], sel: 0, result: null, mode: 'paint', brush: 1, letters: false,
    view: window.matchMedia('(max-width: 600px)').matches ? 'step' : 'all', step: 0
  };
  let cellEls = [];

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const fmt = (n) => Number(n).toLocaleString();
  const fmtTime = (ms) => ms < 1000 ? Math.max(1, Math.round(ms)) + ' ms' : (ms / 1000).toFixed(ms < 10000 ? 1 : 0) + ' s';
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  const makeGrid = (W, H) => Array.from({ length: H }, () => Array(W).fill(-1));
  const smooth = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';

  /* ---------- persistence ---------- */
  function save() {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify({
        W: S.W, H: S.H, grid: S.grid,
        minGroup: el.minGroup.value, shift: el.shift.checked,
        effort: el.effort.value, advance: el.advance.checked, rand: el.randColors.value,
        mode: S.mode, brush: S.brush, letters: S.letters, view: S.view
      }));
    } catch (e) { /* storage unavailable */ }
  }
  function load() {
    try {
      const d = JSON.parse(localStorage.getItem(LS_KEY) || 'null');
      if (!d) return false;
      if (d.mode === 'paint' || d.mode === 'type') S.mode = d.mode;
      if (Number.isInteger(d.brush) && d.brush >= -1 && d.brush < SYM.length) S.brush = d.brush;
      if (d.view === 'step' || d.view === 'all') S.view = d.view;
      S.letters = !!d.letters || S.brush > 9;
      const W = d.W | 0, H = d.H | 0;
      if (W < 1 || H < 1 || W > MAX_DIM || H > MAX_DIM) return false;
      if (!Array.isArray(d.grid) || d.grid.length !== H) return false;
      const grid = d.grid.map(row => Array.isArray(row) && row.length === W
        ? row.map(v => (Number.isInteger(v) && v >= 0 && v < SYM.length) ? v : -1) : null);
      if (grid.some(r => !r)) return false;
      S.W = W; S.H = H; S.grid = grid;
      if (['1', '2', '3'].includes(d.minGroup)) el.minGroup.value = d.minGroup;
      el.shift.checked = !!d.shift;
      if (EFFORT[d.effort]) el.effort.value = d.effort;
      if (typeof d.advance === 'boolean') el.advance.checked = d.advance;
      if (['2', '3', '4', '5', '6'].includes(d.rand)) el.randColors.value = d.rand;
      return true;
    } catch (e) { return false; }
  }

  /* ---------- editor board ---------- */
  function fitBoard() {
    const avail = el.boardWrap.clientWidth - 20 - 20 - 4 * S.W; // padding, label column, gaps
    const byW = Math.floor(avail / S.W);
    const byH = Math.floor((Math.max(window.innerHeight, 500) * 0.62) / S.H);
    el.board.style.setProperty('--cell', clamp(Math.min(byW, byH, 56), 22, 56) + 'px');
    el.wideHint.hidden = S.mode !== 'paint' || el.boardWrap.scrollWidth <= el.boardWrap.clientWidth;
  }

  function buildBoard() {
    const { W, H } = S;
    el.board.style.gridTemplateColumns = `auto repeat(${W}, var(--cell))`;
    const frag = document.createDocumentFragment();
    const mk = (cls, txt) => { const d = document.createElement('div'); d.className = cls; if (txt != null) d.textContent = txt; return d; };
    const lbl = (txt) => { const d = mk('lbl', txt); d.setAttribute('aria-hidden', 'true'); return d; };
    frag.append(lbl());
    for (let c = 0; c < W; c++) frag.append(lbl(c + 1));
    cellEls = [];
    for (let r = 0; r < H; r++) {
      const row = mk('board-row');
      row.setAttribute('role', 'row');
      row.append(lbl(r + 1));
      for (let c = 0; c < W; c++) {
        const d = mk('cell');
        d.dataset.i = r * W + c;
        d.id = 'cell-' + d.dataset.i;
        d.setAttribute('role', 'gridcell');
        cellEls.push(d);
        row.append(d);
      }
      frag.append(row);
    }
    el.board.replaceChildren(frag);
    S.sel = clamp(S.sel, 0, W * H - 1);
    cellEls.forEach((_, i) => paintCell(i));
    el.board.setAttribute('aria-activedescendant', 'cell-' + S.sel);
    el.cols.value = W; el.rows.value = H;
    fitBoard();
    updateStats();
  }

  function paintCell(i) {
    const d = cellEls[i];
    if (!d) return;
    const v = S.grid[(i / S.W) | 0][i % S.W];
    d.className = 'cell' + (v >= 0 ? ' filled t' + v : '') + (i === S.sel ? ' sel' : '');
    d.textContent = v >= 0 ? SYM[v] : '';
    const r = ((i / S.W) | 0) + 1, c = (i % S.W) + 1;
    d.setAttribute('aria-label', `Row ${r}, column ${c}: ${v >= 0 ? SYM[v] : 'empty'}`);
  }

  function select(i, scroll) {
    const prev = S.sel;
    S.sel = clamp(i, 0, S.W * S.H - 1);
    if (prev !== S.sel) paintCell(prev);
    paintCell(S.sel);
    el.board.setAttribute('aria-activedescendant', 'cell-' + S.sel);
    const d = cellEls[S.sel];
    if (scroll !== false && d && d.scrollIntoView) d.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  function setVal(i, v) {
    const r = (i / S.W) | 0, c = i % S.W;
    if (S.grid[r][c] === v) return;
    S.grid[r][c] = v;
    paintCell(i);
    edited();
  }

  /* ---------- undo ---------- */
  const past = [];   // boards before each change, oldest first
  const snapshot = () => ({ W: S.W, H: S.H, grid: S.grid.map(r => r.slice()) });
  const sameBoard = (a, b) => a.W === b.W && a.H === b.H && a.grid.every((r, y) => r.every((v, x) => v === b.grid[y][x]));
  // Call after a change, with the board as it was before it.
  function remember(before) {
    if (sameBoard(before, snapshot())) return;
    past.push(before);
    if (past.length > 100) past.shift();
    el.btnUndo.disabled = false;
  }
  function undo() {
    endPaint();
    const b = past.pop();
    if (!b) return;
    // A disabled button drops the focus, so hand it to the board first.
    if (!past.length && document.activeElement === el.btnUndo) el.board.focus({ preventScroll: true });
    el.btnUndo.disabled = !past.length;
    const resized = b.W !== S.W || b.H !== S.H;
    S.W = b.W; S.H = b.H; S.grid = b.grid;
    if (resized) buildBoard(); else cellEls.forEach((_, i) => paintCell(i));
    edited();
    say('Undone.');
  }

  function edited() {
    save();
    updateStats();
    // The solution is out of date while the board differs from the one it was found for.
    const R = S.result;
    if (!R) return;
    const stale = !sameBoard(R.board, S);
    if (stale !== R.stale) { R.stale = stale; if (!R.running) renderSummary(); }
  }

  function updateStats() {
    let tiles = 0, floating = 0;
    const digits = new Set();
    for (let c = 0; c < S.W; c++) {
      let gap = false;
      for (let r = S.H - 1; r >= 0; r--) {
        const v = S.grid[r][c];
        if (v < 0) gap = true;
        else { tiles++; digits.add(v); if (gap) floating++; }
      }
    }
    el.stats.innerHTML = `<b>${S.W} × ${S.H}</b> · ${plural(tiles, 'tile')} · ${plural(digits.size, 'kind')}` +
      (floating ? ` · ${floating} floating` : '');
  }

  function newBoard() {
    const W = clamp(parseInt(el.cols.value, 10) || 1, 1, MAX_DIM);
    const H = clamp(parseInt(el.rows.value, 10) || 1, 1, MAX_DIM);
    const before = snapshot();
    stopSolve(true);
    S.W = W; S.H = H; S.grid = makeGrid(W, H); S.sel = 0;
    remember(before);
    S.result = null;
    el.sol.hidden = true;
    setStatus('', '');
    buildBoard();
    save();
    el.board.focus();
  }

  function randomFill() {
    const k = parseInt(el.randColors.value, 10) || 3;
    const pool = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const digits = pool.slice(0, k).sort((a, b) => a - b);
    const before = snapshot();
    for (let r = 0; r < S.H; r++) for (let c = 0; c < S.W; c++) S.grid[r][c] = digits[Math.floor(Math.random() * k)];
    remember(before);
    cellEls.forEach((_, i) => paintCell(i));
    edited();
  }

  function clearAll() {
    const before = snapshot();
    for (let r = 0; r < S.H; r++) S.grid[r].fill(-1);
    remember(before);
    cellEls.forEach((_, i) => paintCell(i));
    edited();
  }

  function advance() {
    if (el.advance.checked && S.sel < S.W * S.H - 1) select(S.sel + 1);
  }

  /* ---------- edit mode: Paint (default) or Type ---------- */
  const swatchBtns = []; // index = value 0..35; erase button stored separately
  let eraseBtn = null, lettersBtn = null, lettersRow = null;

  // One change to one cell, as its own undo step.
  function setOne(i, v) {
    const before = snapshot();
    setVal(i, v);
    remember(before);
  }

  // A palette pick: in Paint mode it chooses the brush, in Type mode it fills the selected cell.
  function pick(v) {
    if (S.mode === 'paint') setBrush(v);
    else { setOne(S.sel, v); if (v >= 0) advance(); }
  }

  function setBrush(v) {
    S.brush = v;
    if (v > 9) S.letters = true;   // show the picked letter
    renderMode();
    save();
  }

  function setMode(m) {
    S.mode = m;
    el.board.classList.remove('kbd');
    renderMode();
    fitBoard();
    save();
  }

  function renderMode() {
    const paint = S.mode === 'paint';
    el.mode.querySelectorAll('button').forEach(b => {
      const on = b.dataset.v === S.mode;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    el.board.classList.toggle('paint', paint);
    el.advLabel.hidden = paint;
    swatchBtns.forEach((b, v) => {
      const on = paint && S.brush === v;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
      b.title = paint ? 'Paint with ' + SYM[v] : 'Put ' + SYM[v] + ' in the selected cell';
    });
    eraseBtn.classList.toggle('active', paint && S.brush === -1);
    eraseBtn.setAttribute('aria-pressed', String(paint && S.brush === -1));
    eraseBtn.title = paint ? 'Paint with Erase (clears cells)' : 'Clear the selected cell (Esc / Backspace)';
    el.brushInfo.hidden = !paint;
    el.brushInfo.innerHTML = 'Brush: ' + (S.brush >= 0
      ? `<span class="chip t${S.brush}">${SYM[S.brush]}</span>`
      : '<span class="chip erase">Erase</span>');
    lettersBtn.setAttribute('aria-expanded', String(S.letters));
    lettersRow.hidden = !S.letters;
    el.hint.innerHTML = paint
      ? 'Pick a tile, then tap or drag over cells to fill them.' +
        '<span class="keys"> Right-click erases. <kbd>0</kbd>–<kbd>9</kbd> and <kbd>A</kbd>–<kbd>Z</kbd> change the tile, ' +
        '<kbd>Ctrl</kbd>+<kbd>Z</kbd> undoes and <kbd>Ctrl</kbd>+<kbd>Enter</kbd> solves.</span>'
      : 'Pick a cell, then pick a tile to put in it.' +
        '<span class="keys"> Or type <kbd>0</kbd>–<kbd>9</kbd> and <kbd>A</kbd>–<kbd>Z</kbd>. <kbd>Backspace</kbd> clears the cell, arrow keys move, ' +
        '<kbd>Ctrl</kbd>+<kbd>Z</kbd> undoes and <kbd>Ctrl</kbd>+<kbd>Enter</kbd> solves.</span>';
  }

  el.mode.querySelectorAll('button').forEach(b => b.addEventListener('click', () => setMode(b.dataset.v)));

  /* palette: numbers and Erase, then the letters, folded away until asked for */
  (function buildPalette() {
    const row = (label) => {
      const r = document.createElement('div');
      r.className = 'palette-row';
      r.setAttribute('role', 'group');
      r.setAttribute('aria-label', label);
      el.palette.append(r);
      return r;
    };
    const button = (parent, cls, text, v) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = cls; b.textContent = text;
      b.addEventListener('mousedown', e => e.preventDefault()); // keep focus on the board
      b.addEventListener('click', () => { pick(v); el.board.focus({ preventScroll: true }); });
      parent.append(b);
      return b;
    };
    const nums = row('Numbers');
    for (let v = 0; v <= 9; v++) swatchBtns[v] = button(nums, 'swatch t' + v, SYM[v], v);
    eraseBtn = button(nums, 'swatch erase', 'Erase', -1);
    lettersBtn = document.createElement('button');
    lettersBtn.type = 'button';
    lettersBtn.className = 'btn small letters-btn';
    lettersBtn.innerHTML = 'Letters A–Z <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 4.5 6 8l3.5-3.5"/></svg>';
    lettersBtn.setAttribute('aria-controls', 'lettersRow');
    lettersBtn.addEventListener('click', () => { S.letters = !S.letters; renderMode(); save(); });
    nums.append(lettersBtn);
    lettersRow = row('Letters');
    lettersRow.id = 'lettersRow';
    for (let v = 10; v < SYM.length; v++) swatchBtns[v] = button(lettersRow, 'swatch t' + v, SYM[v], v);
  })();

  /* board pointer input: select in Type mode, click / drag to paint in Paint mode */
  let paintVal = null;  // value being painted during a drag; null when not painting
  let paintLast = -1;   // last cell painted in this drag
  let strokeStart = null; // the board before this drag, for undo
  const cellAt = (x, y) => {
    const d = document.elementFromPoint(x, y);
    return d && d.closest ? d.closest('#board .cell') : null;
  };
  // Paint every cell on the straight line from cell a to cell b, so fast drags don't skip cells.
  function paintLine(a, b) {
    let r0 = (a / S.W) | 0, c0 = a % S.W;
    const r1 = (b / S.W) | 0, c1 = b % S.W;
    const dr = Math.abs(r1 - r0), dc = Math.abs(c1 - c0);
    const sr = r0 < r1 ? 1 : -1, sc = c0 < c1 ? 1 : -1;
    let err = dc - dr;
    for (;;) {
      setVal(r0 * S.W + c0, paintVal);
      if (r0 === r1 && c0 === c1) break;
      const e2 = 2 * err;
      if (e2 >= -dr) { err -= dr; c0 += sc; }
      if (e2 <= dc) { err += dc; r0 += sr; }
    }
  }
  el.board.addEventListener('pointerdown', e => {
    const d = e.target.closest('.cell');
    if (!d) return;
    e.preventDefault();
    el.board.focus({ preventScroll: true });
    const i = +d.dataset.i;
    if (S.mode === 'type') { select(i); return; }
    if (!e.isPrimary || (e.button !== 0 && e.button !== 2)) return;
    el.board.classList.remove('kbd');
    strokeStart = snapshot();
    paintVal = e.button === 2 ? -1 : S.brush; // right-click erases
    paintLast = i;
    select(i, false);
    setVal(i, paintVal);
    try { el.board.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  });
  el.board.addEventListener('pointermove', e => {
    if (paintVal === null) return;
    const d = cellAt(e.clientX, e.clientY);
    if (!d) return;
    const i = +d.dataset.i;
    if (i === paintLast) return;
    paintLine(paintLast, i);
    paintLast = i;
    select(i, false);
  });
  function endPaint(e) {
    if (paintVal !== null && e && e.type === 'pointerup') {
      const d = cellAt(e.clientX, e.clientY); // include the cell where the drag ends
      if (d && +d.dataset.i !== paintLast) paintLine(paintLast, +d.dataset.i);
    }
    if (strokeStart) {
      if (e && e.type === 'pointercancel') { // the browser took over, for example to zoom
        S.grid = strokeStart.grid;
        cellEls.forEach((_, i) => paintCell(i));
        edited();
      } else remember(strokeStart);
    }
    paintVal = null; paintLast = -1; strokeStart = null;
  }
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => el.board.addEventListener(t, endPaint));
  el.board.addEventListener('contextmenu', e => { if (S.mode === 'paint' && e.target.closest('.cell')) e.preventDefault(); });

  document.addEventListener('keydown', e => {
    if (document.body.dataset.tool !== TOOL) return;
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); solve(); return; }
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key, t = e.target;
    const paint = S.mode === 'paint';
    const nothing = t === document.body || t === document.documentElement;
    // Left and right walk through the solution, unless the board has the focus.
    if ((k === 'ArrowLeft' || k === 'ArrowRight') && !el.player.hidden && !el.sol.hidden && (nothing || el.sol.contains(t))) {
      e.preventDefault();
      goStep(S.step + (k === 'ArrowRight' ? 1 : -1));
      return;
    }
    // Typing picks a tile from anywhere near the board. The other keys need the focus on the board, so
    // that the arrow keys still scroll the page.
    if (/^[0-9a-z]$/i.test(k) && (nothing || t === el.board || el.palette.contains(t) || el.mode.contains(t))) {
      e.preventDefault();
      el.board.focus({ preventScroll: true });
      pick(SYM.indexOf(k.toUpperCase()));
      return;
    }
    if (t !== el.board) return;
    if (k === 'Escape' || k === 'Backspace' || k === 'Delete') { e.preventDefault(); pick(-1); return; }
    // Paint mode keyboard: arrows move a cursor, Space / Enter paints the cell under it.
    if (paint && (k === ' ' || k === 'Enter')) {
      e.preventDefault();
      el.board.classList.add('kbd');
      setOne(S.sel, S.brush);
      return;
    }
    const r = (S.sel / S.W) | 0, c = S.sel % S.W;
    let nr = r, nc = c;
    if (k === 'ArrowUp') nr--;
    else if (k === 'ArrowDown') nr++;
    else if (k === 'ArrowLeft') nc--;
    else if (k === 'ArrowRight') nc++;
    else return;
    e.preventDefault();
    if (paint) el.board.classList.add('kbd');
    select(clamp(nr, 0, S.H - 1) * S.W + clamp(nc, 0, S.W - 1));
  });

  el.btnNew.addEventListener('click', newBoard);
  [el.cols, el.rows].forEach(inp => inp.addEventListener('keydown', e => { if (e.key === 'Enter') newBoard(); }));
  el.btnRandom.addEventListener('click', randomFill);
  el.btnClear.addEventListener('click', clearAll);
  el.btnUndo.addEventListener('click', undo);
  [el.minGroup, el.shift, el.effort, el.advance, el.randColors].forEach(x => x.addEventListener('change', save));
  window.addEventListener('resize', () => { fitBoard(); if (!el.player.hidden) renderPlayer(); });
  window.addEventListener('toolchange', e => { if (e.detail === TOOL) fitBoard(); });

  /* ---------- solving ---------- */
  let worker = null, workerURL = null, busy = false;

  function setStatus(kind, html) {
    el.status.className = 'status' + (kind === 'err' ? ' err' : '');
    el.status.innerHTML = (kind === 'busy' ? '<span class="spin" aria-hidden="true"></span>' : '') + (html ? '<span>' + html + '</span>' : '');
  }

  // Spoken by screen readers. The visible status changes many times a second, so it is not read out.
  function say(msg) { el.live.textContent = msg; }

  function setBusy(on) {
    const hadFocus = !on && document.activeElement === el.btnStop;
    busy = on;
    el.btnSolve.hidden = on;
    el.btnStop.hidden = !on;
    if (hadFocus) el.btnSolve.focus({ preventScroll: true });
  }

  function makeWorker() {
    if (!workerURL) {
      const src = "'use strict';\n" +
        'const TileEngine = ' + TileEngine.toString() + ';\n' +
        'const runSolver = ' + runSolver.toString() + ';\n' +
        'self.onmessage = function (e) { const d = e.data; const ctx = TileEngine().create(d.W, d.H, d.minGroup, d.shift);' +
        ' runSolver(ctx, Uint8Array.from(d.board), d.opts, function (m) { self.postMessage(m); }); };';
      workerURL = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    }
    return new Worker(workerURL);
  }

  function solve() {
    if (busy) return;
    const W = S.W, H = S.H;
    const minGroup = parseInt(el.minGroup.value, 10) || 1;
    const shift = el.shift.checked;
    const ctx = TileEngine().create(W, H, minGroup, shift);
    const raw = new Uint8Array(W * H);
    let tiles = 0;
    for (let row = 0; row < H; row++) {
      for (let c = 0; c < W; c++) {
        const v = S.grid[row][c];
        if (v >= 0) { raw[c * H + (H - 1 - row)] = v + 1; tiles++; }
      }
    }
    if (!tiles) {
      const msg = 'The board is empty. Fill in some tiles, or press Random fill.';
      setStatus('err', msg);
      say(msg);
      return;
    }
    const start = ctx.settle(raw.slice());
    const floating = start.some((v, i) => v !== raw[i]);
    const lb0 = ctx.lowerBound(start);
    // Search budget: bigger boards cost more per position, so scale down to keep memory and time in check.
    const effort = EFFORT[el.effort.value] ? el.effort.value : 'standard';
    const N = W * H;
    const limit = N > 100 ? Math.max(50000, Math.floor(EFFORT[effort] * 100 / N)) : EFFORT[effort];
    const scale = N > 100 ? Math.pow(100 / N, 2) : 1;
    const sw = (w) => Math.max(16, Math.round(w * scale));
    const widths = [1, 16, sw(256)].filter((w, i, a) => a.indexOf(w) === i);
    const moreWidths = MORE_WIDTHS[effort].map(sw).filter(w => w > widths[widths.length - 1]);

    S.result = {
      W, H, minGroup, shift, start, tiles, floating, board: snapshot(),
      moves: null, renderedMoves: null,
      lb: lb0 >= ctx.INF ? 0 : lb0,
      running: true, proven: false, unsolvable: false, limitHit: false, stopped: false, stale: false,
      expanded: 0, ms: 0, steps: null, startedAt: performance.now()
    };
    // The button that was pressed is about to be swapped for the other one: keep the focus with it.
    const hadFocus = document.activeElement === el.btnSolve;
    setBusy(true);
    if (hadFocus) el.btnStop.focus({ preventScroll: true });
    setStatus('busy', 'Starting…');
    say('Solving.');
    renderResult();

    const job = { W, H, board: Array.from(start), minGroup, shift, opts: { limit, widths, moreWidths } };
    try {
      worker = makeWorker();
      worker.onmessage = e => onMessage(e.data);
      worker.onerror = e => {
        e.preventDefault && e.preventDefault();
        stopSolve(true);
        setStatus('err', 'The solver crashed' + (e.message ? ': ' + e.message : '') + '.');
      };
      worker.postMessage(job);
    } catch (err) {
      // Workers unavailable: solve on the page with a smaller limit (UI pauses meanwhile).
      worker = null;
      setStatus('busy', 'Solving on the page (background workers are unavailable here)…');
      setTimeout(() => {
        const c2 = TileEngine().create(W, H, minGroup, shift);
        runSolver(c2, start.slice(), { limit: Math.min(limit, 200000), widths, moreWidths: moreWidths.slice(0, 1) }, onMessage);
      }, 50);
    }
  }

  function onMessage(m) {
    const R = S.result;
    if (!R || !busy) return;
    if (typeof m.ms === 'number') R.ms = m.ms;
    if (m.type === 'progress') {
      if (m.phase === 'astar') {
        if (m.expanded) R.expanded = m.expanded;
        if (m.bound > R.lb) R.lb = m.bound;
      }
      let txt = m.phase === 'astar'
        ? `Checking whether anything shorter exists: ${fmt(R.expanded)} positions, minimum is at least ${R.lb}`
        : `Searching for a short sequence (width ${fmt(m.width)})`;
      if (R.moves) txt += ` · best so far ${plural(R.moves.length, 'move')}`;
      setStatus('busy', txt + ' · ' + fmtTime(R.ms));
    } else if (m.type === 'solution') {
      R.moves = m.moves;
      renderResult();
    } else if (m.type === 'done') {
      R.running = false;
      R.proven = !!m.proven;
      R.unsolvable = !!m.unsolvable;
      R.limitHit = !!m.limitHit;
      if (m.expanded != null) R.expanded = m.expanded;
      if (m.lb != null && m.lb > R.lb) R.lb = m.lb;
      if (R.moves && R.lb > R.moves.length) R.lb = R.moves.length;
      endWorker();
      finished();
    }
  }

  // Shows the outcome next to the Solve button and brings the solution into view.
  function finished() {
    const R = S.result;
    renderResult();
    const n = R.moves ? plural(R.moves.length, 'move') : '';
    const head = R.unsolvable ? 'This board cannot be cleared'
      : !R.moves ? 'No solution found'
      : R.proven || R.lb >= R.moves.length ? 'Solved in ' + n + ', the proven minimum'
      : 'Best found: ' + n + ', not proven minimal';
    setStatus('', `<b>${head}.</b> ${R.stopped ? 'Stopped after' : 'Finished in'} ${fmtTime(R.ms)}. <button type="button" class="link" data-go="solution">See the ${R.moves ? 'steps' : 'details'}</button>`);
    say(head + '.');
    // Only move the page while the click is still fresh: after a long search you may be doing something else.
    if (performance.now() - R.startedAt < 3000) showSolution(false);
  }

  function showSolution(always) {
    const top = el.sol.getBoundingClientRect().top;
    if (always || top > window.innerHeight * 0.55 || top < 0) el.sol.scrollIntoView({ behavior: smooth(), block: 'start' });
  }
  el.status.addEventListener('click', e => { if (e.target.closest('[data-go]')) showSolution(true); });

  function endWorker() {
    if (worker) { worker.terminate(); worker = null; }
    setBusy(false);
  }

  function stopSolve(silent) {
    if (!busy) return;
    endWorker();
    const R = S.result;
    if (R) { R.running = false; R.stopped = true; }
    if (!silent && R) finished();
    else setStatus('', '');
  }

  el.btnSolve.addEventListener('click', solve);
  el.btnStop.addEventListener('click', () => stopSolve(false));

  /* ---------- solution rendering ---------- */
  function renderResult() {
    renderSummary();
    const R = S.result;
    if (!R || !R.moves) { el.steps.replaceChildren(); el.player.hidden = true; return; }
    if (R.renderedMoves !== R.moves) {
      R.renderedMoves = R.moves;
      R.steps = replay(R);
      S.step = 0;
      renderView();
    }
  }

  function renderView() {
    const step = S.view === 'step';
    el.view.querySelectorAll('button').forEach(b => {
      const on = b.dataset.v === S.view;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    el.player.hidden = !step;
    el.steps.hidden = step;
    if (step) { el.steps.replaceChildren(); renderPlayer(); } else renderSteps();
  }
  el.view.querySelectorAll('button').forEach(b => b.addEventListener('click', () => { S.view = b.dataset.v; renderView(); save(); }));

  /* one step at a time: a big board, what to tap, and Back / Next */
  function goStep(k) {
    const R = S.result;
    if (!R || !R.steps) return;
    S.step = clamp(k, 0, R.steps.length);   // the last position shows the cleared board
    renderPlayer();
  }

  function renderPlayer() {
    const R = S.result;
    if (!R || !R.steps) return;
    const n = R.steps.length, done = S.step >= n, st = R.steps[S.step];
    let left = R.tiles;
    for (let k = 0; k <= S.step && k < n; k++) left -= R.steps[k].cells.length;
    el.playN.textContent = done ? 'Done' : `Step ${S.step + 1} of ${n}`;
    el.playDo.innerHTML = done ? 'Board cleared'
      : `Tap <span class="chip t${st.digit}">${SYM[st.digit]}</span> at row ${st.row}, column ${st.col}`;
    el.playLeft.textContent = done ? 'in ' + plural(n, 'move') : `Removes ${plural(st.cells.length, 'tile')}, ${left} left`;
    el.playBar.style.width = (S.step / n * 100) + '%';
    el.playPrev.disabled = S.step === 0;
    el.playNext.textContent = done ? 'Start again' : S.step === n - 1 ? 'Finish' : 'Next';
    // Fit the player's column and leave room for the text and buttons on a short screen.
    const wide = el.player.clientWidth;
    const room = (window.matchMedia('(max-width: 760px)').matches ? wide : wide * 0.6) - 20 - 24 - 3 * R.W;
    const size = clamp(Math.floor(Math.min(room / R.W, Math.max(260, window.innerHeight * 0.52) / R.H, 52)), 9, 52);
    el.playBoard.replaceChildren(miniBoard(done ? new Uint8Array(R.W * R.H) : st.board, R.W, R.H, done ? null : new Set(st.cells), done ? -1 : st.tap, size, true));
  }
  el.playPrev.addEventListener('click', () => {
    if (S.step === 1) el.playNext.focus({ preventScroll: true });   // Back is about to be disabled
    goStep(S.step - 1);
  });
  el.playNext.addEventListener('click', () => goStep(S.step >= S.result.steps.length ? 0 : S.step + 1));

  function renderSummary() {
    const R = S.result;
    if (!R || (R.running && !R.moves)) { el.sol.hidden = true; return; }
    el.sol.hidden = false;
    const n = R.moves ? R.moves.length : 0;
    let cls, badge, text;
    if (R.running) {
      cls = 'info'; badge = 'Best so far · ' + plural(n, 'move');
      text = 'Still searching for a shorter sequence…';
    } else if (R.unsolvable) {
      cls = 'err'; badge = 'Cannot be cleared';
      text = `With a minimum group size of ${R.minGroup}, some tiles can never be removed, so no sequence clears this board.`;
    } else if (!R.moves) {
      cls = 'warn'; badge = 'No solution found';
      text = R.stopped ? 'The search was stopped before a solution was found.' : 'No clearing sequence was found within the search limit. Try a higher search effort.';
    } else if (R.proven || R.lb >= n) {
      cls = 'ok'; badge = 'Optimal · ' + plural(n, 'move');
      text = 'This is the proven minimum: no shorter sequence clears this board.' +
        (R.expanded ? ` Checked ${fmt(R.expanded)} position${R.expanded === 1 ? '' : 's'}` : ' Found') + ' in ' + fmtTime(R.ms) + '.';
    } else {
      cls = 'warn'; badge = 'Best found · ' + plural(n, 'move');
      text = `Not proven optimal. The true minimum is between ${R.lb} and ${n} moves. ` +
        (R.stopped ? 'The search was stopped early.' : 'The position limit was reached; choose “Thorough” search effort to search further.');
    }
    el.solBadge.className = 'badge ' + cls;
    el.solBadge.textContent = (cls === 'ok' ? '✓ ' : '') + badge;
    el.solText.textContent = text;
    el.solTools.hidden = !R.moves || !R.moves.length;

    const notes = [];
    if (R.floating) notes.push('<p class="note">Some tiles were floating above empty cells, so they were dropped down before solving (step 1 shows the settled board).</p>');
    if (R.stale) notes.push('<p class="note stale">You changed the board after this solution was found. <button type="button" class="link" data-again>Solve again</button></p>');
    el.solNotes.innerHTML = notes.join('');
  }

  el.solNotes.addEventListener('click', e => { if (e.target.closest('[data-again]')) solve(); });

  function miniSize(W, H) {
    return clamp(Math.min(Math.floor(210 / W), Math.floor(230 / H)), 8, 26);
  }

  function miniBoard(b, W, H, hitSet, tap, size, labels) {
    const g = document.createElement('div');
    g.className = 'mini';
    g.style.setProperty('--m', size + 'px');
    g.style.gridTemplateColumns = `${labels ? 'auto ' : ''}repeat(${W}, var(--m))`;
    g.setAttribute('aria-hidden', 'true');   // the text beside it says what to tap
    const showNum = size >= 14;
    let html = '';
    if (labels) { html += '<div class="lbl"></div>'; for (let c = 1; c <= W; c++) html += `<div class="lbl">${c}</div>`; }
    for (let row = 0; row < H; row++) {
      const r = H - 1 - row;
      if (labels) html += `<div class="lbl">${row + 1}</div>`;
      for (let c = 0; c < W; c++) {
        const i = c * H + r;
        const v = b[i];
        if (!v) { html += '<div class="m e"></div>'; continue; }
        let cls = 'm t' + (v - 1);
        if (hitSet) cls += hitSet.has(i) ? ' hit' : ' dim';
        if (i === tap) cls += ' tap';
        html += `<div class="${cls}">${showNum ? SYM[v - 1] : ''}</div>`;
      }
    }
    g.innerHTML = html;
    return g;
  }

  // Replays the moves and returns [{board, cells, tap, digit, row, col}] (row/col 1-based from top-left).
  function replay(R) {
    const ctx = TileEngine().create(R.W, R.H, R.minGroup, R.shift);
    let b = R.start.slice();
    const out = [];
    for (const mv of R.moves) {
      const cells = ctx.flood(b, mv);
      let tap = cells[0], tr = -1, tc = 1e9;
      for (const j of cells) {
        const c = (j / R.H) | 0, r = j - c * R.H;
        if (r > tr || (r === tr && c < tc)) { tr = r; tc = c; tap = j; }
      }
      out.push({ board: b, cells, tap, digit: b[mv] - 1, row: R.H - tr, col: tc + 1 });
      b = ctx.apply(b, cells);
    }
    return out;
  }

  function renderSteps() {
    const R = S.result;
    const size = miniSize(R.W, R.H);
    el.steps.style.setProperty('--card-min', Math.max(190, R.W * (size + 2) + 28) + 'px');
    const frag = document.createDocumentFragment();
    const steps = R.steps;
    let left = R.tiles;
    steps.forEach((s, k) => {
      left -= s.cells.length;
      const card = document.createElement('div');
      card.className = 'step';
      card.innerHTML =
        `<div class="step-top"><span class="step-n">Step ${k + 1}</span><span class="step-gain">−${s.cells.length} · ${left} left</span></div>` +
        `<div class="step-desc">Tap <span class="chip t${s.digit}">${SYM[s.digit]}</span> at row ${s.row}, column ${s.col}</div>`;
      card.append(miniBoard(s.board, R.W, R.H, new Set(s.cells), s.tap, size));
      frag.append(card);
    });
    const done = document.createElement('div');
    done.className = 'step done';
    done.innerHTML = `<strong>Board cleared</strong><span>in ${plural(steps.length, 'move')}</span>`;
    frag.append(done);
    el.steps.replaceChildren(frag);
  }

  el.btnCopy.addEventListener('click', () => {
    const R = S.result;
    if (!R || !R.moves) return;
    const lines = [`Tile Clear Solver: ${plural(R.moves.length, 'move')}${R.proven || R.lb >= R.moves.length ? ' (optimal)' : ''}`,
      '(rows counted from the top, columns from the left)'];
    R.steps.forEach((s, k) => lines.push(`${k + 1}. Tap ${SYM[s.digit]} at row ${s.row}, column ${s.col} (removes ${s.cells.length})`));
    const txt = lines.join('\n');
    const ok = () => { el.btnCopy.textContent = 'Copied'; say('Steps copied.'); setTimeout(() => { el.btnCopy.textContent = 'Copy steps'; }, 1500); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(ok, () => fallbackCopy(txt, ok));
    else fallbackCopy(txt, ok);
  });
  function fallbackCopy(txt, ok) {
    const ta = document.createElement('textarea');
    ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.append(ta); ta.select();
    try { document.execCommand('copy'); ok(); } catch (e) { /* ignore */ }
    ta.remove();
  }

  /* ---------- init ---------- */
  if (!load()) { S.grid = makeGrid(S.W, S.H); }
  buildBoard();
  renderMode();
})();
