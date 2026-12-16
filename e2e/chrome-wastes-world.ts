import { expect, type Page } from '@playwright/test';
import { openWindow } from './windows.ts';

// The operator roster the Chrome Wastes world specs start from: Rook, a soldier with a rifle.
export const ROSTER =
  '{"kind":"chrome-wastes-roster","operators":[{"version":4,"id":"rook","name":"Rook","goal":"Get a car","level":1,"xp":0,"scores":{"str":14,"dex":12,"con":11,"int":10,"wis":9,"cha":7},"modifierBonuses":{},"underdog":false,"background":"soldier","skills":{"shoot":0,"exert":0,"notice":1,"stab":0,"drive":0},"edges":["hard-to-kill","on-target"],"prodigy":null,"foci":[{"id":"alert","level":1}],"cyber":[],"syndromes":[],"alienation":0,"maxHp":8,"hp":8,"worn":"street-leathers","inventory":[{"kind":"armor","id":"street-leathers","quantity":1},{"kind":"weapon","id":"knife","quantity":2},{"kind":"weapon","id":"rifle","quantity":1}],"cash":210,"drones":[],"vehicles":[]}]}';

/** Checks the road log: inline on the town and crew pages, else behind a button or the ☰ menu. */
export async function expectRoadLog(page: Page, text: string | RegExp): Promise<void> {
  const button = page.getByRole('button', { name: 'Road log', exact: true });
  const inline = page.getByRole('region', { name: 'Road log' });
  await expect(page.getByRole('button', { name: 'Menu' })).toBeVisible();
  if (await inline.isVisible()) {
    await expect(inline).toContainText(text);
    return;
  }
  if (await button.isVisible()) await button.click();
  else await openWindow(page, 'Road log');
  const dialog = page.getByRole('dialog', { name: 'Road log' });
  await expect(dialog.getByRole('region', { name: 'Road log' })).toContainText(text);
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(dialog).toHaveCount(0);
}

/** Opens the map's Here popup and takes one of its actions: visiting, going in, fuel, scouting. */
export async function hereAction(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: 'Here', exact: true }).click();
  await page.getByRole('dialog', { name: 'Here' }).getByRole('button', { name }).click();
}

/** Opens the camp plan from Make camp and spends the night on the plan as it stands. */
export async function makeCamp(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Make camp', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Camp' })
    .getByRole('button', { name: 'Camp for the night' })
    .click();
}
