'use strict';

/* =====================================================================
   Four heroes with their weapons, for the Parties tab and the Raid tab: whether the chain skills connect, what the four add up to, moving a hero
   to another place, and the window to choose a hero, a weapon or another item in.

   A party is anything with "slots": four places, each null or { h: hero, w: weapon, ... }.
   ===================================================================== */
(function () {
  const G = window.GT, $ = G.$, S = G.S, esc = G.esc, Spoiler = G.spoiler, Chain = window.GTChain, dlg = $('picker');

  const misfit = s => !!s.w && !G.canEquip(s.h, s.w);   // only in parties saved before the page knew what a hero can equip
  const members = p => p.slots.map(s => s && { hero: G.heroes.get(s.h), weapon: s.w, fits: !misfit(s) });
  const check = p => Chain.check(members(p), G.weapons);
  // Their exclusive weapon; the owned one when there are two.
  const firstWeapon = id => { const w = G.heroes.get(id).w; return w.find(x => S.weapons.has(x)) || w[0] || null; };
  const other = id => G.pairs[id].find(x => x !== G.as(id));   // Mei, while Fei is shown
  const placeName = i => i ? 'Hero ' + (i + 1) : 'Leader';
  const tracking = () => S.heroes.size + S.weapons.size > 0;   // without a collection there is nothing to say about owning
  const and = (a, word) => a.length > 1 ? a.slice(0, -1).join(', ') + ' ' + word + ' ' + a[a.length - 1] : a[0] || '';

  /* ---------- what the party adds up to ---------- */
  function summary(p) {
    const s = p.slots.filter(Boolean);
    const wrong = s.filter(misfit).map(x => '<p class="badge err">' + esc(G.nameOf(x.h)) + " can't equip " + esc(G.weaponName(x.w)) + '</p>').join('');
    if (!s.length || !tracking()) return wrong;
    const h = s.filter(x => !S.heroes.has(x.h)).length;
    const w = new Set(s.filter(x => x.w && G.owners[x.w] && !S.weapons.has(x.w)).map(x => x.w)).size;
    if (!h && !w) return wrong + '<p class="badge ok">You own everything in this party</p>';
    return wrong + '<p class="badge warn">Still missing: ' + and([h && G.plural(h, 'hero', 'heroes'), w && G.plural(w, 'weapon')].filter(Boolean), 'and') + '</p>';
  }

  // id: a word for the ids of the headings
  // best: with the heroes and the weapon in their highest form, whatever the switch for myth forms says.
  function chainHtml(p, id, best) {
    const r = check(p), here = p.slots.filter(Boolean).map(s => s.h), lead = p.slots[0];
    // Two different heroes can have the same name: those get their title as well.
    const call = id => esc(here.filter(x => G.nameOf(x) === G.nameOf(id)).length > 1 ? G.fullName(id) : G.nameOf(id));
    const without = r.without.length ? '<p class="small-note">' + and(r.without.map(call), 'and') + (r.without.length > 1 ? ' have' : ' has') + ' no chain skill.</p>' : '';
    const panel = (badge, body) => '<section class="panel chain-panel" aria-labelledby="' + id + 'Chain"><div class="panel-head"><h2 id="' + id + 'Chain">Chain skills</h2>' + badge + '</div>' + body + '</section>';
    const say = t => panel('', '<p>' + t + '</p>' + without);

    if (r.result === 'empty') return say('Choose at least two heroes to see whether their chain skills connect.');
    if (r.result === 'few') return say('There are not enough chain skills in this party to connect.');
    if (r.result === 'leader') return say('Choose the leader to see how the chain runs. It starts with their weapon skill.');
    if (r.result === 'unarmed') return say(call(lead.h) + ' leads without a weapon, so no weapon skill starts the chain.');
    if (r.result === 'misfit') return say(call(lead.h) + " can't equip " + esc(G.weaponName(lead.w)) + ', so no weapon skill starts the chain.');
    if (r.result === 'unknown') {
      return panel('', "<p>It isn't known which state " + call(lead.h) + "'s weapon causes. For each state, this many would connect:</p><ul class=\"guess\">"
        + r.byState.map(([s, n]) => '<li>' + G.state(s) + '<b>' + n + ' of ' + r.total + '</b></li>').join('') + '</ul>' + without);
    }
    const n = r.run.length, all = n === r.total, skill = G.weapons[lead.w].s;
    const badge = '<span class="badge ' + (all ? 'ok' : n ? 'warn' : 'err') + '">' + (all ? (n === 2 ? 'Both connect' : 'All ' + n + ' connect') : n + ' of ' + r.total + ' connect') + '</span>';
    const node = (pic, small, big, to) => '<li>' + pic + '<span class="who"><small>' + small + '</small><b>' + big + '</b></span><span class="to">' + G.state(to) + '</span></li>';
    const ifs = r.run.filter(x => x.unsure).map(x => x.unsure === 'from' ? call(x.id) + "'s chain skill starts from " + G.STATE[x.from] : call(x.id) + ' is ascended');
    return panel(badge, '<ol class="chain">' + node(G.weaponPic(lead.w, { myth: best || S.myth }), call(lead.h) + "'s weapon skill", esc(skill[1] || 'Weapon skill'), r.start)
      + r.run.map(x => node(G.face(x.id, best && 'best'), call(x.id), esc(x.name || 'Chain skill'), x.to)).join('') + '</ol>'
      + (ifs.length ? '<p class="small-note">This holds if ' + and(ifs, 'and') + '.</p>' : '')
      + (r.left.length ? '<p class="small-note">Left out: ' + r.left.map(x => call(x.id) + ' (starts from ' + x.needs.map(s => G.STATE[s]).join(' or ') + ')').join(', ') + '.</p>' : '') + without);
  }

  // What ascent or the myth form makes of a party buff.
  function inForm(from, to, form) {
    if (!to) return '';
    // The buff itself stands above, so it's repeated only to show a number that changes in it.
    const added = to.startsWith(from) && to.slice(from.length).match(/^\{\+[\s/]*([^{}]*)\}$/);
    return '<p class="up-' + form + '">' + G.texts.via(form, form === 'a' ? 'Ascent' : 'Myth') + ' ' + (added ? G.texts.mark('', added[1]) : G.texts.line(to)) + '</p>';
  }
  function bonusHtml(p, id, best) {
    const rows = p.slots.filter(Boolean).map(s => {
      const h = G.heroes.get(s.h), k = h.k[Math.max(0, h.w.indexOf(s.w))] || h.k[0] || {}, my = k.my && k.my.B, as = k.as && k.as.B;
      if (!k.B && !my && !as) return '';
      return '<li>' + G.face(s.h, best && 'best') + '<div><b>' + esc(k.B || 'Not known') + '</b><small>' + esc(G.nameOf(s.h)) + '</small>' + inForm(k.B, as, 'a') + inForm(k.B, my, 'm') + '</div></li>';
    }).join('');
    return rows ? '<section class="panel" aria-labelledby="' + id + 'Buffs"><div class="panel-head"><h2 id="' + id + 'Buffs">Party buffs</h2></div><ul class="bonus">' + rows + '</ul></section>' : '';
  }

  /* ---------- moving ---------- */
  const swap = (slots, a, b) => { const x = slots[a]; slots[a] = slots[b]; slots[b] = x; };
  // The arrow to go on moving in the same direction, or at the last place the one back.
  const arrow = (view, i, dir) => { const s = view.querySelectorAll('.slot')[i]; return s.querySelector('[data-dir="' + dir + '"]:not(:disabled)') || s.querySelector('[data-dir]:not(:disabled)'); };
  // Dragging a hero onto another place swaps the two. The arrow buttons do the same without dragging.
  // slots(): the four places on screen. done(): after two were swapped
  function dragging(view, slots, done) {
    let drag = -1;
    const over = e => e.target.closest && e.target.closest('.slot');
    const unmark = () => view.querySelectorAll('.drop').forEach(x => x.classList.remove('drop'));
    view.addEventListener('dragstart', e => { const s = over(e); if (!s) return; drag = +s.dataset.place; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', G.nameOf(slots()[drag].h)); });
    view.addEventListener('dragover', e => { const s = over(e); if (drag < 0 || !s) return; e.preventDefault(); if (!s.classList.contains('drop')) { unmark(); if (+s.dataset.place !== drag) s.classList.add('drop'); } });
    view.addEventListener('drop', e => { const s = over(e); if (drag < 0 || !s) return; e.preventDefault(); const to = +s.dataset.place; if (to !== drag) { swap(slots(), drag, to); done(); } drag = -1; });
    view.addEventListener('dragend', () => { drag = -1; unmark(); });
  }

  /* ---------- choosing a hero or a weapon ---------- */
  // at.go: opened from an empty place, so it goes on to the next empty one until the party is full
  // at.host, who opened it: slots() the four places, changed() after a choice, closed(kind, place) once the window is gone, make(hero, weapon) a new
  // entry for a place, and best: true to show every hero and weapon in the highest form
  let at = null;
  const heroHost = document.createElement('div'), armHost = document.createElement('div'), itemHost = document.createElement('div');
  $('pkFilters').append(heroHost, armHost, itemHost);
  const slots = () => at.host.slots();
  const redraw = () => { drawPicker(); $('pkList').scrollTop = 0; };
  const RANK = { U: 0, C: 1, A: 2, R: 3, N: 4 };
  const heroPick = G.filters(heroHost, {
    id: 'ph', hint: 'Hero, weapon or skill',
    groups: G.heroGroups([{ key: 'have', label: 'Your collection', options: [['yes', 'Owned'], ['no', 'Not owned']] }, { key: 'next', label: 'This party', options: [['next', 'Extends the chain']] }]),
    sort: [['own', 'Owned first'], ['name', 'Name'], ['rank', 'Rarity']]
  }, redraw);
  const armPick = G.filters(armHost, {
    id: 'pw', hint: 'Weapon, hero or skill',
    groups: [{ key: 'kind', label: 'Weapons', options: [['yes', 'Exclusive, owned'], ['no', 'Exclusive, not owned'], ['o', 'Ordinary']] },
      { key: 'causes', label: 'Skill causes', options: G.STATES }, { key: 'type', label: 'Type', wide: true, options: [] }]
  }, redraw);

  const itemPick = G.filters(itemHost, { id: 'pi', hint: 'Name', groups: [{ key: 'rate', label: 'Rarity', wide: true, options: [] }] }, redraw);
  const filterOf = () => ({ hero: heroPick, weapon: armPick })[at.kind] || itemPick;

  // kind: "hero", "weapon", or another word for one of "items": { title, note, none: words for no choice, now: the chosen one,
  // options: [[id, name, rarity, its words, picture]], take(id) }
  function pick(kind, i, host, items) {
    at = { kind: kind, place: i, host: host, items: items, go: kind === 'hero' && !host.slots()[i] };
    heroHost.hidden = kind !== 'hero'; armHost.hidden = kind !== 'weapon'; itemHost.hidden = !items;
    if (kind === 'weapon') {
      const types = G.typesOf(slots()[i].h);
      armPick.setOptions('type', types.length > 1 ? types.map(t => [t, G.types[t]]) : []);
    }
    if (items) itemPick.setOptions('rate', Array.from(new Map(items.options.map(o => [o[2], o[3] || 'Not known']))).sort((a, b) => rate(a[0]) - rate(b[0])));
    filterOf().reset();
    G.hideToast();
    drawPicker();
    dlg.showModal();
    $('pkList').scrollTop = 0;
    // On a touch screen the search box would bring up the keyboard and cover the list.
    if (window.matchMedia('(pointer: coarse)').matches) $('pkList').focus(); else filterOf().search.focus();
  }

  // How many chain skills connect with this hero, or nobody, in the open place.
  function reach(id) {
    const four = slots().slice(), lead = four[0], skill = lead && lead.w && G.weapons[lead.w].s;
    if (!skill || !skill[0] || misfit(lead)) return 0;
    four[at.place] = id ? { h: id, w: firstWeapon(id) } : null;
    return Chain.longest(skill[0], members({ slots: four }).filter(Boolean)).length;
  }

  function drawPicker() {
    const four = slots(), i = at.place, say = (title, note) => { $('pkTitle').textContent = title; $('pkNote').textContent = note || ''; $('pkNote').hidden = !note; $('pkTray').hidden = true; };
    if (at.items) { say(at.items.title, at.items.note); $('pkList').innerHTML = itemList(at.items); return; }
    if (at.kind === 'weapon') { say('Weapon for ' + G.fullName(four[i].h), 'Only weapons this hero can equip: ' + G.gearWords(G.typesOf(four[i].h))); $('pkList').innerHTML = weaponList(four[i]); return; }
    $('pkNote').hidden = true;
    $('pkTitle').textContent = i ? 'Choose hero ' + (i + 1) : 'Choose the leader';
    $('pkTray').hidden = false;
    $('pkTray').innerHTML = four.map((s, k) => '<button type="button" data-tray="' + k + '" aria-pressed="' + (k === i) + '" aria-label="' + placeName(k) + ': ' + (s ? esc(G.fullName(s.h)) : 'empty') + '">' + (s ? G.face(s.h, at.host.best && 'best') : '<i>' + (k + 1) + '</i>') + '<span>' + (s ? esc(G.nameOf(s.h)) : placeName(k)) + '</span></button>').join('');

    const f = heroPick.state, base = i ? reach(null) : 0, longer = id => i > 0 && !four.some(s => s && s.h === id) && reach(id) > base;
    const HAS = { yes: h => S.heroes.has(h.id), no: h => !S.heroes.has(h.id) };
    const SORT = { own: (a, b) => S.heroes.has(b.id) - S.heroes.has(a.id), name: () => 0, rank: (a, b) => RANK[a.s] - RANK[b.s] || !!b.m - !!a.m };
    const veiled = heroPick.blank() ? Spoiler.covers() : [];
    const ids = G.roster.filter(h => !Spoiler.covered(h.id) && G.fits(h, f) && G.any(f.have, v => HAS[v](h)) && G.any(f.next, () => longer(h.id)))
      .sort((a, b) => SORT[f.sort](a, b) || G.byName(a.id, b.id));
    heroPick.found(G.plural(ids.length, 'hero', 'heroes'));
    $('pkList').innerHTML = ids.length ? '<ul class="hero-grid small">' + ids.map(h => {
      const k = four.findIndex(s => s && s.h === h.id), own = S.heroes.has(h.id), link = longer(h.id);
      return '<li class="hero-card card-item cls-' + (h.s === 'U' && h.m ? 'M' : h.s) + (own ? ' owned' : '') + (k >= 0 ? ' chosen' : '') + '"><button type="button" data-pick="' + h.id + '" aria-pressed="' + (k >= 0) + '">'
        + '<img src="' + G.pic('card', G.artOf(h, at.host.best ? 'best' : S.myth && h.m ? 'm' : '')) + '" width="360" height="480" alt="" loading="lazy" decoding="async"><span class="signs">' + G.element(h) + G.role(h) + '</span>'
        + (k >= 0 ? '<span class="place">' + placeName(k) + '</span>' : link ? '<span class="place chains">' + G.icon(G.ICON.link, 14) + 'Chains</span>' : '')
        + '<span class="cap">' + G.stars(h) + G.buffMark(h, f.buff) + '<b>' + esc(G.listName(h.id)) + '</b>' + (G.listTitle(h.id) ? '<small>' + esc(G.listTitle(h.id)) + '</small>' : '') + (own ? '<span class="sr-only">, owned</span>' : '') + '</span></button></li>';
    }).join('') + veiled.map(Spoiler.heroCard).join('') + '</ul>' : '<p class="nothing">No hero matches. Try a shorter word or clear the filters.</p>';
    Spoiler.freshen($('pkList'));
  }

  function weaponList(s) {
    const f = armPick.state, own = G.heroes.get(s.h).w, many = G.typesOf(s.h).length > 1, plain = armPick.blank();
    const hit = w => {
      const W = G.weapons[w], x = !!G.owners[w];
      if (!G.canEquip(s.h, w)) return false;
      if (!G.any(f.causes, v => !!W.s && W.s[0] === v) || !G.any(f.type, v => v === G.typeOf(w)) || !G.any(f.kind, v => v === (!x ? 'o' : S.weapons.has(w) ? 'yes' : 'no'))) return false;
      return !f.q || (x ? G.owners[w].some(id => G.finds(id, f.q)) : f.q.toLowerCase().split(/\s+/).every(t => W.n.toLowerCase().includes(t)));
    };
    const row = w => {
      const W = G.weapons[w], x = G.owners[w];
      return '<li><button type="button" class="pick' + (x && !S.weapons.has(w) ? ' missing' : '') + '" data-pick="' + w + '" aria-pressed="' + (s.w === w) + '">' + G.weaponPic(w, { myth: at.host.best || S.myth, worn: s.w === w }) + '<span class="what"><b>' + esc(G.weaponName(w)) + '</b>'
        + (x ? '<small>' + esc(x.map(G.listName).join(' / ')) + (many ? ', ' + G.types[G.typeOf(w)].toLowerCase() : '') + '</small>' : '') + (W.s && W.s[0] ? G.state(W.s[0]) : '') + (x && S.weapons.has(w) ? '<small class="have">Owned</small>' : '') + '</span></button></li>';
    };
    const group = (title, items) => items.length ? '<h3>' + title + '</h3><ul class="pick-grid">' + items.map(row).join('') + '</ul>' : '';
    const byWord = (a, b) => G.weaponName(a).localeCompare(G.weaponName(b)), all = Object.keys(G.weapons).filter(w => hit(w) && !(plain && own.includes(w)) && !Spoiler.coveredWeapon(w)).sort(byWord);   // a covered weapon among those that fit would tell its type
    armPick.found(G.plural(all.length + (plain ? own.length : 0), 'weapon'));
    let out = plain ? group('Made for ' + esc(G.nameOf(s.h)), own) + '<ul class="pick-grid"><li><button type="button" class="pick" data-pick="" aria-pressed="' + !s.w + '"><span class="gear none"></span><span class="what"><b>No weapon</b></span></button></li></ul>' : '';
    out += group(plain ? "Other heroes' exclusive weapons" : 'Exclusive weapons', all.filter(w => G.owners[w]));
    Object.entries(G.types).forEach(([t, n]) => { out += group(n, all.filter(w => G.weapons[w].t === t)); });
    return out || '<p class="nothing">None of the weapons ' + esc(G.nameOf(s.h)) + ' can equip match. Try a shorter word or clear the filters.</p>';
  }

  const RATE = 'ELURN?', rate = q => RATE.indexOf(q);   // best first, and "?" last: the ones whose rarity isn't known
  function itemList(x) {
    const f = itemPick.state, words = f.q.toLowerCase().split(/\s+/);
    const some = x.options.filter(o => G.any(f.rate, v => v === o[2]) && words.every(w => o[1].toLowerCase().includes(w))).sort((a, b) => rate(a[2]) - rate(b[2]) || a[1].localeCompare(b[1]));
    itemPick.found(G.plural(some.length, 'item'));
    const row = (id, pic, name, word) => '<li><button type="button" class="pick" data-pick="' + id + '" aria-pressed="' + (x.now === id) + '">' + pic + '<span class="what"><b>' + esc(name) + '</b>' + (word ? '<small>' + word + '</small>' : '') + '</span></button></li>';
    return some.length ? '<ul class="pick-grid goods">' + (itemPick.blank() ? row('', '<span class="gear none"></span>', x.none) : '') + some.map(o => row(o[0], o[4], o[1], o[3])).join('') + '</ul>' : '<p class="nothing">Nothing matches. Try a shorter word or clear the filters.</p>';
  }

  $('pkList').addEventListener('click', e => {
    const b = e.target.closest('[data-pick]');
    if (!b) return;
    const four = slots(), id = b.dataset.pick, i = at.place;
    if (at.items) { at.items.take(id); at.host.changed(); return dlg.close(); }
    if (at.kind === 'weapon') { four[i].w = id || null; at.host.changed(); return dlg.close(); }
    const k = four.findIndex(s => s && s.h === id);
    let next = -1;
    if (at.go && k >= 0) {               // tapping a chosen hero again takes them out
      four[k] = null; next = k;
      $('pkLive').textContent = G.nameOf(id) + ' removed.';
    } else {
      if (k >= 0) swap(four, k, i); else four[i] = at.host.make ? at.host.make(id, firstWeapon(id)) : { h: id, w: firstWeapon(id) };
      if (at.go) { next = four.findIndex((s, j) => !s && j > i); if (next < 0) next = four.findIndex(s => !s); }
      $('pkLive').textContent = G.nameOf(id) + ' chosen.' + (next >= 0 ? ' Next: ' + placeName(next) + '.' : '');
    }
    at.host.changed();
    if (next < 0) return dlg.close();
    at.place = next;
    const y = $('pkList').scrollTop;
    drawPicker();
    $('pkList').scrollTop = y;
    const again = $('pkList').querySelector('[data-pick="' + id + '"]');
    if (again) again.focus({ preventScroll: true });
  });
  $('pkTray').addEventListener('click', e => {
    const b = e.target.closest('[data-tray]');
    if (!b) return;
    at.place = +b.dataset.tray; at.go = !slots()[at.place];
    drawPicker();
    $('pkTray').querySelector('[data-tray="' + at.place + '"]').focus();
  });
  $('pkClose').addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', () => at.host.closed(at.kind, at.place));
  // A spoiler can come off while the window is open.
  window.addEventListener('gtchange', e => { if (e.detail === 'spoiler' && dlg.open) { const y = $('pkList').scrollTop; drawPicker(); $('pkList').scrollTop = y; } });

  G.team = { misfit: misfit, firstWeapon: firstWeapon, other: other, placeName: placeName, tracking: tracking, and: and, summary: summary, chainHtml: chainHtml, bonusHtml: bonusHtml, swap: swap, arrow: arrow, dragging: dragging, pick: pick };
})();

