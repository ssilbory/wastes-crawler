import { describe, expect, it } from 'vitest';
import { nameParts, shorten, token } from '../../src/render/chip-name.ts';

describe('names on a crowded field', () => {
  it('splits off whose it is and the number that tells one from the next', () => {
    expect(nameParts('Gang Member 12')).toEqual({ owner: '', stem: 'Gang Member', no: '12' });
    expect(nameParts('Rook')).toEqual({ owner: '', stem: 'Rook', no: '' });
    expect(nameParts('Jin Park’s Roach')).toEqual({ owner: 'Jin Park’s ', stem: 'Roach', no: '' });
    expect(nameParts("Jin's Roach 2")).toEqual({ owner: "Jin's ", stem: 'Roach', no: '2' });
  });

  it('shortens the stem, and never the number', () => {
    expect(shorten('Gang Member 1', 14)).toBe('Gang Member 1');
    expect(shorten('Legendary Hired Killer 12', 12)).toBe('Legendar… 12');
    expect(shorten('Wilhelmina Strand', 8)).toBe('Wilhelm…');
    expect(shorten('Dace Montgomery', 6)).toBe('Dace…');
    expect(shorten('Gang Member 12', 3)).toBe('G… 12');
  });

  it('drops whose it is before any of its own name', () => {
    expect(shorten('Maxine Vandergelt’s Pitbull', 14)).toBe('Pitbull');
    expect(shorten('Maxine Vandergelt’s Pitbull 2', 9)).toBe('Pitbull 2');
  });

  it('gets down to a few letters', () => {
    expect(['Gang Drone Pilot 11', 'Rook', 'Mara Vale', 'Al Capp', 'Dog 3'].map(token)).toEqual([
      'GDP11',
      'Rook',
      'Mara',
      'Al C',
      'Dog3',
    ]);
    expect(token('Maxine Vandergelt’s Roach')).toBe('Roac');
  });
});
