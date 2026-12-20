import { describe, expect, it } from 'vitest';
import type { WastesWorld } from '../../src/data/schemas/cwn/index.ts';
import { leaveRig } from '../../src/game/cwn/wastes/leave.ts';
import { sellRows, shelfRows } from '../../src/render/goods-view.ts';
import { hackRows, magicRows } from '../../src/render/kit-rows.ts';
import { cursorText } from '../../src/render/map-cursor.ts';
import { hexTip } from '../../src/render/map-tip.ts';
import { gearHere } from '../../src/render/mod-view.ts';
import { takers } from '../../src/render/program-rows.ts';
import { garageRows } from '../../src/render/garage-rows.ts';
import { docRows } from '../../src/render/service-rows.ts';
import { gearRows, sheetTabs } from '../../src/render/sheet-rows.ts';
import { wastesCells } from '../../src/render/wastes-view.ts';
import { nth } from '../game/cwn/combat/helpers.ts';
import { drone, inTown, tech } from '../game/cwn/wastes/mod-helpers.ts';
import { townContent, townCtx } from '../game/cwn/wastes/town.ts';

const rifle = { kind: 'weapon' as const, id: 'rifle', quantity: 1 };
const armor = { kind: 'armor' as const, id: 'street-leathers', quantity: 1 };

/** At the town: a and b on foot, c with the rig, which holds everything the crew has in common. */
function split(): WastesWorld {
  const w = inTown(
    ['a', 'b', 'c'].map((id) => tech(id, 1, { inventory: [rifle, armor], drones: [drone()] })),
  );
  Object.assign(w.stash, {
    supplies: 500,
    implants: [{ id: 'cranial-jack' }],
    paydata: [{ site: 'X', value: 100 }],
    magic: [{ uid: 'm', item: 'x', identified: false, charges: null, linked: null }],
    grimoires: [{ uid: 'g', spell: 'blast', studied: {} }],
  });
  expect(leaveRig(townCtx, w, { stay: ['c'] })).toBeNull();
  return w;
}

describe('the lists of a party on foot', () => {
  it('are of what it carries, not what is in the rig', () => {
    const w = split();
    w.magic = true;
    const owners = sellRows(townCtx, w).map((r) => r.owner?.id);
    expect(new Set(owners)).toEqual(new Set(['a', 'b']));
    expect(shelfRows(townCtx, w).at(-1)?.text).toEqual(['$0 of supplies carried.']);
    expect(magicRows(townCtx, w, 'a')).toEqual([]);
    expect(hackRows(townCtx, w).filter((r) => r.is.kind === 'paydata')).toEqual([]);
    expect(docRows(townCtx, w, nth(w.crew, 0)).some((r) => r.does.kind === 'carried')).toBe(false);
    expect(new Set(gearHere(townCtx, w).map((g) => g.place.owner))).toEqual(new Set(['a', 'b']));
    expect(takers(townCtx, w, nth(w.crew, 0), false).map((x) => x.id)).toEqual(['b']);
  });

  it('offer bed rest only for the Frail who are here', () => {
    const w = split();
    const rest = () => docRows(townCtx, w, nth(w.crew, 0)).some((r) => r.does.kind === 'rest');
    w.frail = [{ id: 'c', tried: true }];
    expect(rest()).toBe(false);
    w.frail = [{ id: 'b', tried: true }];
    expect(rest()).toBe(true);
  });

  it('leave the gear of those at the rig alone', () => {
    const w = split();
    const at = (n: number) => gearRows(townCtx, w, nth(w.crew, n)).some((r) => r.equip !== null);
    expect([at(0), at(2)]).toEqual([true, false]);
    const gives = (n: number) =>
      sheetTabs(townCtx, w, nth(w.crew, n)).some((t) => t.key === 'give');
    expect([gives(0), gives(2)]).toEqual([true, false]);
  });

  it('don’t repeat on each garage row that the rig is elsewhere', () => {
    const w = split();
    const rows = garageRows(townCtx, w);
    expect(rows.some((r) => r.does.problem !== null)).toBe(true);
    expect(rows.filter((r) => r.line.includes('the rig is parked'))).toEqual([]);
  });
});

describe('the map of a party on foot', () => {
  it('marks the parked rig’s hex, in its name and its tooltip', () => {
    const w = split();
    w.position = { col: 1, row: 1 };
    const cells = wastesCells(w, townContent, [], null, 10);
    const [rig, ...more] = cells.filter((c) => c.rig);
    expect(more).toEqual([]);
    expect(rig?.key).toBe('3,1');
    expect(rig && hexTip(rig).lines).toContain('The rig is parked here');
    expect(rig && cursorText(rig)).toMatch(/, the rig is parked here$/);
    w.away = null;
    expect(wastesCells(w, townContent, [], null, 10).some((c) => c.rig)).toBe(false);
  });
});
