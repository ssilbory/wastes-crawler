import { expect, test, type Page } from '@playwright/test';
import { edit, WORLD_KEY } from './barrow.ts';
import { attack, logLines, orders, pressBar, withLog } from './fight-orders.ts';
import { readJournal } from './journal.ts';
import { audit } from './walk/audit.ts';
import { windowNames } from './windows.ts';
import { collectReward, goTo, openQuest } from './town-tabs.ts';

// One short trip on the smallest phone: town, road, fight, dungeon, a reload partway, and home for
// the reward (docs/presentation-plan.md, F8a). e2e/walk/ walks the whole campaign at every size.
test.use({ viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true });

interface Save {
  purse: number;
  rng: number[];
  log: { text: string }[];
  position: { col: number; row: number };
  quests: Record<string, { status: string }>;
  dungeon: { level: string; at: { x: number; y: number } } | null;
  encounter: unknown;
  members: { dead: boolean; character: { xp: number } }[];
}
const save = (page: Page): Promise<Save> =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key) as string) as Save, WORLD_KEY);
const press = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: true }).click();
const reload = (page: Page) => edit(page, '');

/** Nothing on the screen is cut off or out of reach, once the notices are dismissed. */
async function clear(page: Page, where: string) {
  const notices = page.locator('.toast-close');
  while (await notices.count()) await notices.first().click();
  expect(await audit(page), where).toEqual([]);
}

const meet = (...rows: string[][]) => `save.encounter = {
  enemies: ${JSON.stringify(rows)}, nature: 'hostile', reaction: 'expected', parleyed: false,
  captive: null, offer: null, quest: null, hostile: true, spotted: true, text: 'Trouble.' };`;

/** One order by hand, the weapon before the target, then the fight to its end. */
async function fight(page: Page, back: string) {
  await clear(page, 'the encounter');
  // The party's own screens stay open to it, as on the road.
  expect(await windowNames(page)).toEqual(expect.arrayContaining(['Characters', 'Inventory']));
  await press(page, 'Fight');
  await expect(page.locator('.aim-choice')).toHaveCount(0);
  await expect(orders(page)).toBeVisible();
  await attack(page).click();
  await page.locator('.aim-choice').first().click();
  await clear(page, 'an order with its target');
  const before = await logLines(page);
  await page.locator('.aim-confirm').click();
  await expect(page.locator('.aim-confirm')).toHaveCount(0);
  const after = await logLines(page);
  expect(after.length).toBeGreaterThan(before.length);
  // The newest line comes first.
  expect(after.slice(-before.length)).toEqual(before);
  await withLog(page, () => clear(page, 'the log'));
  await clear(page, 'the result');
  await pressBar(page, 'Auto-resolve');
  const done = page.getByRole('button', { name: back, exact: true });
  const heal = page.getByRole('button', { name: /^(Done healing|Keep trying Heal checks)$/ });
  await expect(done.or(heal).first()).toBeVisible();
  while (!(await done.count())) await heal.first().click();
  await expect(page.locator('.fight .result')).toContainText('The party wins.');
  await clear(page, 'the end of the fight');
  await done.click();
  await expect(page.locator('.fight')).toHaveCount(0);
  expect((await save(page)).encounter).toBeNull();
}

test('makes a whole trip on a small phone, with a reload partway', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/#/world');
  await press(page, 'Use the starter party');
  await page.getByRole('textbox', { name: 'Seed (optional)' }).fill('f8a-journey');
  await clear(page, 'the party setup');
  await press(page, 'Start a new world');
  await clear(page, 'the introduction');
  await press(page, 'Begin the journey');
  await clear(page, 'the map');

  await press(page, 'Visit Rubblegate');
  await clear(page, 'the town');
  await openQuest(page, /^The Raider Camp/);
  await press(page, 'Take on The Raider Camp');
  await clear(page, 'a quest taken');
  expect((await save(page)).quests['bandit-camp']?.status).toBe('active');
  await goTo(page, 'Inn and healer', 'Inn');
  const before = (await save(page)).purse;
  await press(page, /^Stay the night/);
  expect((await save(page)).purse).toBeLessThan(before);
  await clear(page, 'the inn');
  await press(page, 'Back to the map');

  // Known land, and no chance meeting before the one below.
  await edit(
    page,
    `for (let col = 0; col < 14; col++)
       for (let row = 6; row < 13; row++) save.visited.push(col + ',' + row);`,
  );
  await page.locator('[data-hex="5,10"]').click();
  const plan = page.getByRole('button', { name: 'Plan', exact: true });
  await plan.focus();
  await page.keyboard.press('Enter');
  const quarter = page.getByRole('dialog', { name: 'Quarter plan' });
  await expect(quarter).toContainText('The Old Barrow');
  await clear(page, 'the plan');
  // Turned on its side and back, the open plan stays and still has everything in reach.
  await page.setViewportSize({ width: 568, height: 320 });
  await expect(quarter).toBeVisible();
  await clear(page, 'the plan, sideways');
  await page.setViewportSize({ width: 320, height: 568 });
  await page.keyboard.press('Escape');
  await expect(quarter).toHaveCount(0);
  await expect(plan).toBeFocused();
  await press(page, 'Hike for the quarter');
  expect((await save(page)).position).not.toEqual({ col: 3, row: 8 });

  await edit(page, meet(['thug-or-militia', 'thug-or-militia'], ['veteran-soldier']));
  await fight(page, 'Back to the map');

  await edit(page, `save.encounter = null; save.position = { col: 5, row: 10 };`);
  await press(page, 'Enter The Old Barrow');
  await clear(page, 'the barrow');
  await press(page, 'Forward');
  await press(page, 'Forward');
  const deep = await save(page);
  expect(deep.dungeon).not.toBeNull();

  // The same square, party and luck after a reload, and the trip goes on.
  await reload(page);
  await expect(page.getByRole('img', { name: 'Dungeon view' })).toBeVisible();
  expect(await save(page)).toEqual(deep);
  await edit(page, meet(['barrow-rat', 'barrow-rat'], ['gnawing-dead']));
  await fight(page, 'Back to the dungeon');

  await edit(
    page,
    `save.encounter = null;
     Object.assign(save.dungeon, { level: 'barrow-upper', at: { x: 1, y: 8 }, facing: 's' });`,
  );
  await press(page, 'Climb out of The Old Barrow');
  await expect(page.getByRole('group', { name: 'Overland map' })).toBeVisible();
  await edit(
    page,
    `save.encounter = null; save.position = { col: 3, row: 8 };
     save.quests['bandit-camp'].status = 'ready';`,
  );
  await press(page, 'Visit Rubblegate');
  const [poor] = [await save(page)];
  await collectReward(page);
  await clear(page, 'the reward');
  const rich = await save(page);
  expect(rich.quests['bandit-camp']?.status).toBe('done');
  expect(rich.purse).toBe(poor.purse + 60);
  rich.members.forEach((m, i) =>
    expect(m.character.xp - (poor.members[i]?.character.xp ?? 0)).toBe(m.dead ? 0 : 3),
  );
  await press(page, 'Back to the map');
  // Newest first, back to the day they set out.
  const journal = await readJournal(page);
  expect(journal.indexOf('pays for The Raider Camp')).toBeGreaterThan(0);
  expect(journal.indexOf('pays for The Raider Camp')).toBeLessThan(
    journal.indexOf('takes on The Raider Camp'),
  );
});
