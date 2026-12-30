import { describe, expect, it } from 'vitest';
import { CoverArtSchema } from '../../../src/data/schemas/cwn/index.ts';
import { commandsFor } from '../../../src/render/cwn-commands.ts';
import { chipOf, detailOf } from '../../../src/render/cwn-field.ts';
import { pieceHeight, PIECES, pieceWidth } from '../../../src/render/foot/cover-art.ts';
import { coverMark, freeSpots, mostPieces } from '../../../src/render/foot/foot-cover.ts';
import { rowForKey, shownRows } from '../../../src/render/foot/foot-list.ts';
import { coverShown, moreTabs } from '../../../src/render/foot/foot-more.ts';
import { selfRows } from '../../../src/render/foot/foot-moves.ts';
import { FOOT_KEYS } from '../../../src/render/foot/foot-orders.ts';
import { canTake, stillPicked } from '../../../src/render/foot/foot-pick.ts';
import { footFighters } from '../../../src/render/foot/foot-view.ts';
import { loadChromeFigures } from '../../../src/data/cwn.ts';
import { cwn } from '../../game/cwn/fixture.ts';
import { fighter, nth } from '../../game/cwn/combat/helpers.ts';
import { at, ground, SELF, setup } from './setup.ts';

const onGround = (...args: Parameters<typeof setup>) => {
  const all = setup(...args);
  all.b.ground = ground();
  return all;
};
const spot = (id: string) => ({ kind: 'spot', id }) as const;
const cover = (rows: ReturnType<typeof selfRows>) => rows.find((r) => r.key === FOOT_KEYS.cover);

describe('orders for cover on the ground (Sam’s calls: Cover spots)', () => {
  it('takes the best in reach on 7, and names it with its number and what it spends', () => {
    const { b, c, t } = onGround();
    expect(cover(selfRows(b, c))).toMatchObject({
      ...{ name: 'Take cover', detail: 'concrete wall, heavy −4', uses: 'Move', why: null },
      action: { kind: 'take-spot', actor: 'c', spot: 'wall' },
    });
    expect(rowForKey(b, c, at('t'), t, 0, '7')?.action).toMatchObject({ spot: 'wall' });
    c.moveUsed = true;
    expect(cover(selfRows(b, c))?.uses).toBe('Main');
  });

  it('says so when nothing in reach is better, or free', () => {
    const { b, c } = onGround({ spot: 'wall' });
    expect(cover(selfRows(b, c))?.why).toBe('no better cover in reach');
    c.spot = 'crates';
    expect(cover(selfRows(b, c))?.detail).toBe('concrete wall, heavy −4');
    delete c.spot;
    b.ground = { place: 'street', spots: [] };
    expect(cover(selfRows(b, c))?.why).toBe('no free cover in reach');
  });

  it('gives the spot picked, on the same key, and drops it once taken', () => {
    const { b, c, t } = onGround();
    const rows = shownRows(b, c, spot('car'), t, 0);
    expect(rows.map((r) => [r.key, r.detail])).toEqual([['7', 'wrecked car, heavy −4, far range']]);
    expect(rowForKey(b, c, spot('car'), t, 0, '7')).toEqual(rows[0]);
    expect(stillPicked(b, c, spot('car'), t)).toEqual(spot('car'));
    expect(['crates', 'wall', 'car', 'theirs'].map((id) => canTake(b, c, id))).toEqual([
      ...[true, true, true, false],
    ]);
    c.spot = 'car';
    expect(stillPicked(b, c, spot('car'), t)).toEqual(at('t'));
    delete b.ground;
    expect(shownRows(b, c, spot('car'), t, 0)).toEqual(shownRows(b, c, SELF, t, 0));
  });

  it('warns of the blows leaving melee draws', () => {
    const { b, c, t } = onGround({ band: 'melee' }, { band: 'melee' });
    expect(shownRows(b, c, spot('crates'), t, 0)[0]?.detail).toBe(
      'crates, light −2, close range; foes in melee strike as you go',
    );
  });

  it('lists every spot in reach under More, drawn or not', () => {
    const { b, c } = onGround();
    expect(moreTabs(b, c).map((x) => x.key)).toEqual(['kit', 'team', 'cover']);
    expect(coverShown(b, c).map((r) => [r.key, r.id])).toEqual([
      [null, 'cover:wall'],
      [null, 'cover:car'],
      [null, 'cover:crates'],
    ]);
    c.fixed = true;
    expect(coverShown(b, c)).toEqual([]);
    expect(moreTabs(b, c).map((x) => x.key)).toEqual(['kit', 'team']);
  });

  it('is a command too, for the default order', () => {
    const { b, c, t } = onGround();
    const all = commandsFor(b, c, t);
    expect(all.find((x) => x.action.kind === 'take-spot')?.label).toBe('Take cover: concrete wall');
    expect(all.some((x) => x.action.kind === 'cover')).toBe(false);
    b.ground = { place: 'street', spots: [] };
    expect(commandsFor(b, c, t).find((x) => x.action.kind === 'cover')?.why).toBe(
      'pick a spot to take cover in',
    );
  });
});

