import { describe, expect, it } from 'vitest';
import { magicRulesProblems } from '../../../../src/data/cwn-check.ts';
import { learnableSpells } from '../../../../src/game/cwn/magic.ts';
import { takeLoot } from '../../../../src/game/cwn/crawl/act.ts';
import { linkedItems, linksOf, wardOf } from '../../../../src/game/cwn/wastes/links.ts';
import { effortCap, effortLeft, strainRoom } from '../../../../src/game/cwn/wastes/magic.ts';
import {
  drink,
  findMagic,
  identify,
  itemLabel,
  link,
  recharge,
  stow,
  stowGrimoire,
  study,
  unlink,
} from '../../../../src/game/cwn/wastes/magic-items.ts';
import { summonEffortLeft } from '../../../../src/game/cwn/wastes/spirits.ts';
import { camp } from '../../../../src/game/cwn/wastes/travel.ts';
import { newWastesWorld, type WastesContext } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { scriptedThen } from '../../../helpers/scripted-rng.ts';
import { nth } from '../combat/helpers.ts';
import { high } from '../combat/spell-helpers.ts';
import { cwn, rules } from '../fixture.ts';
import { mage, summoner } from '../mage-fixture.ts';
import { operator, tiny, tinyCtx } from './helpers.ts';

// vendor/cwn-srd/ 6.4.1, 6.4.2; Sam's calls, Chrome Wastes magic items.
const s = (faces: number[]) => scriptedThen(faces, high);
const t = rules.magic.treasure;
const at = (id: string) => t.items.findIndex((i) => i.id === id);
const fresh = () =>
  newWastesWorld(
    tinyCtx,
    [
      mage({ id: 'm', name: 'Mox', level: 3 }),
      summoner({ id: 's', name: 'Sid', level: 3 }),
      operator('a', { magic: true }),
    ],
    createRng('w'),
    true,
  );

describe('the magic items shipped', () => {
  it('name real weapons, armor, and played spells, once each', () => {
    expect(magicRulesProblems(cwn, rules.magic)).toEqual([]);
    const broken = {
      ...rules.magic,
      treasure: {
        ...t,
        items: [
          { id: 'x', name: 'X', price: 1, kind: 'weapon' as const, base: 'laser', bonus: 1 },
          { id: 'x', name: 'X', price: 1, kind: 'armor' as const, base: 'tin', bonus: 1 },
          {
            id: 'w',
            name: 'W',
            price: 1,
            kind: 'wand' as const,
            spell: 'cloak',
            level: 1,
            charges: 1,
          },
        ],
      },
    };
    expect(magicRulesProblems(cwn, broken)).toEqual([
      'treasure/x: unknown weapon laser',
      'treasure: x is listed twice',
      'treasure/x: unknown armor tin',
      "treasure/w: cloak isn't a played spell",
    ]);
  });
});

