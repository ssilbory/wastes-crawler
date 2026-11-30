// Browser storage for the Chrome Wastes operators, under a key of their own.
import type { Operator } from '../../data/schemas/cwn/index.ts';
import { operatorsToText, parseOperators, type LoadedOperators } from '../../game/cwn/roster.ts';

const KEY = 'wastes-crawler.chrome.operators';

export function loadOperators(): LoadedOperators {
  try {
    return parseOperators(localStorage.getItem(KEY));
  } catch {
    return {
      operators: [],
      errors: ['browser storage is unavailable, so operators won’t be saved'],
    };
  }
}

/** False when storage is unavailable. */
export function saveOperators(operators: readonly Operator[]): boolean {
  try {
    localStorage.setItem(KEY, operatorsToText(operators));
    return true;
  } catch {
    return false;
  }
}