describe('cover as it shows', () => {
  it('marks each spot with its own number, whatever a Gunlink does to it', () => {
    const { b, c, t } = onGround({ spot: 'crates' }, { spot: 'theirs' });
    expect(coverMark(b, c)).toEqual({ heavy: false, takes: '−2', words: 'Light cover: crates' });
    expect(coverMark(b, t)).toEqual({
      ...{ heavy: true, takes: '−4', words: 'Heavy cover: concrete wall' },
    });
    expect(coverMark(b, fighter('x'))).toBeNull();
    expect(detailOf(b, t)).toContain('heavy cover: concrete wall');
    expect(chipOf(b, t, []).tags).not.toContain('cover');
  });

  it('is free while there is room behind it', () => {
    const { b, c } = onGround({ spot: 'wall' });
    const free = () => freeSpots(b, b.combatants).map((f) => f.spot);
    expect(free()).toEqual(['crates', 'wall', 'car', 'theirs']);
    b.combatants.push(fighter('d', { spot: 'wall' }));
    expect(free()).toEqual(['crates', 'car', 'theirs']);
    expect(freeSpots(b, [c]).map((f) => f.spot)).toContain('wall');
    expect(mostPieces(b)).toBe(3);
    expect([freeSpots(setup().b, []), mostPieces(setup().b)]).toEqual([[], 0]);
  });

  it('puts whoever holds a spot behind its piece, on their feet', () => {
    const { b } = onGround({ spot: 'wall' }, { spot: 'theirs', status: 'dead' });
    const cast = { figures: loadChromeFigures(), npcs: cwn.npcs, looks: new Map() };
    const focus = { actor: 'c', target: 't', hands: {}, recent: new Map() };
    const [c, t] = footFighters(b, cast, focus);
    expect(c?.stander.behind).toEqual({ spot: 'wall', art: 'wall', order: 1 });
    expect(c?.figure.pose).toBe('standing');
    expect([t?.stander.behind, t?.cover]).toEqual([undefined, null]);
  });
});

describe('the pieces of cover', () => {
  it('stand on the ground, no wider than a car and no taller than a chest', () => {
    for (const art of CoverArtSchema.options) {
      const { units, at: stand } = PIECES[art];
      expect(units.y + units.h, art).toBeGreaterThanOrEqual(0);
      expect(pieceHeight(art, 48), art).toBeLessThanOrEqual(37);
      expect(pieceHeight(art, 48), art).toBeGreaterThan(20);
      expect(pieceWidth(art, 48), art).toBeLessThan(90);
      expect(Math.abs(stand), art).toBeLessThan(units.w / 2);
    }
    expect(nth(PIECES.car.parts, 0).kind).toBe('fill');
  });
});
