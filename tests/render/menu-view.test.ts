import { describe, expect, it } from 'vitest';
import { menuColumns } from '../../src/render/menu-view.ts';

const items = (n: number) => Array.from({ length: n }, () => 30);

describe('the columns of the ☰ menu', () => {
  it('is one while everything fits, whatever the width', () => {
    expect(menuColumns([], { width: 1280, height: 600, column: 192 })).toBe(1);
    expect(menuColumns(items(20), { width: 1280, height: 600, column: 192 })).toBe(1);
  });

  it('is two once the items run past the height', () => {
    expect(menuColumns(items(21), { width: 1280, height: 600, column: 192 })).toBe(2);
    expect(menuColumns([...items(19), 31], { width: 384, height: 600, column: 192 })).toBe(2);
  });

  it('stays one on a screen too narrow for two', () => {
    expect(menuColumns(items(40), { width: 383, height: 600, column: 192 })).toBe(1);
  });
});
