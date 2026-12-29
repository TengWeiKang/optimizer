'use strict';

/* =====================================================================
   One hero: portrait, skills and exclusive weapon

   The address names the open hero (?hero=...), so it can be bookmarked and the Back button closes it.
   ===================================================================== */
(function () {
  const G = window.GT, $ = G.$, S = G.S, esc = G.esc, box = $('detail');
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  let now = null;                        // the open hero. For a pair the first one's id; G.as says which of the two is shown
  let kit = 0;                           // which exclusive weapon, for heroes with two
  let form = '';                         // "" standard, "a" ascent, "m" myth
  let look = '';                         // the chosen costume's picture
  let steps = [], opener = null;

  /* ---------- text ---------- */
  const T = G.texts;
  const show = v => String(v).split('-').map(x => parseFloat(x.replace(/,/g, '')).toLocaleString('en-US')).join('–');
  const note = t => '<p class="small-note">' + esc(t) + '</p>';
  const text = t => t ? T.html(t) : '';
  // from: the form this skill changed or came with, "a" or "m".
  const skill = (what, name, body, from, fresh) => '<li' + (from ? ' class="up-' + from + '"' : '') + '><p class="kind">' + what + (from ? T.via(from, fresh ? 'New' : from === form ? 'Changed' : 'Changed by ascent') : '') + '</p>' + (name ? '<h4>' + name + '</h4>' : '') + body + '</li>';
  // One skill in the chosen form, with every change marked in its text. key: what it's called in data.js. head: what stands above the text.
  // A form can also put the same thing in other words. Its own text is shown then, but nothing is marked.
  function skillIn(k, my, key, what, name, base, head) {
    const to = my[key], called = Array.isArray(to) ? to[0] : '', words = (called ? to[1] : to) || base;
    const changed = called || to && T.marked(words), late = form === 'm' && k.my && k.my[key];
    return skill(what, called ? T.mark(name, called) : esc(name), (head || '') + text(words), changed ? late ? 'm' : 'a' : '');
  }
  // "Skill Damage +15%" and "+5% shield on battle start" both become a name and a number, shown as a number with its name under it.
  function nameAndNumber(x) {
    const s = String(x).replace(/ seconds$/, ' s'), after = s.match(/^(.*?)\s+([+-]?\d[\d.,]*%?)$/), before = s.match(/^([+-]\d[\d.,]*%?)\s+(seconds of )?(.+)$/);
    return after ? [after[1], /^\d+$/.test(after[2]) ? show(after[2]) : after[2]] : before ? [before[3][0].toUpperCase() + before[3].slice(1), before[1] + (before[2] ? ' s' : '')] : [s, ''];
  }
  // old: the same numbers in the standard form. Those that differ are shown next to the new ones.
  function cells(items, old) {
    const was = new Map((old || []).map(nameAndNumber));
    return '<dl class="cells">' + items.map(nameAndNumber).map(([name, value]) => '<div><dt>' + esc(name) + '</dt>'
      + (value ? '<dd>' + (was.get(name) && was.get(name) !== value ? T.mark(was.get(name), value) : esc(value)) + '</dd>' : '') + '</div>').join('') + '</dl>';
  }
  const group = (cls, title, items, old) => items.length ? '<div class="' + cls + '"><h4>' + title + '</h4>' + cells(items, old) + '</div>' : '';

  // The numbers on the hero's own page in the game, in two columns.
  function statsHtml(h) {
    const now = h.st[form || 's'], was = form ? h.st.s : now, minus = v => String(v).replace('-', '−');
    const row = name => '<div><dt>' + esc(name) + '</dt><dd>' + (was[name] && was[name] !== now[name] ? T.mark(minus(was[name]), minus(now[name])) : esc(minus(now[name]))) + '</dd></div>';
    const names = Object.keys(now).filter(n => n !== 'lv'), half = Math.ceil(names.length / 2);
    return '<section class="' + (form ? 'up-' + form : '') + '" aria-labelledby="dStats"><h3 id="dStats">Stats <small>at level ' + (was.lv !== now.lv ? T.mark(String(was.lv), String(now.lv)) : now.lv) + ', awakening included</small></h3>'
      + '<div class="stats"><dl>' + names.slice(0, half).map(row).join('') + '</dl><dl>' + names.slice(half).map(row).join('') + '</dl></div></section>';
  }

  function leaderHtml([name, words]) {
    const body = typeof words === 'string' ? text(words) + note('The bonus lasts 7 s in PvP, 15 s in raids and 240 s elsewhere.')
      : '<dl class="modes">' + words.map(([modes, t]) => '<div><dt>' + esc(modes) + '</dt><dd>' + text(t) + '</dd></div>').join('') + '</dl>';
    return skill('Leader skill', esc(name), body, form, true);
  }

  function skillsHtml(h, k, my) {
    const asc = form === 'a';
    const chain = h.c.filter(c => (c[3] < 0 || c[3] === kit) && c[4] !== (asc ? 'before ascent' : 'after ascent'));
    let out = '';
    if (k.N) out += skillIn(k, my, 'N', 'Normal attack', k.N[0], k.N[1]);
    if (k.P) out += skillIn(k, my, 'P', 'Special ability', k.P[0], k.P[1]);
    chain.forEach((c, i) => {
      const was = asc && c[4] && h.c.find(o => o[4] === 'before ascent' && o[2] === c[2]);   // the states it started from and led to before ascent
      const state = n => was && was[n] !== c[n] ? T.states(G.state(was[n]), G.state(c[n])) : G.state(c[n]);
      out += skillIn(k, my, 'C', 'Chain skill', c[2] || (i ? '' : 'Name not found'), k.C, '<p class="flow">' + state(0) + G.icon('M4 10h12M11.5 5.5 16 10l-4.5 4.5', 16) + '<span class="sr-only">then</span>' + state(1) + (c[4] && !was ? ' <small>' + esc(c[4]) + '</small>' : '') + '</p>');
    });
    if (my.L) out += leaderHtml(my.L);
    if (k.B) out += skillIn(k, my, 'B', 'Party buff', '', k.B);
    if (k.o || my.o) {
      const added = my.o || [];
      out += skill("Hero's own bonuses", '', '<ul class="own-bonus">' + (k.o || []).map(t => '<li>' + esc(t) + '</li>').join('') + added.map(t => '<li>' + T.mark('', t) + '</li>').join('') + '</ul>', added.length ? form : '');
    }
    const legend = Object.keys(my).length ? '<p class="legend up-' + form + '">What changes: ' + T.mark('Standard', asc ? 'Ascent' : 'Myth') + ' ' + T.mark('', 'added') + '</p>' : '';
    return out ? legend + '<ul class="skills">' + out + '</ul>' : note("This hero's skills aren't known yet.");
  }

  function weaponHtml(h, k, my) {
    const id = h.w[kit];
    if (!id) return note(h.s === 'N' ? 'One-star heroes have no exclusive weapon.' : 'This hero has no exclusive weapon in the game yet.');
    const w = G.weapons[id], g = k.W || {}, m = my.W, myth = form === 'm', s = w.s || [], x = k.K || {};
    const dps = m ? m.dps : g.dps, atk = m ? m.atk : g.atk, lv = m ? m.lv : g.lv;
    const level = m && g.lv && g.lv !== m.lv ? T.mark(String(g.lv), String(m.lv)) : lv;
    let out = '<div class="weapon-top">' + G.weaponPic(id, { myth: myth, level: true }) + '<div><h4>' + esc(G.weaponName(id)) + '</h4><p>' + [g.ra ? esc(g.ra + ' ' + g.ty.toLowerCase().replace('-', '\u2011')) : 'Exclusive weapon', myth && w.m ? 'myth form' : '', lv && (dps || atk) ? 'level\u00a0' + level : '', h.w.length > 1 ? (kit ? 'second' : 'first') + ' exclusive weapon' : ''].filter(Boolean).join(', ') + '</p></div></div>';
    // What the weapon has at that level, in one band. The numbers it gains on top of that are in the sheet at the end.
    const numbers = (dps, atk, more) => (dps ? ['DPS ' + show(dps)] : []).concat(atk ? [G.ELEMENT[h.e] + ' attack ' + show(atk)] : [], more || []);
    const base = numbers(dps, atk, (m && m.S) || g.S);
    if (base.length) out += '<div class="band">' + cells(base, m && numbers(g.dps, g.atk, g.S)) + '</div>';
    if (myth && !m && dps) out += note("The myth-level values for this weapon aren't known yet.");
    const list = [];
    if (s[0] || s[1] || x.x) {
      const harm = my.K ? T.mark(x.d + '%', my.K.d + '%') : x.d + '%';
      const facts = [x.d ? harm + ' DPS damage' : '', x.cd ? x.cd + ' s cooldown' : '', x.d && x.lv ? 'at skill level ' + x.lv : ''].filter(Boolean);
      list.push(skill('Weapon skill', esc(s[1] || 'Name not found'), (s[0] ? '<p class="flow">Causes ' + G.state(s[0]) + '</p>' : note('Not known which state it causes.')) + text(x.x) + (facts.length ? '<p class="facts">' + facts.map(f => '<span>' + f + '</span>').join('') + '</p>' : ''), my.K ? form : ''));
    }
    if (k.X) list.push(skillIn(k, my, 'X', 'Exclusive effect', '', k.X));
    if (list.length) out += '<ul class="skills">' + list.join('') + '</ul>';
    // Always three main options with one sub-option, and three engravings with one limit break, so the sheet has no holes.
    const limit = (m && m.M) || g.M, options = g.O || [];
    const sheet = group('wide', 'Main options', options.slice(0, 3)) + group('', 'Sub-option', options.slice(3))
      + group('limit', 'Max limit break' + (myth && !(m && m.M) ? ' (standard)' : ''), limit ? [limit] : [], m && m.M && g.M ? [g.M] : []) + group('wide engraving', 'Engraving', g.E || []);
    return '<div class="weapon' + (m ? ' up-m' : '') + '">' + out + (sheet ? '<div class="sheet">' + sheet + '</div>' : '') + '</div>';
  }

  /* ---------- the view ---------- */
  const FORM = { '': '', a: '_ascent', m: '_myth' };   // the character's picture of each form. A costume's picture has the costume's name
  const seg = (label, key, items, cur) => '<div class="field"><span aria-hidden="true">' + label + '</span><div class="seg" role="group" aria-label="' + label + '">'
    + items.map(([v, n]) => '<button type="button" data-set="' + key + '" data-v="' + v + '" class="' + (String(v) === String(cur) ? 'on' : '') + '" aria-pressed="' + (String(v) === String(cur)) + '">' + esc(n) + '</button>').join('') + '</div></div>';
  const ownButton = (kind, id, what, who) => '<button type="button" class="btn own" data-own="' + kind + '" data-id="' + id + '" aria-pressed="' + (kind === 'hero' ? S.heroes : S.weapons).has(id) + '" aria-label="' + esc(who) + ': owned"><span class="tickbox">' + G.icon(G.ICON.tick, 14) + '</span>' + what + '</button>';

  function draw() {
    const h = G.heroes.get(G.as(now)), k = h.k[kit] || h.k[0] || {}, pair = G.pairs[now];
    const my = form === 'm' ? { ...k.as, ...k.my } : form === 'a' && k.as ? k.as : {};
    const at = steps.indexOf(now), prev = steps[at - 1], next = at >= 0 ? steps[at + 1] : undefined;
    const forms = [['', 'Standard']].concat(h.a ? [['a', 'Ascent']] : [], h.m ? [['m', 'Myth']] : []);
    const wid = h.w[kit], name = G.nameOf(now), title = G.titleOf(now), scroll = box.querySelector('.d-body') ? box.querySelector('.d-body').scrollTop : 0;
    const step = (id, dir, word) => '<button class="icon-btn" type="button" data-step="' + dir + '"' + (id ? ' aria-label="' + word + ': ' + esc(G.fullName(id)) + '" title="' + esc(G.nameOf(id)) + '"' : ' aria-label="' + word + '" disabled') + '>' + G.icon(G.ICON[dir < 0 ? 'left' : 'right'], 20) + '</button>';

    const toast = $('toast'), inside = box.contains(toast);
    if (inside) document.body.append(toast);   // it lives in the open dialog, which is about to be filled again
    box.className = 'detail tint-' + h.e + (box.classList.contains('zoom') ? ' zoom' : '');
    box.innerHTML = '<div class="d-bar">' + (steps.length > 1 ? step(prev, -1, 'Previous hero') + step(next, 1, 'Next hero') : '') + '<button class="icon-btn" type="button" data-close aria-label="Close">' + G.icon(G.ICON.close, 20) + '</button></div>'
      + '<div class="d-art" id="dArt"><img id="dStill" alt="' + esc(G.fullName(now)) + '" width="720" height="1113">'
      + '<div class="d-tools"><button class="icon-btn" type="button" data-play hidden></button><button class="icon-btn" type="button" data-zoom></button></div>'
      + (h.l ? '<div class="looks" role="group" aria-label="Costume">' + [['', 'Default', '']].concat(h.l).map(l => '<button type="button" class="look ' + l[2] + '" data-set="look" data-v="' + l[0] + '" aria-pressed="' + (l[0] === look) + '">' + esc(l[1]) + '</button>').join('') + '</div>' : '') + '</div>'
      + '<div class="d-body" tabindex="-1">'
      + '<div class="d-head"><img class="d-icon" src="' + G.pic('face', look || G.artOf(h, form)) + '" width="100" height="100" alt="" decoding="sync">'
      + '<div class="d-name">' + (title ? '<p class="title">' + esc(title) + '</p>' : '') + '<h2 id="dName">' + esc(name) + '</h2></div>'
      + '<div class="d-facts"><p class="tags">' + G.stars(h) + G.mark(h) + '<span class="tag">' + G.element(h) + '<span aria-hidden="true">' + G.ELEMENT[h.e] + '</span></span><span class="tag">' + G.role(h) + '<span aria-hidden="true">' + G.ROLE[h.r] + '</span></span><span class="tag plain">' + G.CLASS[h.s][0] + '</span></p>'
      + '<p class="fit"><span>Compatible equipment:</span> ' + G.gearWords(h.u) + '</p></div>'
      + '<div class="d-char"><img src="' + G.pic('char', look || h.id + FORM[form]) + '" width="64" height="64" alt="' + esc(name) + ' in the game" decoding="sync"></div></div>'
      + G.spoiler.note(now)
      + '<div class="d-acts">' + ownButton('hero', now, 'Hero owned', G.fullName(now)) + (wid ? ownButton('weapon', wid, 'Weapon owned', G.weaponName(wid)) : '')
      + '<div class="menu-wrap"><button class="btn primary" type="button" data-menu="dParties" aria-expanded="false" aria-controls="dParties">' + G.icon(G.ICON.plus, 16) + 'Add to party</button><div class="menu" id="dParties" hidden>' + partyMenu() + '</div></div></div>'
      + (forms.length > 1 || wid || pair ? '<div class="d-forms">' + (pair ? seg('Hero', 'hero', pair.map(id => [id, G.lookName(id)]), h.id) : '') + (forms.length > 1 ? seg('Form', 'form', forms, form) : '') + (h.w.length > 1 ? seg('Exclusive weapon', 'kit', h.w.map((w, i) => [i, G.weaponName(w)]), kit) : '')
        + (wid ? '<button type="button" class="d-jump" data-jump>' + G.weaponPic(wid, { myth: form === 'm' }) + '<span><small>Exclusive weapon</small><b>' + esc(G.weaponName(wid)) + '</b></span>' + G.icon('M10 4.5v11M5.5 11 10 15.5l4.5-4.5', 16) + '</button>' : '') + '</div>' : '')
      + (form === 'a' && !k.as ? note("Shows the ascent portrait. The skills are the same as in Standard, because it isn't known what ascent changes.") : '')
      + (h.st ? statsHtml(h) : '')
      + '<section aria-labelledby="dSkills"><h3 id="dSkills">Skills</h3>' + skillsHtml(h, k, my) + '</section>'
      + '<section aria-labelledby="dWeapon"><h3 id="dWeapon">Exclusive weapon</h3>' + weaponHtml(h, k, my) + '</section>'
      + (h.note ? '<ul class="d-notes">' + h.note.map(n => '<li>' + esc(n) + '</li>').join('') + '</ul>' : '') + '</div>';
    if (inside) box.append(toast);
    box.querySelector('.d-body').scrollTop = scroll;
    art(look || G.artOf(h, form));
    document.title = name + ' · Guardian Tales';
  }

  function partyMenu() {
    return S.parties.map((p, i) => {
      const n = p.slots.filter(Boolean).length, inside = p.slots.some(s => s && s.h === now);
      return '<button type="button" data-join="' + i + '"' + (inside || n === G.PLACES ? ' disabled' : '') + '>' + esc(G.partyName(i)) + '<small>' + (inside ? 'Already in it' : n === G.PLACES ? 'Full' : n + ' of ' + G.PLACES + ' chosen') + '</small></button>';
    }).join('') + '<hr><button type="button" data-join="new">New party</button>';
  }
  function join(v) {
    const before = G.pack();
    let i = v === 'new' ? S.parties.push(G.blankParty()) - 1 : +v;
    const h = G.heroes.get(now);
    S.parties[i].slots[S.parties[i].slots.findIndex(s => !s)] = { h: now, w: h.w[kit] || null };
    G.changed('party');
    $('dParties').innerHTML = partyMenu();
    G.closeMenus();
    box.querySelector('[data-menu]').focus();
    G.toast(G.nameOf(now) + ' joined ' + G.partyName(i) + '.', before);
  }

  /* ---------- portrait ---------- */
  // The still picture shows at once. The moving one, in the portraits folder, takes its place when it has loaded.
  const canvas = document.createElement('canvas');
  let player = null, want = '', ready = '', failed = new Set(), broken = false;
  let playing = !calm.matches && !(navigator.connection && navigator.connection.saveData), clock = 0, last = 0, frame = 0;

  function art(name) {
    const still = $('dStill');
    still.src = G.pic('art', name);
    want = name;
    canvas.classList.remove('live');
    $('dArt').insertBefore(canvas, still.nextSibling);
    canvas.setAttribute('aria-hidden', 'true');
    label();
    if (ready === name) { canvas.classList.add('live'); wake(); } else if (playing) load(name);
  }
  function label() {
    const p = box.querySelector('[data-play]'), z = box.querySelector('[data-zoom]'), big = box.classList.contains('zoom');
    if (!p) return;
    p.hidden = broken || failed.has(want);
    p.innerHTML = G.icon(G.ICON[playing ? 'pause' : 'play'], 18);
    p.setAttribute('aria-label', playing ? 'Pause the portrait' : 'Play the portrait');
    p.title = playing ? 'Pause' : 'Play';
    z.innerHTML = G.icon(G.ICON[big ? 'shrink' : 'grow'], 18);
    z.setAttribute('aria-label', big ? 'Show the details again' : 'Show only the picture');
    z.title = big ? 'Show details' : 'Picture only';
  }
  // Ad blockers block every address that ends in /admiral.js, so Marina's file has another name. The name inside it is the usual one.
  const FILE = { admiral: 'admiral_default' };
  // Each file calls portrait(name, data). A script also loads when the page is opened from a folder; fetch would not.
  function load(name) {
    if (broken || failed.has(name)) return;
    const s = document.createElement('script');
    s.src = 'portraits/' + (FILE[name] || name) + '.js';
    s.onload = () => s.remove();
    s.onerror = () => { s.remove(); fail(name); };
    document.head.append(s);
  }
  function fail(name) { failed.add(name); if (want === name) label(); }

  const bytes = b => Uint8Array.from(atob(b), c => c.charCodeAt(0));
  const picture = b => createImageBitmap(new Blob([bytes(b)], { type: 'image/webp' }), { premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none' });
  window.portrait = async function (name, d) {
    if (want !== name || ready === name) return;
    try {
      const P = window.GTPortrait;
      const raw = new Uint8Array(await new Response(new Blob([bytes(d.z)]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
      const n = new DataView(raw.buffer).getUint32(0), pics = await Promise.all([picture(d.i), picture(d.b)]);
      if (want === name && ready !== name) {
        if (!player) {
          try { player = new P.Portrait(canvas); } catch (e) { broken = true; label(); return; }   // no WebGL: the still picture stays
        }
        player.load(P.readSkeleton(raw.subarray(4, 4 + n)), P.readAtlas(new TextDecoder().decode(raw.subarray(4 + n))), d.s, pics[0], pics[1]);
        ready = name; clock = 0;
        size(); player.draw(0);
        canvas.classList.add('live');
        wake();
      }
      pics.forEach(p => p.close());
    } catch (e) { console.error(e); ready = ''; fail(name); }
  };
  // As many pixels as the screen shows, at the portrait's own shape.
  function size() {
    const wide = Math.max(canvas.clientWidth, canvas.clientHeight * 733 / 1133) * Math.min(2, window.devicePixelRatio || 1);
    const w = Math.min(1440, Math.round(wide)) || 480, h = Math.round(w * 1133 / 733);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  }
  function wake() { if (!frame && ready && ready === want && box.open) { last = 0; frame = requestAnimationFrame(tick); } }
  function tick(t) {
    frame = 0;
    if (!ready || ready !== want || !box.open) return;
    if (playing && last) clock += Math.min(.1, (t - last) / 1000);
    last = t;
    size(); player.draw(clock);
    if (playing) frame = requestAnimationFrame(tick);
  }
  window.addEventListener('resize', wake);
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); player = null; ready = ''; canvas.classList.remove('live'); });
  canvas.addEventListener('webglcontextrestored', () => { if (want && playing) load(want); });

  /* ---------- opening, stepping and closing ---------- */
  const url = id => location.pathname + (id ? '?hero=' + G.as(id) : '') + location.hash;
  function put(how, id) { try { history[how + 'State'](id ? { hero: id } : null, '', url(id)); } catch (e) { /* some browsers refuse this for a page opened from a folder */ } }

  function open(id, weapon, myth) {
    const h = G.heroes.get(id);
    now = id; form = myth && h.m ? 'm' : ''; look = '';
    kit = Math.max(0, h.w.indexOf(weapon));
    if (!steps.includes(id)) steps = [];
    const old = box.querySelector('.d-body');
    if (old) old.scrollTop = 0;
    draw();
    if (!box.open) { box.classList.remove('zoom'); label(); box.showModal(); }
    box.scrollTop = 0;
    const body = box.querySelector('.d-body');
    body.focus({ preventScroll: true });
    if (weapon) $('dWeapon').scrollIntoView({ block: 'start' });
    wake();
  }
  G.closeHero = id => { if (box.open && now === id) close(); };
  // o.weapon: scroll to this weapon. o.myth: in myth form. o.steps: the list to step through. o.from: gets the focus back.
  G.openHero = function (id, o) {
    o = o || {};
    steps = o.steps || []; opener = o.from || null;
    if (!box.open) put('push', id); else put('replace', id);
    open(id, o.weapon, o.myth);
  };
  function shut() {
    if (box.open) box.close();
    want = '';
    document.title = 'Guardian Tales';
    G.hideToast();
    if (opener && opener.isConnected) opener.focus({ preventScroll: true });
    opener = null;
  }
  // Opened from a list: go back over the entry that opening it added. Opened from a link: there is none.
  function close() {
    if (history.state && history.state.hero) { history.back(); shut(); } else { put('replace', ''); shut(); }
  }
  function step(dir) {
    const id = steps[steps.indexOf(now) + dir];
    if (!id || !steps.includes(now)) return;
    try { history.replaceState(history.state, '', url(id)); } catch (e) { /* as above */ }
    open(id);
    const b = box.querySelector('[data-step="' + dir + '"]');
    (b.disabled ? box.querySelector('[data-step="' + -dir + '"]') : b).focus();
  }
  function fromAddress() {
    const asked = new URLSearchParams(location.search).get('hero'), id = G.heroes.has(asked) ? G.home(asked) : '';
    const go = () => open(id, location.hash === '#weapons' ? G.heroes.get(id).w[0] : '');
    if (id && G.pairs[id] && G.as(id) !== asked) { G.setLook(asked); G.changed(); }   // the address names one of the two
    if (id && G.spoiler.covered(id)) {
      if (box.open) shut();
      G.spoiler.ask(id, { yes: go, no: () => put('replace', '') });
    } else if (id) { if (id !== now || !box.open) go(); } else if (box.open) shut();
  }

  box.addEventListener('cancel', e => {
    e.preventDefault();
    if (box.classList.contains('zoom')) { box.classList.remove('zoom'); label(); wake(); } else close();
  });
  // Closed by the browser itself, such as the Back gesture on a phone. This event can come so late that the next hero is already open.
  box.addEventListener('close', () => { if (want && !box.open) close(); });
  box.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'ArrowLeft') step(-1); else if (e.key === 'ArrowRight') step(1);
  });
  box.addEventListener('click', e => {
    if (e.target === box) return close();   // the area around the dialog
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if ('close' in d) close();
    else if ('step' in d) step(+d.step);
    else if ('join' in d) join(d.join);
    else if ('play' in d) { playing = !playing; label(); if (playing && ready !== want) load(want); wake(); }
    else if ('zoom' in d) { box.classList.toggle('zoom'); label(); wake(); }
    else if ('jump' in d) $('dWeapon').scrollIntoView({ block: 'start', behavior: calm.matches ? 'auto' : 'smooth' });
    else if ('set' in d) {
      if (d.set === 'hero') {
        look = '';                       // the two Knights share their costumes, so one would hide the change
        G.setLook(d.v);
        try { history.replaceState(history.state, '', url(now)); } catch (err) { /* as above */ }
        G.changed('look');
      } else {
        if (d.set === 'form') { form = d.v; look = ''; } else if (d.set === 'look') look = d.v; else kit = +d.v;
        draw();
      }
      box.querySelector('[data-set="' + d.set + '"][data-v="' + d.v + '"]').focus({ preventScroll: true });
    }
  });
  window.addEventListener('gtchange', e => { if (box.open && now && (!e.detail || e.detail === 'look')) draw(); });
  window.addEventListener('popstate', fromAddress);
  fromAddress();
})();
