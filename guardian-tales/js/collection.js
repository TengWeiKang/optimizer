'use strict';

/* =====================================================================
   Heroes and Exclusive weapons: the two collection lists
   ===================================================================== */
(function () {
  const G = window.GT, $ = G.$, S = G.S, esc = G.esc, Spoiler = G.spoiler;
  const RANK = { U: 0, C: 1, A: 2, R: 3, N: 4 };
  const first = (map, key) => (a, b) => Object.keys(map).indexOf(a[key]) - Object.keys(map).indexOf(b[key]);

  // Puts cards, each [name, html], into a list. swap: nothing but the names has changed since the last time, so cards already there stay as they
  // are. Drawing all the weapons again takes half a second, too long to wait for a mosaic to clear.
  function fill(grid, cards, swap) {
    const names = cards.map(c => c[0]);
    if (swap && grid.names) {
      const old = new Map(grid.names.map((n, i) => [n, grid.children[i]]));
      old.forEach((li, n) => { if (!names.includes(n)) li.remove(); });
      let at = grid.firstElementChild;
      cards.forEach(([n, html]) => {
        const li = old.get(n);
        if (li && li === at) at = at.nextElementSibling;
        else if (li) grid.insertBefore(li, at);
        else if (at) at.insertAdjacentHTML('beforebegin', html);
        else grid.insertAdjacentHTML('beforeend', html);
      });
    } else grid.innerHTML = cards.map(c => c[1]).join('');
    grid.names = names;
    Spoiler.freshen(grid);
  }

  // Someone who filters far down the list wants to see what was found from the first one on. The bar with the filters stays at the top of the window.
  function toTop(bar) {
    const list = bar.nextElementSibling, gap = parseFloat(getComputedStyle(list.firstElementChild).marginTop), above = list.getBoundingClientRect().top - bar.getBoundingClientRect().bottom;
    if (above < 0) window.scrollBy({ top: above - gap, behavior: 'instant' });
  }

  /* ---------- heroes ---------- */
  let shown = [];                        // ids in the order they are listed; the detail view steps through them
  const heroFilter = G.filters($('heroFilters'), {
    id: 'hf', hint: 'Hero, weapon or skill', strip: $('heroStrip'),
    groups: G.heroGroups([{ key: 'have', label: 'Your collection', options: [['yes', 'Owned'], ['no', 'Not owned'], ['gap', 'Owned, no weapon']] }]),
    sort: [['name', 'Name'], ['rank', 'Rarity'], ['element', 'Element'], ['role', 'Role']]
  }, () => { drawHeroes(); toTop($('heroFilters')); });

  const HAS = {
    yes: h => S.heroes.has(h.id), no: h => !S.heroes.has(h.id),
    gap: h => S.heroes.has(h.id) && h.w.length > 0 && !h.w.some(w => S.weapons.has(w))
  };
  const SORT = { name: () => 0, rank: (a, b) => RANK[a.s] - RANK[b.s] || !!b.m - !!a.m, element: first(G.ELEMENT, 'e'), role: first(G.ROLE, 'r') };

  function heroCard(h) {
    const id = h.id, on = S.heroes.has(id);
    return '<li class="hero-card card-item cls-' + (h.s === 'U' && h.m ? 'M' : h.s) + (on ? ' owned' : '') + '">'
      + '<a href="?hero=' + G.as(id) + '#heroes" data-hero="' + id + '">'
      + '<img src="' + G.pic('card', G.artOf(h, S.myth && h.m ? 'm' : '')) + '" width="360" height="480" alt="" loading="lazy" decoding="async">'
      + '<span class="signs">' + G.element(h) + G.role(h) + '</span>'
      + '<span class="cap">' + G.stars(h) + G.buffMark(h, heroFilter.state.buff) + '<b>' + esc(G.listName(id)) + '</b>' + (G.listTitle(id) ? '<small>' + esc(G.listTitle(id)) + '</small>' : '') + '</span></a>'
      + G.tick('hero', id, on, G.listFull(id)) + '</li>';
  }

  function drawHeroes(swap) {
    const f = heroFilter.state, veiled = heroFilter.blank() ? Spoiler.covers() : [];
    shown = G.roster
      .filter(h => !Spoiler.covered(h.id) && G.fits(h, f) && G.any(f.have, v => HAS[v](h)))
      .sort((a, b) => f.sort === 'name' && Spoiler.leads(b.id) - Spoiler.leads(a.id) || SORT[f.sort](a, b) || G.byName(a.id, b.id)).map(h => h.id);
    fill($('heroGrid'), veiled.map(id => ['cover ' + id, Spoiler.heroCard(id)]).concat(shown.map(id => [id, heroCard(G.heroes.get(id))])), swap === true);
    $('heroGrid').hidden = !shown.length;
    $('heroNone').hidden = shown.length > 0;
    $('heroCount').textContent = G.plural(shown.length, 'hero', 'heroes') + (veiled.length ? ' and ' + G.plural(veiled.length, 'spoiler') : '');
    heroFilter.found(G.plural(shown.length, 'hero', 'heroes'));
    document.querySelectorAll('[data-act^="own-"]').forEach(b => { b.disabled = !shown.length; });
    meters();
  }

  const meter = (label, n, all) => '<p><span>' + label + '</span> <b>' + n + '</b> of ' + all + '</p><div class="bar" aria-hidden="true"><span style="width:' + (n / all * 100) + '%"></span></div>';
  function meters() {
    $('heroMeter').innerHTML = meter('Heroes owned', S.heroes.size, G.roster.length - Spoiler.covers().length);
    $('weaponMeter').innerHTML = meter('Weapons owned', S.weapons.size, Object.keys(G.owners).length - Spoiler.coveredWeapons().length);
    $('welcome').hidden = S.heroes.size + S.weapons.size > 0;
    document.body.classList.toggle('has-collection', S.heroes.size > 0);
    document.body.classList.toggle('has-weapons', S.weapons.size > 0);
  }

  /* ---------- exclusive weapons ---------- */
  // The numbers come from the hero's entry for this weapon. Some weapons have a range, or no numbers yet.
  const top = v => v ? Math.max(...String(v).split('-').map(x => parseFloat(x.replace(/,/g, '')) || 0)) : 0;
  // A weapon with a myth form is listed twice, once in each form.
  const ARMS = Object.keys(G.owners).flatMap(w => (G.weapons[w].m ? [false, true] : [false]).map(myth => {
    const id = G.owners[w][0], g = G.weaponStats(w, myth);
    return { w: w, id: id, h: G.heroes.get(id), myth: myth, type: g.ty || '', grade: myth ? 'Myth' : g.ra || '', dps: top(g.dps), atk: top(g.atk), skill: G.weapons[w].s || ['', ''] };
  }));
  const TYPES = Array.from(new Set(ARMS.map(a => a.type).filter(Boolean))).sort();
  let armShown = [];
  const armFilter = G.filters($('weaponFilters'), {
    id: 'wf', hint: 'Weapon, hero or skill', strip: $('weaponStrip'),
    groups: [G.elementGroup,
      { key: 'grade', label: 'Grade', options: [['Epic', 'Epic'], ['Legendary', 'Legendary'], ['Myth', 'Myth form']] },
      { key: 'causes', label: 'Skill causes', options: G.STATES },
      { key: 'have', label: 'Your collection', options: [['yes', 'Owned'], ['no', 'Not owned'], ['hero', 'Hero owned, no weapon']] },
      { key: 'type', label: 'Type', wide: true, options: TYPES.map(t => [t, t]) }],
    sort: [['name', 'Name'], ['dps', 'DPS'], ['atk', 'Attack'], ['element', 'Element']]
  }, () => { drawWeapons(); toTop($('weaponFilters')); });

  const HAS_ARM = {
    yes: a => S.weapons.has(a.w), no: a => !S.weapons.has(a.w),
    hero: a => !S.weapons.has(a.w) && G.owners[a.w].some(id => S.heroes.has(id))
  };
  const ELEMENTS = Object.keys(G.ELEMENT);
  const SORT_ARM = { name: () => 0, dps: (a, b) => b.dps - a.dps, atk: (a, b) => b.atk - a.atk, element: (a, b) => ELEMENTS.indexOf(a.h.e) - ELEMENTS.indexOf(b.h.e) };

  function weaponCard(a) {
    const name = G.weaponName(a.w), who = G.owners[a.w], on = S.weapons.has(a.w), num = n => n.toLocaleString('en-US');
    return '<li class="weapon-card card-item tint-' + a.h.e + (on ? ' owned' : '') + '">'
      + '<a href="?hero=' + G.as(a.id) + '#weapons" data-hero="' + a.id + '" data-weapon="' + a.w + '"' + (a.myth ? ' data-myth' : '') + '>' + G.weaponPic(a.w, { myth: a.myth, level: true }) + '<span class="signs">' + G.element(a.h) + '</span>'
      + '<span class="what"><b>' + esc(name) + '</b><small>' + esc([a.grade, a.type.toLowerCase()].filter(Boolean).join(' ') || 'Exclusive weapon') + '</small>'
      + '<span class="for">' + who.map(id => G.face(id, a.myth ? 'm' : '')).join('') + '<span>' + esc(who.map(G.listName).join(' / ')) + '</span></span></span>'
      + '<span class="foot">' + (a.skill[0] ? G.state(a.skill[0]) : '<span class="state none">State not known</span>') + (a.dps ? '<span class="dps">DPS <b>' + num(a.dps) + '</b></span>' : '') + '</span></a>'
      + G.tick('weapon', a.w, on, name + ', weapon of ' + who.map(G.listFull).join(' and ')) + '</li>';
  }

  function drawWeapons(swap) {
    const f = armFilter.state, veiled = armFilter.blank() ? Spoiler.coveredWeapons() : [];
    armShown = ARMS
      .filter(a => !Spoiler.coveredWeapon(a.w) && G.any(f.e, v => v === a.h.e) && G.any(f.grade, v => v === a.grade) && G.any(f.type, v => v === a.type) && G.any(f.causes, v => v === a.skill[0]) && G.any(f.have, v => HAS_ARM[v](a)) && (!f.q || G.owners[a.w].some(id => G.finds(id, f.q))))
      .sort((a, b) => f.sort === 'name' && Spoiler.leads(b.id) - Spoiler.leads(a.id) || SORT_ARM[f.sort](a, b) || G.weaponName(a.w).localeCompare(G.weaponName(b.w)));
    fill($('weaponGrid'), veiled.map(w => ['cover ' + w, Spoiler.weaponCard(w)]).concat(armShown.map(a => [a.w + (a.myth ? ' myth' : ''), weaponCard(a)])), swap === true);
    $('weaponGrid').hidden = !armShown.length;
    $('weaponNone').hidden = armShown.length > 0;
    const myths = armShown.filter(a => a.myth).length, plain = armShown.length - myths;
    $('weaponCount').textContent = [plain || !myths ? G.plural(plain, 'weapon') : '', myths ? G.plural(myths, 'myth form') : '', veiled.length ? G.plural(veiled.length, 'spoiler') : ''].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' and $1');
    armFilter.found(G.plural(armShown.length, 'weapon'));
    meters();
  }

  /* ---------- opening a hero ---------- */
  [$('heroGrid'), $('weaponGrid')].forEach(grid => grid.addEventListener('click', e => {
    const a = e.target.closest('a[data-hero]');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;   // new tab or window: leave to the browser
    e.preventDefault();
    const steps = grid === $('heroGrid') ? shown : Array.from(new Set(armShown.map(x => x.id)));
    G.openHero(a.dataset.hero, { weapon: a.dataset.weapon, myth: 'myth' in a.dataset, steps: steps, from: a });
  }));

  /* ---------- collection menu ---------- */
  function ownAll(on) {
    const before = G.pack();
    shown.forEach(id => {
      if (on) S.heroes.add(id); else S.heroes.delete(id);
      G.heroes.get(id).w.forEach(w => { if (on) S.weapons.add(w); else S.weapons.delete(w); });
    });
    G.changed();
    G.toast(G.plural(shown.length, 'hero', 'heroes') + ' and their weapons marked as ' + (on ? 'owned.' : 'not owned.'), before);
  }
  function saveBackup() {
    const a = document.createElement('a'), d = new Date(), two = n => String(n).padStart(2, '0');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(G.pack(), null, 1)], { type: 'application/json' }));
    a.download = 'guardian-tales-collection-' + d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()) + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  $('backupFile').addEventListener('change', async e => {
    const file = e.target.files[0];
    let o = null;
    try { o = JSON.parse(await file.text()); } catch (err) { /* not a backup: said below */ }
    e.target.value = '';
    if (!file) return;
    if (o && o.app === G.raid.FILE) return G.toast('That is a raid file. Load it on the Raid tab instead. Nothing was changed.');
    if (!o || o.app !== G.KEY) return G.toast("That isn't a backup file from this page. Nothing was changed.");
    const before = G.pack();
    G.unpack(o);
    G.changed();
    G.toast('Backup loaded: ' + G.plural(S.heroes.size, 'hero', 'heroes') + ', ' + G.plural(S.weapons.size, 'weapon') + ' and ' + G.plural(S.parties.length, 'party', 'parties') + '. ' + (Array.isArray(o.raids) && o.raids.length ? 'Its raid parties were left out: load the same file on the Raid tab for those. ' : '') + G.mergedNote(), before);
  });
  const ACTS = { 'own-all': () => ownAll(true), 'own-none': () => ownAll(false), save: saveBackup, load: () => $('backupFile').click() };
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (b && ACTS[b.dataset.act]) { G.closeMenus(); ACTS[b.dataset.act](); }
  });

  $('mythArt').addEventListener('change', e => { S.myth = e.target.checked; G.changed(); });

  // Only the open tool is drawn; the other one is drawn when it is opened.
  const stale = { heroes: true, weapons: true };
  // The other one of a pair is shown: only what is in the links of that pair changes. The links stay, one of them gets the focus back later.
  function drawLooks() {
    const renew = (link, html) => {
      const t = document.createElement('template');
      t.innerHTML = html;
      const to = t.content.querySelector('a');
      link.setAttribute('href', to.getAttribute('href'));
      link.innerHTML = to.innerHTML;
    };
    Object.keys(G.pairs).forEach(id => {
      const links = 'a[data-hero="' + id + '"]';
      $('heroGrid').querySelectorAll(links).forEach(a => renew(a, heroCard(G.heroes.get(id))));
      $('weaponGrid').querySelectorAll(links).forEach(a => renew(a, weaponCard(ARMS.find(x => x.w === a.dataset.weapon && x.myth === a.hasAttribute('data-myth')))));
    });
  }
  function draw(swap) {
    const t = document.body.dataset.tool;
    $('mythArt').checked = S.myth;
    if (t === 'heroes' && stale.heroes) { stale.heroes = false; drawHeroes(swap); }
    if (t === 'weapons' && stale.weapons) { stale.weapons = false; drawWeapons(swap); }
  }
  window.addEventListener('gtchange', e => {
    if (e.detail === 'tick') { stale[document.body.dataset.tool === 'heroes' ? 'weapons' : 'heroes'] = true; return meters(); }   // the tick itself is already changed in place
    if (e.detail === 'party' || e.detail === 'slots') return;
    if (e.detail === 'look') return drawLooks();
    const now = !stale[document.body.dataset.tool];
    stale.heroes = stale.weapons = true;
    draw(e.detail === 'spoiler' && now);
  });
  window.addEventListener('toolchange', () => draw());
  draw();
})();
