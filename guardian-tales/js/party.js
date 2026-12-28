'use strict';

/* =====================================================================
   Parties: four heroes with their weapons, and whether their chain skills connect. What they share with the raid parties is in team.js.
   ===================================================================== */
(function () {
  const G = window.GT, $ = G.$, S = G.S, esc = G.esc, T = G.team, view = $('partyView');
  let cur = 0;                           // the party on screen

  const party = () => S.parties[cur], { misfit, other, placeName, tracking } = T;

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

  function draw() {
    cur = Math.min(cur, S.parties.length - 1);
    drawTabs();
    const p = party();
    view.innerHTML = '<section class="party" aria-label="' + esc(G.partyName(cur)) + '"><div class="party-head"><label class="field">Party name<input type="text" data-pname maxlength="' + G.MAX_NAME + '" placeholder="Party ' + (cur + 1) + '" value="' + esc(p.name) + '" autocomplete="off"></label>'
      + T.summary(p) + '<div class="row"><button type="button" class="btn" data-do="copy">' + G.icon(G.ICON.copy, 18) + 'Duplicate</button><button type="button" class="btn" data-do="delete">' + G.icon(G.ICON.bin, 18) + 'Delete</button></div></div>'
      + '<ol class="slots">' + p.slots.map(slotHtml).join('') + '</ol><div class="party-more">' + T.chainHtml(p, 'party') + T.bonusHtml(p, 'party') + '</div></section>';
  }
  function changed(text, before) { G.changed('slots'); draw(); if (text) G.toast(text, before); else G.hideToast(); }
  const focus = (what, i) => { const b = view.querySelector('[data-do="' + what + '"][data-place="' + i + '"]:not(:disabled)') || view.querySelector('[data-do="hero"][data-place="' + i + '"]'); if (b) b.focus(); };
  const host = { slots: () => party().slots, changed: () => changed(), closed: focus };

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
      case 'hero': case 'weapon': return T.pick(b.dataset.do, i, host);
      case 'details': return G.openHero(p.slots[i].h, { weapon: '', steps: p.slots.filter(Boolean).map(s => s.h), from: b });
      case 'look': G.setLook(other(p.slots[i].h)); G.hideToast(); G.changed('look'); return focus('look', i);
      case 'clear': p.slots[i] = null; changed(); return focus('hero', i);
      case 'move': { const d = +b.dataset.dir; T.swap(p.slots, i, i + d); changed(); return T.arrow(view, i + d, d).focus(); }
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
  T.dragging(view, host.slots, host.changed);

  $('chainHelp').innerHTML = '<li>The first hero is the leader. Their weapon skill puts enemies in a state: ' + ['A', 'D', 'I'].map(G.state).join(' ') + '</li>'
    + "<li>A hero's chain skill works on enemies in its first state and puts them in the second. " + G.state('X') + ' means any of the three.</li>'
    + '<li>Every hero can join the chain once, the leader too, because a chain skill has a 20 second cooldown.</li>';

  const visible = () => document.body.dataset.tool === 'party';
  window.addEventListener('toolchange', () => { if (visible()) draw(); });
  // "slots" are the changes made here. And a hero under a spoiler is in no party.
  window.addEventListener('gtchange', e => { if (visible() && e.detail !== 'slots' && e.detail !== 'spoiler') draw(); });
  if (visible()) draw();
})();
