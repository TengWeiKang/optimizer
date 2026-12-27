'use strict';

/* =====================================================================
   Parties: four heroes with their weapons, and whether their chain skills connect
   ===================================================================== */
(function () {
  const G = window.GT, $ = G.$, S = G.S, esc = G.esc, Spoiler = G.spoiler, Chain = window.GTChain, view = $('partyView'), dlg = $('picker');
  let cur = 0;                           // the party on screen

  const party = () => S.parties[cur];
  const misfit = s => !!s.w && !G.canEquip(s.h, s.w);   // only in parties saved before the page knew what a hero can equip
  const members = p => p.slots.map(s => s && { hero: G.heroes.get(s.h), weapon: s.w, fits: !misfit(s) });
  const check = p => Chain.check(members(p), G.weapons);
  // Their exclusive weapon; the owned one when there are two.
  const firstWeapon = id => { const w = G.heroes.get(id).w; return w.find(x => S.weapons.has(x)) || w[0] || null; };
  const other = id => G.pairs[id].find(x => x !== G.as(id));   // Mei, while Fei is shown
  const placeName = i => i ? 'Hero ' + (i + 1) : 'Leader';
  const tracking = () => S.heroes.size + S.weapons.size > 0;   // without a collection there is nothing to say about owning
  const and = (a, word) => a.length > 1 ? a.slice(0, -1).join(', ') + ' ' + word + ' ' + a[a.length - 1] : a[0] || '';

  /* ---------- the list of parties ---------- */
  function drawTabs() {
    $('partyTabs').innerHTML = S.parties.map((p, i) => '<button type="button" class="party-tab" data-party="' + i + '" aria-pressed="' + (i === cur) + '"><b>' + esc(G.partyName(i)) + '</b><span class="mini">'
      + p.slots.map(s => s ? G.face(s.h) : '<i></i>').join('') + '</span></button>').join('')
      + '<button type="button" class="party-tab new" data-party="new">' + G.icon(G.ICON.plus, 18) + 'New party</button>';
  }

  /* ---------- one place ---------- */
  function slotHtml(s, i) {
    if (!s) return '<li class="slot empty" data-place="' + i + '"><button type="button" class="slot-add" data-do="hero" data-place="' + i + '"><span class="plus">' + G.icon(G.ICON.plus, 26) + '</span><b>' + (i ? 'Add hero ' + (i + 1) : 'Choose the leader') + '</b>' + (i ? '' : '<small>Their weapon skill starts the chain</small>') + '</button></li>';
    const h = G.heroes.get(s.h), name = G.nameOf(s.h), w = s.w, own = S.heroes.has(s.h), wOwn = !w || !G.owners[w] || S.weapons.has(w), skill = w && G.weapons[w].s, wrong = misfit(s);
    const move = (dir, word) => '<button type="button" class="icon-btn" data-do="move" data-dir="' + dir + '" data-place="' + i + '" aria-label="Move ' + esc(name) + ' ' + word + '" title="Move ' + word + '"' + (i + dir < 0 || i + dir >= G.PLACES ? ' disabled' : '') + '>' + G.icon(G.ICON[dir < 0 ? 'left' : 'right'], 18) + '</button>';
    return '<li class="slot tint-' + h.e + (tracking() && !own ? ' missing' : '') + '" data-place="' + i + '" draggable="true">'
      + '<div class="slot-art"><button type="button" class="slot-hero" data-do="hero" data-place="' + i + '" aria-label="' + placeName(i) + ': ' + esc(G.fullName(s.h)) + '. Choose another hero">'
      + '<img src="' + G.pic('card', G.artOf(h, S.myth && h.m ? 'm' : '')) + '" width="360" height="480" alt="" decoding="async" draggable="false">'
      + '<span class="signs">' + G.element(h) + G.role(h) + '</span><span class="cap">' + G.stars(h) + '<b>' + esc(name) + '</b>' + (tracking() && !own ? '<small class="lack">Not owned</small>' : G.titleOf(s.h) ? '<small>' + esc(G.titleOf(s.h)) + '</small>' : '') + '</span></button>'
      + '<span class="place">' + placeName(i) + '</span>'
      + '<button type="button" class="icon-btn slot-x" data-do="clear" data-place="' + i + '" aria-label="Remove ' + esc(name) + '" title="Remove">' + G.icon(G.ICON.close, 16) + '</button>'
      + (G.pairs[s.h] ? '<button type="button" class="slot-swap" data-do="look" data-place="' + i + '" aria-label="Switch to ' + esc(G.ownName(other(s.h))) + '" title="Switch to ' + esc(G.ownName(other(s.h))) + '">' + G.icon(G.ICON.swap, 16) + esc(G.lookName(other(s.h))) + '</button>' : '') + '</div>'
      + '<button type="button" class="slot-weapon" data-do="weapon" data-place="' + i + '" aria-label="Weapon of ' + esc(name) + ': ' + (w ? esc(G.weaponName(w)) : 'none') + (wrong ? ", which they can't equip" : '') + '. Choose another weapon">'
      + (w ? G.weaponPic(w, { myth: S.myth }) + '<span class="what"><b>' + esc(G.weaponName(w)) + '</b>' + (skill && skill[0] ? G.state(skill[0]) : '') + (wrong ? '<small class="lack bad">Can\'t equip this ' + G.types[G.typeOf(w)].toLowerCase() + '</small>' : tracking() && !wOwn ? '<small class="lack">Not owned</small>' : G.owners[w] && !h.w.includes(w) ? '<small>Made for ' + esc(G.owners[w].map(G.listName).join(' / ')) + '</small>' : G.owners[w] ? '' : '<small>Ordinary weapon</small>') + '</span>'
        : '<span class="gear none">' + G.icon(G.ICON.plus, 20) + '</span><span class="what"><b>No weapon</b><small>Choose one</small></span>') + '</button>'
      + '<div class="slot-tools">' + move(-1, 'left') + '<button type="button" class="btn small" data-do="details" data-place="' + i + '">Details</button>' + move(1, 'right') + '</div></li>';
  }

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

  function chainHtml(p) {
    const r = check(p), here = p.slots.filter(Boolean).map(s => s.h), lead = p.slots[0];
    // Two different heroes can have the same name: those get their title as well.
    const call = id => esc(here.filter(x => G.nameOf(x) === G.nameOf(id)).length > 1 ? G.fullName(id) : G.nameOf(id));
    const without = r.without.length ? '<p class="small-note">' + and(r.without.map(call), 'and') + (r.without.length > 1 ? ' have' : ' has') + ' no chain skill.</p>' : '';
    const panel = (badge, body) => '<section class="panel chain-panel" aria-labelledby="chainTitle"><div class="panel-head"><h2 id="chainTitle">Chain skills</h2>' + badge + '</div>' + body + '</section>';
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
    return panel(badge, '<ol class="chain">' + node(G.weaponPic(lead.w, { myth: S.myth }), call(lead.h) + "'s weapon skill", esc(skill[1] || 'Weapon skill'), r.start)
      + r.run.map(x => node(G.face(x.id), call(x.id), esc(x.name || 'Chain skill'), x.to)).join('') + '</ol>'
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
  function bonusHtml(p) {
    const rows = p.slots.filter(Boolean).map(s => {
      const h = G.heroes.get(s.h), k = h.k[Math.max(0, h.w.indexOf(s.w))] || h.k[0] || {}, my = k.my && k.my.B, as = k.as && k.as.B;
      if (!k.B && !my && !as) return '';
      return '<li>' + G.face(s.h) + '<div><b>' + esc(k.B || 'Not known') + '</b><small>' + esc(G.nameOf(s.h)) + '</small>' + inForm(k.B, as, 'a') + inForm(k.B, my, 'm') + '</div></li>';
    }).join('');
    return rows ? '<section class="panel" aria-labelledby="bonusTitle"><div class="panel-head"><h2 id="bonusTitle">Party buffs</h2></div><ul class="bonus">' + rows + '</ul></section>' : '';
  }

  function draw() {
    cur = Math.min(cur, S.parties.length - 1);
    drawTabs();
    const p = party();
    view.innerHTML = '<section class="party" aria-label="' + esc(G.partyName(cur)) + '"><div class="party-head"><label class="field">Party name<input type="text" data-pname maxlength="' + G.MAX_NAME + '" placeholder="Party ' + (cur + 1) + '" value="' + esc(p.name) + '" autocomplete="off"></label>'
      + summary(p) + '<div class="row"><button type="button" class="btn" data-do="copy">' + G.icon(G.ICON.copy, 18) + 'Duplicate</button><button type="button" class="btn" data-do="delete">' + G.icon(G.ICON.bin, 18) + 'Delete</button></div></div>'
      + '<ol class="slots">' + p.slots.map(slotHtml).join('') + '</ol><div class="party-more">' + chainHtml(p) + bonusHtml(p) + '</div></section>';
  }
  function changed(text, before) { G.changed('slots'); draw(); if (text) G.toast(text, before); else G.hideToast(); }
  const focus = (what, i) => { const b = view.querySelector('[data-do="' + what + '"][data-place="' + i + '"]:not(:disabled)') || view.querySelector('[data-do="hero"][data-place="' + i + '"]'); if (b) b.focus(); };
  function swap(a, b) { const s = party().slots, x = s[a]; s[a] = s[b]; s[b] = x; }

  /* ---------- changing a party ---------- */
  $('partyTabs').addEventListener('click', e => {
    const b = e.target.closest('[data-party]');
    if (!b) return;
    if (b.dataset.party === 'new') { cur = S.parties.push(G.blankParty()) - 1; changed(); focus('hero', 0); } else {
      cur = +b.dataset.party;
      draw();
      $('partyTabs').querySelector('[data-party="' + cur + '"]').focus();
    }
    const on = $('partyTabs').querySelector('[aria-pressed="true"]');
    on.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
  view.addEventListener('input', e => {
    if (!('pname' in e.target.dataset)) return;
    party().name = e.target.value.trim();
    G.changed('slots');
    drawTabs();
  });
  view.addEventListener('click', e => {
    const b = e.target.closest('[data-do]');
    if (!b) return;
    const i = +b.dataset.place, p = party(), before = G.pack();
    switch (b.dataset.do) {
      case 'hero': case 'weapon': return openPicker(b.dataset.do, i);
      case 'details': return G.openHero(p.slots[i].h, { weapon: '', steps: p.slots.filter(Boolean).map(s => s.h), from: b });
      case 'look': G.setLook(other(p.slots[i].h)); G.hideToast(); G.changed('look'); return focus('look', i);
      case 'clear': p.slots[i] = null; changed(); return focus('hero', i);
      case 'move': { const d = +b.dataset.dir; swap(i, i + d); changed(); view.querySelectorAll('.slot')[i + d].querySelector('[data-dir="' + d + '"]:not(:disabled), [data-dir]:not(:disabled)').focus(); return; }
      case 'copy': S.parties.splice(cur + 1, 0, { name: (G.partyName(cur) + ' copy').slice(0, G.MAX_NAME), slots: p.slots.map(s => s && { h: s.h, w: s.w }) }); cur++; changed(); return view.querySelector('[data-pname]').focus();
      case 'delete': {
        const name = G.partyName(cur);
        S.parties.splice(cur, 1);
        if (!S.parties.length) S.parties.push(G.blankParty());
        changed(name + ' deleted.', before);
        $('partyTabs').querySelector('[data-party="' + cur + '"]').focus();
      }
    }
  });
  // Dragging a hero onto another place swaps the two. The arrow buttons do the same without dragging.
  let drag = -1;
  const over = e => e.target.closest && e.target.closest('.slot');
  const unmark = () => view.querySelectorAll('.drop').forEach(x => x.classList.remove('drop'));
  view.addEventListener('dragstart', e => { const s = over(e); if (!s) return; drag = +s.dataset.place; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', G.nameOf(party().slots[drag].h)); });
  view.addEventListener('dragover', e => { const s = over(e); if (drag < 0 || !s) return; e.preventDefault(); if (!s.classList.contains('drop')) { unmark(); if (+s.dataset.place !== drag) s.classList.add('drop'); } });
  view.addEventListener('drop', e => { const s = over(e); if (drag < 0 || !s) return; e.preventDefault(); const to = +s.dataset.place; if (to !== drag) { swap(drag, to); changed(); } drag = -1; });
  view.addEventListener('dragend', () => { drag = -1; unmark(); });

  /* ---------- choosing a hero or a weapon ---------- */
  // at.go: opened from an empty place, so it goes on to the next empty one until the party is full
  let at = null;
  const heroHost = document.createElement('div'), armHost = document.createElement('div');
  $('pkFilters').append(heroHost, armHost);
  const RANK = { U: 0, C: 1, A: 2, R: 3, N: 4 };
  const heroPick = G.filters(heroHost, {
    id: 'ph', hint: 'Hero, weapon or skill',
    groups: G.heroGroups([{ key: 'have', label: 'Your collection', options: [['yes', 'Owned'], ['no', 'Not owned']] }, { key: 'next', label: 'This party', options: [['next', 'Extends the chain']] }]),
    sort: [['own', 'Owned first'], ['name', 'Name'], ['rank', 'Rarity']]
  }, () => { drawPicker(); $('pkList').scrollTop = 0; });
  const armPick = G.filters(armHost, {
    id: 'pw', hint: 'Weapon, hero or skill',
    groups: [{ key: 'kind', label: 'Weapons', options: [['yes', 'Exclusive, owned'], ['no', 'Exclusive, not owned'], ['o', 'Ordinary']] },
      { key: 'causes', label: 'Skill causes', options: G.STATES }, { key: 'type', label: 'Type', wide: true, options: [] }]
  }, () => { drawPicker(); $('pkList').scrollTop = 0; });

  function openPicker(kind, i) {
    at = { kind: kind, place: i, go: kind === 'hero' && !party().slots[i] };
    heroHost.hidden = kind !== 'hero'; armHost.hidden = kind === 'hero';
    if (kind === 'weapon') {
      const types = G.typesOf(party().slots[i].h);
      armPick.setOptions('type', types.length > 1 ? types.map(t => [t, G.types[t]]) : []);
    }
    (kind === 'hero' ? heroPick : armPick).reset();
    G.hideToast();
    drawPicker();
    dlg.showModal();
    $('pkList').scrollTop = 0;
    // On a touch screen the search box would bring up the keyboard and cover the list.
    if (window.matchMedia('(pointer: coarse)').matches) $('pkList').focus(); else (kind === 'hero' ? heroPick : armPick).search.focus();
  }

  // How many chain skills connect with this hero, or nobody, in the open place.
  function reach(id) {
    const slots = party().slots.slice(), lead = slots[0], skill = lead && lead.w && G.weapons[lead.w].s;
    if (!skill || !skill[0] || misfit(lead)) return 0;
    slots[at.place] = id ? { h: id, w: firstWeapon(id) } : null;
    return Chain.longest(skill[0], members({ slots: slots }).filter(Boolean)).length;
  }

  function drawPicker() {
    const slots = party().slots, i = at.place;
    $('pkNote').hidden = at.kind !== 'weapon';
    if (at.kind === 'weapon') { $('pkTitle').textContent = 'Weapon for ' + G.fullName(slots[i].h); $('pkNote').textContent = 'Only weapons this hero can equip: ' + G.gearWords(G.typesOf(slots[i].h)); $('pkTray').hidden = true; $('pkList').innerHTML = weaponList(slots[i]); return; }
    $('pkTitle').textContent = i ? 'Choose hero ' + (i + 1) : 'Choose the leader';
    $('pkTray').hidden = false;
    $('pkTray').innerHTML = slots.map((s, k) => '<button type="button" data-tray="' + k + '" aria-pressed="' + (k === i) + '" aria-label="' + placeName(k) + ': ' + (s ? esc(G.fullName(s.h)) : 'empty') + '">' + (s ? G.face(s.h) : '<i>' + (k + 1) + '</i>') + '<span>' + (s ? esc(G.nameOf(s.h)) : placeName(k)) + '</span></button>').join('');

    const f = heroPick.state, base = i ? reach(null) : 0, longer = id => i > 0 && !slots.some(s => s && s.h === id) && reach(id) > base;
    const HAS = { yes: h => S.heroes.has(h.id), no: h => !S.heroes.has(h.id) };
    const SORT = { own: (a, b) => S.heroes.has(b.id) - S.heroes.has(a.id), name: () => 0, rank: (a, b) => RANK[a.s] - RANK[b.s] || !!b.m - !!a.m };
    const veiled = heroPick.blank() ? Spoiler.covers() : [];
    const ids = G.roster.filter(h => !Spoiler.covered(h.id) && G.fits(h, f) && G.any(f.have, v => HAS[v](h)) && G.any(f.next, () => longer(h.id)))
      .sort((a, b) => SORT[f.sort](a, b) || G.byName(a.id, b.id));
    heroPick.found(G.plural(ids.length, 'hero', 'heroes'));
    $('pkList').innerHTML = ids.length ? '<ul class="hero-grid small">' + ids.map(h => {
      const k = slots.findIndex(s => s && s.h === h.id), own = S.heroes.has(h.id), link = longer(h.id);
      return '<li class="hero-card card-item cls-' + (h.s === 'U' && h.m ? 'M' : h.s) + (own ? ' owned' : '') + (k >= 0 ? ' chosen' : '') + '"><button type="button" data-pick="' + h.id + '" aria-pressed="' + (k >= 0) + '">'
        + '<img src="' + G.pic('card', G.artOf(h, S.myth && h.m ? 'm' : '')) + '" width="360" height="480" alt="" loading="lazy" decoding="async"><span class="signs">' + G.element(h) + G.role(h) + '</span>'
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
      return '<li><button type="button" class="pick' + (x && !S.weapons.has(w) ? ' missing' : '') + '" data-pick="' + w + '" aria-pressed="' + (s.w === w) + '">' + G.weaponPic(w, { myth: S.myth, worn: s.w === w }) + '<span class="what"><b>' + esc(G.weaponName(w)) + '</b>'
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

  $('pkList').addEventListener('click', e => {
    const b = e.target.closest('[data-pick]');
    if (!b) return;
    const slots = party().slots, id = b.dataset.pick, i = at.place;
    if (at.kind === 'weapon') { slots[i].w = id || null; changed(); return dlg.close(); }
    const k = slots.findIndex(s => s && s.h === id);
    let next = -1;
    if (at.go && k >= 0) {               // tapping a chosen hero again takes them out
      slots[k] = null; next = k;
      $('pkLive').textContent = G.nameOf(id) + ' removed.';
    } else {
      if (k >= 0) swap(k, i); else slots[i] = { h: id, w: firstWeapon(id) };
      if (at.go) { next = slots.findIndex((s, j) => !s && j > i); if (next < 0) next = slots.findIndex(s => !s); }
      $('pkLive').textContent = G.nameOf(id) + ' chosen.' + (next >= 0 ? ' Next: ' + placeName(next) + '.' : '');
    }
    changed();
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
    at.place = +b.dataset.tray; at.go = !party().slots[at.place];
    drawPicker();
    $('pkTray').querySelector('[data-tray="' + at.place + '"]').focus();
  });
  $('pkClose').addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', () => focus(at.kind, at.place));

  $('chainHelp').innerHTML = '<li>The first hero is the leader. Their weapon skill puts enemies in a state: ' + ['A', 'D', 'I'].map(G.state).join(' ') + '</li>'
    + "<li>A hero's chain skill works on enemies in its first state and puts them in the second. " + G.state('X') + ' means any of the three.</li>'
    + '<li>Every hero can join the chain once, the leader too, because a chain skill has a 20 second cooldown.</li>';

  const visible = () => document.body.dataset.tool === 'party';
  window.addEventListener('toolchange', () => { if (visible()) draw(); });
  window.addEventListener('gtchange', e => {
    if (e.detail === 'spoiler') {        // a covered hero is in no party, only among those to choose from
      if (dlg.open) { const y = $('pkList').scrollTop; drawPicker(); $('pkList').scrollTop = y; }
    } else if (visible() && e.detail !== 'slots') draw();   // "slots" are the changes made here
  });
  if (visible()) draw();
})();
