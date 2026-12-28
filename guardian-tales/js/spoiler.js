'use strict';

/* =====================================================================
   Spoilers: a new hero and their exclusive weapon stay under a mosaic until they are out

   To cover a hero, add a line to UNTIL: the hero's id and the time the mosaic goes away. A line whose time has passed
   does nothing any more and can be deleted.

   A covered hero shows only a mosaic and a countdown. Name, element and so on are left out, and any filter leaves the
   hero out too, so it can't give them away. Clicking the mosaic shows the hero after a question; the browser remembers that.
   This is a cover, not a secret: the pictures and texts are in the site's files for anyone who looks there.
   ===================================================================== */
(function () {
  const UNTIL = {
    bridge_chef: '2027-01-05T13:00+08:00'
  };

  const G = window.GT, $ = G.$, S = G.S, KEY = 'gt-spoilers-shown', box = $('ask');
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const ends = {};
  Object.keys(UNTIL).filter(id => G.heroes.has(id)).forEach(id => { ends[id] = Date.parse(UNTIL[id]); });

  /* ---------- what is covered ---------- */
  let shown = new Set();                 // shown early, by choice
  function recall() { try { shown = new Set(JSON.parse(localStorage.getItem(KEY)) || []); } catch (e) { shown = new Set(); } }
  function keep() { try { localStorage.setItem(KEY, JSON.stringify([...shown].filter(early))); } catch (e) { /* then only until the page is closed */ } }
  const early = id => Date.now() < ends[id];
  // Who owns the hero or has them in a party knows them already, for example after loading a backup file.
  function inUse(id) {
    const own = G.heroes.get(id).w, test = s => !!s && (s.h === id || own.includes(s.w));
    return S.heroes.has(id) || own.some(w => S.weapons.has(w)) || S.parties.some(p => p.slots.some(test)) || G.raid.holds(test);
  }
  const covered = id => early(id) && !shown.has(id) && !inUse(id);
  const covers = () => Object.keys(ends).filter(covered);
  // New heroes lead the lists sorted by name, covered or not, so the mosaic clears where it was. Those that come out now stay there until the page is loaded again.
  const fresh = new Set(), leads = id => early(id) || fresh.has(id);
  const coveredWeapon = w => !!G.owners[w] && G.owners[w].every(covered);
  const coveredWeapons = () => covers().flatMap(id => G.heroes.get(id).w).filter((w, i, all) => coveredWeapon(w) && all.indexOf(w) === i);

  /* ---------- the time ---------- */
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  // "5 January 2027, 13:00 (GMT+8)": in the time zone it is written in above, whatever the visitor's own is.
  function when(id) {
    const [, y, m, d, time, sign, h, min] = UNTIL[id].match(/^(\d+)-(\d+)-(\d+)T(\d+:\d+)(?::\d+)?(?:Z|([+-])(\d+):(\d+))$/);
    return +d + ' ' + MONTHS[m - 1] + ' ' + y + ', ' + time + ' (GMT' + (+h || +min ? sign + +h + (+min ? ':' + min : '') : '') + ')';
  }
  const two = n => String(n).padStart(2, '0');
  function parts(id) {
    const s = Math.max(0, Math.ceil((ends[id] - Date.now()) / 1000));
    return [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60];
  }
  const short = id => { const [d, h, m, s] = parts(id); return (d ? d + 'd ' : '') + two(h) + ':' + two(m) + ':' + two(s); };
  function countdowns() {
    document.querySelectorAll('[data-left]').forEach(e => { if (e.dataset.left in ends) e.textContent = short(e.dataset.left); });
    if (asking) $('askLeft').querySelectorAll('dd').forEach((e, i) => { const n = parts(asking.id)[i]; e.textContent = i ? two(n) : n; });
  }

  /* ---------- the mosaic ---------- */
  const pictures = {};
  const picture = src => pictures[src] || (pictures[src] = new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; }));
  const sheet = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  // Averages the picture down to w x h. It goes by halves, so every pixel counts.
  function shrink(from, w, h) {
    let x = from.width, y = from.height;
    while (x > w * 2 && y > h * 2) {
      x = Math.ceil(x / 2); y = Math.ceil(y / 2);
      const c = sheet(x, y);
      c.getContext('2d').drawImage(from, 0, 0, x, y);
      from = c;
    }
    const c = sheet(w, h);
    c.getContext('2d').drawImage(from, 0, 0, w, h);
    return c;
  }
  // A weapon stands on its plain tile, so the colour doesn't tell its grade.
  function onTile(pic, id) {
    const n = 128, c = sheet(n, n), x = c.getContext('2d'), ground = x.createLinearGradient(0, 0, 0, n), [w, h] = G.drawnShare(id).map(s => s / 100 * n);
    ground.addColorStop(0, '#333e61'); ground.addColorStop(1, '#4c5a83');
    x.fillStyle = ground; x.fillRect(0, 0, n, n);
    x.drawImage(pic, (n - w) / 2, (n - h) / 2, w, h);
    return c;
  }
  // From -0.5 to 0.5, always the same for the same square, so nothing flickers when a list is drawn again.
  function chance(r, c) {
    let n = Math.imul(r, 374761393) + Math.imul(c, 668265263);
    n = Math.imul(n ^ n >>> 13, 1274126177);
    return ((n ^ n >>> 16) & 255) / 255 - .5;
  }
  // Counted across. The picture is averaged to a few patches of colour that run into each other, so few that no shape is left: from four
  // patches on, a head and the direction of a blade can be seen. The squares on top only look like a mosaic, each a little lighter or darker.
  const PATCHES = 2, SQUARES = 24, GRAIN = .3;
  // One pixel of the canvas is one square; the style sheet stretches it.
  function paint(canvas, kind, id) {
    const tall = n => kind === 'hero' ? Math.round(n * 4 / 3) : n;
    return picture(G.pic(kind === 'hero' ? 'card' : 'weapon', id)).then(pic => {
      const w = canvas.width = SQUARES, h = canvas.height = tall(SQUARES), x = canvas.getContext('2d');
      x.imageSmoothingQuality = 'high';
      x.drawImage(shrink(kind === 'hero' ? pic : onTile(pic, id), PATCHES, tall(PATCHES)), 0, 0, w, h);
      for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
        const g = chance(r, c) * GRAIN;
        x.fillStyle = 'rgba(' + (g > 0 ? '255,255,255,' : '0,0,0,') + Math.abs(g).toFixed(3) + ')';
        x.fillRect(c, r, 1, 1);
      }
    }).catch(() => { /* no picture: the dark ground under it covers just as well */ });
  }
  // Fills in what has just been drawn.
  function freshen(host) {
    host.querySelectorAll('canvas[data-mosaic]').forEach(c => paint(c, c.dataset.mosaic, c.dataset.id));
    countdowns();
  }

  // Puts the mosaic back on the uncovered card and lets the style sheet take it off again (.clearing): it fades while the picture under it
  // comes into focus. The browser runs that by itself, so it stays smooth while the page is busy.
  const CLEARING = 1300;                 // as long as the longest animation of .clearing, and a little more
  function clear(id) {
    if (calm.matches) return;
    document.querySelectorAll('.card-item [data-hero="' + id + '"], [data-pick="' + id + '"]').forEach(a => {
      const card = a.closest('li'), arm = a.dataset.weapon;
      if (arm) a.querySelector('.gear').insertAdjacentHTML('beforeend', veil('weapon', arm)); else a.querySelector('img').insertAdjacentHTML('afterend', veil('hero', id));
      freshen(a);
      card.classList.add('clearing');
      setTimeout(() => { card.classList.remove('clearing'); a.querySelectorAll('.mosaic, .eye').forEach(e => e.remove()); }, CLEARING);
    });
  }

  /* ---------- how a covered one looks in the lists ---------- */
  const EYE = 'M3 3l14 14M8.2 5a8 8 0 0 1 1.8-.2c4.4 0 7 3.6 7.8 5.2a13 13 0 0 1-2.2 3M12 12.1A3 3 0 0 1 7.9 8M5.2 6.6A13 13 0 0 0 2.2 10c.8 1.6 3.4 5.2 7.8 5.2 1.3 0 2.5-.3 3.5-.8';
  const veil = (kind, id) => '<canvas class="mosaic" data-mosaic="' + kind + '" data-id="' + id + '" width="1" height="1" aria-hidden="true"></canvas><span class="eye">' + G.icon(EYE, 24) + '</span>';
  const button = (id, what) => '<button type="button" data-cover="' + id + '" aria-haspopup="dialog" aria-label="' + what + ', a spoiler until ' + when(id) + '. Show it">';
  const left = id => '<span class="until" data-left="' + id + '">' + short(id) + '</span>';
  const ownerOf = w => G.owners[w].find(covered);

  const heroCard = id => '<li class="hero-card covered">' + button(id, 'New hero') + veil('hero', id) + '<span class="cap"><small>Spoiler</small><b>New hero</b>' + left(id) + '</span></button></li>';
  const weaponCard = w => '<li class="weapon-card covered">' + button(ownerOf(w), 'New weapon') + '<span class="gear g-plain">' + veil('weapon', w) + '</span>'
    + '<span class="what"><b>New weapon</b><small>Spoiler</small></span><span class="foot"><span class="dps">Shown in</span>' + left(ownerOf(w)) + '</span></button></li>';
  // In the details of a hero who was shown early.
  const note = id => early(id) ? '<div class="d-early" data-early="' + id + '">' + G.icon(EYE, 20) + '<p>A spoiler until ' + when(id) + '. <span>Time left: ' + left(id) + '</span></p><button type="button" class="btn small" data-hide="' + id + '">Hide it again</button></div>' : '';

  /* ---------- showing and hiding ---------- */
  // The lists draw themselves again. The focus stays where it was, or goes from a mosaic to what was under it and back.
  // from: the mosaic that was clicked. Not every browser gives it the focus.
  function redraw(from) {
    const b = (from || document.activeElement || document.body).closest('[data-cover], [data-hero], [data-pick], .tick'), host = b && b.closest('.hero-grid, .weapon-grid, .pick-grid'), d = b && b.dataset;
    let same = '', other = '';
    if (host && d.cover) {
      same = '[data-cover="' + d.cover + '"]';
      other = b.querySelector('.gear') ? '[data-weapon="' + G.heroes.get(d.cover).w[0] + '"]' : '[data-hero="' + d.cover + '"], [data-pick="' + d.cover + '"]';
    } else if (host) {
      const id = d.hero || d.id || d.pick;
      same = d.hero ? '[data-hero="' + id + '"]' + ('myth' in d ? '[data-myth]' : '') : d.own ? '.tick[data-id="' + id + '"]' : '[data-pick="' + id + '"]';
      other = '[data-cover="' + (G.owners[id] ? G.owners[id][0] : id) + '"]';   // a tick of the weapon list has the weapon's id
    }
    window.dispatchEvent(new CustomEvent('gtchange', { detail: 'spoiler' }));
    if (!host) return;
    const place = host.isConnected ? host : $('pkList'), stays = place.querySelector(same), next = stays || place.querySelector(other);
    if (!next) return;
    next.focus({ preventScroll: true });
    if (!stays) next.scrollIntoView({ block: 'nearest' });
  }
  function show(id, from) { shown.add(id); keep(); redraw(from); clear(id); }
  function hide(id) {
    if (inUse(id)) return G.toast(G.nameOf(id) + ' or their weapon is in your collection or in a party. Take them out there to hide them again.');
    shown.delete(id); keep();
    G.closeHero(id);
    redraw();
  }

  // then.yes and then.no: what to do after the answer, when it was not asked from a mosaic
  let asking = null;
  function ask(id, then, from) {
    asking = { id: id, then: then || {}, from: from };
    $('askText').textContent = "You'll see a new hero" + (G.heroes.get(id).w.length ? ' and their exclusive weapon' : '') + ' before they are out. The mosaic goes away by itself on ' + when(id) + '.';
    const c = box.querySelector('canvas');
    c.width = c.height = 1;
    paint(c, 'hero', id);
    countdowns();
    box.returnValue = '';
    box.showModal();
  }
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-answer]');
    if (b) box.close(b.dataset.answer); else if (e.target === box) box.close();
  });
  box.addEventListener('close', () => {
    if (box.open) return;                // came late, and the question has been asked again since
    const a = asking, yes = box.returnValue === 'yes';
    asking = null;
    if (!a) return;
    if (!yes) return a.then.no && a.then.no();
    // Two frames later the box has started to fade out, and goes on with it while the list is drawn. Without them it would stand still first.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (covered(a.id)) show(a.id, a.from);
      if (a.then.yes) a.then.yes();
      if (early(a.id)) G.toast('Spoiler shown: ' + G.fullName(a.id) + '.', () => hide(a.id));
    }));
  });
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-cover], [data-hide]');
    if (b) { if (b.dataset.cover) ask(b.dataset.cover, null, b); else hide(b.dataset.hide); }
  });

  /* ---------- the clock ---------- */
  let was = Object.keys(ends).filter(early), timer = 0;
  function tick() {
    clearTimeout(timer);
    const out = was.filter(id => !early(id));
    was = was.filter(early);
    if (out.length) {
      out.forEach(id => fresh.add(id));
      if (asking && out.includes(asking.id)) box.close('yes');
      document.querySelectorAll('[data-early]').forEach(e => { if (out.includes(e.dataset.early)) e.remove(); });
      const news = out.filter(id => !shown.has(id) && !inUse(id));
      redraw();
      news.forEach(clear);
      if (news.length) G.toast(news.map(G.fullName).join(' and ') + (news.length > 1 ? ' are' : ' is') + ' out now.');
    }
    countdowns();
    if (was.length) timer = setTimeout(tick, 1000 - Date.now() % 1000);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });   // timers are slow in a tab in the background
  // Shown or hidden in another tab.
  window.addEventListener('storage', e => { if (e.key === KEY) { recall(); redraw(); } });

  recall();
  tick();

  G.spoiler = { covered: covered, leads: leads, covers: covers, coveredWeapon: coveredWeapon, coveredWeapons: coveredWeapons, heroCard: heroCard, weaponCard: weaponCard, freshen: freshen, note: note, ask: ask };
})();
