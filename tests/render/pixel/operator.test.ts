import { describe, expect, it } from 'vitest';
import { loadCwnSrd, loadStarterCrew } from '../../../src/data/cwn.ts';
import { BUST, operatorLook, operatorPixels } from '../../../src/render/pixel/operator.ts';

const data = loadCwnSrd();
const base = { id: 'rook', deck: null, worn: null, cyber: [], hp: 8, maxHp: 8 };
const draw = (changes: Partial<Parameters<typeof operatorLook>[1]> = {}) =>
  operatorPixels(operatorLook(data, { ...base, ...changes }));
const face = (pixels: Uint8ClampedArray) => pixels.slice(0, BUST * 21 * 4);
const implant = (id: string) => draw({ cyber: [{ id, complication: null }] });

describe('operator portraits', () => {
  it('gives the starters and two operators with the same name distinct faces by ID', () => {
    const ids = [...loadStarterCrew().map((s) => s.id), 'rook', 'rook-2'];
    const faces = ids.map((id) => face(draw({ id })).join());
    expect(new Set(faces).size).toBe(ids.length);
    expect(draw()).toEqual(draw());
    expect(draw()).toHaveLength(BUST * BUST * 4);
  });

  it('keeps the same face in street clothes, armor and deck gear', () => {
    const gear = [
      draw(),
      draw({ worn: 'street-leathers' }),
      draw({ worn: 'impact-jacket' }),
      draw({ worn: 'heavy-armored-suit' }),
      draw({ deck: 'tanto' }),
    ];
    expect(draw({ worn: 'ordinary-clothing' })).toEqual(draw());
    expect(new Set(gear.map((p) => p.join())).size).toBe(gear.length);
    for (const pixels of gear) expect(face(pixels)).toEqual(face(draw()));
  });

  it('shows exposed implants and leaves concealed cyber hidden', () => {
    const plain = draw();
    for (const { id, concealment } of data.cyberware) {
      const changed = implant(id).some((value, i) => value !== plain[i]);
      expect(changed, id).toBe(concealment === 'sight');
    }
  });

  it('keeps armor visible in the desktop face crop alongside cyberware and a deck', () => {
    const gear = {
      cyber: [
        { id: 'neolimb', complication: null },
        { id: 'full-body-conversion', complication: null },
      ],
      deck: 'tanto',
    };
    const cards = [null, 'street-leathers', 'impact-jacket', 'heavy-armored-suit'].map((worn) =>
      draw({ ...gear, worn })
        .filter((_, i) => {
          const x = Math.floor(i / 4) % BUST;
          const y = Math.floor(i / (4 * BUST));
          return x >= 3 && x < 29 && y >= 3 && y < 29;
        })
        .join(),
    );
    expect(new Set(cards).size).toBe(cards.length);
  });

  it('uses the HP gauge thresholds and closes the eyes at zero', () => {
    expect(draw({ hp: 5 })).toEqual(draw());
    expect(draw({ hp: 4 })).not.toEqual(draw());
    expect(draw({ hp: 3 })).toEqual(draw({ hp: 4 }));
    expect(draw({ hp: 2 })).not.toEqual(draw({ hp: 3 }));
    expect(draw({ hp: 1 })).toEqual(draw({ hp: 2 }));
    expect(draw({ hp: 0 })).not.toEqual(draw({ hp: 1 }));
  });
});
