import { expect, type Page } from '@playwright/test';
import { MAXINE, PLAIN, seedRoster } from './chrome-fighters.ts';

// A practice fight on foot with the page's clock standing still but where a test moves it, for the
// tests of how a Chrome fight goes round the crew (Sam's ask, 2026-12-25).
export const [ANA, BEX, CAL] = ['Ana', 'Bex', 'Cal'].map((name) => ({
  ...PLAIN,
  id: name.toLowerCase(),
  name,
})) as [typeof MAXINE, typeof MAXINE, typeof MAXINE];
/** The wait before a finished turn ends by itself, and one far longer. */
export const WAIT = 1800;
export const LONG = 20_000;

export const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' });
export const ordersOf = (page: Page, name: string) =>
  page.getByRole('region', { name: `${name}'s orders` });
export const card = (page: Page, name: string) =>
  page.getByRole('group', { name: 'Acting' }).getByRole('button', { name: new RegExp(`^${name}`) });
export const wait = (page: Page) => button(page, 'Wait, turn ending');
export const round = (page: Page, n: number) =>
  expect(page.getByRole('heading', { level: 1 })).toHaveText(new RegExp(`, round ${n}$`));
export const logText = (page: Page) =>
  page.getByRole('region', { name: 'Fight log' }).getByRole('listitem').allTextContents();

/** Moves the clock on, a frame at the least for the screen to catch up. */
export const pass = (page: Page, ms = 50) => page.clock.runFor(ms);

export async function stopClock(page: Page) {
  await page.clock.pauseAt(600_000);
  await pass(page);
}

/** A foe who outlasts a few shots. */
export const TOUGH = 'legendary-hired-killer';

type Setup = { foe?: string; count?: string; band?: string; seed?: string };
export async function skirmish(page: Page, crew: readonly { name: string }[], setup: Setup = {}) {
  const { foe = 'gang-member', count = '1', band = 'close', seed = 'e2e-2' } = setup;
  await page.clock.install({ time: 0 });
  await seedRoster(page, crew);
  await page.goto('about:blank');
  await page.goto(`/#/chrome/skirmish/seed/${seed}`);
  for (const { name } of crew) await page.getByRole('checkbox', { name, exact: true }).check();
  await page.getByRole('combobox', { name: 'Foes 1' }).selectOption(foe);
  await page.getByRole('combobox', { name: 'How many (1)' }).selectOption(count);
  await page.getByRole('combobox', { name: 'Starting range' }).selectOption(band);
  await button(page, 'Fight').click();
  await round(page, 1);
  await stopClock(page);
}