describe('finding magic', () => {
  it('only in games with magic on, on the map’s odds: an item or a grimoire', () => {
    const mundane = newWastesWorld(tinyCtx, [operator('a')], createRng('w'), false);
    expect(findMagic(tinyCtx, mundane, s([]))).toBeNull();
    const w = fresh();
    expect(findMagic(tinyCtx, w, s([2]))).toBeNull();
    expect(findMagic(tinyCtx, w, s([1, 2, at('wand-blast')]))).toBe('an unknown wand');
    expect(nth(w.stash.magic, 0)).toEqual({
      uid: 'magic-1',
      item: 'wand-blast',
      identified: false,
      linked: null,
      charges: 4,
    });
    const first = nth(learnableSpells(cwn, rules), 0);
    expect(findMagic(tinyCtx, w, s([1, 1, 0]))).toBe(`a grimoire of ${first.name}`);
    expect(w.stash.grimoires).toEqual([{ uid: 'grimoire-2', spell: first.id, studied: {} }]);
    // Farther out the odds are better: 1 in 4 at +50%.
    const far: WastesContext = {
      ...tinyCtx,
      content: { ...tiny, maps: tiny.maps.map((m) => ({ ...m, markup: 50 })) },
    };
    expect(findMagic(far, fresh(), s([4]))).toBeNull();
    const odd: WastesContext = {
      ...tinyCtx,
      content: { ...tiny, maps: [] },
      rules: {
        ...rules,
        magic: { ...rules.magic, treasure: { ...t, loot: [{ markup: 10, odds: 2 }] } },
      },
    };
    expect(findMagic(odd, fresh(), s([2]))).toBeNull();
  });

  it('turns up in a cache’s loot', () => {
    const w = fresh();
    const none = {
      bullets: null,
      scrap: null,
      components: null,
      fuel: null,
      items: [],
      implants: [],
    };
    takeLoot(tinyCtx, w, s([1, 2, at('ward-soak')]), none);
    expect(w.log.at(-1)).toBe(
      'The crew finds 0 bullets, 0 scrap, 0 components, and 0 fuel, and an unknown charm.',
    );
  });

  it('names what it can', () => {
    const w = fresh();
    const m = stow(tinyCtx, w, 'ward-soak', true);
    expect(itemLabel(tinyCtx, m)).toBe('Ward of Stone');
    expect(itemLabel(tinyCtx, { ...m, identified: false })).toBe('an unknown charm');
    expect(itemLabel(tinyCtx, { ...m, item: 'nonesuch' })).toBe('nonesuch');
    expect(stow(tinyCtx, w, 'mending-draught', false).charges).toBeNull();
  });
});

describe('identifying (6.4.1)', () => {
  it('takes someone with Cast-0 or Summon-0 and a shift of the day', () => {
    const w = fresh();
    const m = stow(tinyCtx, w, 'wand-stun', false);
    expect(identify(tinyCtx, w, 'm', 'nope')).toBe('no such item');
    expect(identify(tinyCtx, w, 'a', m.uid)).toBe('a needs Cast-0 or Summon-0 to identify it');
    w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    expect(identify(tinyCtx, w, 'm', m.uid)).toBe('not now');
    w.encounter = null;
    w.steps = 7;
    expect(identify(tinyCtx, w, 'm', m.uid)).toBe('the day is spent: make camp');
    w.steps = 0;
    expect(identify(tinyCtx, w, 'm', m.uid)).toBeNull();
    expect(w.steps).toBe(2);
    expect(w.log.at(-1)).toBe('Mox studies an unknown wand: it’s Wand of Stunning.');
    expect(identify(tinyCtx, w, 's', m.uid)).toBe('it’s already known');
    const other = stow(tinyCtx, w, 'wand-curse', false);
    expect(identify(tinyCtx, w, 's', other.uid)).toBeNull();
  });
});

