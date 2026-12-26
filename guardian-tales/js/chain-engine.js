'use strict';

/* =====================================================================
   Chain skills: does a party's chain connect?

   Hero 1 is the leader. The leader's weapon skill puts enemies in a state. Any hero in the party whose chain
   skill works on that state can follow, the leader too, and puts them in the next state. A chain skill has a
   20 second cooldown, so each one counts once.

   States: A airborne, D downed, I injured, X any of them, ? airborne or downed (not known which).
   ===================================================================== */
window.GTChain = (function () {
  // A hero with two exclusive weapons has a chain skill for each. The second one needs the second weapon;
  // any other weapon leaves the first.
  function skillsWith(hero, weapon) {
    const kit = Math.max(0, hero.w.indexOf(weapon));
    return hero.c.filter(c => c[3] < 0 || c[3] === kit);
  }

  // Every way this hero can join a chain. unsure: "from" when the first state is a guess, "ascent" when it needs ascent.
  function links(hero, weapon) {
    return skillsWith(hero, weapon).flatMap(([from, to, name, , when]) =>
      (from === '?' ? ['A', 'D'] : [from]).map(f => ({
        id: hero.id, from: f, to: to, name: name,
        unsure: from === '?' ? 'from' : when === 'after ascent' ? 'ascent' : ''
      })));
  }

  const doubts = run => run.filter(x => x.unsure).length;

  // The longest chain from a state, and among equals the one with the fewest guesses.
  function longest(state, members) {
    let best = [];
    for (const m of members) {
      for (const link of links(m.hero, m.weapon)) {
        if (link.from !== state && link.from !== 'X') continue;
        const run = [link, ...longest(link.to, members.filter(x => x !== m))];
        if (run.length > best.length || (run.length === best.length && doubts(run) < doubts(best))) best = run;
      }
    }
    return best;
  }

  /* members: one { hero, weapon, fits } or null for each place; fits is false when the hero can't equip that weapon. weapons: the weapon list, to look up the leader's weapon skill.
     result:  "empty"    fewer than two heroes
              "few"      fewer than two chain skills
              "leader"   nobody in the first place
              "unarmed"  the leader has no weapon
              "misfit"   the leader can't equip their weapon
              "unknown"  not known which state the leader's weapon causes; byState has the chain length for each
              "chain"    start is the first state, run the links in order, left who can't join */
  function check(members, weapons) {
    const here = members.filter(Boolean), able = here.filter(m => m.hero.c.length), lead = members[0];
    const out = { result: 'empty', total: able.length, without: here.filter(m => !m.hero.c.length).map(m => m.hero.id), run: [], left: [] };
    if (here.length < 2) return out;
    if (able.length < 2) return { ...out, result: 'few' };
    if (!lead) return { ...out, result: 'leader' };
    if (!lead.weapon) return { ...out, result: 'unarmed' };
    if (lead.fits === false) return { ...out, result: 'misfit' };
    const skill = weapons[lead.weapon].s, start = skill ? skill[0] : '';
    if (!start) return { ...out, result: 'unknown', byState: ['A', 'D', 'I'].map(s => [s, longest(s, able).length]) };
    const run = longest(start, able);
    const left = able.filter(m => !run.some(x => x.id === m.hero.id))
      .map(m => ({ id: m.hero.id, needs: [...new Set(links(m.hero, m.weapon).map(x => x.from))] }));
    return { ...out, result: 'chain', start: start, run: run, left: left };
  }

  return { skillsWith: skillsWith, longest: longest, check: check };
})();
