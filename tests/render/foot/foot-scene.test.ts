import { describe, expect, it } from 'vitest';
import { backdropPixels } from '../../../src/render/foot/backdrop.ts';
import { along, chestOf, muzzleOf, numberAt } from '../../../src/render/foot/foot-lines.ts';
import type { Free, Stander } from '../../../src/render/foot/foot-cells.ts';
import { footScene, turnKey, type Box } from '../../../src/render/foot/foot-scene.ts';
import { createRng } from '../../../src/rules/rng.ts';
import { nth } from '../../game/cwn/combat/helpers.ts';

const stander = (id: string, patch: Partial<Stander> = {}): Stander => ({
  ...{ id, side: 'party', band: 'close', size: 1, top: 2 },
  ...{ out: false, pinned: false, recent: false },
  ...patch,
});
const many = (n: number, patch: Partial<Stander> = {}, from = 'x') =>
  Array.from({ length: n }, (_, i) => stander(`${from}${i}`, patch));

/** The scene's box at each size the game is played at, with its text's size. */
const WINDOWS: [string, number, number, number][] = [
  ['1440x900', 1420, 520, 1],
  ['1280x800', 1260, 442, 1],
  ['1024x640', 1004, 320, 1],
  ['1024x640 large', 1004, 256, 19 / 15],
  ['390x844', 374, 405, 1],
  ['320x568', 304, 185, 1],
  ['320x568 large', 304, 100, 19 / 15],
  ['844x390', 528, 298, 1],
  ['667x375', 408, 282, 1],
];
const cross = (a: Box, b: Box) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

function crowd(seed: string): Stander[] {
  const rng = createRng(seed);
  const some = <T>(xs: readonly T[]) => nth(xs, rng.int(0, xs.length - 1));
  const side = (s: 'party' | 'enemy', n: number) =>
    many(n, { side: s }, s).map((x) => ({
      ...x,
      band: some(['far', 'close', 'melee'] as const),
      out: rng.int(0, 3) === 0,
      size: some([1, 1, 1.2, 1.5]),
      top: some([2, 17, 24]),
    }));
  const all = [...side('party', rng.int(1, 9)), ...side('enemy', rng.int(1, 18))];
  for (const s of ['party', 'enemy']) {
    const first = all.find((x) => x.side === s);
    if (first) first.pinned = true;
  }
  return all;
}

describe('the scene’s layout', () => {
  it('keeps every plate inside and apart, with whoever is picked in sight, in any window', () => {
    for (const [name, w, h, text] of WINDOWS)
      for (let i = 0; i < 40; i++) {
        const all = crowd(`${i}`);
        const scene = footScene(all, { w, h, text });
        const boxes = [...scene.standing.map((s) => s.plate), ...scene.more.map((m) => m.box)];
        const what = `${name} ${i}`;
        for (const b of boxes) {
          expect(b.x >= 0 && b.y >= 0, what).toBe(true);
          expect(b.x + b.w <= w && b.y + b.h <= h, what).toBe(true);
        }
        boxes.forEach((a, k) =>
          boxes.slice(k + 1).forEach((b) => expect(cross(a, b), what).toBe(false)),
        );
        const shown = new Set(scene.standing.map((s) => s.id));
        for (const p of all.filter((s) => s.pinned)) expect(shown.has(p.id), what).toBe(true);
        const hidden = scene.more.reduce((n, m) => n + m.count, 0);
        expect(shown.size + hidden, what).toBe(all.length);
      }
  });

  it('puts the crew left and the foes right, by range', () => {
    const all = [
      stander('a', { band: 'far' }),
      stander('b', { band: 'melee' }),
      stander('c', { side: 'enemy', band: 'melee' }),
      stander('d', { side: 'enemy' }),
      stander('e', { side: 'enemy', band: 'far' }),
    ];
    const scene = footScene(all, { w: 1260, h: 442 });
    const x = scene.standing.map((s) => s.x);
    expect([...x].sort((p, q) => p - q)).toEqual(x);
    expect(scene.columns.map((c) => c.label)).toEqual(['Far', 'Close', 'Melee', 'Close', 'Far']);
    expect(scene.plate).toBe('full');
    expect(nth(scene.columns, 4).x1).toBe(1260);
    expect(scene.horizon).toBeLessThan(Math.min(...scene.standing.map((s) => s.y)));
  });

  it('draws the crowded fight smaller', () => {
    const few = footScene([...many(4), ...many(4, { side: 'enemy' }, 'y')], { w: 1260, h: 442 });
    const lots = footScene([...many(9), ...many(9, { side: 'enemy' }, 'y')], { w: 1260, h: 442 });
    expect(lots.plate).toBe('mid');
    expect(lots.size).toBeLessThan(few.size);
    expect(lots.more).toEqual([]);
  });

  it('stands a giant no taller than there is room for', () => {
    const [giant] = footScene(many(1, { size: 3 }), { w: 1260, h: 300 }).standing;
    expect((giant?.size ?? 0) * 3 * 2).toBeLessThan(300);
  });

  const phone = { w: 304, h: 185 };

  it('hides the fallen first, and brings the rest round a press at a time', () => {
    const all = many(9);
    all.slice(0, 2).forEach((s) => (s.out = true));
    const seen = new Set<string>();
    const ids = (turns: number) =>
      footScene(all, phone, { [turnKey('party', 'close')]: turns }).standing.map((s) => s.id);
    expect(ids(0)).not.toContain('x0');
    for (let i = 0; i < 9; i++) ids(i).forEach((id) => seen.add(id));
    expect(seen.size).toBe(9);
  });

  it('shows whoever was just hit before the rest', () => {
    const all = many(12);
    nth(all, 10).recent = true;
    expect(footScene(all, phone).standing.map((s) => s.id)).toContain('x10');
  });

  it('keeps a seat for whoever is picked, and still brings the rest round', () => {
    // Room for two and the button, then for only one with the button at their feet.
    for (const h of [185, 90]) {
      const all = many(12);
      nth(all, 11).pinned = true;
      const ids = (turns: number) =>
        footScene(all, { w: 304, h }, { [turnKey('party', 'close')]: turns }).standing.map(
          (s) => s.id,
        );
      expect(ids(0)).toContain('x11');
      const seen = new Set(Array.from({ length: 12 }, (_, i) => ids(i)).flat());
      expect(seen.size).toBe(12);
    }
  });

  it('puts the button for the rest at the feet of the only one there is room for', () => {
    const all = [
      ...(['far', 'close', 'melee'] as const).flatMap((band) => many(3, { band }, band)),
      ...(['far', 'close'] as const).flatMap((band) =>
        many(3, { band, side: 'enemy' }, `e${band}`),
      ),
    ];
    const scene = footScene(all, { w: 304, h: 90 });
    expect(scene.standing).toHaveLength(5);
    expect(scene.more.map((m) => m.count)).toEqual([2, 2, 2, 2, 2]);
  });

  it('copes with an empty room, and with none', () => {
    expect(footScene([], { w: 0, h: 0 }).standing).toEqual([]);
  });
});

