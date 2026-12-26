'use strict';

/* =====================================================================
   Shared by the tools of this category: the saved collection, and the small pieces every list is built from.

   What is saved (localStorage "gt-party-builder") has the same form as in the old party builder page, so a backup
   file from either one opens in the other.
   ===================================================================== */
window.GT = (function () {
  const DATA = window.GT_DATA, KEY = 'gt-party-builder', PLACES = 4, MAX_NAME = 60;
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');

  const ELEMENT = { B: 'Basic', F: 'Fire', A: 'Water', E: 'Earth', L: 'Light', D: 'Dark' };
  const ROLE = { W: 'Warrior', T: 'Tanker', R: 'Ranged', S: 'Support' };
  const STATE = { A: 'Airborne', D: 'Downed', I: 'Injured', X: 'All' };
  const CLASS = { U: ['Unique', 'yellow'], C: ['Collaboration', 'pink'], A: ['Rare', 'green'], R: ['Rare', 'blue'], N: ['Normal', 'brown'] };

  const heroes = new Map(DATA.heroes.map(h => [h.id, h]));
  const weapons = DATA.weapons;
  const owners = {};                     // exclusive weapon -> the heroes it is made for
  const kits = {};                       // exclusive weapon -> its numbers, from the hero's entry for it
  DATA.heroes.forEach(h => h.w.forEach((w, i) => { (owners[w] = owners[w] || []).push(h.id); kits[w] = kits[w] || h.k[i] || h.k[0] || {}; }));

  /* ---------- what a hero can equip ---------- */
  // A party holds weapons only. Shields and accessories are just named with the hero.
  const typeOf = w => weapons[w].k || weapons[w].t;
  const canEquip = (id, w) => heroes.get(id).u.includes(typeOf(w));
  const typesOf = id => heroes.get(id).u.filter(t => DATA.types[t]);
  // "One-handed sword, shield, accessory"
  const gearWords = types => types.map((t, i) => { const n = DATA.types[t] || DATA.gear[t]; return i ? n.toLowerCase() : n; }).join(', ');

  /* ---------- saved data ---------- */
  const S = { heroes: new Set(), weapons: new Set(), names: {}, parties: [], myth: false, extra: {} };
  const blankParty = () => ({ name: '', slots: Array(PLACES).fill(null) });
  const list = x => Array.isArray(x) ? x : [];
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

  // A copy, so that Undo is not changed by later edits.
  const pack = () => JSON.parse(JSON.stringify({
    ...S.extra, app: KEY, v: 1, heroes: [...S.heroes], weapons: [...S.weapons], names: S.names, parties: S.parties, my: S.myth
  }));

  // Takes only what this page knows, so an old or edited file can't break it.
  function unpack(o) {
    o = o && typeof o === 'object' ? o : {};
    S.heroes = new Set(list(o.heroes).filter(id => heroes.has(id)));
    S.weapons = new Set(list(o.weapons).filter(w => has(owners, w)));
    S.names = {};
    Object.entries(o.names || {}).forEach(([id, n]) => {
      if (heroes.has(id) && typeof n === 'string' && n.trim()) S.names[id] = n.trim().slice(0, MAX_NAME);
    });
    S.parties = list(o.parties).map(p => {
      const seen = new Set();
      return {
        name: p && typeof p.name === 'string' ? p.name.slice(0, MAX_NAME) : '',
        slots: Array.from({ length: PLACES }, (_, i) => {
          const x = list(p && p.slots)[i];
          if (!x || !heroes.has(x.h) || seen.has(x.h)) return null;
          seen.add(x.h);
          return { h: x.h, w: has(weapons, x.w) ? x.w : null };
        })
      };
    });
    if (!S.parties.length) S.parties.push(blankParty());
    S.myth = o.my === true;
    S.extra = {};                        // the old page's own settings: kept as they are
    if (typeof o.tab === 'string') S.extra.tab = o.tab;
    if (typeof o.listed === 'string') S.extra.listed = o.listed;
  }

  function save() {
    let ok = true;
    try { localStorage.setItem(KEY, JSON.stringify(pack())); } catch (e) { ok = false; }
    $('noSave').hidden = ok;
  }
  function restore() {
    let o = null;
    try { o = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* start empty */ }
    unpack(o);
  }

  // The tools draw themselves again on "gtchange". from: the tool that made the change, if it already drew it.
  const changed = from => { save(); window.dispatchEvent(new CustomEvent('gtchange', { detail: from || '' })); };

  /* ---------- names ---------- */
  const nameOf = id => S.names[id] || heroes.get(id).n;
  const titleOf = id => S.names[id] ? '' : heroes.get(id).t;
  const fullName = id => (titleOf(id) + ' ' + nameOf(id)).trim();
  const byName = (a, b) => nameOf(a).localeCompare(nameOf(b)) || titleOf(a).localeCompare(titleOf(b));
  const weaponName = w => weapons[w].n || 'Exclusive weapon';
  const partyName = i => S.parties[i].name || 'Party ' + (i + 1);
  const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many || one + 's');

  // Everything a search looks through.
  const words = new Map(DATA.heroes.map(h => [h.id, [h.n, h.t, h.id.replace(/_/g, ' ')]
    .concat(h.w.flatMap(w => [weapons[w].n, weapons[w].s ? weapons[w].s[1] : '']), h.c.map(c => c[2]),
      h.k.flatMap(k => [k.N && k.N[0], k.P && k.P[0], k.my && k.my.L && k.my.L[0]]), (h.l || []).map(l => l[1]))
    .filter(Boolean).join('\n').toLowerCase()]));
  const finds = (id, q) => {
    const text = (S.names[id] || '').toLowerCase() + '\n' + words.get(id);
    return q.toLowerCase().split(/\s+/).every(t => text.includes(t));
  };

  /* ---------- pictures ---------- */
  // form: "" standard, "m" myth, "a" ascent. A form without a picture of its own shows the standard one.
  const artOf = (h, form) => form && typeof h[form] === 'string' ? h[form] : h.id;
  const pic = (kind, name) => 'images/' + kind + '/' + name + '.webp';
  const face = (id, form) => '<img class="face" src="' + pic('face', artOf(heroes.get(id), form)) + '" width="100" height="100" alt="" loading="lazy" decoding="async">';
  // The numbers of a weapon in one form: grade, level, DPS and so on. The myth form has only what differs.
  const weaponStats = (w, myth) => { const k = kits[w] || {}, g = k.W || {}; return myth && weapons[w].m ? { ...g, ...((k.my || {}).W || {}), myth: true } : g; };
  // How large the game draws one pixel of a weapon, in shares of the tile (measured on its own screens for two-handed swords and
  // gauntlets, judged by the size of the pictures for the other types). So a small gauntlet stays small next to a sword.
  // SHRINK makes all of them a little smaller than in the game. WIDEST keeps the largest ones clear of the edges.
  const GRAIN = { gauntlet: 2.11, claw: 2.11, basket: 1.68 }, GRAIN_LONG = 1.28, SHRINK = 0.88, WIDEST = 86;
  function drawnSize(w, myth) {
    const z = myth ? weapons[w].mz : weapons[w].z, n = Math.min((GRAIN[typeOf(w)] || GRAIN_LONG) * SHRINK, WIDEST / Math.max(z[0], z[1]));
    return 'width:' + (z[0] * n).toFixed(1) + 'cqw;height:' + (z[1] * n).toFixed(1) + 'cqw';
  }
  // A weapon on its tile, as the game shows it: green for Epic, gold for Legendary, pink with a sixth star in myth form.
  // The grade of ordinary weapons isn't known, so their tile is plain. o.myth: in that form, if it has one. o.level: with the level in the corner. o.worn: with the "E" for equipped.
  function weaponPic(w, o) {
    o = o || {};
    const g = weaponStats(w, o.myth), kind = g.myth ? 'myth' : (g.ra || 'plain').toLowerCase(), n = g.myth ? 6 : 5, say = (g.myth ? 'Myth form' : g.ra) + ', ' + n + ' stars';
    return '<span class="gear g-' + kind + '"><img src="' + pic('weapon', w + (g.myth ? '_myth' : '')) + '" style="' + drawnSize(w, g.myth) + '" alt="" loading="lazy" decoding="async">'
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
    search: 'M9 14.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11zM13 13l4 4', filter: 'M3 5.5h14M5.5 10h9M8 14.5h4',
    play: 'M7 4.5v11l8.5-5.5z', pause: 'M7 5v10M13 5v10', grow: 'M12 3.5h4.5V8M8 16.5H3.5V12M16.5 3.5 11.5 8.5M3.5 16.5l5-5', shrink: 'M16.5 8H12V3.5M3.5 12H8v4.5M12 8l5-5M8 12l-5 5',
    pen: 'm4 16 .8-3.4L13.2 4.2l2.6 2.6-8.4 8.4z', swap: 'M4 7h11l-3-3M16 13H5l3 3', copy: 'M7.5 7.5h8.5V16H7.5zM4 12.5V4h8.5', bin: 'M4 6h12M8 6V4h4v2M5.5 6l.8 10h7.4l.8-10', link: 'M8.5 11.5a3 3 0 0 0 4.2 0l2.6-2.6a3 3 0 0 0-4.2-4.2l-.9.9M11.5 8.5a3 3 0 0 0-4.2 0l-2.6 2.6a3 3 0 0 0 4.2 4.2l.9-.9'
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

  /* ---------- filters: search, elements, roles and drop-down lists ---------- */
  /* opt.id      a word for the ids
     opt.hint    the example in the search box
     opt.signs   "" none, "e" elements, "er" elements and roles
     opt.selects [{ key, label, options: [[value, word]] }]; the first option is the one that filters nothing */
  function filters(host, opt, onChange) {
    const st = { q: '', e: new Set(), r: new Set() };
    opt.selects.forEach(s => { st[s.key] = s.options[0][0]; });
    const choices = list => list.map(o => '<option value="' + o[0] + '">' + o[1] + '</option>').join('');
    const chips = (key, label, wordsOf, kind) => '<div class="field"><span id="' + opt.id + key + '">' + label + '</span><div class="chips" role="group" aria-labelledby="' + opt.id + key + '">'
      + Object.entries(wordsOf).map(([k, w]) => '<button type="button" class="chip" data-chip="' + key + '" data-v="' + k + '" aria-pressed="false" aria-label="' + w + '" title="' + w + '"><span class="sign ' + kind + '-' + k + '"></span></button>').join('') + '</div></div>';
    host.className = 'filters';
    host.innerHTML = '<div class="f-main"><label class="field f-search"><span>Search</span><span class="searchbox">' + icon(ICON.search, 18)
      + '<input type="search" autocomplete="off" spellcheck="false" placeholder="' + opt.hint + '"></span></label>'
      + '<button type="button" class="btn f-toggle" aria-expanded="false" aria-controls="' + opt.id + 'More">' + icon(ICON.filter, 18) + 'Filters<b hidden></b></button></div>'
      + '<div class="f-more" id="' + opt.id + 'More">' + (opt.signs.includes('e') ? chips('e', 'Element', ELEMENT, 'el') : '') + (opt.signs.includes('r') ? chips('r', 'Role', ROLE, 'ro') : '')
      + opt.selects.map(s => '<label class="field"><span>' + s.label + '</span><select data-key="' + s.key + '">' + choices(s.options) + '</select></label>').join('')
      + '<button type="button" class="link f-clear" hidden>Clear filters</button></div>';
    const q = host.querySelector('input'), toggle = host.querySelector('.f-toggle'), clear = host.querySelector('.f-clear'), badge = toggle.querySelector('b');

    function tell() {
      const n = st.e.size + st.r.size + opt.selects.filter(s => !s.sort && st[s.key] !== s.options[0][0]).length;
      badge.hidden = !n; badge.textContent = n;
      clear.hidden = !n && !st.q;
      onChange(st);
    }
    q.addEventListener('input', () => { st.q = q.value.trim(); tell(); });
    host.addEventListener('change', e => { const k = e.target.dataset.key; if (k) { st[k] = e.target.value; tell(); } });
    host.addEventListener('click', e => {
      const c = e.target.closest('[data-chip]');
      if (c) {
        const set = st[c.dataset.chip], on = !set.has(c.dataset.v);
        if (on) set.add(c.dataset.v); else set.delete(c.dataset.v);
        c.setAttribute('aria-pressed', String(on));
        tell();
      } else if (e.target.closest('.f-toggle')) {
        toggle.setAttribute('aria-expanded', String(host.classList.toggle('open')));
      } else if (e.target.closest('.f-clear')) { reset(); tell(); q.focus(); }
    });
    // Sorting is a choice, not a filter: clearing leaves it alone.
    function reset() {
      st.q = q.value = ''; st.e.clear(); st.r.clear();
      host.querySelectorAll('[data-chip]').forEach(c => c.setAttribute('aria-pressed', 'false'));
      opt.selects.forEach(s => { if (!s.sort) host.querySelector('[data-key="' + s.key + '"]').value = st[s.key] = s.options[0][0]; });
      badge.hidden = clear.hidden = true;
    }
    // Other choices for one drop-down list. Call reset() after it.
    function setOptions(key, list) { opt.selects.find(s => s.key === key).options = list; host.querySelector('[data-key="' + key + '"]').innerHTML = choices(list); }
    return { state: st, reset: reset, setOptions: setOptions, search: q };
  }
  const fits = (h, f) => (!f.e.size || f.e.has(h.e)) && (!f.r.size || f.r.has(h.r));
  // Whether a hero has a chain skill that works on this state.
  const chainsFrom = (h, s) => h.c.some(c => c[0] === s || c[0] === 'X' || (c[0] === '?' && s !== 'I'));
  const CHAIN_FROM = { key: 'from', label: 'Chain starts from', options: [['', 'Any state'], ['A', 'Airborne'], ['D', 'Downed'], ['I', 'Injured']] };

  /* ---------- message with Undo ---------- */
  let timer = 0;
  function hideToast() { clearTimeout(timer); $('toast').hidden = true; }
  // before: what pack() returned before the change; leave it out when there is nothing to undo.
  function toast(text, before) {
    clearTimeout(timer);
    const t = $('toast'), open = Array.from(document.querySelectorAll('dialog[open]')).pop();
    (open || document.body).append(t);   // an open dialog covers everything outside it
    t.innerHTML = '<span>' + esc(text) + '</span>' + (before ? '<button type="button">Undo</button>' : '');
    t.hidden = false;
    if (before) t.querySelector('button').onclick = () => { unpack(before); hideToast(); changed(); };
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
    const b = e.target.closest('[data-menu]');
    closeMenus(b);
    if (!b) return;
    const m = $(b.dataset.menu), open = m.hidden;
    m.hidden = !open;
    b.setAttribute('aria-expanded', String(open));
    if (open) { const first = m.querySelector('button:not(:disabled)'); if (first) first.focus(); }
  });
  // Escape closes the menu first and leaves the dialog around it open.
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    const b = document.querySelector('[data-menu][aria-expanded="true"]');
    if (b) { e.preventDefault(); closeMenus(); b.focus(); }
  });

  restore();
  // The page is also open in another tab: follow what is changed there.
  window.addEventListener('storage', e => {
    if (e.key === KEY && !$('picker').open) { restore(); window.dispatchEvent(new CustomEvent('gtchange', { detail: '' })); }
  });

  return {
    $: $, esc: esc, S: S, PLACES: PLACES, MAX_NAME: MAX_NAME, ELEMENT: ELEMENT, ROLE: ROLE, STATE: STATE, CLASS: CLASS, CHAIN_FROM: CHAIN_FROM, types: DATA.types,
    heroes: heroes, weapons: weapons, owners: owners, KEY: KEY,
    typeOf: typeOf, canEquip: canEquip, typesOf: typesOf, gearWords: gearWords,
    pack: pack, unpack: unpack, changed: changed, blankParty: blankParty,
    nameOf: nameOf, titleOf: titleOf, fullName: fullName, byName: byName, weaponName: weaponName, partyName: partyName, plural: plural, finds: finds,
    artOf: artOf, pic: pic, face: face, weaponPic: weaponPic, weaponStats: weaponStats, element: element, role: role, state: state, stars: stars, mark: mark, icon: icon, ICON: ICON, tick: tick,
    filters: filters, fits: fits, chainsFrom: chainsFrom, toast: toast, hideToast: hideToast, closeMenus: closeMenus
  };
})();
