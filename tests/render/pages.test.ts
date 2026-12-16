import { describe, expect, it } from 'vitest';
import {
  columnCount,
  pageCount,
  pageForKey,
  pageOf,
  pageScrolledTo,
  pageSize,
  placeOf,
  samePlace,
} from '../../src/render/pages.ts';

describe('pageSize', () => {
  it('counts whole rows, with a gap between them but not after the last', () => {
    expect(pageSize(100, 20, 0)).toBe(5);
    expect(pageSize(100, 30, 5)).toBe(3);
    expect(pageSize(99, 30, 5)).toBe(2);
  });

  it('forgives a fraction of a pixel', () => {
    expect(pageSize(99.6, 20, 0)).toBe(5);
  });

  it('keeps one row in a box too short for any, and before a row is measured', () => {
    expect(pageSize(10, 44, 0)).toBe(1);
    expect(pageSize(300, 0, 0)).toBe(1);
  });

  it('stops at the most rows asked for', () => {
    expect(pageSize(1000, 20, 0, 9)).toBe(9);
  });
});

describe('pageCount and pageOf', () => {
  it('fills the last page partly, and gives an empty list a page', () => {
    expect(pageCount(21, 10)).toBe(3);
    expect(pageCount(20, 10)).toBe(2);
    expect(pageCount(0, 10)).toBe(1);
  });

  it('finds the page that holds an item', () => {
    expect(pageOf(9, 10)).toBe(0);
    expect(pageOf(10, 10)).toBe(1);
    expect(pageOf(-1, 10)).toBe(0);
  });
});

describe('pageForKey', () => {
  it('turns a page and stops at the ends', () => {
    expect(pageForKey('PageDown', 0, 3)).toBe(1);
    expect(pageForKey('PageDown', 2, 3)).toBe(2);
    expect(pageForKey('PageUp', 2, 3)).toBe(1);
    expect(pageForKey('PageUp', 0, 3)).toBe(0);
    expect(pageForKey('Home', 2, 3)).toBe(0);
    expect(pageForKey('End', 0, 3)).toBe(2);
  });

  it('leaves other keys alone', () => {
    expect(pageForKey('ArrowDown', 0, 3)).toBeNull();
  });
});

describe('placeOf', () => {
  it('follows an item by its key, whatever comes or goes before it', () => {
    expect(placeOf(['a', 'b', 'c'], 'c', 0)).toBe(2);
    expect(placeOf(['x', 'y', 'a'], 'a', 0)).toBe(2);
  });

  it('stays where the item last was once it is gone, or with none to follow', () => {
    expect(placeOf(['a', 'c'], 'b', 1)).toBe(1);
    expect(placeOf(['a', 'b'], null, 1)).toBe(1);
    expect(placeOf(['a', 'b'], 'c', 2)).toBe(1);
    expect(placeOf([], 'a', 3)).toBe(0);
  });
});

describe('text pages', () => {
  it('counts the columns text runs to', () => {
    expect(columnCount(300, 300, 12)).toBe(1);
    expect(columnCount(924, 300, 12)).toBe(3);
    expect(columnCount(0, 300, 12)).toBe(1);
    expect(columnCount(300, 0, 12)).toBe(1);
  });

  it('turns to the page the browser scrolled towards, however little it scrolled', () => {
    expect(pageScrolledTo(40, 312, 0, 4)).toBe(1);
    expect(pageScrolledTo(340, 312, 0, 4)).toBe(2);
    expect(pageScrolledTo(313, 312.4, 0, 4)).toBe(1);
    expect(pageScrolledTo(1, 312, 1, 4)).toBe(1);
    expect(pageScrolledTo(-40, 312, 2, 4)).toBe(1);
    expect(pageScrolledTo(0, 312, 2, 4)).toBe(2);
    expect(pageScrolledTo(9000, 312, 2, 4)).toBe(3);
    expect(pageScrolledTo(-9000, 312, 2, 4)).toBe(0);
    expect(pageScrolledTo(40, 0, 2, 4)).toBe(2);
  });

  it('keeps the reader at the same place when the pages are cut again', () => {
    expect(samePlace(2, 4, 8)).toBe(4);
    expect(samePlace(3, 4, 2)).toBe(1);
    expect(samePlace(0, 1, 5)).toBe(0);
  });
});
