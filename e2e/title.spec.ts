import { expect, test } from '@playwright/test';
import { ROSTER } from './chrome-wastes-world.ts';

// The title screen: a first visit sets out with the starter party in one press, and a return
// visit continues, with a second press asked before a new journey replaces the save.
test('starts with the starter party, then continues', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Wastes Crawler', level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Continue journey/ })).toHaveCount(0);
  await page.getByRole('button', { name: /^New journey with the starter party/ }).click();
  await page.getByRole('button', { name: 'Begin the journey' }).click();
  await expect(page.getByRole('group', { name: 'Overland map' })).toBeVisible();
  await expect(page).toHaveURL(/#\/world$/);

  await page.goto('/');
  await page.getByRole('button', { name: /^New journey with the starter party/ }).click();
  await expect(page.getByRole('button', { name: 'Replace slot 1' })).toBeVisible();
  await page.getByRole('button', { name: 'Keep' }).click();
  await page.getByRole('button', { name: /^Continue journey/ }).click();
  await expect(page.getByRole('group', { name: 'Overland map' })).toBeVisible();
});

test('links to fantasy character creation and the roster separately', async ({ page }) => {
  await page.goto('/');
  const start = page.getByRole('navigation', { name: 'Start', exact: true });
  await start.getByRole('link', { name: /^Character creation/ }).click();
  await expect(page).toHaveURL(/#\/builder\/new$/);
  await page.goto('/');
  await start.getByRole('link', { name: /^Characters/ }).click();
  await expect(page.getByRole('heading', { name: 'Characters' })).toBeVisible();
  await expect(page.getByLabel('Import character files')).toBeVisible();
});

test('starts, protects, and resumes a Chrome Wastes campaign from the title', async ({ page }) => {
  await page.goto('/');
  const start = page.getByRole('navigation', { name: 'Start', exact: true });
  await expect(start.getByRole('link', { name: /^Overland/ })).toHaveAttribute('href', '#/world');
  await expect(start.getByRole('link', { name: /^Arena/ })).toHaveAttribute('href', '#/arena');
  await page.getByRole('button', { name: 'Chrome Wastes', exact: true }).click();
  await expect(start.getByRole('link', { name: /^Overland/ })).toHaveAttribute(
    'href',
    '#/chrome/wastes',
  );
  await expect(start.getByRole('link', { name: /^Operators/ })).toHaveAttribute('href', '#/chrome');
  await start.getByRole('link', { name: /^Skirmish/ }).click();
  await expect(page.getByRole('link', { name: 'Create an operator' })).toBeVisible();
  await page.goto('/');
  const launch = start.getByRole('button', { name: /^New campaign with the starter crew/ });
  await expect(start.getByRole('button', { name: /^Continue last campaign/ })).toHaveCount(0);
  await launch.click();
  await expect(page).toHaveURL(/#\/chrome\/wastes\/slot\/1$/);
  await expect(page.getByRole('heading', { name: 'The City Edge: day 1' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Crew', exact: true })).toContainText('Mara Vale');

  await page.goto('/');
  await launch.click();
  await expect(start.getByRole('button', { name: 'Replace slot 1' })).toBeVisible();
  await start.getByRole('button', { name: 'Keep', exact: true }).click();
  await start.getByRole('button', { name: /Continue last campaign.*Slot 1.*Mara Vale/ }).click();
  await expect(page.getByRole('heading', { name: 'The City Edge: day 1' })).toBeVisible();
});

test('preserves a partially unreadable roster when starting a Chrome campaign', async ({
  page,
}) => {
  const roster = JSON.parse(ROSTER) as { operators: unknown[] };
  roster.operators.push({ name: 'Lost operator' });
  const original = JSON.stringify(roster);
  const key = 'wastes-crawler.chrome.operators';
  await page.goto('/');
  await page.evaluate(([k, value]) => localStorage.setItem(k, value), [key, original] as const);
  await page.getByRole('button', { name: 'Chrome Wastes', exact: true }).click();
  await page.getByRole('button', { name: /^New campaign with the starter crew/ }).click();
  expect(await page.evaluate((k) => localStorage.getItem(k), key)).toBe(original);
  expect(await page.evaluate(() => localStorage.getItem('wastes-crawler.chrome.world'))).toBeNull();
  await expect(page.getByRole('alert')).toContainText('operator 2 couldn’t be read');
});

test('starts in an empty Chrome slot when the first slot is unreadable', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('wastes-crawler.chrome.world', 'old save'));
  await page.getByRole('button', { name: 'Chrome Wastes', exact: true }).click();
  const launch = page.getByRole('button', { name: /^New campaign with the starter crew/ });
  await expect(launch).toContainText('slot 2');
  await launch.click();
  await expect(page).toHaveURL(/#\/chrome\/wastes\/slot\/2$/);
  expect(await page.evaluate(() => localStorage.getItem('wastes-crawler.chrome.world'))).toBe(
    'old save',
  );
});

test('asks before a new world replaces a save', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /^New journey with the starter party/ }).click();
  await page.getByRole('button', { name: 'Begin the journey' }).click();
  await page.goto('/#/world');
  await page.reload();
  await page.getByRole('combobox', { name: 'Front row, slot 1' }).selectOption({ index: 1 });
  await page.getByRole('button', { name: 'Start a new world (replaces the save)' }).click();
  await page.getByRole('button', { name: 'Keep' }).click();
  await expect(page.getByRole('button', { name: /^Continue journey/ })).toBeVisible();
});
