import { expect, test, type Page } from '@playwright/test';
import { createRng } from '../src/rules/rng.ts';
import { editWorld, openTab, pickRow, toScreen } from './campaign-saves.ts';
import { JIN, PLAIN, seedRoster } from './chrome-fighters.ts';
import { expectRoadLog, hereAction } from './chrome-wastes-world.ts';
import { expectNoScroll } from './no-scroll.ts';

// Raider camps (docs/rules-adaptation.md, Chrome Wastes: Raider camps): a lead bought in town,
// the rig parked outside, a raid on foot by night, and the camp's vehicle driven home and sold.
const button = (within: Page | ReturnType<Page['locator']>, name: string | RegExp) =>
  within.getByRole('button', { name, exact: typeof name === 'string' });
const hex = (page: Page, key: string) => page.locator(`[data-hex="${key}"]`);
/** A stocking of the Jackals' camp whose motorcycle stands clear of traps, foes, and cameras. */
const STOCK = 41;
/** Dice whose first 2d6 come up 11: a search finds scrap, and the motorcycle starts. */
const STARTS = createRng(15).state();
/** Where the motorcycle is parked in that stocking. */
const BIKE = { x: 0, y: 5 };

test('buys a lead, raids the camp by night, and drives the motorcycle home to sell', async ({
  page,
}) => {
  await seedRoster(page, [
    { ...JIN, inventory: [...JIN.inventory, { kind: 'gear', id: 'kit-basic-tools', quantity: 1 }] },
    { ...PLAIN, id: 'rook', name: 'Rook' },
  ]);
  await page.goto('/#/chrome/wastes/seed/road-1');
  await page.getByRole('checkbox', { name: 'Jin Park' }).check();
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await button(page, 'Roll out').click();
  await editWorld(page, `w.stash.bullets = 500; w.stockSeed = ${STOCK};`);

  await hereAction(page, 'Visit Gate Nine');
  await openTab(page, 'Camp leads');
  const lead = await pickRow(page, /^The Chrome Jackals' camp · \$100$/);
  await button(lead, "Buy the lead: The Chrome Jackals' camp").click();
  await expect(lead).toContainText(/At 16,4, with a motorcycle parked and about \d+ holding it\./);
  await expectRoadLog(page, /the crew learns where .*Chrome Jackals' camp is: 16,4\./);

  await toScreen(page, /^Map/);
  await editWorld(page, 'w.position = { col: 16, row: 5 }; w.steps = 0; w.encounter = null;');
  await expect(hex(page, '16,4')).toHaveAccessibleName(/Chrome Jackals' camp/);
  await hereAction(page, 'Leave the rig');
  const plan = page.getByRole('dialog', { name: 'Leave the rig' });
  await plan.getByRole('checkbox', { name: /^Rook/ }).check();
  await button(plan, 'Leave the rig').click();
  await hex(page, '16,4').click();
  await button(page, 'Walk today only').click();
  await expect(page.getByRole('region', { name: 'Status' })).toContainText('(16,4)');

  await editWorld(page, 'w.rng = more; w.steps = 0;', STARTS);
  await hereAction(page, 'Search for scrap · 2 eighths');
  await expectRoadLog(page, /Jin Park searches the hex for scrap \(\d+ vs 8\): \d scrap\./);
  await button(page, 'Here').click();
  await expect(
    button(page.getByRole('dialog', { name: 'Here' }), 'Search for scrap · 2 eighths'),
  ).toBeDisabled();
  await page.keyboard.press('Escape');

  await hereAction(page, 'Wait for dark');
  await expectRoadLog(page, 'The party lies low and waits for dark.');
  await hereAction(page, 'Raid the camp');
  await expect(page.getByText('The camp is asleep')).toBeVisible();
  await expectRoadLog(page, /creeps into .*Chrome Jackals' camp under cover of dark\./);

  await editWorld(page, `w.crawl.at = ${JSON.stringify(BIKE)}; w.rng = more;`, STARTS);
  await button(page, 'Take the vehicle').click();
  await expectRoadLog(page, 'Jin Park gets the motorcycle started.');
  const drive = button(page, /^Drive to the rig · 1 hex to the rig: \d\.\d fuel of \d+\.\d$/);
  await expect(drive).toBeVisible();
  await page.setViewportSize({ width: 390, height: 680 });
  await expectNoScroll(page, 'the crawl, in the stolen motorcycle');
  await page.setViewportSize({ width: 1280, height: 720 });
  await drive.click();
  await expectRoadLog(page, 'The party drives the motorcycle to the rig at 16,5.');
  await expect(page.getByRole('region', { name: 'Status' })).toContainText('(16,5)');

  await toScreen(page, /^Crew and rig/);
  await openTab(page, 'Garage');
  await button(page, 'Vehicles · 1').click();
  await pickRow(page, /^Motorcycle · \d+\/10 HP · towed$/);
  const sell = button(page, 'Sell vehicle: Motorcycle');
  await expect(sell).toBeDisabled();
  await expect(page.getByText('That takes a garage.')).toBeVisible();
  await editWorld(page, 'w.position = { col: 14, row: 12 };');
  await toScreen(page, /^Crew and rig/);
  await openTab(page, 'Garage');
  await button(page, 'Vehicles · 1').click();
  await expect(sell).toBeEnabled();
  await sell.click();
  await page.getByRole('button', { name: /^Sell it for \$\d+$/ }).click();
  await expect(sell).toHaveCount(0);
  await expectRoadLog(page, /The garage buys the motorcycle for \$\d+\./);
});
