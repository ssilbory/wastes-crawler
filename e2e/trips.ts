// A short journey on the overland map for its browser tests.
import { expect, type Page } from '@playwright/test';
import defaults from '../data/content/settings-defaults.json' with { type: 'json' };
import { createRng } from '../src/rules/rng.ts';
import { startAtBarrow, WORLD_KEY } from './barrow.ts';

export const at = (col: number, row: number) => ({ col, row });
export const known: string[] = [];
for (let col = 0; col < 14; col++) for (let row = 6; row < 13; row++) known.push(`${col},${row}`);

/** Snag and Grukk back in Rubblegate over known land, with the clock stopped before they set off. */
export async function ready(page: Page, change: object, graphics = 'pixel') {
  await page.addInitScript(
    (s) => localStorage.setItem('wastes-crawler.settings', JSON.stringify(s)),
    { ...defaults.settings, graphics },
  );
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await startAtBarrow(page);
  await page.evaluate(
    ([key, visited, edits]) => {
      const save = JSON.parse(localStorage.getItem(key) as string);
      Object.assign(save, { position: { col: 3, row: 8 }, visited }, edits);
      localStorage.setItem(key, JSON.stringify(save));
    },
    [WORLD_KEY, known, { rng: createRng('t1').state(), ...change }] as const,
  );
  await page.reload();
  await page.getByRole('button', { name: 'Continue journey' }).click();
  await expect(page.locator('.hex .party')).toHaveCount(1);
  // A fixed time keeps the frames, and so the step bob, the same on every run.
  await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'));
}

export const saved = (page: Page) =>
  page.evaluate((k) => localStorage.getItem(k) as string, WORLD_KEY);
export const press = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).click();
export const hike = (page: Page) => press(page, 'Hike for the quarter');
export const zoomIn = (page: Page) => press(page, 'Zoom in');
/** Zooms in, a step at a time, to the level the map shows as `level`, such as '2×'. */
export async function zoomInTo(page: Page, level: string) {
  const shown = page.locator('.zoom-level');
  await expect(async () => {
    if ((await shown.textContent()) !== level) await zoomIn(page);
    await expect(shown).toHaveText(level, { timeout: 100 });
  }).toPass({ intervals: [0] });
}
export const traveler = (page: Page) => page.locator('.traveler');

/** The one marker stands settled on a hex, with nothing playing. */
export async function settled(page: Page, key: string) {
  await expect(page.locator('.traveler, .travel-trail, .arrival-pulse')).toHaveCount(0);
  await expect(page.locator('.hex-map .party')).toHaveCount(1);
  await expect(page.locator(`[data-hex="${key}"] .party`)).toHaveCount(1);
}

export const boar = (n: number) => ({
  id: 'mount-' + n,
  type: 'war-boar',
  name: 'Boar ' + n,
  hp: 9,
  maxHp: 9,
  rider: 'm-' + n,
  inventory: [],
});
