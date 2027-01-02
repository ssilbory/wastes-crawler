import { expect, test, type Browser, type Page } from '@playwright/test';
import { createRng } from '../src/rules/rng.ts';
import { WORLD_KEY } from './barrow.ts';
import { beginWith } from './inventory.ts';
import { goTo } from './town-tabs.ts';

// Presentation F8b: one trip ends the same with motion or without, and with a reload before each step.
const START = `
  for (let col = 0; col < 14; col++)
    for (let row = 6; row < 13; row++) save.visited.push(col + ',' + row);
  save.purse = 500;
  save.sites.seed = 1;
  save.rng = ${JSON.stringify(createRng('f8b').state())};
  save.encounter = { enemies: [['thug-or-militia', 'thug-or-militia'], ['veteran-soldier']],
    nature: 'hostile', reaction: 'expected', parleyed: false, captive: null, offer: null,
    quest: null, hostile: true, spotted: true, text: 'Raiders.' };`;

const press = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: true }).first().click();
const saved = (page: Page) =>
  page.evaluate((key) => localStorage.getItem(key) as string, WORLD_KEY);

async function inTown(page: Page, tab: string, own: string, deal: () => Promise<void>) {
  await press(page, 'Visit Rubblegate');
  await goTo(page, tab, own);
  await deal();
  await press(page, 'Back to the map');
}

/** An order by hand, then the rest of the fight and its aftermath. */
async function fight(page: Page) {
  await press(page, 'Fight');
  await page.locator('.order.attack').first().click();
  await page.locator('.aim-choice').first().click();
  await page.locator('.aim-confirm').click();
  await press(page, 'Auto-resolve');
  const done = page.getByRole('button', { name: 'Back to the map', exact: true });
  const heal = page.getByRole('button', { name: /^(Done healing|Keep trying Heal checks)$/ });
  await expect(done.or(heal).first()).toBeVisible();
  while (!(await done.count())) await heal.first().click();
  await done.click();
  await expect(page.locator('.fight')).toHaveCount(0);
  const yielded = page.getByRole('dialog', { name: 'The surrendered' });
  await expect(
    yielded.or(page.getByRole('region', { name: 'Party', exact: true })).first(),
  ).toBeVisible();
  if (await yielded.count()) await press(page, 'Let them go');
}

/** Each step starts and ends on the map or in the dungeon, where a reload comes back to. */
const STEPS: [string, (page: Page) => Promise<void>][] = [
  ['the fight', fight],
  [
    'the inn',
    (page) => inTown(page, 'Inn and healer', 'Inn', () => press(page, /^Stay the night/)),
  ],
  ['the tavern', (page) => inTown(page, 'Tavern', 'Rumors', () => press(page, /^Buy a round/))],
  ['the shop', (page) => inTown(page, 'Shop', 'Buy', () => press(page, 'Buy'))],
  ['the target', (page) => page.locator('[data-hex="5,10"]').click()],
  ['the hike', (page) => press(page, 'Hike for the quarter')],
  ['the road on', (page) => press(page, 'Travel on')],
  ['the barrow', (page) => press(page, 'Enter The Old Barrow')],
  ['a step', (page) => press(page, 'Forward')],
  ['a search', (page) => press(page, 'Search (1 turn)')],
];

/** The save after each step of the trip. */
async function trip(browser: Browser, motion: boolean, reloads: boolean): Promise<string[]> {
  const page = await browser.newPage({ reducedMotion: motion ? 'no-preference' : 'reduce' });
  await beginWith(page, START);
  const saves: string[] = [];
  for (const [name, step] of STEPS) {
    const before = await saved(page);
    if (reloads) {
      await page.reload();
      await press(page, 'Continue journey');
      expect(await saved(page), `reloading before ${name}`).toBe(before);
    }
    await step(page);
    await expect.poll(() => saved(page), name).not.toBe(before);
    // A step can save more than once.
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 50))),
    );
    saves.push(await saved(page));
  }
  await page.close();
  return saves;
}

test('ends every step the same with or without motion, and after a reload', async ({ browser }) => {
  test.setTimeout(90_000);
  const moving = await trip(browser, true, false);
  // Every step did something, and most rolled dice.
  expect(new Set(moving).size).toBe(STEPS.length);
  const rolls = moving.map((text) => JSON.stringify((JSON.parse(text) as { rng: number[] }).rng));
  expect(new Set(rolls).size).toBeGreaterThan(5);
  for (const [how, saves] of [
    ['reduced motion', await trip(browser, false, false)],
    ['a reload', await trip(browser, true, true)],
  ] as const)
    for (const [i, [name]] of STEPS.entries())
      expect(JSON.parse(saves[i] as string), `${name}, with ${how}`).toEqual(
        JSON.parse(moving[i] as string),
      );
});
