'use strict';

/* =====================================================================
   Shared by the tools of this category: the saved collection, and the small pieces every list is built from.

   What is saved (localStorage "gt-party-builder") has the same form as in the old party builder page, so a backup
   file from either one opens in the other. The raid parties are saved in the same place, but they have a file of their own: raid-store.js.
   ===================================================================== */
window.GT = (function () {
  const DATA = window.GT_DATA, KEY = 'gt-party-builder', PLACES = 4, MAX_NAME = 60;
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');

  const ELEMENT = { B: 'Basic', F: 'Fire', A: 'Water', E: 'Earth', L: 'Light', D: 'Dark' };
  const ROLE = { W: 'Warrior', T: 'Tanker', R: 'Ranged', S: 'Support' };
  const STATE = { A: 'Airborne', D: 'Downed', I: 'Injured', X: 'All' };
  const CLASS = { U: ['Unique', 'yellow'], C: ['Collaboration', 'pink'], A: ['Rare', 'green'], R: ['Rare', 'blue'], N: ['Normal', 'brown'] };

  // Fei and Mei are one hero with two looks, and so are the two Knights. data.js lists the second look with "of" the first and only what
  // differs. Lists, parties and the saved collection know the pair by the first one's id; S.look says which of the two is shown.
  const heroes = new Map(DATA.heroes.map(h => [h.id, h]));
  const pairs = {};                      // the first one's id -> both ids
  DATA.heroes.filter(h => h.of).forEach(h => { heroes.set(h.id, { ...heroes.get(h.of), ...h }); pairs[h.of] = [h.of, h.id]; });
  const roster = DATA.heroes.filter(h => !h.of);
  const home = id => heroes.get(id).of || id;
  const weapons = DATA.weapons;
  const owners = {};                     // exclusive weapon -> the heroes it is made for
  const kits = {};                       // exclusive weapon -> its numbers, from the hero's entry for it
  roster.forEach(h => h.w.forEach((w, i) => { (owners[w] = owners[w] || []).push(h.id); kits[w] = kits[w] || h.k[i] || h.k[0] || {}; }));

  /* ---------- what a hero can equip ---------- */
  // A party holds weapons only. Shields and accessories are just named with the hero.
  const typeOf = w => weapons[w].k || weapons[w].t;
  const canEquip = (id, w) => heroes.get(id).u.includes(typeOf(w));
  const typesOf = id => heroes.get(id).u.filter(t => DATA.types[t]);
  // "One-handed sword, shield, accessory"
  const gearWords = types => types.map((t, i) => { const n = DATA.types[t] || DATA.gear[t]; return i ? n.toLowerCase() : n; }).join(', ');

  /* ---------- saved data ---------- */
  const S = { heroes: new Set(), weapons: new Set(), look: {}, parties: [], myth: false, extra: {} };
  let merged = [];                       // from an older save: [hero, party] where both looks of one hero were in the same party
  const blankParty = () => ({ name: '', slots: Array(PLACES).fill(null) });
  const list = x => Array.isArray(x) ? x : [];
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

  // A copy, so that Undo is not changed by later edits.
  const pack = () => JSON.parse(JSON.stringify({
    names: {}, ...S.extra, app: KEY, v: 1, heroes: [...S.heroes], weapons: [...S.weapons], parties: S.parties, my: S.myth, look: S.look
  }));

  // Takes only what this page knows, so an old or edited file can't break it.
  function unpack(o) {
    o = o && typeof o === 'object' ? o : {};
    const marked = list(o.heroes).filter(id => heroes.has(id)), used = list(o.parties).flatMap(p => list(p && p.slots)).map(x => x && x.h);
    S.heroes = new Set(marked.map(home));
    S.weapons = new Set(list(o.weapons).filter(w => has(owners, w)));
    // An older save has no choice between the looks yet: then it's the one marked as owned, or else the one in a party.
    S.look = {};
    Object.entries(pairs).forEach(([id, both]) => {
      const own = both.filter(x => marked.includes(x)), pick = both.find(x => o.look && o.look[id] === x) || (own.length === 1 ? own[0] : used.find(x => both.includes(x)));
      if (pick) S.look[id] = pick;
    });
    merged = [];
    S.parties = list(o.parties).map((p, n) => {
      const seen = new Map();
      return {
        name: p && typeof p.name === 'string' ? p.name.slice(0, MAX_NAME) : '',
        slots: Array.from({ length: PLACES }, (_, i) => {
          const x = list(p && p.slots)[i];
          if (!x || !heroes.has(x.h)) return null;
          const h = home(x.h);
          if (seen.has(h)) { if (seen.get(h) !== x.h) merged.push([x.h, n]); return null; }
          seen.set(h, x.h);
          return { h: h, w: has(weapons, x.w) ? x.w : null };
        })
      };
    });
    if (!S.parties.length) S.parties.push(blankParty());
    S.myth = o.my === true;
    S.extra = {};                        // what only the old page uses, such as names given to heroes: kept as it is, for a backup that goes back there
    if (typeof o.tab === 'string') S.extra.tab = o.tab;
    if (typeof o.listed === 'string') S.extra.listed = o.listed;
    if (o.names && typeof o.names === 'object') S.extra.names = o.names;
  }

  // The raid part of what is saved, just as it is. pack() and unpack() leave it out, so a backup file of the collection never has it or changes it.
  let raid = {};
  const raidSaved = () => raid;
  const saveRaid = o => { raid = o; save(); };

  function save() {
    let ok = true;
    try { localStorage.setItem(KEY, JSON.stringify({ ...pack(), ...raid })); } catch (e) { ok = false; }
    $('noSave').hidden = ok;
  }
  function restore() {
    let o = null;
    try { o = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* start empty */ }
    unpack(o);
    raid = {};
    ['raids', 'raid', 'spot', 'season'].forEach(k => { if (o && has(o, k)) raid[k] = o[k]; });
  }

  // The tools draw themselves again on "gtchange". from: the tool that made the change, if it already drew it, or what changed.
  const changed = from => { save(); window.dispatchEvent(new CustomEvent('gtchange', { detail: from || '' })); };

  /* ---------- names ---------- */
  const as = id => S.look[id] || id;     // the look that is shown
  const setLook = id => { S.look[home(id)] = id; };
  const ownName = id => heroes.get(id).n;
  const nameOf = id => ownName(as(id));
  const titleOf = id => heroes.get(as(id)).t;
  const fullName = id => (titleOf(id) + ' ' + nameOf(id)).trim();
  // In the lists a pair stands under one name: "Knight", or "Fei and Mei".
  const both = id => heroes.get(id).both || [pairs[id].map(ownName).join(' and '), heroes.get(id).t];
  const listName = id => pairs[id] ? both(id)[0] : nameOf(id);
  const listTitle = id => pairs[id] ? both(id)[1] : titleOf(id);
  const listFull = id => (listTitle(id) + ' ' + listName(id)).trim();
  // What the button for one look says: "Mei", or "Male".
  const lookName = id => heroes.get(id).word || heroes.get(id).n;
  const byName = (a, b) => listName(a).localeCompare(listName(b)) || listTitle(a).localeCompare(listTitle(b));
  const weaponName = w => weapons[w].n || 'Exclusive weapon';
  const partyName = i => S.parties[i].name || 'Party ' + (i + 1);
  const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many || one + 's');

  // Everything a search looks through.
  const looksOf = id => pairs[id] || [id];
  const words = new Map(roster.map(h => [h.id, looksOf(h.id).flatMap(id => [heroes.get(id).n, h.t, id.replace(/_/g, ' ')])
    .concat(h.w.flatMap(w => [weapons[w].n, weapons[w].s ? weapons[w].s[1] : '']), h.c.map(c => c[2]),
      h.k.flatMap(k => [k.N && k.N[0], k.P && k.P[0], k.my && k.my.L && k.my.L[0]]), (h.l || []).map(l => l[1]))
    .filter(Boolean).join('\n').toLowerCase()]));
  const finds = (id, q) => q.toLowerCase().split(/\s+/).every(t => words.get(id).includes(t));

  /* ---------- pictures ---------- */
  // form: "" standard, "m" myth, "a" ascent, "best" the highest one there is. A form without a picture of its own shows the standard one.
  const artOf = (h, form) => { const s = heroes.get(as(h.id)), f = form === 'best' ? (s.m ? 'm' : 'a') : form; return f && typeof s[f] === 'string' ? s[f] : s.id; };
  const pic = (kind, name) => 'images/' + kind + '/' + name + '.webp';
  const face = (id, form) => '<img class="face" src="' + pic('face', artOf(heroes.get(id), form)) + '" width="100" height="100" alt="" loading="lazy" decoding="async">';
  // The numbers of a weapon in one form: grade, level, DPS and so on. The myth form has only what differs.
  const weaponStats = (w, myth) => { const k = kits[w] || {}, g = k.W || {}; return myth && weapons[w].m ? { ...g, ...((k.my || {}).W || {}), myth: true } : g; };
  // How large the game draws one pixel of a weapon, in shares of the tile (measured on its own screens for two-handed swords and
  // gauntlets, judged by the size of the pictures for the other types). So a small gauntlet stays small next to a sword.
  // SHRINK makes all of them a little smaller than in the game. WIDEST keeps the largest ones clear of the edges.
  const GRAIN = { gauntlet: 2.11, claw: 2.11, basket: 1.68 }, GRAIN_LONG = 1.28, SHRINK = 0.88, WIDEST = 86;
  function drawnShare(w, myth) {
    const z = myth ? weapons[w].mz : weapons[w].z, n = Math.min((GRAIN[typeOf(w)] || GRAIN_LONG) * SHRINK, WIDEST / Math.max(z[0], z[1]));
    return [z[0] * n, z[1] * n];
  }
  const drawnSize = (w, myth) => { const [x, y] = drawnShare(w, myth); return 'width:' + x.toFixed(1) + 'cqw;height:' + y.toFixed(1) + 'cqw'; };
  // A weapon on its tile, as the game shows it: green for Epic, gold for Legendary, pink with a sixth star in myth form.
  // The grade of ordinary weapons isn't known, so their tile is plain. o.myth: in that form, if it has one. o.level: with the level in the corner. o.worn: with the "E" for equipped.
  function weaponPic(w, o) {
    o = o || {};
    const g = weaponStats(w, o.myth), kind = g.myth ? 'myth' : (g.ra || 'plain').toLowerCase(), n = g.myth ? 6 : 5, say = (g.ra + (g.myth ? ' in myth form' : '')).trim() + ', ' + n + ' stars';
    return '<span class="gear g-' + kind + (g.myth && g.ra === 'Legendary' ? ' gold' : '') + '"><img src="' + pic('weapon', w + (g.myth ? '_myth' : '')) + '" style="' + drawnSize(w, g.myth) + '" alt="" loading="lazy" decoding="async">'
      + (kind === 'plain' ? '' : '<span class="rank" role="img" aria-label="' + say + '" title="' + say + '">' + '<i></i>'.repeat(n) + '</span>')
      + (o.level && g.lv && (g.dps || g.atk) ? '<span class="lv"><span class="sr-only">Level </span>' + g.lv + '</span>' : '') + (o.worn ? '<span class="worn" aria-hidden="true">E</span>' : '') + '</span>';
  }

  /* ---------- small signs ---------- */
  const sign = (kind, key, word) => '<span class="sign ' + kind + '-' + key + '" role="img" aria-label="' + word + '" title="' + word + '"></span>';
  const element = h => sign('el', h.e, ELEMENT[h.e]);
  const role = h => sign('ro', h.r, ROLE[h.r]);
  function state(k) {
    if (k === '?') return state('A') + ' <span>or</span> ' + state('D');
    return '<span class="state"><i class="st-' + k + '" aria-hidden="true"></i>' + STATE[k] + '</span>';
  }
  // Stars as the game draws them: coloured by kind of hero, red and a sixth one with a myth form.
  function stars(h) {
    const red = h.s === 'U' && h.m, n = h.m ? 6 : 5;
    const say = CLASS[h.s][0] + ' hero, ' + n + ' ' + (red ? 'red' : CLASS[h.s][1]) + ' stars';
    return '<span class="stars" role="img" aria-label="' + say + '" title="' + say + '">' + ('<i class="star-' + (red ? 'M' : h.s) + '"></i>').repeat(n) + '</span>';
  }
  const mark = h => h.m ? '<span class="mark"><i class="star-myth" aria-hidden="true"></i>Myth</span>'
    : h.a ? '<span class="mark"><i class="star-ascent" aria-hidden="true"></i>Ascent</span>' : '';

  const icon = (d, size) => '<svg width="' + (size || 18) + '" height="' + (size || 18) + '" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"/></svg>';
  const ICON = {
    tick: 'm4.5 10.5 3.7 3.7 7.5-8', close: 'm5 5 10 10M15 5 5 15', plus: 'M10 4v12M4 10h12', left: 'M12.5 4.5 7 10l5.5 5.5', right: 'm7.5 4.5 5.5 5.5-5.5 5.5',
    search: 'M9 14.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11zM13 13l4 4', filter: 'M3 5.5h14M5.5 10h9M8 14.5h4', down: 'm4 7 6 6 6-6',
    swap: 'M4 7h11l-3-3M16 13H5l3 3', copy: 'M7.5 7.5h8.5V16H7.5zM4 12.5V4h8.5', bin: 'M4 6h12M8 6V4h4v2M5.5 6l.8 10h7.4l.8-10', link: 'M8.5 11.5a3 3 0 0 0 4.2 0l2.6-2.6a3 3 0 0 0-4.2-4.2l-.9.9M11.5 8.5a3 3 0 0 0-4.2 0l-2.6 2.6a3 3 0 0 0 4.2 4.2l.9-.9',
    wipe: 'M7 16.7h10M4.2 11.7l6.6-7.5 5.9 5-5.9 7.5H7.5z', crown: 'M3 15h14l-1-8.5-3.5 3.5L10 4.5 7.5 10 4 6.5z', lock: 'M5 9.5h10v7H5zM7 9.5V6.5a3 3 0 0 1 6 0v3',
    sword: 'm16.7 3.3-.8 4.2-7.5 7.5-2.5-2.5 7.5-7.5zM4.2 10.8l5 5M3.3 16.7l2.5-2.5', ring: 'M10 7.5a5 5 0 1 0 .01 0M7.5 2.5h5L14.2 5 10 7.5 5.8 5z', card: 'M4 6.5h8.5v11H4zM7.5 3.5H16v11',
    shield: 'm10 2.5 6 2.5v5c0 3.7-2.5 6.3-6 7.5-3.5-1.2-6-3.8-6-7.5V5z', cup: 'M6 2.5h8v4a4 4 0 0 1-8 0zM10 10.5V17M6.5 17h7', gem: 'm10 2.5 2.1 5.4 5.4 2.1-5.4 2.1-2.1 5.4-2.1-5.4L2.5 10l5.4-2.1z',
    bag: 'M4.5 7h11l-.8 10.5H5.3zM7.5 7V5a2.5 2.5 0 0 1 5 0v2', save: 'M10 3v9.5M6 9l4 4 4-4M4 17h12', share: 'M10 12.5V3M6.5 6 10 2.5 13.5 6M6 9.5H4v8h12v-8h-2',
    play: 'M7 4.5v11l8.5-5.5z', pause: 'M7 5v10M13 5v10', grow: 'M12 3.5h4.5V8M8 16.5H3.5V12M16.5 3.5 11.5 8.5M3.5 16.5l5-5', shrink: 'M16.5 8H12V3.5M3.5 12H8v4.5M12 8l5-5M8 12l-5 5',
  };

  // The tick that marks a hero or weapon as owned.
  const tick = (kind, id, on, who) => '<button type="button" class="tick" data-own="' + kind + '" data-id="' + id + '" aria-pressed="' + on + '" aria-label="' + esc(who) + ': owned"><span>' + icon(ICON.tick, 16) + '</span></button>';

  function setOwned(kind, id, on) {
    const set = kind === 'hero' ? S.heroes : S.weapons;
    if (on) set.add(id); else set.delete(id);
    // Ticks are changed in place, so the lists stay put while you go through them. Two heroes can share a weapon.
    document.querySelectorAll('[data-own="' + kind + '"][data-id="' + id + '"]').forEach(b => {
      b.setAttribute('aria-pressed', String(on));
      const card = b.closest('.card-item');
      if (card) card.classList.toggle('owned', on);
    });
    hideToast();
    changed('tick');
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-own]');
    if (b) setOwned(b.dataset.own, b.dataset.id, b.getAttribute('aria-pressed') !== 'true');
  });

  /* ---------- party buffs ---------- */
  // A text as it reads in ascent or the myth form: without the marks that show what changed.
  const settled = t => t.replace(/\{([^{}>]*)>([^{}]*)\}/g, '$2').replace(/\{\+([^{}]*)\}/g, '$1').replace(/\{-[^{}]*\}/g, '');
  // hero -> { "Skill Damage": { s: 30, m: 35 } }: percent in the standard, ascent and myth form. With two exclusive weapons the higher one counts.
  const buffs = new Map(roster.map(h => {
    const all = {};
    (h.k || []).forEach(k => [['s', k.B], ['a', k.as && k.as.B], ['m', ({ ...k.as, ...k.my }).B]].forEach(([form, text]) => settled(text || '').split(' / ').forEach(part => {
      const [, before, n, after] = part.match(/^(.*?) ?\+([\d.]+)%(.*)$/) || [];
      if (!n) return;
      const of = all[before + after] = all[before + after] || {};
      of[form] = Math.max(of[form] || 0, +n);
    })));
    return [h.id, all];
  }));
  // How strong the buffs someone filters by are, for the hero's card: in the form the cards show, or in the one that has it. With more than one
  // buff to look for, each number says which one it is.
  function buffMark(h, names) {
    const all = buffs.get(h.id);
    return Array.from(names).filter(name => all[name]).map(name => {
      const v = all[name], n = S.myth && h.m && v.m || v.s, words = n ? '+' + n + '%' : v.m ? 'Myth +' + v.m + '%' : 'Ascent +' + v.a + '%';
      return '<span class="power"><span class="' + (names.size > 1 ? 'of' : 'sr-only') + '">' + esc(name) + ' </span>' + words + '</span>';
    }).join('');
  }

  /* ---------- filters: the search, one drop-down panel with everything to tick, and the order ---------- */
  /* opt.id     a word for the ids
     opt.hint   the example in the search box
     opt.groups [{ key, label, options, sign, quick, wide }]. As many options as you like can be ticked, in every group. An option is [value, words],
                a part of a long group [title, options]. sign: the options have this kind of sign in front. quick: the signs are also in the bar,
                where there is room. wide: the group takes a whole row of the panel
     opt.sort   [[value, words]]; the first one is used at the start
     opt.strip  the element that says what is ticked, so nobody has to open the panel for it
     The bar is one row in which nothing appears, goes or changes its size, and the panel lies over the list: filtering never moves anything. */
  // Several ticks in one group: one of them has to fit. No tick: the group doesn't matter.
  const any = (ticked, test) => !ticked.size || Array.from(ticked).some(test);
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  function filters(host, opt, onChange) {
    const st = { q: '' }, groups = opt.groups, of = key => groups.find(g => g.key === key), panelId = opt.id + 'More';
    groups.forEach(g => { st[g.key] = new Set(); });
    if (opt.sort) st.sort = opt.sort[0][0];
    const inParts = g => g.options.length > 0 && Array.isArray(g.options[0][1]);
    const wordsOf = (g, v) => (inParts(g) ? g.options.flatMap(p => p[1]) : g.options).find(o => o[0] === v)[1];
    const button = (g, look, [v, w]) => '<button type="button" class="' + look + '" data-chip="' + g.key + '" data-v="' + esc(v) + '" aria-pressed="false"' + (g.sign ? ' title="' + w + '"' : '') + '>'
      + (g.sign ? '<span class="sign ' + g.sign + '-' + v + '"></span>' : '') + '<span class="' + (look === 'chip' ? 'sr-only' : 'word') + '">' + esc(w) + '</span></button>';
    const list = (g, options) => '<div class="opts">' + options.map(o => button(g, 'opt', o)).join('') + '</div>';
    const choices = g => inParts(g) ? g.options.map(([title, options]) => '<div class="part"><small>' + title + '</small>' + list(g, options) + '</div>').join('') : list(g, g.options);
    const named = (g, where, inner, cls) => '<div class="' + cls + '" role="group" data-group="' + g.key + '" aria-labelledby="' + opt.id + where + g.key + '"><span id="' + opt.id + where + g.key + '">' + g.label + '</span>' + inner + '</div>';
    const order = opt.sort ? '<label class="f-sort"><span>Sort by</span><select data-key="sort">' + opt.sort.map(o => '<option value="' + o[0] + '">' + o[1] + '</option>').join('') + '</select></label>' : '';
    host.className = 'filters';
    host.innerHTML = '<div class="f-bar"><label class="f-search"><span class="sr-only">Search</span><span class="searchbox">' + icon(ICON.search, 18)
      + '<input type="search" autocomplete="off" spellcheck="false" placeholder="' + opt.hint + '"></span></label>'
      + groups.filter(g => g.quick).map(g => named(g, 'Quick', '<div class="chips" data-stay="' + panelId + '">' + g.options.map(o => button(g, 'chip', o)).join('') + '</div>', 'f-signs')).join('')
      + '<button type="button" class="btn f-toggle" data-menu="' + panelId + '" aria-expanded="false" aria-controls="' + panelId + '">' + icon(ICON.filter, 18) + 'Filters' + icon(ICON.down, 14) + '<b hidden></b></button>' + order + '</div>'
      + '<div class="f-panel" id="' + panelId + '" data-stay="' + panelId + '" role="group" aria-label="Filters" hidden><div class="f-groups">' + (order && '<div class="f-order">' + order + '</div>')
      + groups.map(g => named(g, 'All', '<div class="f-opts">' + choices(g) + '</div>', 'f-group' + (g.wide ? ' wide' : ''))).join('') + '</div>'
      + '<div class="f-foot"><button type="button" class="btn f-clear" disabled>Clear filters</button><button type="button" class="btn primary f-done">Show</button></div></div>';
    const q = host.querySelector('input'), toggle = host.querySelector('.f-toggle'), panel = host.querySelector('.f-panel'), clear = host.querySelector('.f-clear'), done = host.querySelector('.f-done'), badge = toggle.querySelector('b'), strip = opt.strip;

    const count = () => groups.reduce((n, g) => n + st[g.key].size, 0);
    // Shows what is ticked.
    function mark() {
      const n = count();
      badge.hidden = !n; badge.innerHTML = n + '<span class="sr-only"> on</span>';
      toggle.classList.toggle('on', n > 0);
      clear.disabled = !n && !st.q;
      host.querySelectorAll('[data-chip]').forEach(c => c.setAttribute('aria-pressed', String(st[c.dataset.chip].has(c.dataset.v))));
      host.querySelectorAll('[data-key="sort"]').forEach(s => { s.value = st.sort; });
      if (!strip) return;
      strip.innerHTML = groups.flatMap(g => Array.from(st[g.key], v => '<button type="button" class="f-on" data-off="' + g.key + '" data-v="' + esc(v) + '" title="' + g.label + '"><span class="sr-only">Remove the filter ' + g.label + ': </span>'
        + esc(wordsOf(g, v)) + icon(ICON.close, 12) + '</button>')).join('') + (n ? '<button type="button" class="f-on rest" hidden></button><button type="button" class="link none">Clear filters</button>' : '');
      trim();
    }
    // The strip has one line. What doesn't fit is counted on a button that opens the panel.
    function trim() {
      const all = strip.querySelectorAll('[data-off]'), rest = strip.querySelector('.rest');
      if (!rest) return;
      let n = all.length;
      all.forEach(b => { b.hidden = false; }); rest.hidden = true;
      while (n && strip.scrollWidth > strip.clientWidth) {
        all[--n].hidden = true; rest.hidden = false;
        rest.innerHTML = '+' + (all.length - n) + '<span class="sr-only"> more filters are on. Show them</span>';
      }
    }
    function tell() { mark(); onChange(st); }
    function flip(key, v) { if (!st[key].delete(v)) st[key].add(v); tell(); }
    // The panel ends inside the window, or inside the dialog it is in. On the page the bar first moves up if there isn't enough room below it.
    function fit() {
      const box = host.closest('dialog'), bar = host.getBoundingClientRect(), end = box ? box.getBoundingClientRect().bottom : window.innerHeight;
      panel.style.maxHeight = '';
      const room = end - bar.bottom - 20, spare = box ? 0 : Math.max(0, bar.top - document.querySelector('.topbar').offsetHeight - 8), up = Math.min(spare, Math.max(0, panel.offsetHeight - room));
      panel.style.maxHeight = Math.floor(room + up) + 'px';
      if (up) window.scrollBy({ top: up, behavior: calm.matches ? 'instant' : 'smooth' });
    }
    panel.addEventListener('open', () => { fit(); panel.querySelector('.f-groups').scrollTop = 0; });
    window.addEventListener('resize', () => { if (!panel.hidden) fit(); });
    if (strip) { strip.dataset.stay = panelId; new ResizeObserver(trim).observe(strip); }

    q.addEventListener('input', () => { st.q = q.value.trim(); tell(); });
    host.addEventListener('change', e => { if (e.target.dataset.key === 'sort') { st.sort = e.target.value; tell(); } });
    host.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.chip) flip(b.dataset.chip, b.dataset.v);
      else if (b === done) { closeMenus(); toggle.focus(); }
      else if (b === clear) { reset(); tell(); toggle.focus(); }
    });
    // Leaving the panel with the keyboard closes it: it would cover what comes next.
    host.addEventListener('focusout', e => { if (!panel.hidden && e.relatedTarget && !host.contains(e.relatedTarget)) closeMenus(); });
    if (strip) strip.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.classList.contains('rest')) return toggle.click();
      if (!b.dataset.off) { reset(); tell(); return toggle.focus(); }
      const i = Array.from(strip.children).indexOf(b);
      flip(b.dataset.off, b.dataset.v);
      const left = strip.querySelectorAll('[data-off]:not([hidden])');
      (left[Math.min(i, left.length - 1)] || toggle).focus();
    });
    // The order is no filter: clearing leaves it alone.
    function reset() { st.q = q.value = ''; groups.forEach(g => st[g.key].clear()); mark(); }
    // Other options for one group; without any it isn't shown. Call reset() after it.
    function setOptions(key, options) {
      const g = of(key), box = panel.querySelector('[data-group="' + key + '"]');
      g.options = options; box.hidden = !options.length; box.querySelector('.f-opts').innerHTML = choices(g);
    }
    // How many are listed: on the button that closes the panel.
    function found(words) { done.textContent = 'Show ' + words; }
    return { state: st, blank: () => !count() && !st.q, reset: reset, setOptions: setOptions, found: found, search: q };
  }

  // Whether a hero has a chain skill that works on this state.
  const chainsFrom = (h, s) => h.c.some(c => c[0] === s || c[0] === 'X' || (c[0] === '?' && s !== 'I'));
  const BUFFS = Array.from(new Set(roster.flatMap(h => Object.keys(buffs.get(h.id)))));
  const GROUPS = [['Attack', /Atk(?! Damage)/], ['Damage', /Damage|Crit/], ['Survival', /^HP|Def|Shield/], ['Other', /./]];
  const ORDER = ['Atk', 'Basic Atk', 'Fire Atk', 'Water Atk', 'Earth Atk', 'Light Atk', 'Dark Atk', 'Crit Hit Chance', 'Crit Hit Multiplier', 'Skill Damage', 'Normal Atk Damage', 'Melee Damage', 'Ranged Damage', 'HP', 'Def'];
  const place = n => (ORDER.indexOf(n) + 1 || 99);
  const buffGroups = GROUPS.map(([title, fit], i) => [title, BUFFS.filter(n => GROUPS.findIndex(g => g[1].test(n)) === i).sort((a, b) => place(a) - place(b) || a.localeCompare(b)).map(n => [n, n])]).filter(g => g[1].length);
  const STATES = ['A', 'D', 'I'].map(k => [k, STATE[k]]);
  const elementGroup = { key: 'e', label: 'Element', sign: 'el', quick: true, options: Object.entries(ELEMENT) };
  // What heroes can be filtered by, wherever they are listed; own: the groups that only one list has. The values of "form" are letters of data.js.
  const heroGroups = own => [
    elementGroup,
    { key: 'r', label: 'Role', sign: 'ro', quick: true, options: Object.entries(ROLE) },
    { key: 'rarity', label: 'Rarity', options: ['Unique', 'Rare', 'Normal', 'Collaboration'].map(c => [c, c]) },
    { key: 'form', label: 'Form or costume', options: [['m', 'Myth form'], ['a', 'Ascent form'], ['l', 'Costume']] },
    { key: 'from', label: 'Chain starts from', options: STATES }
  ].concat(own, [
    { key: 'gear', label: 'Can equip', wide: true, options: Object.entries(DATA.types).concat([['shield', DATA.gear.shield]]) },
    { key: 'buff', label: 'Party buff', wide: true, options: buffGroups }
  ]);
  const fits = (h, f) => any(f.e, v => v === h.e) && any(f.r, v => v === h.r) && any(f.rarity, v => v === CLASS[h.s][0]) && any(f.form, v => !!h[v]) && any(f.from, v => chainsFrom(h, v))
    && any(f.gear, v => h.u.includes(v)) && any(f.buff, v => v in buffs.get(h.id)) && (!f.q || finds(h.id, f.q));

  /* ---------- message with Undo ---------- */
  let timer = 0;
  function hideToast() { clearTimeout(timer); $('toast').hidden = true; }
  // before: what pack() returned before the change, or a function that undoes it; leave it out when there is nothing to undo.
  function toast(text, before) {
    clearTimeout(timer);
    const t = $('toast'), open = Array.from(document.querySelectorAll('dialog[open]')).pop();
    (open || document.body).append(t);   // an open dialog covers everything outside it
    t.innerHTML = '<span>' + esc(text) + '</span>' + (before ? '<button type="button">Undo</button>' : '');
    t.hidden = false;
    if (before) t.querySelector('button').onclick = () => { hideToast(); if (typeof before === 'function') return before(); unpack(before); changed(); };
    timer = setTimeout(hideToast, before ? 10000 : 5000);
  }

  /* ---------- menus that open from a button ---------- */
  function closeMenus(except) {
    document.querySelectorAll('[data-menu][aria-expanded="true"]').forEach(b => {
      if (b === except) return;
      b.setAttribute('aria-expanded', 'false');
      const m = $(b.dataset.menu);
      if (m) m.hidden = true;
    });
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-menu]'), stay = e.target.closest('[data-stay]');   // data-stay names a menu that stays open for this click
    closeMenus(b || stay && document.querySelector('[data-menu="' + stay.dataset.stay + '"]'));
    if (!b) return;
    const m = $(b.dataset.menu), open = m.hidden;
    m.hidden = !open;
    b.setAttribute('aria-expanded', String(open));
    if (!open) return;
    m.dispatchEvent(new Event('open'));
    const first = m.querySelector('button:not(:disabled)');
    if (first) first.focus({ preventScroll: true });
  });
  // Escape closes the menu first and leaves the dialog around it open.
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    const b = document.querySelector('[data-menu][aria-expanded="true"]');
    if (b) { e.preventDefault(); closeMenus(); b.focus(); }
  });

  restore();
  // Says which hero left a party because both looks of one hero were in it.
  const mergedNote = () => merged.map(([id, n]) => ownName(id) + ' left ' + partyName(n) + ', because ' + pairs[home(id)].map(ownName).join(' and ') + ' count as one hero now.').join(' ');
  if (merged.length) { save(); toast(mergedNote()); }
  // The page is also open in another tab: follow what is changed there.
  window.addEventListener('storage', e => {
    if (e.key === KEY && !$('picker').open) { restore(); window.dispatchEvent(new CustomEvent('gtchange', { detail: '' })); }
  });

  return {
    $: $, esc: esc, S: S, PLACES: PLACES, MAX_NAME: MAX_NAME, ELEMENT: ELEMENT, ROLE: ROLE, STATE: STATE, CLASS: CLASS, types: DATA.types,
    heroes: heroes, roster: roster, pairs: pairs, home: home, as: as, setLook: setLook, weapons: weapons, owners: owners, KEY: KEY,
    typeOf: typeOf, canEquip: canEquip, typesOf: typesOf, gearWords: gearWords,
    pack: pack, unpack: unpack, changed: changed, raidSaved: raidSaved, saveRaid: saveRaid, blankParty: blankParty,
    ownName: ownName, nameOf: nameOf, titleOf: titleOf, fullName: fullName, listName: listName, listTitle: listTitle, listFull: listFull, lookName: lookName, mergedNote: mergedNote, byName: byName, weaponName: weaponName, partyName: partyName, plural: plural, finds: finds,
    artOf: artOf, pic: pic, face: face, weaponPic: weaponPic, weaponStats: weaponStats, drawnShare: drawnShare, element: element, role: role, state: state, stars: stars, mark: mark, icon: icon, ICON: ICON, tick: tick,
    filters: filters, any: any, STATES: STATES, elementGroup: elementGroup, heroGroups: heroGroups, fits: fits, buffMark: buffMark, toast: toast, hideToast: hideToast, closeMenus: closeMenus
  };
})();
