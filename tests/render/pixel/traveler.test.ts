import { describe, expect, it } from 'vitest';
import { MarkerFigureSchema } from '../../../src/data/schemas/index.ts';
import { heightOf, ICONS, widthOf } from '../../../src/render/pixel/bitmaps.ts';
import { blit, cornerOf } from '../../../src/render/pixel/blit.ts';
import { BEYOND, newFrame } from '../../../src/render/pixel/frame.ts';
import {
  overlandLight,
  overlandRGBA,
  travelerFrame,
} from '../../../src/render/pixel/overland-marks.ts';

const MOUNTS = MarkerFigureSchema.options;

describe('the pixel traveler', () => {
  it.each(['party', 'coach', ...MOUNTS] as const)(
    'lights the %s in its own frame just as a full layer would',
    (art) => {
      const night = overlandLight({ color: '#1d2a4a', opacity: 0.42 });
      for (const [cx, cy] of [
        [20, 21],
        [23.4, 30.7],
        [2, 3],
      ] as const) {
        const full = newFrame(48, 48);
        blit(full, ICONS[art], cx, cy, 0);
        const whole = overlandRGBA(full, night);
        const { x, y } = cornerOf(ICONS[art], cx, cy);
        const { frame, left, top } = travelerFrame(art, x, y);
        const own = overlandRGBA(frame, night);
        for (let py = 0; py < frame.height; py++)
          for (let px = 0; px < frame.width; px++) {
            const [fx, fy] = [left + px, top + py];
            if (fx < 0 || fy < 0) continue;
            const pixel = (a: Uint8ClampedArray, i: number) => [...a.slice(i * 4, i * 4 + 4)];
            expect(pixel(own, py * frame.width + px)).toEqual(pixel(whole, fy * 48 + fx));
          }
        // Nothing touches the frame's edge, where scaling would blur it.
        const edge = [...frame.depth].filter(
          (_, i) => i < frame.width || i % frame.width === 0 || (i + 1) % frame.width === 0,
        );
        expect(edge.every((d) => d === BEYOND)).toBe(true);
      }
    },
  );

  it('draws every way of travelling in an outline of its own at play size', () => {
    const shapes = (['party', 'coach', ...MOUNTS] as const).map((k) => {
      const b = ICONS[k];
      expect(widthOf(b)).toBeLessThanOrEqual(11);
      expect(heightOf(b)).toBe(9);
      return b.rows.map((r) => r.replace(/[^.]/g, '#').padEnd(11, '.')).join('');
    });
    const differ = (a: string, b: string) => [...a].filter((ch, i) => ch !== b[i]).length;
    shapes.forEach((a, i) =>
      shapes.slice(i + 1).forEach((b, j) => {
        // The mounts share a rider, so only the animals differ.
        const least = i > 1 ? 6 : 20;
        expect(differ(a, b), `${i} and ${i + 1 + j}`).toBeGreaterThan(least);
      }),
    );
  });
});
