import { describe, expect, it } from 'vitest';
import {
  fighterToken,
  fitName,
  nameParts,
  placeParts,
  plateName,
  shorten,
  token,
} from '../../src/render/chip-name.ts';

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

describe('names on a plate', () => {
  it('keeps the word that says what they are, and the number', () => {
    expect(plateName('Mara', 8)).toBe('Mara');
    expect(plateName('Cannibal Zombie 3', 10)).toBe('Zombie 3');
    expect(plateName('Hound spirit', 8)).toBe('Spirit');
    expect(plateName('Street Summoner 8', 7)).toBe('Summ… 8');
  });

  it('is the longest that fits, or four letters if none does', () => {
    const within = (max: number) => (s: string) => s.length <= max;
    expect(fitName('Cannibal Zombie 3', within(20))).toBe('Cannibal Zombie 3');
    expect(fitName('Cannibal Zombie 3', within(9))).toBe('Zombie 3');
    expect(fitName('Cannibal Zombie 3', () => false)).toBe('Z… 3');
  });
});

describe('names with a place in the ranks', () => {
  it('splits the place off, all that tells matching foes apart', () => {
    expect(placeParts('Thug or Militia [1-3]')).toEqual({
      stem: 'Thug or Militia',
      place: '[1-3]',
    });
    expect(placeParts('Snag')).toEqual({ stem: 'Snag', place: '' });
    expect(placeParts('Odd [name]')).toEqual({ stem: 'Odd [name]', place: '' });
  });

  it('has two letters beside a place, or four of a name without one', () => {
    expect(
      ['Thug or Militia [1-3]', 'Manticore [2-1]', 'Ash [2-4]', 'Hroswitha', 'Al'].map(
        fighterToken,
      ),
    ).toEqual(['TM', 'Ma', 'As', 'Hros', 'Al']);
  });
});
