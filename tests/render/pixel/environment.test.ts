import { describe, expect, it } from 'vitest';
import { walkLight } from '../../../src/render/dungeon-light.ts';
import { environment } from '../../../src/render/pixel/environment.ts';
import { newFrame, put } from '../../../src/render/pixel/frame.ts';
import { LightField, SURFACE } from '../../../src/render/pixel/light-field.ts';
import { MAT } from '../../../src/render/pixel/palette.ts';

function room(width = 320, height = 240) {
  const f = newFrame(width, height);
  const field = new LightField(f.mat.length);
  f.mat.fill(MAT.stone);
  f.depth.fill(1);
  field.surface.fill(SURFACE.backdrop);
  return { ...f, field };
}

const points = (path: string) =>
  Array.from(path.matchAll(/M(\d+) (\d+)/g), (m) => [Number(m[1]), Number(m[2])] as const);

describe('environmental animation', () => {
  it('drifts in the light, repeats by cell and skips silhouettes, darkness and unlit sight', () => {
    const f = room();
    const light = walkLight();
    const dust = (seed: number) => environment(f, light, seed).map((s) => s.dust + s.faint);
    const first = dust(17);
    expect(first).toEqual(dust(17));
    expect(first).not.toEqual(dust(18));
    expect(new Set(first).size).toBeGreaterThan(20);
    expect(
      environment(f, { ...light, source: 'sight' }, 17).every((s) => !s.dust && !s.faint),
    ).toBe(true);
    const motes = points(first.join(''));
    expect(motes.length).toBeGreaterThan(0);
    for (const [x, y] of motes) put(f, y * f.width + x, x < 160 ? MAT.foe : MAT.darkness, 0, 0);
    expect(dust(17).join('')).toBe('');
  });

  it('keeps ripples on lit water even at the edge of the frame', () => {
    const f = room(14, 7);
    f.mat.fill(MAT.water);
    f.field.surface.fill(SURFACE.floor);
    f.depth.fill(0);
    f.depth.fill(4, 30, 50);
    f.field.surface.fill(SURFACE.backdrop, 0, 14);
    put(f, 18, MAT.water, 1, 0);
    put(f, 42, MAT.iron, 1, 0);
    const waves = () => environment(f, walkLight(), 8).map((s) => s.ripple + s.wake);
    const cycle = waves();
    expect(new Set(cycle).size).toBeGreaterThan(5);
    for (const [x, y] of points(cycle.join(''))) {
      expect(x).toBeLessThan(f.width);
      expect(y).toBeLessThan(f.height);
      const i = y * f.width + x;
      expect(f.field.surface[i]).toBe(SURFACE.floor);
      expect(f.depth[i]).toBe(0);
      expect(f.mat[i]).toBe(MAT.water);
    }
    f.depth.fill(4);
    expect(waves().join('')).toBe('');
    expect(environment(newFrame(1, 1), walkLight(), 0).every((s) => !s.dust)).toBe(true);
  });

  it('lifts sparks only from visible shrine coals and clips them to their recess', () => {
    const f = room(21, 28);
    f.mat.fill(MAT.ochre);
    const fire = 24 * f.width + 10;
    const sparks = () => environment(f, walkLight(), 42).map((s) => s.embers);
    put(f, fire, MAT.flame, 1, 1);
    expect(sparks().join('')).toBe('');
    for (const i of [fire, fire + 1, fire + f.width, 0, 20]) {
      put(f, i, MAT.flame, 1, 1);
      f.field.surface[i] = SURFACE.coals;
    }
    const cycle = sparks();
    expect(cycle).toEqual(sparks());
    expect(new Set(cycle).size).toBeGreaterThan(6);
    for (const [x, y] of points(cycle.join(''))) {
      expect(Math.abs(x - 10)).toBeLessThanOrEqual(2);
      expect(y).toBeLessThan(24);
      const i = y * f.width + x;
      if (y < 13) put(f, i, MAT.darkness, 0, 1);
      else if (y < 18) f.depth[i] = 0;
      else f.mat[i] = MAT.stone;
    }
    expect(sparks().join('')).toBe('');
  });

  it('dims complete rows of red lamps in sequence and leaves other light sources alone', () => {
    const f = room(5, 5);
    f.mat.fill(MAT.strip);
    f.mat[0] = MAT.signal;
    f.mat.fill(MAT.signal, 3, 5);
    f.mat.fill(MAT.signal, 8, 10);
    f.mat[16] = f.mat[18] = MAT.signal;
    f.mat.fill(MAT.signal, 21, 24);
    const lamps = environment(f, walkLight(), 5).map((s) => s.lamps);
    expect(new Set(lamps)).toEqual(
      new Set([
        '',
        'M0 0h1v1h-1Z',
        'M3 0h2v1h-2ZM3 1h2v1h-2Z',
        'M1 3h1v1h-1ZM1 4h3v1h-3ZM3 3h1v1h-1Z',
      ]),
    );
  });
});
