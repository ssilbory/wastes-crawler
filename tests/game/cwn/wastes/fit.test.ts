import { describe, expect, it } from 'vitest';
import { aceOffers, aceStripProblem } from '../../../../src/game/cwn/wastes/ace-mod.ts';
import { fitProblem, offProblem } from '../../../../src/game/cwn/wastes/fit.ts';
import { modOffers, rigStripProblem } from '../../../../src/game/cwn/wastes/garage.ts';
import { removeMod } from '../../../../src/game/cwn/wastes/strip.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { operator } from './helpers.ts';
import { atGarage, design } from './refit-helpers.ts';
import { calm as ctx } from './split-helpers.ts';

// CWN 3.9.2 and 3.9.4: what's on a vehicle must fit its Power, Mass, and hardpoints.
const mods = (list: string[]) => {
  const w = atGarage();
  Object.assign(w.rig, { mods: list, factory: [] });
  return w;
};

describe('taking off what gives a vehicle its room', () => {
  it('names what to take off first, the lightest that will do', () => {
    const w = mods(['chassis-1']);
    design(w, 'car', ['armor-plating', 'armor-plating', 'tool-rack'], ['rifle']);
    expect(rigStripProblem(ctx, w, 'chassis-1')).toBe(
      "9 Mass is more than the Car's 7: take the Tool Rack off first",
    );
    expect(removeMod(ctx, w, 'chassis-1', createRng('s'))).toMatch(/^9 Mass/);
    expect(w.rig.mods).toEqual(['chassis-1']);
    design(w, 'car', ['armor-plating', 'tool-rack'], ['rifle']);
    expect(rigStripProblem(ctx, w, 'chassis-1')).toBeNull();
  });

  it('counts a mod out of upkeep, which still holds its Mass and Power', () => {
    const w = mods(['engine-1']);
    w.rig.backlog = { 'engine-1': 8 };
    design(w, 'car', ['hardpoint-support', 'medbay', 'sealed-atmosphere', 'targeting-board']);
    expect(rigStripProblem(ctx, w, 'engine-1')).toMatch(/^4 Power is more than the Car's 3: take /);
  });

  it('names more than one part when no one part is enough', () => {
    const w = mods(['ultralight-components']);
    design(
      w,
      'car',
      ['armor-plating', 'armor-plating', 'cargo-space', 'cargo-space', 'cargo-space'],
      ['rifle'],
    );
    expect(rigStripProblem(ctx, w, 'ultralight-components')).toBe(
      "10 Mass is more than the Car's 7: take the Armor Plating off first",
    );
    design(
      w,
      'car',
      Array.from({ length: 10 }, () => 'cargo-space'),
    );
    expect(rigStripProblem(ctx, w, 'ultralight-components')).toBe(
      "10 Mass is more than the Car's 7: take the Cargo Space, the Cargo Space, and the Cargo Space off first",
    );
  });

  it('names the gun when its hardpoint goes, and nothing when no part can go', () => {
    const w = mods([]);
    design(w, 'truck', ['hardpoint-support'], ['rifle', 'shotgun']);
    expect(offProblem(ctx, w, { fittings: [] })).toMatch(
      /^the Truck has 1 hardpoint: take the \w+ off first$/,
    );
    // A stripped chassis with nothing else on it but an old, unknown part.
    design(w, 'car', ['relic']);
    expect(offProblem(ctx, w, { fittings: ['relic', 'relic'] })).toBe('unknown fitting relic');
    design(w, 'truck', ['hardpoint-support'], ['relic', 'relic']);
    expect(offProblem(ctx, w, { fittings: [] })).toMatch(/: take the relic off first$/);
  });

  it('won’t take a seat from under anyone, or name a part that would', () => {
    const w = mods([]);
    w.crew = 'abcdefg'.split('').map((id) => operator(id));
    design(w, 'car', ['extra-passengers', 'armor-plating', 'tool-rack']);
    w.rig.mods = ['chassis-1'];
    expect(offProblem(ctx, w, { fittings: ['armor-plating', 'tool-rack'] })).toBe(
      '7 ride in the rig, and it would seat 5',
    );
    design(w, 'car', ['extra-passengers', 'armor-plating', 'armor-plating', 'cargo-space']);
    w.rig.mods = ['chassis-1'];
    expect(rigStripProblem(ctx, w, 'chassis-1')).toMatch(/take the Armor Plating off first$/);
  });

  it('holds for an Ace Driver’s free mod, stripped or swapped', () => {
    const ace = operator('a', {
      skills: { drive: 1, fix: 1 },
      foci: [{ id: 'ace-driver', level: 2 }],
    });
    const w = atGarage([ace]);
    Object.assign(w.rig, { mods: [], factory: [], ace: { mod: 'chassis-1', driver: 'a' } });
    design(w, 'car', ['armor-plating', 'armor-plating', 'tool-rack']);
    expect(aceStripProblem(ctx, w)).toBe(
      "8 Mass is more than the Car's 7: take the Tool Rack off first",
    );
    const swap = aceOffers(ctx, w).find((o) => o.mod.id === 'engine-1');
    expect(swap?.problem).toBe("8 Mass is more than the Car's 7");
  });
});

describe('a vehicle already over its limits', () => {
  it('takes any change that adds nothing to what’s over', () => {
    const w = mods([]);
    design(w, 'car', ['armor-plating', 'armor-plating', 'living-quarters'], ['rifle', 'rifle']);
    const offer = (id: string) => modOffers(ctx, w).find((o) => o.mod.id === id);
    w.crew = [operator('t', { skills: { fix: 2, drive: 2 } })];
    w.stash.components = 9;
    expect(offer('engine-1')?.problem).toBeNull();
    expect(offer('chassis-1')?.problem).toBeNull();
    expect(offer('reinforced-chassis')?.problem).toBe("12 Mass is more than the Car's 5");
    expect(fitProblem(ctx, w, { weapons: ['rifle'] })).toBeNull();
    expect(fitProblem(ctx, w, { weapons: ['rifle', 'rifle', 'rifle'] })).toMatch(/hardpoint/);
    // One too big for the chassis excuses itself, not a second.
    expect(
      fitProblem(ctx, w, { fittings: ['living-quarters', 'living-quarters', 'armor-plating'] }),
    ).not.toBeNull();
  });
});
