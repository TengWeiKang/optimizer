'use strict';

/* =====================================================================
   Raid seasons: what is planned against their bosses, and the small pieces the raid tab and its picture are built from.

   The raid parties are saved in this browser together with the collection (store.js), in the form of the old party builder page. Their backup
   file is separate: a raid file has no heroes owned and no parties of the Parties tab, and a collection file has no raid parties.
   ===================================================================== */
(function () {
  const G = window.GT, D = window.GT_RAID, FILE = 'gt-raid', SPOTS = 4, MOST = 12, MAX_NOTE = 300;
  const RARITY = { E: 'Epic', L: 'Legendary', U: 'Unique', R: 'Rare', N: 'Normal' };
  const OPTION = { skill: 'Skill', crit: 'Crit', atk: 'Atk', def: 'Def', hp: 'HP', heal: 'Heal' };                    // the basic option of a relic
  const CARD = { skill: 'Skill', crit: 'Crit', atk: 'Atk', el: 'Element Atk', def: 'Def', hp: 'HP' };                 // el: attack of the hero's own element
  const NEWEST = Math.max(...D.seasons.map(s => s.n));

  /* A season: { n, note, bg: its scene, spots: four bosses }. A boss: { b: which one, e: element, f: day of its fever, p: the party shown, teams }.
     A team: { relic, merch, slots }; relic and merch are the same for all four heroes. A slot: { h: hero, w: weapon, a: accessory, d: shield, c: card stat,
     o: the basic option of their relic }. */
  const R = { seasons: [], open: 0, spot: 0 };
  const list = x => Array.isArray(x) ? x : [];
  const known = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k) ? k : '';
  const within = (x, n) => Number.isInteger(x) && x >= 0 && x < n ? x : 0;
  const blankSlot = (h, w) => ({ h: h, w: w || null, a: '', d: '', c: '', o: '' });
  const blankTeam = () => ({ relic: '', merch: '', slots: Array(G.PLACES).fill(null) });
  const blankSpot = (b, e, f) => ({ b: b || '', e: e || '', f: f ? String(f) : '', p: 0, teams: [blankTeam()] });
  const fromData = s => ({ n: s.n, note: '', bg: s.scene, spots: s.bosses.map(x => blankSpot(...x)) });

  const canShield = id => G.heroes.get(id).u.includes('shield');
  // A shield goes with the one type of weapon that stands right before it in what a hero can equip: a Knight wears one with a sword, not with a bow.
  const shieldFits = s => { const u = G.heroes.get(s.h).u, t = s.w && G.typeOf(s.w); return canShield(s.h) && (!t || t === u[u.indexOf('shield') - 1]); };
  const used = t => t.slots.some(Boolean) || !!t.relic || !!t.merch;
  const planned = s => !!s.note || s.spots.some(x => x.teams.some(used));

  /* ---------- reading what was saved ---------- */
  // Takes only what this page knows, so an old or edited file can't break it.
  function readTeam(t) {
    t = t && typeof t === 'object' ? t : {};
    const seen = new Set(), out = blankTeam();
    out.relic = known(D.relic, t.relic) || known(D.relic, t.merch);
    const shared = known(OPTION, t.opt) || known(OPTION, t.sub);   // older saves have one option for the whole party: every hero gets it
    out.merch = known(D.merch, t.merch);
    out.slots = out.slots.map((_, i) => {
      const x = list(t.slots)[i], h = x && G.heroes.has(x.h) && G.home(x.h);
      if (!h || seen.has(h)) return null;
      seen.add(h);
      return { h: h, w: known(G.weapons, x.w) || null, a: known(D.accessory, x.a), d: canShield(h) ? known(D.shield, x.d) : '', c: known(CARD, x.c) || known(G.ELEMENT, x.c) && 'el', o: 'o' in x ? known(OPTION, x.o) : shared };
    });
    ['n', 'dmg', 'fev', 'days'].forEach(k => { if (t[k] && typeof t[k] === 'string') out[k] = t[k].slice(0, 40); });   // only the old page knows these
    return out;
  }
  function readSeason(s) {
    const met = new Set();
    return {
      n: within(s.n, 10000) || 1, note: typeof s.note === 'string' ? s.note.trim().slice(0, MAX_NOTE) : '', bg: known(D.scene, s.bg) || D.seasons[0].scene,
      spots: Array.from({ length: SPOTS }, (_, i) => {
        const x = list(s.spots)[i] || {}, teams = (list(x.teams).length ? list(x.teams).slice(0, MOST) : [x]).map(readTeam);   // an older save has one party, kept right at the boss
        let b = known(D.boss, x.b);
        if (met.has(b)) b = '';
        met.add(b);
        return { b: b, e: known(G.ELEMENT, x.e), f: /^[1-7]$/.test(x.f) ? String(x.f) : '', p: within(x.p, teams.length), teams: teams };
      })
    };
  }
  const readAll = o => list(o && o.raids).filter(s => s && typeof s === 'object').map(readSeason);

  function unpack(o) {
    const old = readAll(o), shown = old[within(o.raid, old.length)], rest = old.slice();
    // The scene, the bosses, their elements and fevers come from raid-data.js. What was saved brings the parties, boss by boss; parties against a boss
    // who isn't in the season go to the one who stands there instead.
    R.seasons = D.seasons.map(fromData);
    R.seasons.forEach(s => {
      const i = rest.findIndex(x => x.n === s.n);
      if (i < 0) return;
      const from = rest.splice(i, 1)[0], left = from.spots.slice(), take = (x, y) => { x.teams = y.teams; x.p = y.p; };
      s.note = from.note;
      s.spots.filter(x => { const k = left.findIndex(y => y.b === x.b); if (k < 0) return true; take(x, left.splice(k, 1)[0]); return false; }).forEach((x, k) => take(x, left[k]));
    });
    // A season this page doesn't know stays as long as something is planned in it.
    R.seasons = R.seasons.concat(rest.filter(planned)).sort((a, b) => b.n - a.n);
    // A season that is new since the last visit opens by itself.
    const fresh = NEWEST > within(o.season, 10000);
    R.open = fresh || !shown ? 0 : Math.max(0, R.seasons.findIndex(s => s.n === shown.n));
    R.spot = fresh ? 0 : within(o.spot, SPOTS);
    if (!season().spots[R.spot].b) R.spot = firstBoss();
  }

  const season = () => R.seasons[R.open], spot = () => season().spots[R.spot], teamOf = x => x.teams[x.p];
  const firstBoss = () => Math.max(0, season().spots.findIndex(x => x.b));
  // A copy, so that Undo is not changed by later edits.
  const pack = () => JSON.parse(JSON.stringify({ raids: R.seasons, raid: R.open, spot: R.spot, season: NEWEST }));
  let last = null;
  const save = () => G.saveRaid(last = pack());
  function reread() { if (G.raidSaved() === last) return; last = G.raidSaved(); unpack(last); }

  /* ---------- the raid file ---------- */
  const toFile = () => ({ app: FILE, v: 1, season: NEWEST, raids: pack().raids.filter(planned) });
  // The seasons in the file take the place of the same seasons here, the others stay. Gives back the seasons it brought, or null.
  // A backup of the old party builder page, which has everything in one file, works too: only its raid parties are used.
  function loadFile(o) {
    if (!o || o.app !== FILE && o.app !== G.KEY) return null;
    const got = readAll(o).filter(planned), numbers = got.map(s => s.n);
    if (!got.length) return got;
    unpack({ raids: got.concat(pack().raids.filter(s => !numbers.includes(s.n))), season: NEWEST });
    R.open = R.seasons.findIndex(s => s.n === Math.max(...numbers));
    R.spot = Math.max(firstBoss(), season().spots.findIndex(x => x.teams.some(used)));
    save();
    return got;
  }

  /* ---------- names ---------- */
  const bossName = x => x.b ? D.boss[x.b].n : 'a boss';
  const teamName = i => 'Party ' + (i + 1);
  // Every hero gets what the relic gives once all four wear the same one, so here as soon as the party is full.
  const buffWords = r => D.relic[r].buff[0] + ' +' + D.relic[r].buff[1] + '%';
  const hasBuff = t => !!t.relic && t.slots.every(Boolean);
  const cardWords = (c, id) => c === 'el' && id ? G.ELEMENT[G.heroes.get(id).e] + ' Atk' : CARD[c];

  /* ---------- pictures ---------- */
  const STARS = { E: 5, L: 5, U: 5, R: 4, N: 3 };
  const pic = (kind, id) => 'images/raid/' + kind + '/' + id + '.webp';
  // How large an item is on its tile, in shares of the tile: as large as fits, but a tiny picture doesn't grow into a few big squares.
  function itemShare(kind, id) { const [w, h] = D[kind][id].z, n = Math.min(3, 74 / w, 68 / h); return [w * n, h * n]; }
  // An item on a tile like the one of a weapon, in the colour of its rarity. more: something small on top of it.
  function itemPic(kind, id, more) {
    const it = D[kind][id], [w, h] = itemShare(kind, id), n = STARS[it.q], say = it.q && RARITY[it.q] + ', ' + n + ' stars';
    return '<span class="gear g-' + (it.q ? RARITY[it.q].toLowerCase() : 'plain') + '"><img src="' + pic(kind, id) + '" style="width:' + w.toFixed(1) + 'cqw;height:' + h.toFixed(1) + 'cqw" alt="" loading="lazy" decoding="async">'
      + (n ? '<span class="rank" role="img" aria-label="' + say + '" title="' + say + '">' + '<i></i>'.repeat(n) + '</span>' : '') + (more || '') + '</span>';
  }
  const symbol = (c, e) => '<i style="--sym:var(--' + (c === 'el' ? 'sign-' + e : 'sym-' + c) + ')"></i>';
  const tone = (c, e) => c === 'el' ? 'ray-' + e : 'stat-' + c;
  const cardPic = (c, e) => '<span class="gear soft ' + tone(c, e) + '" aria-hidden="true"><span class="r-card">' + symbol(c, e) + '</span></span>';
  const optionPic = c => '<span class="gear soft sign-only ' + tone(c) + '" aria-hidden="true">' + symbol(c) + '</span>';
  // The sign of an element in the six-sided frame the raid uses for its bosses.
  const hexa = e => e ? '<span class="hexa ray-' + e + '" role="img" aria-label="' + G.ELEMENT[e] + '" title="' + G.ELEMENT[e] + '"><i style="--sym:var(--sign-' + e + ')"></i></span>' : '';

  reread();
  // The page is also open in another tab: take over what was changed there, before the tools draw themselves.
  window.addEventListener('gtchange', reread);

  G.raid = {
    DATA: D, FILE: FILE, SPOTS: SPOTS, MOST: MOST, MAX_NOTE: MAX_NOTE, RARITY: RARITY, OPTION: OPTION, CARD: CARD, STARS: STARS, state: R,
    season: season, spot: spot, teamOf: teamOf, team: () => teamOf(spot()), firstBoss: firstBoss, blankSlot: blankSlot, blankTeam: blankTeam, used: used, planned: planned, canShield: canShield, shieldFits: shieldFits,
    pack: pack, unpack: unpack, save: save, toFile: toFile, loadFile: loadFile,
    // Whether any raid party has a hero or weapon like this.
    holds: test => R.seasons.some(s => s.spots.some(x => x.teams.some(t => t.slots.some(y => y && test(y))))),
    bossName: bossName, teamName: teamName, buffWords: buffWords, hasBuff: hasBuff, cardWords: cardWords,
    pic: pic, itemShare: itemShare, itemPic: itemPic, cardPic: cardPic, optionPic: optionPic, hexa: hexa
  };
})();
