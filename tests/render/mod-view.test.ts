import { describe, expect, it } from 'vitest';
import { gearOffers } from '../../src/game/cwn/wastes/gear-build.ts';
import { campView, projectText } from '../../src/render/camp-view.ts';
import {
  gearText,
  modName,
  modSuffix,
  offerText,
  stripNote,
  upkeepView,
} from '../../src/render/mod-view.ts';
import { openProjects, startProject } from '../../src/game/cwn/wastes/mod-projects.ts';
import { cwn } from '../game/cwn/fixture.ts';
import { drone, gearOf, inTown, modded, shop, tech } from '../game/cwn/wastes/mod-helpers.ts';
import { townCtx } from '../game/cwn/wastes/town.ts';

describe('mods in words', () => {
  it('names what’s fitted, and what has lapsed or stopped', () => {
    expect(modName(cwn, 'drone', 'boosted-engine')).toBe('Boosted Engine');
    expect(modName(cwn, 'armor', 'nope')).toBe('nope');
    expect(modSuffix(cwn, 'weapon')).toBe('');
    const customized = { id: 'customized' };
    expect(modSuffix(cwn, 'weapon', [customized, { id: 'heavy-sabot', days: 2 }])).toBe(
      ' (Customized, Heavy Sabot lapsed)',
    );
    expect(modSuffix(cwn, 'weapon', [{ ...customized, days: 7 }])).toBe(
      ' (Customized lapsed; stopped by a week without upkeep)',
    );
    const w = shop([tech('a', 1, { inventory: [modded('rifle', 'r', [customized])] })]);
    expect(gearText(cwn, gearOf(w, 'a', 'weapon'))).toBe('a: Rifle (Customized)');
  });

  it('gives a mod’s skills, price, and time: nights at camp, days at a workshop', () => {
    const w = inTown([tech('a', 1, { drones: [drone()], skills: { drive: 2 } })]);
    const text = (kind: 'weapon' | 'drone', id: string) => {
      const offer = gearOffers(townCtx, w, gearOf(w, 'a', kind)).find((o) => o.mod.id === id);
      return offer && offerText(kind, offer);
    };
    expect(text('weapon', 'customized')).toBe(
      'Fix-1 · $1,000 · 0 components · 28 nights, half with a helper',
    );
    expect(text('drone', 'boosted-engine')).toBe(
      'Fix-1 and Drive-2 · $5,750 · 0 components · 11 days, rent included',
    );
  });
});

describe('stripping a mod', () => {
  it('in the wild is a night at camp, with who keeps watch; at a site only a day', () => {
    const w = shop([tech('a', 1), tech('b', 1)]);
    expect(stripNote(townCtx, w)).toBeNull();
    w.position = { col: 2, row: 1 };
    const said = 'Stripping a mod out here takes the day, then a night at camp. Foes may come: ';
    expect(stripNote(townCtx, w)).toMatch(new RegExp(`^${said}[ab] keeps watch\\.$`));
    w.campPlan = { a: 'watch', b: 'watch' };
    expect(stripNote(townCtx, w)).toBe(`${said}a and b keep watch.`);
    w.campPlan = { a: 'scavenge', b: 'sleep' };
    expect(stripNote(townCtx, w)).toBe(`${said}no one keeps watch.`);
    expect(stripNote(townCtx, w, { a: 'sleep', b: 'watch' })).toBe(`${said}b keeps watch.`);
  });
});

describe('the upkeep list', () => {
  it('shows each tech’s room and each mod’s state', () => {
    const gun = (n: number, days?: number) =>
      modded('rifle', `r${n}`, [{ id: 'customized', seq: n, ...(days ? { days } : {}) }]);
    const w = shop([
      tech('a', 1, { inventory: [gun(1), gun(2, 3), gun(3, 8), gun(4), gun(5, 1), gun(6, 9)] }),
      tech('b', null),
    ]);
    expect(upkeepView(townCtx, w)).toEqual({
      techs: ['a: 3 of 3'],
      rows: [
        ['kept up by a', false],
        ['lapsed; a gets to it tonight', true],
        ["has stopped a's Rifle; a gets to it tonight", true],
        ['no one to keep it up: lapses tonight', true],
        ['lapsed, 1 day without upkeep', true],
        ["has stopped a's Rifle, 9 days without upkeep", true],
      ].map(([state, bad]) => ({ label: "Customized on a's Rifle", state, bad })),
    });
  });
});

describe('the mod job on the camp panel', () => {
  it('lists each mod under way, to build or to help with', () => {
    const w = shop([tech('a', 1), tech('b', 0), tech('c', null), tech('d', 1, { hp: 0 })]);
    startProject(townCtx, w, gearOf(w, 'a', 'weapon', 1).place, 'customized', 'scrap');
    const { rows } = campView(townCtx, w);
    const job = (i: number) => rows[i]?.options.filter((o) => o.job === 'mod');
    const text = "Customized for a's Rifle · 28 nights left";
    expect(job(0)).toEqual([
      { job: 'mod', project: 'rifle-1', label: `Work on ${text}`, check: 'Customized' },
    ]);
    expect(job(1)).toEqual([
      { job: 'mod', project: 'rifle-1', label: `Help with ${text}`, check: 'Customized' },
    ]);
    expect([job(2), job(3)]).toEqual([[], []]);
    w.modProjects = w.modProjects.map((p) => ({ ...p, left: 1 }));
    expect(openProjects(townCtx, w).map(projectText)).toEqual([
      "Customized for a's Rifle · 1 night left",
    ]);
  });
});