describe('cover on the ground', () => {
  const cover = (spot: string, order: number, patch: Partial<Free> = {}): Free => ({
    ...{ spot, order, side: 'party', band: 'close', art: 'wall', heavy: true },
    ...patch,
  });
  const desk = { w: 1260, h: 442 };
  const lay = (all: Stander[], free: Free[], box = desk) =>
    footScene(all, box, {}, { free, pieces: 4 });

  it('keeps each piece where it is as someone gets behind it, and stands them back from it', () => {
    const free = [cover('a', 0), cover('b', 1, { art: 'crates', heavy: false })];
    const open = lay(many(4), free);
    expect(open.free.map((f) => f.spot)).toEqual(['a', 'b']);
    const all = many(4);
    nth(all, 3).behind = nth(free, 0);
    const taken = lay(all, free.slice(1));
    const held = taken.standing.find((s) => s.id === 'x3');
    expect(held?.piece).toMatchObject({ art: 'wall', y: nth(open.free, 0).piece.y });
    expect(held?.y).toBeLessThan(held?.piece?.y ?? 0);
    expect(taken.standing.filter((s) => s.piece)).toHaveLength(1);
  });

  it('puts whoever is behind a car at its bonnet, toward the foe', () => {
    for (const side of ['party', 'enemy'] as const) {
      const car = cover('car', 0, { art: 'car', side });
      const [at] = lay([stander('a', { side, behind: car })], []).standing;
      const ahead = (at?.x ?? 0) - (at?.piece?.x ?? 0);
      expect(Math.sign(ahead)).toBe(side === 'party' ? 1 : -1);
    }
  });

  it('never hides anyone or crosses a plate to show free cover, in any window', () => {
    for (const [name, w, h, text] of WINDOWS)
      for (let i = 0; i < 40; i++) {
        const all = crowd(`${i}`);
        const arts = ['car', 'wall', 'crates', 'barrier', 'crates'] as const;
        const free = ['party', 'enemy'].flatMap((side) =>
          arts.map((art, n) => {
            const band = n % 2 ? 'far' : 'close';
            return cover(`${side}${n}`, n, { side, band, art, heavy: n < 2 } as Partial<Free>);
          }),
        );
        const held = all.find((s) => s.side === 'party' && s.band === 'close' && !s.out);
        if (held) held.behind = nth(free, 0);
        const left = held ? free.slice(1) : free;
        const scene = footScene(all, { w, h, text }, {}, { free: left, pieces: 4 });
        const boxes = [
          ...scene.standing.map((s) => s.plate),
          ...scene.more.map((m) => m.box),
          ...scene.free.map((f) => f.tag),
        ];
        const what = `${name} ${i}`;
        for (const b of boxes) {
          expect(b.x >= 0 && b.y >= 0, what).toBe(true);
          expect(b.x + b.w <= w && b.y + b.h <= h, what).toBe(true);
        }
        boxes.forEach((a, k) =>
          boxes.slice(k + 1).forEach((b) => expect(cross(a, b), what).toBe(false)),
        );
        const hidden = scene.more.reduce((n, m) => n + m.count, 0);
        expect(hidden, what).toBeLessThanOrEqual(
          footScene(all, { w, h, text }).more.reduce((n, m) => n + m.count, 0),
        );
      }
  });

  it('stands foes with no cover on their side as plainly as ever, in any window', () => {
    for (const [name, w, h, text] of WINDOWS) {
      const all = [
        ...many(4),
        ...many(3, { side: 'enemy' }, 'y'),
        ...many(2, { side: 'enemy', band: 'far' }, 'z'),
      ];
      const free = [cover('a', 0), cover('b', 1, { band: 'far', art: 'crates', heavy: false })];
      const scene = footScene(all, { w, h, text }, {}, { free, pieces: 4 });
      const foes = scene.standing.filter((s) => s.side === 'enemy');
      expect(foes.length, name).toBeGreaterThan(0);
      expect(
        foes.every((s) => s.piece === null),
        name,
      ).toBe(true);
      expect(
        scene.free.every((f) => f.side === 'party'),
        name,
      ).toBe(true);
      const bare = footScene(all, { w, h, text });
      expect(
        scene.more.reduce((n, m) => n + m.count, 0),
        name,
      ).toBeLessThanOrEqual(bare.more.reduce((n, m) => n + m.count, 0));
    }
  });

  it('draws the crew’s own cover first where there isn’t room for it all', () => {
    const all = [...many(4), ...many(4, { side: 'enemy' }, 'y')];
    const free = ['party', 'enemy'].flatMap((side) =>
      (['close', 'close', 'far'] as const).map((band, n) =>
        cover(`${side}${n}`, n, { side, band, heavy: n === 1 } as Partial<Free>),
      ),
    );
    const shown = lay(all, free, { w: 374, h: 405 }).free.map((f) => f.spot);
    expect(shown).toEqual(expect.arrayContaining(['party0', 'party1']));
    // The heavy piece goes before the light where only one fits.
    const tight = lay([...many(3), ...many(8, { side: 'enemy' }, 'y')], free, { w: 374, h: 405 });
    expect(tight.free.map((f) => f.spot)).toContain('party1');
  });
});

