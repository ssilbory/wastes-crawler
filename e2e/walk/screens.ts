import { expect } from '@playwright/test';
import { edit } from '../barrow.ts';
import { importAndOpen } from '../wizard.ts';
import type { Recorder } from './recorder.ts';

/** The ending card, on a realm whose road out is won. */
export async function endings(rec: Recorder) {
  const { page } = rec;
  await page.goto('/#/world');
  await page.reload();
  await page.getByRole('button', { name: 'Use the starter party' }).click();
  await page.getByRole('combobox', { name: 'Play on' }).selectOption({ label: 'The Sealed Vale' });
  await page.getByRole('textbox', { name: 'Seed (optional)' }).fill('f8a-ending');
  await page.getByRole('button', { name: /^Start a new world/ }).click();
  await rec.at('replacing');
  const replace = page.getByRole('button', { name: /^Replace slot/ });
  if (await replace.count()) await replace.click();
  await rec.at('realm-intro');
  await page.getByRole('button', { name: 'Begin the journey' }).click();
  await expect(page.getByRole('group', { name: 'Overland map' })).toBeVisible();
  await edit(page, `save.realmEnd = 'reached';`);
  await expect(page.getByRole('region', { name: "Journey's end" })).toBeVisible();
  await rec.at('ending');
}

/** The arena, the character builder and both editors, with their previews. */
export async function workshops(rec: Recorder) {
  const { page } = rec;
  await page.goto('/#/arena');
  await expect(page.getByRole('region', { name: 'Roster' })).toBeVisible();
  await rec.at('arena-setup');
  await page.goto('/#/builder/new');
  await expect(page.getByRole('combobox', { name: 'People' })).toBeVisible();
  await rec.at('builder');
  await importAndOpen(page, 'tools/sim/parties/starter/fizzwick.json', 'Fizzwick');
  await rec.at('builder-sheet');
  await page.goto('/#/editor');
  await expect(page.getByRole('region', { name: 'Problems' })).toBeVisible();
  await rec.at('level-editor');
  await page.getByRole('button', { name: 'Walk this level' }).click();
  await expect(page.getByRole('region', { name: 'Test walk' })).toBeVisible();
  await rec.at('test-walk');
  await page.goto('/#/maps');
  await expect(page.getByRole('region', { name: 'New map' })).toBeVisible();
  // It opens on a seed of its own choosing.
  await page.getByRole('textbox', { name: 'Seed' }).fill('f8a');
  await rec.at('map-editor');
}
