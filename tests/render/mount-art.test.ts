import { describe, expect, it } from 'vitest';
import { MOUNT_ART, mountLayers, SADDLE } from '../../src/render/mount-art.ts';
import { data } from '../game/world/helpers.ts';

const kinds = data.content.mountRules.mounts;

describe('the animals’ pictures', () => {
  it('has one for every mount type in the data, each its own', () => {
    for (const t of kinds) expect(MOUNT_ART[t.figure].length, t.id).toBeGreaterThan(0);
    const drawn = new Set(kinds.map((t) => JSON.stringify(MOUNT_ART[t.figure])));
    expect(drawn.size).toBe(kinds.length);
  });

  it('adds scratches when hurt and a bandage when badly hurt, over the same animal', () => {
    for (const { figure } of kinds) {
      const fine = mountLayers(figure, 'fine');
      const hurt = mountLayers(figure, 'hurt');
      const low = mountLayers(figure, 'low');
      expect(fine).toEqual(MOUNT_ART[figure]);
      expect(hurt.slice(0, fine.length)).toEqual(fine);
      expect(hurt.length).toBeGreaterThan(fine.length);
      expect(low.slice(0, hurt.length)).toEqual(hurt);
      expect(low.length).toBeGreaterThan(hurt.length);
    }
  });

  it('saddles those that are ridden, and not the pack beast', () => {
    const saddled = (figure: (typeof kinds)[number]['figure']) =>
      MOUNT_ART[figure].some((l) => l.d === SADDLE[0]?.d);
    for (const t of kinds) expect(saddled(t.figure), t.id).toBe(t.role !== 'pack');
  });
});