describe('lines of fire', () => {
  const figure = { size: 1, top: 2, pose: 'standing', upright: true } as never;
  const at = (side: 'party' | 'enemy') =>
    ({ ...{ id: 'a', side, x: 100, y: 200, size: 48 }, plate: {}, cell: {} }) as never;

  it('leaves the muzzle and lands on the chest, lower in cover and on the ground', () => {
    expect(muzzleOf(at('party'), figure)).toEqual({ x: 150, y: 148 });
    expect(muzzleOf(at('enemy'), figure).x).toBe(50);
    expect(chestOf(at('party'), figure)).toEqual({ x: 100, y: 144 });
    const pose = (patch: object) =>
      chestOf(at('party'), { ...(figure as object), ...patch } as never).y;
    expect(pose({ pose: 'cover' })).toBeGreaterThan(144);
    expect(pose({ pose: 'fallen' })).toBe(184);
    expect(pose({ upright: false, top: 17 })).toBeGreaterThan(144);
  });

  it('puts the number beside the target, inside the scene', () => {
    expect(along({ x: 0, y: 0 }, { x: 10, y: 20 }, 0.5)).toBe('5.0 10.0');
    expect(numberAt({ x: 100, y: 100 }, 600, 60).x).toBeGreaterThan(100);
    expect(numberAt({ x: 560, y: 100 }, 600, 60).x).toBeLessThan(500);
    expect(numberAt({ x: 20, y: 0 }, 60, 60)).toEqual({ x: 2, y: 2 });
  });
});

describe('what is behind them', () => {
  const columns = footScene(many(3), { w: 640, h: 440 }).columns;

  it('paints every pixel of the street, the wastes, and the tunnel, the same each time', () => {
    for (const place of ['street', 'wastes', 'tunnel'] as const) {
      const ground = { w: 640, h: 220, horizon: 70, columns };
      const rgba = backdropPixels(place, ground);
      let clear = 0;
      for (let i = 3; i < rgba.length; i += 4) if (rgba[i] !== 255) clear++;
      expect(clear).toBe(0);
      expect(Buffer.from(rgba).equals(Buffer.from(backdropPixels(place, ground)))).toBe(true);
    }
  });

  it('needs no melee column to paint', () => {
    const rgba = backdropPixels('street', { w: 60, h: 60, horizon: 20, columns: [] });
    expect(rgba).toHaveLength(60 * 60 * 4);
  });
});
