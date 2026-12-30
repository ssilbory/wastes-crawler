import { expect, test, type Page } from '@playwright/test';
import { editWorld } from './campaign-saves.ts';
import { JIN, seedRoster, TWELVE } from './chrome-fighters.ts';
import { hereAction } from './chrome-wastes-world.ts';

// What a road fight too wide for a phone shows as it opens: the rig, and a foe coming at it.
const CREW = [JIN, ...TWELVE.slice(3, 6)];
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

/** The names of the vehicles and people on foot drawn wholly inside the road's box. */
const inView = (page: Page, units: string) =>
  page.locator('.battle-field.road').evaluate((field, wanted) => {
    const box = field.getBoundingClientRect();
    return [...field.querySelectorAll(`${wanted} > .rs-pick:not(.rs-rider)`)].flatMap((unit) => {
      const art = unit.querySelector('.rs-hit')?.getBoundingClientRect();
      const inside = art && art.left >= box.left && art.right <= box.right;
      return inside ? [unit.querySelector('.rs-name')?.textContent ?? ''] : [];
    });
  }, units);

async function expectBothSides(page: Page) {
  const field = page.locator('.battle-field.road.pans');
  await expect(field).toBeVisible();
  await expect(async () => {
    expect(await inView(page, '.rs-party')).toContain('The Rig');
    expect(await inView(page, '.rs-enemy:not(.rs-out)')).not.toEqual([]);
  }).toPass({ timeout: 5000 });
}

for (const size of [
  { width: 844, height: 390 },
  { width: 390, height: 844 },
]) {
  const at = `${size.width}x${size.height}`;

  test(`opens a road fight on the rig and a foe at ${at}`, async ({ page }) => {
    await seedRoster(page, CREW);
    await page.goto('/#/chrome/skirmish/seed/road-2');
    await button(page, 'On the road').click();
    for (const { name } of CREW) await page.getByRole('checkbox', { name }).check();
    await page.getByRole('combobox', { name: 'Opening' }).selectOption('fight');
    await page.setViewportSize(size);
    await button(page, 'Roll out').click();
    await expectBothSides(page);
  });

  test(`opens a camp raid on the rig and a foe at ${at}`, async ({ page }) => {
    await seedRoster(page, CREW);
    await page.goto('/#/chrome/wastes/seed/road-1');
    for (const { name } of CREW) await page.getByRole('checkbox', { name }).check();
    await button(page, 'Roll out').click();
    await editWorld(
      page,
      `w.position = { col: 16, row: 5 }; w.steps = 0; w.encounter = null;
      w.leads = ['chrome-jackals-camp'];
      w.hideouts = { 'chrome-jackals-camp': { taken: false, defendersLeft: 5, ran: false } };`,
    );
    await hereAction(page, 'Drive in…');
    await button(page, "Drive into the Chrome Jackals' camp").click();
    await page.setViewportSize(size);
    await page
      .getByRole('group', { name: 'Encounter' })
      .getByRole('button', { name: 'Fight' })
      .click();
    const road = page.getByRole('group', { name: 'The road' });
    await expect(road.locator('.rs-enemy .rs-name', { hasText: 'Motorcycle' })).toHaveCount(1);
    expect(await road.locator('.rs-enemy .rs-name').count()).toBeGreaterThan(1);
    await expectBothSides(page);
  });
}
