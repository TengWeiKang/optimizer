'use strict';

/* =====================================================================
   The summary image of a raid season: one band for each boss, with the boss on the left and the parties against them on the right.

   It is drawn on a canvas, so that it can be saved, copied or shared as a file. All sizes below are for an image 1080 wide; it is saved larger.
   The colours come from raid.css and guardian.css, the signs from signs.css.
   ===================================================================== */
(function () {
  const G = window.GT, $ = G.$, S = G.S, R = G.raid, D = R.DATA, box = $('shot'), view = $('shotView');
  const DISK = location.protocol === 'file:';
  const WIDE = 1080, PAD = 28, NIGHT = '#0c0f22', INK = '#ffffff', GOLD = '#f5c04a', DIM = '#b3bcdb';
  const DISPLAY = 'Bahnschrift, "DIN Alternate", "Roboto Condensed", "Segoe UI", system-ui, sans-serif', SANS = '"Segoe UI", system-ui, -apple-system, Roboto, sans-serif';

  /* ---------- colours and pictures ---------- */
  // What the style sheets say about a class: { ray, t0, t4, bar, rank }.
  const looks = {};
  function look(cls) {
    if (looks[cls]) return looks[cls];
    const e = document.createElement('i');
    e.className = cls;
    document.body.append(e);
    const css = getComputedStyle(e), of = k => css.getPropertyValue('--' + k).trim(), all = { ray: of('ray'), t0: of('t0'), t4: of('t4'), bar: of('bar'), rank: address(of('rank')) };
    e.remove();
    return looks[cls] = all;
  }
  const address = url => (url.match(/url\(["']?(.*?)["']?\)/) || [])[1] || '';
  const sign = name => address(getComputedStyle(document.documentElement).getPropertyValue('--' + name));
  const symbol = (c, e) => sign(c === 'el' ? 'sign-' + e : 'sym-' + c), tone = (c, e) => look(c === 'el' ? 'ray-' + e : 'stat-' + c).ray;
  const mix = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');

  // A page opened from a folder may not save an image that has pictures from files in it. There they come from images/disk.js, which has them as text.
  const pictures = new Map();            // address -> the picture, or null when it can't be loaded
  let disk = null;
  const fromDisk = () => disk = disk || new Promise(done => { const s = document.createElement('script'); s.src = 'images/disk.js'; s.onload = s.onerror = done; document.head.append(s); });
  async function load(src) {
    let from = src;
    if (DISK && !src.startsWith('data:')) { await fromDisk(); from = (window.GT_DISK || {})[src]; }
    const im = new Image();
    try { if (!from) throw 0; im.src = from; await im.decode(); pictures.set(src, im); } catch (e) { pictures.set(src, null); }
  }

  /* ---------- the drawing ---------- */
  // opt: { which: 'all' | 'open' | 'one' }. missing: gets the pictures that have to be loaded first.
  function paint(season, opt, missing) {
    const canvas = document.createElement('canvas'), g = canvas.getContext('2d');
    const pic = src => { if (!pictures.has(src)) missing.add(src); return pictures.get(src); };
    const down = (y, h, ...stops) => { const f = g.createLinearGradient(0, y, 0, y + h); stops.forEach(([at, c]) => f.addColorStop(at, c)); return f; };
    const across = (x, w, ...stops) => { const f = g.createLinearGradient(x, 0, x + w, 0); stops.forEach(([at, c]) => f.addColorStop(at, c)); return f; };
    const shape = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
    const fill = (x, y, w, h, r, c) => { shape(x, y, w, h, r); g.fillStyle = c; g.fill(); };
    const line = (x, y, w, h, r, c, wide) => { shape(x + wide / 2, y + wide / 2, w - wide, h - wide, r); g.strokeStyle = c; g.lineWidth = wide; g.stroke(); };
    const inside = (path, draw) => { g.save(); path(); g.clip(); draw(); g.restore(); };
    const shade = (color, blur, y, draw) => { g.save(); g.shadowColor = color; g.shadowBlur = blur * scale; g.shadowOffsetY = y * scale; draw(); g.restore(); };
    let scale = 1;

    // A text gets smaller to fit "w", and is cut only when it's as small as "min". Gives back how wide it became.
    function text(s, x, y, size, color, o) {
      o = { w: 0, min: 12, bold: 700, font: DISPLAY, align: 'left', space: 0, ...o };
      const set = () => { g.font = o.bold + ' ' + size + 'px ' + o.font; }, wide = t => g.measureText(t).width;
      g.letterSpacing = o.space + 'px';
      set();
      while (o.w && size > o.min && wide(s) > o.w) { size -= .5; set(); }
      if (o.w && wide(s) > o.w) { while (s && wide(s + '…') > o.w) s = s.slice(0, -1); s = s.trimEnd() + '…'; }
      g.fillStyle = color; g.textAlign = o.align; g.textBaseline = 'alphabetic';
      g.fillText(s, x, y);
      const w = wide(s);
      g.letterSpacing = '0px';
      return w;
    }
    // As large as it fits, at most "most" times its own size. low: stands at the bottom.
    function fit(src, x, y, w, h, o) {
      const im = pic(src);
      if (!im) return;
      o = { most: 99, low: false, crisp: false, ...o };
      const z = Math.min(w / im.width, h / im.height, o.most), a = im.width * z, b = im.height * z;
      g.imageSmoothingEnabled = !(o.crisp && z * scale > 1.4); g.imageSmoothingQuality = 'high';
      g.drawImage(im, x + (w - a) / 2, o.low ? y + h - b : y + (h - b) / 2, a, b);
    }
    // Fills the box, and shows the part of the picture at "px" and "py" (0 to 1).
    function cover(src, x, y, w, h, px, py) {
      const im = pic(src);
      if (!im) return;
      const z = Math.max(w / im.width, h / im.height), a = w / z, b = h / z;
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      g.drawImage(im, (im.width - a) * px, (im.height - b) * py, a, b, x, y, w, h);
    }
    // One of the game's signs in a colour of its own.
    function tinted(src, color, x, y, w, h) {
      const im = pic(src);
      if (!im) return;
      const c = document.createElement('canvas'), q = c.getContext('2d'), z = Math.min(w / im.width, h / im.height), a = im.width * z, b = im.height * z;
      c.width = im.width; c.height = im.height;
      q.drawImage(im, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = color; q.fillRect(0, 0, c.width, c.height);
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      g.drawImage(c, x + (w - a) / 2, y + (h - b) / 2, a, b);
    }
    function hexagon(x, y, w, e) {
      const h = w * 1.13, c = look('ray-' + e).ray, six = (dx) => { g.beginPath(); [[.5, 0], [1, .25], [1, .75], [.5, 1], [0, .75], [0, .25]].forEach(([a, b]) => g.lineTo(x + dx + a * (w - dx * 2), y + dx * 1.13 + b * (h - dx * 2.26))); g.closePath(); };
      six(0); g.fillStyle = c; g.fill();
      six(w * .075); g.fillStyle = '#141a36'; g.fill();
      tinted(sign('sign-' + e), c, x + w * .2, y + h * .2, w * .6, h * .6);
    }
    const crown = (x, y, z, c) => { g.save(); g.translate(x, y); g.scale(z, z); g.fillStyle = c; g.fill(new Path2D('M2 16h16l1-10.5-5 4L10 3 6 9.5l-5-4z')); g.restore(); };

    /* ----- what a hero wears ----- */
    const empty = (x, y, w, h, r) => { fill(x, y, w, h, r, 'rgba(6, 8, 26, .3)'); g.setLineDash([5, 5]); line(x, y, w, h, r, 'rgba(255, 255, 255, .2)', 1.5); g.setLineDash([]); };
    // A tile as in the game: the colour of the rarity, a bar and stars at the foot.
    function tile(x, y, w, kind, src, share, stars) {
      const c = look('g-' + kind);
      inside(() => shape(x, y, w, w, w * .11), () => {
        g.fillStyle = down(y, w, [.2, c.t0], [.9, c.t4]); g.fillRect(x, y, w, w);
        if (stars) { g.fillStyle = c.bar; g.fillRect(x, y + w * .9, w, w * .1); }
        fit(src, x + w * (1 - share[0] / 100) / 2, y + w * (.96 - share[1] / 100) / 2, w * share[0] / 100, w * share[1] / 100, { crisp: true });
        for (let i = 0, z = w * .2, step = w * .152; i < stars; i++) fit(c.rank, x + w / 2 + (i - (stars - 1) / 2) * step - z / 2, y + w * .8, z, z);
      });
    }
    const item = (x, y, w, kind, id) => { const q = D[kind][id].q; tile(x, y, w, q ? R.RARITY[q].toLowerCase() : 'plain', R.pic(kind, id), R.itemShare(kind, id), R.STARS[q] || 0); };
    function weapon(x, y, w, id) {
      // Small weapons are drawn a little larger than in the lists: the tiles are small here.
      // In their highest form, as on the board.
      const k = G.weaponStats(id, true), share = G.drawnShare(id, k.myth), more = Math.min(1.45, 82 / Math.max(...share));
      tile(x, y, w, k.myth ? 'myth' + (k.ra === 'Legendary' ? ' gold' : '') : (k.ra || 'plain').toLowerCase(), G.pic('weapon', id + (k.myth ? '_myth' : '')), share.map(n => n * more), k.myth ? 6 : k.ra ? 5 : 0);
    }
    function card(x, y, w, c, h) {
      const color = tone(c, h.e), pale = [1, 3, 5].reduce((n, i) => n + parseInt(color.slice(i, i + 2), 16), 0) > 480, ink = pale ? '#1a1f3b' : INK;
      fill(x, y, w, w, w * .11, down(y, w, [0, mix(color, '#ffffff', .16)], [.5, color], [1, mix(color, '#10142a', pale ? .1 : .42)]));
      line(x + 2, y + 2, w - 4, w - 4, w * .08, 'rgba(255, 255, 255, .5)', 1.2);
      tinted(symbol(c, h.e), ink, x + w * .24, y + w * .13, w * .52, w * .46);
      shade(pale ? 'rgba(255, 255, 255, .5)' : 'rgba(8, 10, 28, .7)', 3, 0, () => text(c === 'el' ? G.ELEMENT[h.e] : R.CARD[c], x + w / 2, y + w * .86, 13, ink, { w: w - 7, min: 10, align: 'center', font: SANS }));
    }

    /* ----- a party ----- */
    const ART = 132, GAP = 11, STAGE = 306, ROOM = WIDE - PAD * 2 - STAGE - 34, CELL = (ROOM - GAP * 3) / 4, GEAR = (CELL - 12) / 3, HEAD = 40, TEAM = 24, OPT = 27;
    const titled = b => b.teams.length > 1 || b.spot.teams.filter(R.used).length > 1;
    const headed = (b, t) => titled(b) || !!t.relic || !!t.merch;
    const opted = t => t.slots.some(s => s && s.o);
    const tall = (b, t) => (headed(b, t) ? HEAD + 10 : 0) + ART + 7 + GEAR + (opted(t) ? OPT + 6 : 0);

    // What a hero has as the option of the relic, in a line under the three tiles. The picture of the relic says what it belongs to.
    function option(x, y, o, relic) {
      if (!o) return empty(x, y, CELL, OPT, 7);
      const c = mix(tone(o), '#ffffff', .5), at = x + (relic ? 36 : 10);
      fill(x, y, CELL, OPT, 7, mix(tone(o), NIGHT, .7)); line(x, y, CELL, OPT, 6, mix(tone(o), NIGHT, .3), 1.2);
      if (relic) fit(R.pic('relic', relic), x + 8, y + 3, 21, 21, { crisp: true });
      tinted(symbol(o), c, at, y + 6, 15, 15);
      text(R.OPTION[o], at + 21, y + 18.8, 14.5, INK, { font: SANS, w: CELL - at + x - 30 });
    }
    function person(x, y, s, i, t) {
      if (opted(t)) option(x, y + ART + 7 + GEAR + 6, s && s.o, t.relic);
      if (!s) { empty(x, y, CELL, ART, 10); return [0, 1, 2].forEach(k => empty(x + k * (GEAR + 6), y + ART + 7, GEAR, GEAR, GEAR * .11)); }
      const h = G.heroes.get(s.h), color = look('ray-' + h.e).ray, foot = y + ART + 7;
      inside(() => shape(x, y, CELL, ART, 10), () => {
        g.fillStyle = '#262d50'; g.fillRect(x, y, CELL, ART);
        cover(G.pic('card', G.artOf(h, S.myth && h.m ? 'm' : '')), x, y, CELL, ART, .5, .2);
        g.fillStyle = down(y, ART, [.5, 'rgba(12, 16, 36, 0)'], [.78, 'rgba(12, 16, 36, .72)'], [1, 'rgba(12, 16, 36, .94)']); g.fillRect(x, y, CELL, ART);
        g.fillStyle = color; g.fillRect(x, y + ART - 4, CELL, 4);
        tinted(sign('sign-' + h.e), color, x + 8, y + ART - 31, 19, 19);
        text(G.nameOf(s.h), x + 32, y + ART - 15, 20, INK, { w: CELL - 40 });
        if (!i) { fill(x, y, 38, 27, [0, 0, 10, 0], GOLD); crown(x + 9, y + 4, .98, '#2a2003'); }
        if (s.d && R.shieldFits(s)) { shade('rgba(6, 8, 26, .8)', 6, 0, () => fill(x + CELL - 47, y + 5, 42, 42, 5, '#333e61')); item(x + CELL - 47, y + 5, 42, 'shield', s.d); }
      });
      if (s.w) weapon(x, foot, GEAR, s.w); else empty(x, foot, GEAR, GEAR, GEAR * .11);
      if (s.a) item(x + GEAR + 6, foot, GEAR, 'accessory', s.a); else empty(x + GEAR + 6, foot, GEAR, GEAR, GEAR * .11);
      if (s.c) card(x + (GEAR + 6) * 2, foot, GEAR, s.c, h); else empty(x + (GEAR + 6) * 2, foot, GEAR, GEAR, GEAR * .11);
    }
    function party(b, t, x, y) {
      if (headed(b, t)) {
        const color = look('ray-' + (b.spot.e || 'B')).ray, end = x + ROOM;
        let at = x;
        if (titled(b)) {
          const word = R.teamName(b.spot.teams.indexOf(t)).toUpperCase();
          g.font = '700 18px ' + DISPLAY; g.letterSpacing = '.5px';
          const w = g.measureText(word).width + 26;
          fill(at, y + 3, w, HEAD - 6, 8, mix(color, NIGHT, .78)); line(at, y + 3, w, HEAD - 6, 7, mix(color, NIGHT, .35), 1.5);
          text(word, at + 13, y + 26.5, 18, mix(color, '#ffffff', .35), { space: .5 });
          at += w + 18;
        }
        // The relic says more than the merch, so it gets more room.
        const both = t.relic && t.merch, room = end - at, first = both ? room * .55 : room;
        if (t.relic) {
          const on = R.hasBuff(t), tx = at + HEAD + 10, w = first - HEAD - 24;
          item(at, y, HEAD, 'relic', t.relic);
          text(D.relic[t.relic].n, tx, y + 16, 17, INK, { w: w });
          text((on ? 'Buff: ' : 'Full party: ') + R.buffWords(t.relic), tx, y + 35, 14.5, on ? '#8fe0a5' : DIM, { font: SANS, bold: 600, w: w });
          at += first;
        }
        if (t.merch) { item(at, y, HEAD, 'merch', t.merch); text(D.merch[t.merch].n, at + HEAD + 10, y + 26, 17, INK, { w: end - at - HEAD - 10 }); }
        y += HEAD + 10;
      }
      t.slots.forEach((s, i) => person(x + i * (CELL + GAP), y, s, i, t));
    }

    /* ----- a boss ----- */
    const EDGE = 26;                     // the stage is wider at the top than at the foot by this much
    const stage = (x, y, h) => { g.beginPath(); g.moveTo(x, y); g.lineTo(x + STAGE, y); g.lineTo(x + STAGE - EDGE, y + h); g.lineTo(x, y + h); g.closePath(); };
    function band(b, y, i) {
      const x = PAD, w = WIDE - PAD * 2, h = b.h, spot = b.spot, color = look('ray-' + (spot.e || 'B')).ray, boss = spot.b && D.boss[spot.b];
      inside(() => shape(x, y, w, h, 20), () => {
        g.fillStyle = across(x, w, [.2, '#1a2040'], [1, '#141932']); g.fillRect(x, y, w, h);
        g.fillStyle = across(x + STAGE - EDGE, 260, [0, mix(color, '#1a2040', .78)], [1, '#1a204000']); g.fillRect(x + STAGE - EDGE, y, 300, h);
        inside(() => stage(x, y, h), () => {
          cover(R.pic('scene', season.bg), x, y, STAGE, h, .12 + i * .25, .45);
          g.fillStyle = down(y, h, [0, 'rgba(12, 15, 34, .72)'], [.4, 'rgba(12, 15, 34, .22)'], [1, 'rgba(12, 15, 34, .88)']); g.fillRect(x, y, STAGE, h);
          const low = Math.min(h, 340), top = y + Math.min((h - low) / 2, 140), glow = g.createRadialGradient(x + 146, top + low * .5, 10, x + 146, top + low * .5, 190);
          glow.addColorStop(0, color + '8c'); glow.addColorStop(1, color + '00'); g.fillStyle = glow; g.fillRect(x, y, STAGE, h);
          if (boss) shade(color, 16, 0, () => fit(R.pic('boss', spot.b), x + 12, top + 54, STAGE - EDGE - 18, low - 54 - 62, { low: true, most: 3.4, crisp: true }));
          let tx = x + 18;
          if (spot.e) { hexagon(x + 16, top + 14, 34, spot.e); text(G.ELEMENT[spot.e].toUpperCase(), x + 59, top + 39.5, 17, mix(color, '#ffffff', .35), { space: 1.5 }); }
          if (spot.f) { fill(x + STAGE - 128, top + 19, 104, 28, 7, '#8c1f1f'); text('DAY ' + spot.f + ' FEVER', x + STAGE - 76, top + 38.5, 14.5, '#ffe9b0', { align: 'center' }); }
          shade('rgba(4, 6, 20, .95)', 10, 1, () => text(boss ? boss.n : 'No boss yet', tx, top + low - 24, 33, INK, { w: STAGE - EDGE - 32, min: 20 }));
        });
        // The slanted edge glows in the colour of the element.
        g.beginPath(); g.moveTo(x + STAGE, y); g.lineTo(x + STAGE - EDGE, y + h); g.strokeStyle = color; g.lineWidth = 4; g.stroke();
        let at = y + 20;
        const px = x + STAGE + 16;
        b.teams.forEach((t, k) => {
          if (k) { g.fillStyle = 'rgba(160, 175, 225, .2)'; g.fillRect(px, at - TEAM / 2 - .75, ROOM, 1.5); }
          party(b, t, px, at);
          at += tall(b, t) + TEAM;
        });
        if (!b.teams.length) text('No party yet', px + ROOM / 2, y + h / 2 + 7, 21, DIM, { align: 'center', font: SANS, bold: 600 });
      });
      line(x, y, w, h, 19, mix(color, NIGHT, .42), 2);
    }

    /* ----- the whole image ----- */
    const every = season.spots.map((spot, i) => ({ spot: spot, i: i, teams: (opt.which === 'open' ? [R.teamOf(spot)] : spot.teams).filter(R.used) })).filter(b => b.spot.b);
    const some = every.filter(b => opt.which === 'one' ? b.i === R.state.spot : b.teams.length), bands = some.length ? some : every;
    // A boss without a party has nothing to say here, unless nobody has one yet.
    bands.forEach(b => { b.h = Math.max(b.teams.length ? 262 : 210, b.teams.reduce((h, t) => h + tall(b, t) + TEAM, 0) - TEAM + 40); });
    g.font = '600 22px ' + SANS;
    const note = lines(season.note, WIDE - PAD * 2 - 60), noteH = note.length ? note.length * 32 + 34 : 0, TOP = 158, SPACE = 16;
    const high = TOP + bands.reduce((h, b) => h + b.h + SPACE, 0) + (noteH ? noteH + SPACE : 0) + PAD - SPACE;
    // A long image gets fewer pixels, so that the file stays below the 10 MB many chats allow, but never less than its text needs.
    // Phones can't make an image of more than about 16.7 million pixels at all.
    const size = WIDE * high;
    scale = Math.min(2, Math.max(Math.sqrt(7e6 / size), Math.min(1, Math.sqrt(16e6 / size))));
    canvas.width = Math.round(WIDE * scale); canvas.height = Math.round(high * scale);
    g.scale(scale, scale);

    g.fillStyle = NIGHT; g.fillRect(0, 0, WIDE, high);
    cover(R.pic('scene', season.bg), 0, 0, WIDE, 320, .5, .3);
    g.fillStyle = down(0, 322, [0, 'rgba(12, 15, 34, .35)'], [.42, 'rgba(12, 15, 34, .72)'], [1, NIGHT]); g.fillRect(0, 0, WIDE, 322);
    g.fillStyle = across(0, 620, [0, 'rgba(12, 15, 34, .8)'], [1, 'rgba(12, 15, 34, 0)']); g.fillRect(0, 0, 620, 200);
    shade('rgba(4, 6, 20, .9)', 14, 4, () => {
      text('RAID', PAD + 4, 76, 38, INK, { space: 7 });
      const w = text('SEASON', PAD + 4, 118, 38, INK, { space: 7 });
      text(String(season.n), PAD + w + 22, 119, 108, down(38, 84, [0, '#fff3cf'], [1, '#ffbe3a']), { w: 330 });
    });
    // The fever days at a glance, also of the bosses that aren't in this image.
    const days = every.filter(b => b.spot.f && b.spot.e).sort((a, b) => a.spot.f - b.spot.f), step = 78, dx = WIDE - PAD - days.length * step - 18;
    if (days.length > 1) {
      fill(dx, 20, days.length * step + 18, 120, 16, 'rgba(12, 15, 34, .72)');
      text('FEVER DAYS', dx + 9 + days.length * step / 2, 43, 14, GOLD, { align: 'center', space: 2 });
      days.forEach((b, i) => { hexagon(dx + 9 + i * step + (step - 42) / 2, 54, 42, b.spot.e); text('Day ' + b.spot.f, dx + 9 + i * step + step / 2, 126, 18, INK, { align: 'center' }); });
    }
    let y = TOP;
    bands.forEach(b => { band(b, y, b.i); y += b.h + SPACE; });
    if (noteH) {
      fill(PAD, y, WIDE - PAD * 2, noteH, 16, '#1a2040'); fill(PAD, y, 7, noteH, [16, 0, 0, 16], GOLD);
      note.forEach((s, i) => text(s, PAD + 32, y + 43 + i * 32, 22, INK, { font: SANS, bold: 600 }));
    }
    return canvas;

    // Breaks a text into lines of at most this width; a very long word is cut.
    function lines(all, wide) {
      const out = [];
      if (all) all.split('\n').forEach(row => {
        let now = '';
        row.split(/(\s+)/).flatMap(w => g.measureText(w).width > wide ? Array.from(w) : [w]).forEach(w => { if (now.trim() && g.measureText(now + w).width > wide) { out.push(now.trim()); now = w.trim(); } else now += w; });
        out.push(now.trim());
      });
      return out;
    }
  }
  // The first try only finds out which pictures are needed.
  async function finished(season, opt) {
    for (;;) {
      const missing = new Set(), canvas = paint(season, opt, missing);
      if (!missing.size) return canvas;
      await Promise.all(Array.from(missing, load));
    }
  }

  /* ---------- the window ---------- */
  let which = 'all', shot = null, run = 0, wait = 0;
  const say = s => { $('shotSay').textContent = s; };
  const file = () => new File([shot.blob], shot.name, { type: shot.blob.type });
  // The same in words, for those who can't see the image.
  function words(season) {
    const who = t => t.slots.filter(Boolean).map(s => G.nameOf(s.h)).join(', ') || 'no heroes yet';
    return 'Raid season ' + season.n + '. ' + season.spots.filter((x, i) => x.b && (which !== 'one' || i === R.state.spot)).map(x => {
      const teams = (which === 'open' ? [R.teamOf(x)] : x.teams).filter(R.used);
      return R.bossName(x) + ': ' + (teams.map(t => (teams.length > 1 ? R.teamName(x.teams.indexOf(t)) + ' with ' : '') + who(t)).join('; ') || 'no party');
    }).join('. ') + '.';
  }
  async function draw() {
    const season = R.season(), me = ++run, buttons = [$('shotSave'), $('shotCopy'), $('shotSend')];
    view.setAttribute('aria-busy', 'true');
    buttons.forEach(b => { b.disabled = true; });
    // A plan with very many parties is saved as a JPEG, or the file would be too large for many chats. Only a PNG can be copied.
    let png = null, blob = null;
    try {
      const c = await finished(season, { which: which }), as = (type, q) => new Promise(done => c.toBlob(done, type, q));
      png = await as('image/png');
      blob = png && png.size > 9.5e6 ? await as('image/jpeg', .9) || png : png;
    } catch (e) { /* said below */ }
    if (me !== run || !box.open) return;
    view.setAttribute('aria-busy', 'false');
    $('shotWait').hidden = true;
    if (!blob) return say("The image couldn't be drawn. Close this window and try again.");
    if (shot) URL.revokeObjectURL(shot.url);
    shot = { png: png, blob: blob, url: URL.createObjectURL(blob), name: 'raid-season-' + season.n + (blob.type === 'image/jpeg' ? '.jpg' : '.png') };
    $('shotImage').src = shot.url; $('shotImage').alt = words(season); $('shotImage').hidden = false;
    buttons.forEach(b => { b.disabled = false; });
  }
  const label = (id, icon, word) => { $(id).innerHTML = G.icon(G.ICON[icon], 18) + word; };
  label('shotSave', 'save', 'Save image'); label('shotCopy', 'copy', 'Copy image'); label('shotSend', 'share', 'Share');
  $('shotNote').maxLength = R.MAX_NOTE;

  $('raidShare').addEventListener('click', () => {
    const season = R.season(), more = season.spots.some(x => x.teams.filter(R.used).length > 1), boss = R.bossName(R.spot());
    if (which === 'open' && !more) which = 'all';
    $('shotTitle').textContent = 'Summary image of season ' + season.n;
    $('shotWhich').innerHTML = '<legend>What it shows</legend>' + [['all', 'All parties'], more && ['open', 'The open party of each boss'], ['one', 'Only ' + boss]].filter(Boolean).map(([v, w]) => '<label><input type="radio" name="shotWhich" value="' + v + '"' + (v === which ? ' checked' : '') + '>' + G.esc(w) + '</label>').join('');
    $('shotNote').value = season.note;
    $('shotCopy').hidden = !(window.ClipboardItem && navigator.clipboard && navigator.clipboard.write);
    $('shotSend').hidden = !(window.matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({ files: [new File([''], 'a.png', { type: 'image/png' })] }));
    $('shotImage').hidden = true; $('shotWait').hidden = false;
    say('');
    G.hideToast(); G.closeMenus();
    box.showModal();
    view.scrollTop = 0;
    draw();
  });
  $('shotWhich').addEventListener('change', e => { which = e.target.value; say(''); view.scrollTop = 0; draw(); });
  $('shotNote').addEventListener('input', e => { R.season().note = e.target.value.trim().slice(0, R.MAX_NOTE); R.save(); say(''); clearTimeout(wait); wait = setTimeout(draw, 350); });
  $('shotSave').addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = shot.url; a.download = shot.name;
    a.click();
    say('Saved as ' + a.download + '.');
  });
  $('shotCopy').addEventListener('click', async () => {
    try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': shot.png })]); say('Copied. Paste it into a chat or a document.'); } catch (e) { say("The browser didn't allow copying. Use Save image instead."); }
  });
  $('shotSend').addEventListener('click', async () => {
    try { await navigator.share({ files: [file()] }); } catch (e) { if (e.name !== 'AbortError') say("The browser couldn't share it. Use Save image instead."); }
  });
  $('shotClose').addEventListener('click', () => box.close());
  box.addEventListener('click', e => { if (e.target === box) box.close(); });
  // The browser tells this a moment later. When the window is already open again by then, its new image must not be given up.
  box.addEventListener('close', () => { if (!box.open) { clearTimeout(wait); run++; } });
})();
