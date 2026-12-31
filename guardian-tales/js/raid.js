'use strict';

/* =====================================================================
   Raid: the board of a season. Four bosses, the parties against each of them, and what the heroes in those parties wear.
   What is planned is kept by raid-store.js, the picture of it is drawn by raid-image.js.
   ===================================================================== */
(function () {
  const G = window.GT, $ = G.$, S = G.S, esc = G.esc, T = G.team, R = G.raid, D = R.DATA;
  const board = $('raidBoard'), bosses = $('raidBosses'), view = $('raidView'), pop = $('raidPop'), select = $('raidSeason');
  const { misfit, other, placeName, tracking } = T;

  // Draws a part again only when it changed, so its pictures don't flicker.
  const drawn = new WeakMap();
  function put(el, html) { if (drawn.get(el) !== html) { el.innerHTML = html; drawn.set(el, html); } }

  /* ---------- the four bosses ---------- */
  // Feet and names stand on one line. The size goes by the height of the picture, but small ones are drawn larger, so that no boss looks lost beside the others.
  function bossHtml(x, i) {
    const b = D.boss[x.b], [w, h] = b.z, wide = Math.round(Math.min(190, Math.max(124, h * .85)) * w / h), team = R.teamOf(x).slots.filter(Boolean), n = x.teams.filter(R.used).length;
    const say = [b.n, x.e && G.ELEMENT[x.e], x.f && 'fever on day ' + x.f, n > 1 ? n + ' parties' : G.plural(team.length, 'hero', 'heroes')].filter(Boolean).join(', ');
    return '<button type="button" class="r-boss' + (x.e ? ' ray-' + x.e : '') + '" data-boss="' + i + '" aria-pressed="' + (i === R.state.spot) + '" aria-label="' + esc(say) + '">'
      + '<span class="r-body" style="--w:' + wide + 'px;aspect-ratio:' + w + '/' + h + '"><img src="' + R.pic('boss', x.b) + '" width="' + w + '" height="' + h + '" alt="" decoding="async"></span>'
      + '<span class="r-plate">' + R.hexa(x.e) + '<span><b>' + esc(b.n) + '</b>' + (x.f ? '<small>Day ' + x.f + ' fever</small>' : '') + '</span></span>'
      + '<span class="r-team">' + team.map(s => G.face(s.h, 'best')).join('') + (n > 1 ? '<b>' + n + ' parties</b>' : '') + '</span></button>';
  }

  /* ---------- the parties against one boss ---------- */
  function teamsHtml(x) {
    const t = R.team(), some = R.used(t), act = (what, icon, word) => '<button type="button" class="btn" data-do="' + what + '">' + G.icon(G.ICON[icon], 18) + word + '</button>';
    return '<div class="r-teams"><div class="r-strip" role="group" aria-label="Parties against ' + esc(R.bossName(x)) + '">' + x.teams.map((y, i) => '<button type="button" class="party-tab" data-team="' + i + '" aria-pressed="' + (i === x.p) + '"><b>' + R.teamName(i) + '</b><span class="mini">'
      + y.slots.map(s => s ? G.face(s.h, 'best') : '<i></i>').join('') + '</span></button>').join('')
      + (x.teams.length < R.MOST ? '<button type="button" class="party-tab new" data-team="new">' + G.icon(G.ICON.plus, 18) + 'New party</button>' : '') + '</div>'
      + (some || x.teams.length > 1 ? '<div class="r-acts">' + (some && x.teams.length < R.MOST ? act('copy', 'copy', 'Duplicate') : '') + (some ? act('empty', 'wipe', 'Clear') : '') + (x.teams.length > 1 ? act('delete', 'bin', 'Delete') : '') + '</div>' : '') + '</div>';
  }

  // One thing a hero wears: a tile with its name under it, or an empty one to fill. wide: a row with the name beside it. told: says what it is as well.
  function item(o) {
    return '<button type="button" class="r-item' + (o.wide ? ' wide' : '') + (o.pic ? '' : ' todo') + '" data-do="' + o.kind + '" data-place="' + o.i + '"' + (o.menu ? ' aria-haspopup="menu"' : '') + ' aria-label="' + esc(o.word + ' of ' + o.who + ': ' + (o.pic ? o.name + (o.more || '') : 'none yet')) + '">'
      + (o.pic || '<span class="gear none">' + G.icon(G.ICON[o.icon], 22) + '</span>') + '<span' + (o.tone ? ' class="' + o.tone + '"' : '') + '>' + (o.pic && o.told ? '<small>' + o.word + ' </small>' : '') + esc(o.pic ? o.name : o.word) + '</span></button>';
  }
  const rated = (o, id) => o[id].q ? ', ' + R.RARITY[o[id].q] : '';

  // A raid is planned with the best there is, so heroes and weapons always stand here in their highest form: with six stars, if they have a myth form.
  function slotHtml(s, i) {
    if (!s) return '<li class="slot unit empty" data-place="' + i + '" style="--i:' + i + '"><button type="button" class="slot-add" data-do="hero" data-place="' + i + '"><span class="plus">' + G.icon(G.ICON.plus, 26) + '</span><b>' + (i ? 'Add hero ' + (i + 1) : 'Choose the leader') + '</b>' + (i ? '' : '<small>Their weapon skill starts the chain</small>') + '</button></li>';
    const h = G.heroes.get(s.h), name = G.nameOf(s.h), w = s.w, own = S.heroes.has(s.h), theirs = !!w && h.w.includes(w), lack = tracking() && w && G.owners[w] && !S.weapons.has(w);
    const move = (dir, word) => '<button type="button" class="icon-btn" data-do="move" data-dir="' + dir + '" data-place="' + i + '" aria-label="Move ' + esc(name) + ' ' + word + '" title="Move ' + word + '"' + (i + dir < 0 || i + dir >= G.PLACES ? ' disabled' : '') + '>' + G.icon(G.ICON[dir < 0 ? 'left' : 'right'], 18) + '</button>';
    const lock = '<span class="r-lock" title="Not owned">' + G.icon(G.ICON.lock, 13) + '</span>', type = w && G.types[G.typeOf(w)].toLowerCase();
    const gear = item({ kind: 'weapon', i: i, who: name, word: 'Weapon', icon: 'sword', name: w && G.weaponName(w), more: (lack ? ', not owned' : '') + (misfit(s) ? ", which they can't equip" : ''), pic: w && G.weaponPic(w, { myth: true }).replace(/<\/span>$/, (lack ? lock : '') + '</span>') })
      + item({ kind: 'accessory', i: i, who: name, word: 'Accessory', icon: 'ring', name: s.a && D.accessory[s.a].n, more: s.a && rated(D.accessory, s.a), pic: s.a && R.itemPic('accessory', s.a) })
      + item({ kind: 'card', i: i, who: name, word: 'Card stat', icon: 'card', menu: true, name: s.c && R.cardWords(s.c, s.h), pic: s.c && R.cardPic(s.c, h.e), tone: s.c && 'r-tone ' + (s.c === 'el' ? 'ray-' + h.e : 'stat-' + s.c) })
      + (!R.canShield(s.h) ? '' : R.shieldFits(s) ? item({ kind: 'shield', i: i, wide: true, who: name, word: 'Shield', icon: 'shield', name: s.d && D.shield[s.d].n, more: s.d && rated(D.shield, s.d), pic: s.d && R.itemPic('shield', s.d) })
        : '<p class="r-item wide off"><span class="gear none">' + G.icon(G.ICON.shield, 22) + '</span><span>No shield with a ' + type + '</span></p>')
      + item({ kind: 'opt', i: i, wide: true, told: true, who: name, word: 'Relic option', icon: 'gem', menu: true, name: s.o && R.OPTION[s.o], pic: s.o && R.optionPic(s.o), tone: s.o && 'r-tone stat-' + s.o });
    const notes = (misfit(s) ? '<span class="badge err">Can\'t equip this ' + type + '</span>' : '') + (w && G.owners[w] && !theirs ? '<small>Weapon made for ' + esc(G.owners[w].map(G.listName).join(' / ')) + '</small>' : '')
      + (h.w.length && !theirs ? '<button type="button" class="link" data-do="theirs" data-place="' + i + '" aria-label="Use the exclusive weapon of ' + esc(name) + '">Use exclusive weapon</button>' : '');
    return '<li class="slot unit tint-' + h.e + ' ray-' + h.e + (tracking() && !own ? ' missing' : '') + '" data-place="' + i + '" style="--i:' + i + '" draggable="true"><div class="slot-art"><button type="button" class="slot-hero" data-do="hero" data-place="' + i + '" aria-label="' + placeName(i) + ': ' + esc(G.fullName(s.h)) + '. Choose another hero">'
      + '<img src="' + G.pic('card', G.artOf(h, 'best')) + '" width="360" height="480" alt="" decoding="async" draggable="false">'
      + '<span class="signs">' + G.element(h) + G.role(h) + '</span><span class="cap"><b>' + esc(name) + '</b>' + (tracking() && !own ? '<small class="lack">Not owned</small>' : G.titleOf(s.h) ? '<small>' + esc(G.titleOf(s.h)) + '</small>' : '') + '</span></button>'
      + '<span class="place">' + (i ? '' : G.icon(G.ICON.crown, 14)) + placeName(i) + '</span>'
      + '<button type="button" class="icon-btn slot-x" data-do="clear" data-place="' + i + '" aria-label="Remove ' + esc(name) + '" title="Remove">' + G.icon(G.ICON.close, 16) + '</button>'
      + (G.pairs[s.h] ? '<button type="button" class="slot-swap" data-do="look" data-place="' + i + '" aria-label="Switch to ' + esc(G.ownName(other(s.h))) + '" title="Switch to ' + esc(G.ownName(other(s.h))) + '">' + G.icon(G.ICON.swap, 16) + esc(G.lookName(other(s.h))) + '</button>' : '') + '</div>'
      + '<div class="r-gear">' + gear + '</div>' + (notes ? '<div class="r-notes">' + notes + '</div>' : '')
      + '<div class="slot-tools">' + move(-1, 'left') + '<button type="button" class="btn small" data-do="details" data-place="' + i + '">Details</button>' + move(1, 'right') + '</div></li>';
  }

  // In the game every hero wears a relic and merch of their own, but always the same ones: so here it's one choice for the party. Only the basic option
  // of the relic differs from hero to hero.
  function sharedHtml(t) {
    const g = t.relic && D.relic[t.relic], on = R.hasBuff(t);
    const big = (kind, icon, word, pic, name, more, menu) => '<button type="button" class="r-big' + (pic ? '' : ' todo') + '" data-do="' + kind + '" data-place="0"' + (menu ? ' aria-haspopup="menu"' : '') + '>' + (pic || '<span class="gear none">' + G.icon(G.ICON[icon], 24) + '</span>')
      + '<span><small>' + word + ' </small><b>' + esc(name) + '</b>' + more + '</span></button>';
    return '<section class="r-shared" aria-labelledby="raidShared"><h3 id="raidShared">Whole party</h3><div>'
      + big('relic', 'cup', 'Relic', g && R.itemPic('relic', t.relic), g ? g.n : 'Choose a relic', g ? '<span class="r-buff' + (on ? ' on' : '') + '">' + (on ? G.icon(G.ICON.tick, 14) + 'Party buff: ' : 'With four heroes: ') + R.buffWords(t.relic) + '</span>' : '', true)
      + big('merch', 'bag', 'Merch', t.merch && R.itemPic('merch', t.merch), t.merch ? D.merch[t.merch].n : 'Choose merch', '') + '</div></section>';
  }

  let scene = '';                        // the one behind the bosses
  function draw() {
    const s = R.season(), x = R.spot(), t = R.team(), glow = x.e || 'B';
    put(select, R.state.seasons.map((y, i) => '<option value="' + i + '">Season ' + y.n + '</option>').join(''));
    select.value = R.state.open;
    board.className = 'raid ray-' + glow;
    if (scene !== s.bg) { scene = s.bg; $('raidScene').style.backgroundImage = 'url("' + R.pic('scene', scene) + '")'; }
    bosses.setAttribute('aria-label', 'Bosses of season ' + s.n);
    put(bosses, s.spots.map((y, i) => y.b ? bossHtml(y, i) : '').join(''));
    put(view, '<div class="r-head"><h2>' + R.hexa(x.e) + '<span><small>' + R.teamName(x.p) + ' against </small>' + esc(R.bossName(x)) + '</span></h2>' + (x.f ? '<span class="r-fever">Day ' + x.f + ' fever</span>' : '') + T.summary(t) + '</div>' + teamsHtml(x)
      + '<ol class="slots">' + t.slots.map(slotHtml).join('') + '</ol>' + sharedHtml(t) + '<div class="party-more">' + T.chainHtml(t, 'raid', true) + T.bonusHtml(t, 'raid', true) + '</div>');
  }
  function changed(text, before) {
    R.save();
    draw();
    if (text) G.toast(text, before && (() => { R.unpack(before); R.save(); draw(); })); else G.hideToast();
  }
  const find = (what, i) => view.querySelector('[data-do="' + what + '"][data-place="' + (i || 0) + '"]:not(:disabled)') || view.querySelector('[data-do="hero"][data-place="' + (i || 0) + '"]');
  const focus = (what, i) => { const b = find(what, i); if (b) b.focus({ preventScroll: true }); };
  // The heroes come in one after the other when another boss or party is shown.
  let coming = 0;
  function arrive() {
    view.classList.remove('in');
    void view.offsetWidth;
    view.classList.add('in');
    clearTimeout(coming);
    coming = setTimeout(() => view.classList.remove('in'), 700);
  }

  /* ---------- choosing ---------- */
  const host = { slots: () => R.team().slots, changed: () => changed(), closed: focus, make: R.blankSlot, best: true };
  function choose(kind, i) {
    const t = R.team(), s = t.slots[i], one = kind !== 'merch', to = one ? s : t, key = { accessory: 'a', shield: 'd', merch: 'merch' }[kind], words = { accessory: ['Accessory', 'No accessory'], shield: ['Shield', 'No shield'], merch: ['Merch', 'No merch'] }[kind];
    T.pick(kind, i, host, {
      title: words[0] + ' for ' + (one ? G.fullName(s.h) : 'the whole party'), none: words[1], now: to[key], take: id => { to[key] = id; },
      options: Object.entries(D[kind]).map(([id, o]) => [id, o.n, o.q || '?', R.RARITY[o.q] || '', R.itemPic(kind, id)])
    });
  }

  // Card stat, relic and its option have few choices: a small menu at the button they belong to.
  const OF = { card: 'c', opt: 'o' };    // where a hero's choice is kept
  let from = null;                       // { kind, i }: what the open menu is for
  function openPop(b) {
    const kind = b.dataset.do, i = +b.dataset.place, t = R.team(), s = t.slots[i], e = kind === 'card' && G.heroes.get(s.h).e, now = kind === 'relic' ? t.relic : s[OF[kind]];
    const choice = (v, inner) => '<button type="button" role="menuitemradio" aria-checked="' + (v === now) + '" data-take="' + v + '">' + inner + '</button>';
    from = { kind: kind, i: i, y: window.scrollY };
    pop.setAttribute('aria-label', { card: s && 'Card stat of ' + G.fullName(s.h), relic: 'Relic', opt: s && 'Relic option of ' + G.fullName(s.h) }[kind]);
    pop.innerHTML = (kind === 'relic' ? '<div class="rows">' + Object.entries(D.relic).map(([v, o]) => choice(v, R.itemPic('relic', v) + '<span><b>' + o.n + '</b> <small>Party buff: ' + R.buffWords(v) + '</small></span>')).join('')
      : '<div class="cards">' + Object.keys(kind === 'card' ? R.CARD : R.OPTION).map(v => choice(v, kind === 'card' ? R.cardPic(v, e) + '<span>' + R.cardWords(v, s.h) + '</span>' : R.optionPic(v) + '<span>' + R.OPTION[v] + '</span>')).join('')) + '</div>'
      + (now ? '<button type="button" role="menuitem" class="clear" data-take="">Clear this choice</button>' : '');
    pop.showPopover();
    const at = b.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight, W = document.documentElement.clientWidth, H = window.innerHeight, below = at.bottom + 8 + h <= H || at.top < h + 16;
    pop.style.left = Math.max(8, Math.min(W - w - 8, at.left + at.width / 2 - w / 2)) + 'px';
    pop.style.top = Math.max(8, Math.min(below ? at.bottom + 8 : at.top - h - 8, H - h - 8)) + 'px';
    (pop.querySelector('[aria-checked="true"]') || pop.querySelector('button')).focus({ preventScroll: true });
  }
  pop.addEventListener('click', e => {
    const b = e.target.closest('[data-take]');
    if (!b) return;
    const t = R.team(), v = b.dataset.take;
    if (from.kind === 'relic') t.relic = v; else t.slots[from.i][OF[from.kind]] = v;
    pop.hidePopover();
    changed();
    focus(from.kind, from.i);
  });
  pop.addEventListener('keydown', e => {
    if (e.key === 'Tab') { pop.hidePopover(); return focus(from.kind, from.i); }
    const all = Array.from(pop.querySelectorAll('button')), i = all.indexOf(document.activeElement), row = from.kind === 'relic' ? 1 : 3, last = all.length - 1;
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, ArrowDown: i + row, ArrowUp: i - row, Home: 0, End: last }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    all[Math.max(0, Math.min(last, to))].focus();
  });
  // The menu stands still while the page moves under it, so it closes.
  ['scroll', 'resize'].forEach(k => window.addEventListener(k, () => { if (pop.matches(':popover-open') && (k === 'resize' || Math.abs(window.scrollY - from.y) > 60)) pop.hidePopover(); }));

  /* ---------- changing the plan ---------- */
  select.addEventListener('change', () => { R.state.open = +select.value; R.state.spot = R.firstBoss(); changed(); arrive(); });
  bosses.addEventListener('click', e => {
    const b = e.target.closest('[data-boss]');
    if (!b) return;
    const i = +b.dataset.boss, same = i === R.state.spot;
    R.state.spot = i;
    changed();
    if (!same) arrive();
    bosses.querySelector('[data-boss="' + i + '"]').focus({ preventScroll: true });
    // On a low screen the party is still out of sight.
    if (view.getBoundingClientRect().top > window.innerHeight - 160) view.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  });
  view.addEventListener('click', e => {
    const x = R.spot(), tab = e.target.closest('[data-team]');
    if (tab) {
      const add = tab.dataset.team === 'new', i = add ? x.teams.push(R.blankTeam()) - 1 : +tab.dataset.team, same = i === x.p;
      x.p = i;
      changed();
      if (!same) arrive();
      return add ? focus('hero', 0) : view.querySelector('[data-team="' + i + '"]').focus({ preventScroll: true });
    }
    const b = e.target.closest('[data-do]');
    if (!b) return;
    const what = b.dataset.do, i = +b.dataset.place, t = R.team(), s = t.slots[i], before = R.pack();
    switch (what) {
      case 'hero': case 'weapon': return T.pick(what, i, host);
      case 'accessory': case 'shield': case 'merch': return choose(what, i);
      case 'card': case 'relic': case 'opt': return openPop(b);
      case 'details': return G.openHero(s.h, { weapon: '', steps: t.slots.filter(Boolean).map(y => y.h), from: b });
      case 'look': G.setLook(other(s.h)); G.hideToast(); G.changed('look'); return focus('look', i);
      case 'theirs': s.w = T.firstWeapon(s.h); changed(); return focus('weapon', i);
      case 'clear': t.slots[i] = null; changed(G.nameOf(s.h) + ' left the party.', before); return focus('hero', i);
      case 'move': { const d = +b.dataset.dir; T.swap(t.slots, i, i + d); changed(); return T.arrow(view, i + d, d).focus({ preventScroll: true }); }
      case 'copy': x.teams.splice(x.p + 1, 0, JSON.parse(JSON.stringify(t))); x.p++; changed(R.teamName(x.p - 1) + ' copied to ' + R.teamName(x.p) + '.', before); break;
      case 'empty': x.teams[x.p] = R.blankTeam(); changed(R.teamName(x.p) + ' cleared.', before); return focus('hero', 0);
      case 'delete': { const name = R.teamName(x.p); x.teams.splice(x.p, 1); x.p = Math.min(x.p, x.teams.length - 1); changed(name + ' deleted.', before); }
    }
    const now = view.querySelector('[data-team="' + x.p + '"]');
    if (now) now.focus({ preventScroll: true });
  });
  T.dragging(view, host.slots, host.changed);

  /* ---------- the raid file ---------- */
  function saveFile() {
    const o = R.toFile(), d = new Date(), two = n => String(n).padStart(2, '0');
    if (!o.raids.length) return G.toast('Nothing is planned yet. Add a hero to a raid party first.');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(o, null, 1)], { type: 'application/json' }));
    a.download = 'guardian-tales-raid-' + d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()) + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  $('raidFile').addEventListener('change', async e => {
    const file = e.target.files[0];
    let o = null;
    try { o = JSON.parse(await file.text()); } catch (err) { /* not a raid file: said below */ }
    e.target.value = '';
    if (!file) return;
    const before = R.pack(), got = R.loadFile(o);
    if (!got) return G.toast("That isn't a raid file from this page. Nothing was changed.");
    if (!got.length) return G.toast(o.app === R.FILE ? 'No raid party is in that file. Nothing was changed.' : 'That is a collection file, and it has no raid parties. Load it on the Heroes tab instead. Nothing was changed.');
    G.changed();                         // a hero in a raid party isn't covered as a spoiler, also in the lists
    draw();
    const n = got.reduce((a, s) => a + s.spots.reduce((b, x) => b + x.teams.filter(R.used).length, 0), 0);
    G.toast('Season ' + T.and(got.map(s => s.n), 'and') + ' loaded with ' + G.plural(n, 'party', 'parties') + '. Your collection stayed as it was.', () => { R.unpack(before); R.save(); G.changed(); draw(); });
  });
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-raid]');
    if (!b) return;
    G.closeMenus();
    if (b.dataset.raid === 'save') saveFile(); else $('raidFile').click();
  });

  const visible = () => document.body.dataset.tool === 'raid';
  window.addEventListener('toolchange', () => { if (visible()) draw(); });
  window.addEventListener('gtchange', e => { if (visible() && e.detail !== 'spoiler') draw(); });
  if (visible()) draw();
})();