describe('linking (6.4.2)', () => {
  it('holds a point of Strain, and a point of the arcanist’s Effort, till unlinked', () => {
    const w = fresh();
    const m = stow(tinyCtx, w, 'ward-strain', true);
    const e = stow(tinyCtx, w, 'mending-draught', true);
    const u = stow(tinyCtx, w, 'ward-soak', false);
    const mox = nth(w.crew, 0);
    const room = strainRoom(tinyCtx, w, mox);
    const max = effortCap(tinyCtx, w, mox);
    expect(link(tinyCtx, w, 'm', 'nope')).toBe('no such item');
    expect(link(tinyCtx, w, 'm', e.uid)).toBe('elixirs need no link');
    expect(link(tinyCtx, w, 'm', u.uid)).toBe('identify it first');
    expect(link(tinyCtx, w, 'm', m.uid)).toBeNull();
    expect(link(tinyCtx, w, 'm', m.uid)).toBe('it’s already linked to Mox');
    // The Ward of Calm's +1 room pays for its own link.
    expect(strainRoom(tinyCtx, w, mox)).toBe(room);
    expect(linksOf(w, 'm')).toBe(1);
    expect(effortCap(tinyCtx, w, mox)).toBe(max - 1);
    expect(effortLeft(tinyCtx, w, mox)).toBe(max - 1);
    expect(w.log.at(-1)).toBe('Mox links with Ward of Calm.');
    const left = summonEffortLeft(tinyCtx, w, nth(w.crew, 1));
    const soak = stow(tinyCtx, w, 'ward-soak', true);
    link(tinyCtx, w, 's', soak.uid);
    expect(summonEffortLeft(tinyCtx, w, nth(w.crew, 1))).toBe(Math.max(0, left - 1));
    const plain = stow(tinyCtx, w, 'ward-ac-1', true);
    expect(link(tinyCtx, w, 'a', plain.uid)).toBeNull();
    expect(linkedItems(tinyCtx, w, 'a').map((i) => i.id)).toEqual(['ward-ac-1']);
    expect(wardOf(tinyCtx, w, 'a', 'ac')).toBe(1);
    expect(unlink(tinyCtx, w, 'nope')).toBe('it isn’t linked');
    expect(unlink(tinyCtx, w, m.uid)).toBeNull();
    expect(w.log.at(-1)).toBe('Mox unravels the link with Ward of Calm.');
    camp(tinyCtx, w, createRng('c'));
    expect(effortLeft(tinyCtx, w, nth(w.crew, 0))).toBe(max);
  });

  it('takes a mage’s Effort, not their Summoner Effort, if they’re both', () => {
    const both = mage({
      id: 'b',
      name: 'Bo',
      edges: ['spellcaster', 'summoner'],
      skills: { cast: 0, summon: 0 },
    });
    const w = newWastesWorld(tinyCtx, [both], createRng('w'), true);
    const before = summonEffortLeft(tinyCtx, w, both);
    link(tinyCtx, w, 'b', stow(tinyCtx, w, 'ward-soak', true).uid);
    camp(tinyCtx, w, createRng('c'));
    expect(summonEffortLeft(tinyCtx, w, nth(w.crew, 0))).toBe(before);
  });

  it('needs someone who knows how, room for the Strain, and no fight', () => {
    const w = newWastesWorld(tinyCtx, [operator('a'), operator('b')], createRng('w'), true);
    const m = stow(tinyCtx, w, 'ward-soak', true);
    expect(link(tinyCtx, w, 'a', m.uid)).toBe('no one in the crew knows how to link it');
    w.crew = w.crew.map((o) => ({ ...o, skills: { ...o.skills, cast: 0 } }));
    w.strain = { a: 99 };
    expect(link(tinyCtx, w, 'a', m.uid)).toBe("a can't bear more System Strain");
    w.crawl = { site: 'x' } as unknown as typeof w.crawl;
    expect(link(tinyCtx, w, 'a', m.uid)).toBe('not now');
    w.crawl = null;
    w.stash.magic = [{ ...m, linked: 'gone' }];
    expect(unlink(tinyCtx, w, m.uid)).toBeNull();
    expect(w.log.at(-1)).toBe('Its owner unravels the link with Ward of Stone.');
  });
});

