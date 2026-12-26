'use strict';

/* =====================================================================
   One hero: portrait, skills and exclusive weapon

   The address names the open hero (?hero=...), so it can be bookmarked and the Back button closes it.
   ===================================================================== */
(function () {
  const G = window.GT, $ = G.$, S = G.S, esc = G.esc, box = $('detail');
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  let now = null;                        // the open hero
  let kit = 0;                           // which exclusive weapon, for heroes with two
  let form = '';                         // "" standard, "a" ascent, "m" myth
  let look = '';                         // the chosen costume's picture
  let steps = [], opener = null, renaming = false;

  /* ---------- text ---------- */
  const show = v => String(v).split('-').map(x => parseFloat(x.replace(/,/g, '')).toLocaleString('en-US')).join('–');
  const note = t => '<p class="small-note">' + esc(t) + '</p>';
  // What the chosen form changes, under the standard text. up: the change came with ascent, not with the myth form.
  const text = (a, b, up) => (a ? '<p>' + esc(a) + '</p>' : '') + (b ? '<p class="with ' + (up ? 'a' : 'm') + '"><b>With ' + (up ? 'ascent' : 'myth') + '</b> ' + esc(b) + '</p>' : '');
  const skill = (what, name, body) => '<li><p class="kind">' + what + '</p>' + (name ? '<h4>' + esc(name) + '</h4>' : '') + body + '</li>';
  // "Skill Damage +15%" and "+5% shield on battle start" both become a name and a number, shown as a number with its name under it.
  function cells(items) {
    return '<dl class="cells">' + items.map(x => {
      const s = String(x).replace(/ seconds$/, ' s'), after = s.match(/^(.*?)\s+([+-]?\d[\d.,]*%?)$/), before = s.match(/^([+-]\d[\d.,]*%?)\s+(seconds of )?(.+)$/);
      const [name, value] = after ? [after[1], /^\d+$/.test(after[2]) ? show(after[2]) : after[2]] : before ? [before[3][0].toUpperCase() + before[3].slice(1), before[1] + (before[2] ? ' s' : '')] : [s, ''];
      return '<div><dt>' + esc(name) + '</dt>' + (value ? '<dd>' + esc(value) + '</dd>' : '') + '</div>';
    }).join('') + '</dl>';
  }
  const group = (cls, title, items) => items.length ? '<div class="' + cls + '"><h4>' + title + '</h4>' + cells(items) + '</div>' : '';

  function skillsHtml(h, k, my) {
    const asc = form === 'a', up = x => asc || !(k.my && k.my[x]);
    const chain = h.c.filter(c => (c[3] < 0 || c[3] === kit) && c[4] !== (asc ? 'before ascent' : 'after ascent'));
    let out = '';
    if (k.N) out += skill('Normal attack', k.N[0], text(k.N[1], my.N, up('N')));
    if (k.P) out += skill('Special ability', k.P[0], text(k.P[1], my.P, up('P')));
    chain.forEach((c, i) => {
      out += skill('Chain skill', c[2] || (i ? '' : 'Name not found'), '<p class="flow">' + G.state(c[0]) + G.icon('M4 10h12M11.5 5.5 16 10l-4.5 4.5', 16) + '<span class="sr-only">then</span>' + G.state(c[1]) + (c[4] ? ' <small>' + esc(c[4]) + '</small>' : '') + '</p>' + text(k.C, my.C, up('C')));
    });
    if (my.L) out += skill('Leader skill', my.L[0], text(my.L[1]) + note(my.L[2] || 'The bonus lasts 7 s in PvP, 15 s in raids and 240 s elsewhere.'));
    if (k.B) out += skill('Party bonus', '', text(k.B, my.B, up('B')));
    return out ? '<ul class="skills">' + out + '</ul>' : note("This hero's skills aren't known yet.");
  }

  function weaponHtml(h, k, my) {
    const id = h.w[kit];
    if (!id) return note(h.s === 'N' ? 'One-star heroes have no exclusive weapon.' : 'This hero has no exclusive weapon in the game yet.');
    const w = G.weapons[id], g = k.W || {}, m = my.W, myth = form === 'm', s = w.s || [], x = k.K || {};
    const dps = m ? m.dps : g.dps, atk = m ? m.atk : g.atk, lv = m ? m.lv : g.lv;
    let out = '<div class="weapon-top">' + G.weaponPic(id, { myth: myth, level: true }) + '<div><h4>' + esc(G.weaponName(id)) + '</h4><p>' + esc([g.ra ? g.ra + ' ' + g.ty.toLowerCase().replace('-', '\u2011') : 'Exclusive weapon', myth && w.m ? 'myth form' : '', lv && (dps || atk) ? 'level\u00a0' + lv : '', h.w.length > 1 ? (kit ? 'second' : 'first') + ' exclusive weapon' : ''].filter(Boolean).join(', ')) + '</p></div></div>';
    // What the weapon has at that level, in one band. The numbers it gains on top of that are in the sheet at the end.
    const base = (dps ? ['DPS ' + show(dps)] : []).concat(atk ? [G.ELEMENT[h.e] + ' attack ' + show(atk)] : [], (m && m.S) || g.S || []);
    if (base.length) out += '<div class="band">' + cells(base) + '</div>';
    if (myth && !m && dps) out += note("The myth-level values for this weapon aren't known yet.");
    const list = [];
    if (s[0] || s[1] || x.x) {
      const facts = [x.d ? x.d + '% DPS damage' : '', x.cd ? x.cd + ' s cooldown' : '', x.d && x.lv ? 'at skill level ' + x.lv : ''].filter(Boolean);
      list.push(skill('Weapon skill', s[1] || 'Name not found', (s[0] ? '<p class="flow">Causes ' + G.state(s[0]) + '</p>' : note('Not known which state it causes.')) + text(x.x) + (facts.length ? '<p class="facts">' + facts.map(f => '<span>' + esc(f) + '</span>').join('') + '</p>' : '')));
    }
    if (k.X) list.push(skill('Exclusive effect', '', text(k.X)));
    if (list.length) out += '<ul class="skills">' + list.join('') + '</ul>';
    // Always three main options with one sub-option, and three engravings with one limit break, so the sheet has no holes.
    const limit = (m && m.M) || g.M, options = g.O || [];
    const sheet = group('wide', 'Main options', options.slice(0, 3)) + group('', 'Sub-option', options.slice(3))
      + group('limit', 'Max limit break' + (m && !m.M ? ' (standard)' : ''), limit ? [limit] : []) + group('wide engraving', 'Engraving', g.E || []);
    return '<div class="weapon">' + out + (sheet ? '<div class="sheet">' + sheet + '</div>' : '') + '</div>';
  }

  /* ---------- the view ---------- */
  const seg = (label, key, items, cur) => '<div class="field"><span aria-hidden="true">' + label + '</span><div class="seg" role="group" aria-label="' + label + '">'
    + items.map(([v, n]) => '<button type="button" data-set="' + key + '" data-v="' + v + '" class="' + (String(v) === String(cur) ? 'on' : '') + '" aria-pressed="' + (String(v) === String(cur)) + '">' + esc(n) + '</button>').join('') + '</div></div>';
  const ownButton = (kind, id, what, who) => '<button type="button" class="btn own" data-own="' + kind + '" data-id="' + id + '" aria-pressed="' + (kind === 'hero' ? S.heroes : S.weapons).has(id) + '" aria-label="' + esc(who) + ': owned"><span class="tickbox">' + G.icon(G.ICON.tick, 14) + '</span>' + what + '</button>';

  function draw() {
    const h = G.heroes.get(now), k = h.k[kit] || h.k[0] || {};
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
      + '<div class="d-name">' + (renaming
        ? '<form id="dRename"><label class="field">Your name for this hero<input type="text" id="dNewName" maxlength="' + G.MAX_NAME + '" value="' + esc(name) + '" placeholder="' + esc(h.n) + '" autocomplete="off"></label><button class="btn primary" type="submit">Save name</button><button class="btn" type="button" data-unname>Cancel</button></form>'
        : (title ? '<p class="title">' + esc(title) + '</p>' : '') + '<h2 id="dName">' + esc(name) + '</h2><button class="icon-btn quiet" type="button" data-name aria-label="Change the name" title="Change the name">' + G.icon(G.ICON.pen, 18) + '</button>') + '</div>'
      + '<p class="tags">' + G.stars(h) + G.mark(h) + '<span class="tag">' + G.element(h) + '<span aria-hidden="true">' + G.ELEMENT[h.e] + '</span></span><span class="tag">' + G.role(h) + '<span aria-hidden="true">' + G.ROLE[h.r] + '</span></span><span class="tag plain">' + G.CLASS[h.s][0] + '</span></p>'
      + '<p class="fit"><span>Compatible equipment:</span> ' + G.gearWords(h.u) + '</p>'
      + '<div class="d-acts">' + ownButton('hero', now, 'Hero owned', G.fullName(now)) + (wid ? ownButton('weapon', wid, 'Weapon owned', G.weaponName(wid)) : '')
      + '<div class="menu-wrap"><button class="btn primary" type="button" data-menu="dParties" aria-expanded="false" aria-controls="dParties">' + G.icon(G.ICON.plus, 16) + 'Add to party</button><div class="menu" id="dParties" hidden>' + partyMenu() + '</div></div></div>'
      + (forms.length > 1 || wid ? '<div class="d-forms">' + (forms.length > 1 ? seg('Form', 'form', forms, form) : '') + (h.w.length > 1 ? seg('Exclusive weapon', 'kit', h.w.map((w, i) => [i, G.weaponName(w)]), kit) : '')
        + (wid ? '<button type="button" class="d-jump" data-jump>' + G.weaponPic(wid, { myth: form === 'm' }) + '<span><small>Exclusive weapon</small><b>' + esc(G.weaponName(wid)) + '</b></span>' + G.icon('M10 4.5v11M5.5 11 10 15.5l4.5-4.5', 16) + '</button>' : '') + '</div>' : '')
      + (form === 'a' && !k.as ? note("Shows the ascent portrait. The skills are the same as in Standard, because it isn't known what ascent changes.") : '')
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
  const url = id => location.pathname + (id ? '?hero=' + id : '') + location.hash;
  function put(how, id) { try { history[how + 'State'](id ? { hero: id } : null, '', url(id)); } catch (e) { /* some browsers refuse this for a page opened from a folder */ } }

  function open(id, weapon, myth) {
    const h = G.heroes.get(id);
    now = id; form = myth && h.m ? 'm' : ''; look = ''; renaming = false;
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
    const id = new URLSearchParams(location.search).get('hero');
    if (id && G.heroes.has(id)) { if (id !== now || !box.open) open(id, location.hash === '#weapons' ? G.heroes.get(id).w[0] : ''); } else if (box.open) shut();
  }

  box.addEventListener('cancel', e => {
    e.preventDefault();
    if (box.classList.contains('zoom')) { box.classList.remove('zoom'); label(); wake(); } else close();
  });
  box.addEventListener('close', () => { if (want) close(); });   // closed by the browser itself, such as the Back gesture on a phone
  box.addEventListener('keydown', e => {
    if (e.target.matches('input, select') || e.altKey || e.ctrlKey || e.metaKey) return;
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
    else if ('name' in d) { renaming = true; draw(); $('dNewName').select(); }
    else if ('unname' in d) { renaming = false; draw(); box.querySelector('[data-name]').focus(); }
    else if ('set' in d) {
      if (d.set === 'form') { form = d.v; look = ''; } else if (d.set === 'look') look = d.v; else kit = +d.v;
      draw();
      box.querySelector('[data-set="' + d.set + '"][data-v="' + d.v + '"]').focus({ preventScroll: true });
    }
  });
  box.addEventListener('submit', e => {
    e.preventDefault();
    const v = $('dNewName').value.trim(), before = G.pack();
    if (v && v !== G.heroes.get(now).n) S.names[now] = v; else delete S.names[now];   // an empty box brings the first name back
    renaming = false;
    G.changed();
    box.querySelector('[data-name]').focus();
    if (JSON.stringify(before.names) !== JSON.stringify(S.names)) G.toast('Name saved: ' + G.nameOf(now) + '.', before);
  });
  window.addEventListener('gtchange', e => { if (box.open && now && !e.detail) draw(); });
  window.addEventListener('popstate', fromAddress);
  fromAddress();
})();
