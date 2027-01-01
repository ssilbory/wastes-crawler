import { expect, test, type Page } from '@playwright/test';
import { createRng } from '../src/rules/rng.ts';
import { editWorld, garageView, openTab, toScreen } from './campaign-saves.ts';
import { pickRow } from './rows.ts';
import { JIN, PLAIN, seedRoster } from './chrome-fighters.ts';
import { expectRoadLog, hereAction } from './chrome-wastes-world.ts';
import { expectNoScroll } from './no-scroll.ts';

// Raider camps (docs/rules-adaptation.md, Chrome Wastes: Raider camps): a lead bought in town,
// the rig parked outside, a raid on foot by night, and the camp's vehicle driven home and sold;
// and a camp driven into (Vehicle raids), its vehicle wrecked.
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
  await garageView(page, 'Vehicles');
  await pickRow(page, /^Motorcycle · \d+\/10 HP · towed$/);
  const sell = button(page, 'Sell vehicle: Motorcycle');
  await expect(sell).toBeDisabled();
  await expect(page.getByText('That takes a garage.')).toBeVisible();
  await editWorld(page, 'w.position = { col: 14, row: 12 };');
  await toScreen(page, /^Crew and rig/);
  await openTab(page, 'Garage');
  await garageView(page, 'Vehicles');
  await expect(sell).toBeEnabled();
  await sell.click();
  await page.getByRole('button', { name: /^Sell it for \$\d+$/ }).click();
  await expect(sell).toHaveCount(0);
  await expectRoadLog(page, /The garage buys the motorcycle for \$\d+\./);
});

test('weighs driving the rig into a camp, goes in, and wins it, its vehicle wrecked', async ({
  page,
}) => {
  await seedRoster(page, [JIN, { ...PLAIN, id: 'rook', name: 'Rook' }]);
  await page.goto('/#/chrome/wastes/seed/road-1');
  await page.getByRole('checkbox', { name: 'Jin Park' }).check();
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await button(page, 'Roll out').click();
  // One defender left, in the camp's motorcycle.
  await editWorld(
    page,
    `w.position = { col: 16, row: 5 }; w.steps = 0; w.encounter = null;
    w.leads = ['chrome-jackals-camp'];
    w.hideouts = { 'chrome-jackals-camp': { taken: false, defendersLeft: 1, ran: false } };`,
  );
  await expect(hex(page, '16,4')).toHaveAccessibleName(/Chrome Jackals' camp/);
  await hex(page, '16,4').click();
  await button(page, 'Drive today only').click();
  await expect(page.getByRole('alert')).toContainText(
    'park it and go on foot, or drive in from beside it',
  );

  await hereAction(page, 'Drive in…');
  const card = page.getByRole('dialog', { name: 'Drive in' });
  await expect(card).toContainText(/At 16,4, with a motorcycle parked and about \d+ holding it\./);
  await expect(card).toContainText('All of them come out to fight.');
  await expect(card).toContainText('The rig goes in alone.');
  await expect(card).toContainText(/The drive takes \d eighths of the day and \d\.\d fuel\./);
  const odds = await card.getByText(/the crew wins \d+% of trial fights/).innerText();
  await page.setViewportSize({ width: 390, height: 680 });
  await expectNoScroll(page, 'the Drive in card');
  await page.setViewportSize({ width: 1280, height: 720 });
  await button(card, "Drive into the Chrome Jackals' camp").click();
  await expectRoadLog(
    page,
    /The rig drives into the Chrome Jackals' camp: 1 × .+ and their motorcycle come at it\./,
  );

  // Foes in a vehicle meet the crew on the chase strip, the encounter's buttons under it.
  await expect(page.getByRole('region', { name: 'Chase' })).toContainText(
    "come at the rig from the Chrome Jackals' camp all at once, the first of them in their motorcycle.",
  );
  // The fight is the one the card weighed, so the odds are the same.
  await expect(page.getByText(odds)).toBeVisible();
  const encounter = page.getByRole('group', { name: 'Encounter' });
  await expect(button(encounter, /^(Run|Drive off)$/)).toHaveCount(0);
  await button(encounter, 'Fight').click();
  await expect(page.getByRole('heading', { name: /Fight, round/ })).toBeVisible();
  await button(page, 'Auto-resolve').click();
  // Once the motorcycle is wrecked the crew may drive away; it fights on.
  const fightOn = button(page, 'Fight on');
  const won = page.getByRole('status').filter({ hasText: 'Victory.' });
  await expect(won.or(fightOn)).toBeVisible();
  if (await fightOn.isVisible()) {
    await fightOn.click();
    await button(page, 'Auto-resolve').click();
  }
  await expect(page.getByRole('status')).toHaveText('Victory.');
  await button(page, 'Back to the road').click();
  await expectRoadLog(page, "The Chrome Jackals' camp is the crew’s; its motorcycle is a wreck.");
  await expectRoadLog(page, "The crew earns 1 experience for taking the Chrome Jackals' camp.");
  await expect(page.getByRole('region', { name: 'Status' })).toContainText('(16,4)');

  await toScreen(page, /^Crew and rig/);
  await openTab(page, 'Garage');
  await garageView(page, 'Vehicles');
  await expect(page.getByText('No kept vehicles.')).toBeVisible();
});