describe('wands, elixirs, and grimoires', () => {
  it('a linked mage recharges a wand with a point of the day’s Effort', () => {
    const w = fresh();
    const wand = stow(tinyCtx, w, 'wand-blast', true);
    const ward = stow(tinyCtx, w, 'ward-soak', true);
    expect(recharge(tinyCtx, w, ward.uid)).toBe('no such wand');
    expect(recharge(tinyCtx, w, wand.uid)).toBe('only a mage linked to it can recharge it');
    link(tinyCtx, w, 's', wand.uid);
    expect(recharge(tinyCtx, w, wand.uid)).toBe('only a mage linked to it can recharge it');
    link(tinyCtx, w, 'm', wand.uid);
    expect(recharge(tinyCtx, w, wand.uid)).toBe('it’s fully charged');
    w.stash.magic = w.stash.magic.map((x) => (x.uid === wand.uid ? { ...x, charges: 0 } : x));
    w.effort = { m: 0 };
    expect(recharge(tinyCtx, w, wand.uid)).toBe('Mox has no Effort left today');
    w.effort = { m: 2 };
    expect(recharge(tinyCtx, w, wand.uid)).toBeNull();
    expect(w.effort.m).toBe(1);
    expect(w.stash.magic.find((x) => x.uid === wand.uid)?.charges).toBe(1);
    w.stash.magic = w.stash.magic.map((x) => (x.uid === wand.uid ? { ...x, charges: null } : x));
    expect(recharge(tinyCtx, w, wand.uid)).toBeNull();
  });

  it('an elixir heals and eases Strain, then it’s gone', () => {
    const w = fresh();
    const heal = stow(tinyCtx, w, 'mending-draught', false);
    const clear = stow(tinyCtx, w, 'purging-draught', true);
    w.crew = w.crew.map((o) => (o.id === 'a' ? { ...o, hp: 1, maxHp: 30 } : o));
    expect(drink(tinyCtx, w, s([]), 'nope', 'a')).toBe('no such elixir');
    expect(drink(tinyCtx, w, s([]), heal.uid, 'x')).toBe('no such operator');
    w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    expect(drink(tinyCtx, w, s([]), heal.uid, 'a')).toBe('not now');
    w.encounter = null;
    expect(drink(tinyCtx, w, s([3, 4]), heal.uid, 'a')).toBeNull();
    expect(nth(w.crew, 2).hp).toBe(8);
    expect(w.log.at(-1)).toBe('a drinks an unknown elixir, healing 7.');
    w.strain = { a: 3, m: 1 };
    drink(tinyCtx, w, s([]), clear.uid, 'a');
    expect(w.strain).toEqual({ a: 1, m: 1 });
    expect(w.log.at(-1)).toBe('a drinks Purging Draught, easing 2 Strain.');
    const more = stow(tinyCtx, w, 'clearing-draught', true);
    w.strain = { a: 1 };
    drink(tinyCtx, w, s([]), more.uid, 'a');
    expect(w.strain).toEqual({});
    expect(w.stash.magic).toEqual([]);
  });

  it('a mage learns a grimoire’s spell over four shifts of study', () => {
    const w = fresh();
    stowGrimoire(w, 'slow');
    stowGrimoire(w, 'stun');
    const g = nth(w.stash.grimoires, 0);
    expect(study(tinyCtx, w, 'm', 'nope')).toBe('no such grimoire');
    expect(study(tinyCtx, w, 'a', g.uid)).toBe("a isn't a Spellcaster");
    for (let i = 1; i <= 3; i++) expect(study(tinyCtx, w, 'm', g.uid)).toBeNull();
    expect(w.log.at(-1)).toBe('Mox studies the grimoire of Slow (3 of 4).');
    w.steps = 7;
    expect(study(tinyCtx, w, 'm', g.uid)).toBe('the day is spent: make camp');
    camp(tinyCtx, w, createRng('c'));
    expect(study(tinyCtx, w, 'm', g.uid)).toBeNull();
    expect(nth(w.crew, 0).spells).toContain('slow');
    expect(nth(w.stash.grimoires, 0).studied).toEqual({});
    expect(w.log.at(-1)).toBe('Mox learns Slow from the grimoire.');
    expect(study(tinyCtx, w, 'm', g.uid)).toBe('Mox already knows it');
    stowGrimoire(w, 'nonesuch');
    w.crew = w.crew.map((o) => (o.id === 'm' ? { ...o, spells: [] } : o));
    w.stash.grimoires = [{ uid: 'g', spell: 'nonesuch', studied: { m: 3 } }];
    study(tinyCtx, w, 'm', 'g');
    expect(w.log.at(-1)).toBe('Mox learns nonesuch from the grimoire.');
  });
});
