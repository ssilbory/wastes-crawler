import { checkStreetMotion } from './street-life.ts';
import { expect, test } from '@playwright/test';
import { hereAction, ROSTER } from './chrome-wastes-world.ts';

// Chrome Wastes save slots, setting out, and building the rig.
test('keeps three independent Overland saves and confirms replacement and deletion', async ({
  page,
}) => {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  // The original single-save key is immediately available as slot 1.
  await page.goto('/#/chrome/wastes/seed/road-1');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
  await page.getByRole('button', { name: 'Make camp' }).click();
  const overland = '/#/chrome/wastes';
  await page.goto(overland);
  const first = page.getByRole('region', { name: 'Slot 1' });
  const second = page.getByRole('region', { name: 'Slot 2' });
  const third = page.getByRole('region', { name: 'Slot 3' });
  await expect(first).toContainText('day 2 · Rook');

  async function rollOut() {
    await page.getByRole('checkbox', { name: 'Rook' }).check();
    await page.getByRole('button', { name: 'Roll out' }).click();
    await expect(page.getByRole('heading', { name: /The City Edge: day 1/ })).toBeVisible();
  }

  await second.getByRole('button', { name: 'New game' }).click();
  await rollOut();
  await expect(page).toHaveURL(/slot\/2$/);
  await page.getByRole('button', { name: 'Make camp' }).click();
  await page.getByRole('button', { name: 'Make camp' }).click();
  await page.goto(overland);
  await third.getByRole('button', { name: 'New game' }).click();
  await rollOut();
  await expect(page).toHaveURL(/slot\/3$/);

  await page.goto(overland);
  await expect(first).toContainText('day 2 · Rook');
  await expect(second).toContainText('day 3 · Rook');
  await expect(third).toContainText('day 1 · Rook');
  await second.getByRole('link', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: /The City Edge: day 3/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: /The City Edge: day 3/ })).toBeVisible();

  await page.goto(overland);
  await second.getByRole('button', { name: 'Overwrite' }).click();
  await second.getByRole('button', { name: 'Replace slot 2' }).click();
  await page.getByRole('button', { name: 'Back to save slots' }).click();
  await expect(second).toContainText('day 3 · Rook');
  await second.getByRole('button', { name: 'Overwrite' }).click();
  await second.getByRole('button', { name: 'Replace slot 2' }).click();
  await rollOut();
  await page.goto(overland);
  await third.getByRole('button', { name: 'Delete', exact: true }).click();
  await third.getByRole('button', { name: 'Keep' }).click();
  await expect(third.getByRole('link', { name: 'Continue' })).toBeVisible();
  await third.getByRole('button', { name: 'Delete', exact: true }).click();
  await third.getByRole('button', { name: 'Delete slot 3' }).click();
  await page.reload();
  await expect(first).toContainText('day 2 · Rook');
  await expect(second).toContainText('day 1 · Rook');
  await expect(third).toContainText('Empty');
});

test('keeps an unreadable save aside and asks before overwriting it', async ({ page }) => {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  const key = 'wastes-crawler.chrome.world';
  const broken = '{"day":';
  await page.goto('/#/chrome/wastes');
  await page.evaluate(([k, text]) => localStorage.setItem(k, text), [key, broken] as const);
  await page.reload();
  const first = page.getByRole('region', { name: 'Slot 1' });
  await expect(first).toContainText('Unreadable save');
  await expect(first.getByRole('link', { name: 'Continue' })).toHaveCount(0);
  await expect(first.getByRole('button', { name: 'Delete', exact: true })).toBeVisible();

  // Opening the slot shows nothing to play and leaves the save alone.
  await page.goto('/#/chrome/wastes/slot/1');
  await expect(page.getByText('There is no readable save in this slot.')).toBeVisible();
  const stored = () =>
    page.evaluate((k) => [localStorage.getItem(k), localStorage.getItem(`${k}.unreadable.1`)], key);
  expect(await stored()).toEqual([broken, null]);

  await page.goto('/#/chrome/wastes');
  await first.getByRole('button', { name: 'Overwrite' }).click();
  await first.getByRole('button', { name: 'Keep' }).click();
  await first.getByRole('button', { name: 'Overwrite' }).click();
  await first.getByRole('button', { name: 'Replace slot 1' }).click();
  await expect(
    page.getByText('Rolling out replaces the existing save in this slot.'),
  ).toBeVisible();
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
  await expect(page.getByRole('heading', { name: /The City Edge: day 1/ })).toBeVisible();
  const [saved, aside] = await stored();
  expect(aside).toBe(broken);
  expect(saved).not.toBe(broken);
  await page.goto('/#/chrome/wastes');
  await expect(first).toContainText('day 1 · Rook');
});

test('a seed link refuses to replace an unreadable save it has no room to keep', async ({
  page,
}) => {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k: string, v: string) {
      if (k.includes('.unreadable.')) throw new DOMException('full', 'QuotaExceededError');
      set.call(this, k, v);
    };
  }, ROSTER);
  const key = 'wastes-crawler.chrome.world';
  const broken = '{"day":';
  await page.goto('/#/chrome/wastes');
  await page.evaluate(([k, text]) => localStorage.setItem(k, text), [key, broken] as const);
  await page.goto('/#/chrome/wastes/seed/road-1');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
  await expect(page.getByRole('alert')).toContainText('without risking its unreadable save');
  await expect(page.getByRole('heading', { name: /The City Edge: day 1/ })).toHaveCount(0);
  expect(await page.evaluate((k) => localStorage.getItem(k), key)).toBe(broken);
});

test('recruits the starter crew and rolls out with an empty roster', async ({ page }) => {
  await page.goto('/#/chrome/wastes');
  await page
    .getByRole('region', { name: 'Slot 1' })
    .getByRole('button', { name: 'New game' })
    .click();
  const rollOut = page.getByRole('button', { name: 'Roll out' });
  await expect(rollOut).toBeDisabled();
  await expect(
    page.getByText(
      'Recruit the starter crew: Mara Vale (rifle specialist), Ives Calder (driver), Nell Soto (medic), and Jin Park (hacker).',
    ),
  ).toBeVisible();
  const recruit = page.getByRole('button', { name: 'Use the starter crew' });
  await recruit.click();
  await recruit.click();
  const crew = page.getByRole('group', { name: 'Crew', exact: true });
  await expect(crew.getByRole('checkbox')).toHaveCount(4);
  for (const name of ['Mara Vale', 'Ives Calder', 'Nell Soto', 'Jin Park']) {
    await expect(crew.getByRole('checkbox', { name })).toBeChecked();
  }
  await rollOut.click();
  await expect(page).toHaveURL(/slot\/1$/);
  const status = page.getByRole('region', { name: 'Status' });
  await expect(status).toContainText('150 bullets');
  await page.evaluate(() => {
    const key = 'wastes-crawler.chrome.world';
    const world = JSON.parse(localStorage.getItem(key) as string);
    world.frail = [{ id: 'starter-mara', tried: false }];
    localStorage.setItem(key, JSON.stringify(world));
  });
  await page.reload();
  await page.getByRole('button', { name: 'Crew and rig' }).click();
  const frailty = page.getByRole('region', { name: 'Frailty' });
  const treatment = frailty.getByRole('button', {
    name: "Have Nell Soto treat Mara Vale's Frailty",
  });
  await treatment.click();
  await expect(page.getByRole('region', { name: 'Road log' })).toContainText(
    /Nell Soto (cures|can't cure) Mara Vale's Frailty/,
  );
  await expect(treatment).toHaveCount(0);
  await page.goto('/#/chrome');
  await expect(page.getByRole('link', { name: 'Sheet' })).toHaveCount(4);
});

test('adds the mage and summoner to the starter crew in games with magic', async ({ page }) => {
  await page.goto('/#/chrome/wastes');
  await page
    .getByRole('region', { name: 'Slot 2' })
    .getByRole('button', { name: 'New game' })
    .click();
  const crew = page.getByRole('group', { name: 'Crew', exact: true });
  const recruit = page.getByRole('button', { name: 'Use the starter crew' });
  await recruit.click();
  await expect(crew.getByRole('checkbox')).toHaveCount(4);

  await page.getByRole('radio', { name: /The magical world/ }).check();
  await expect(crew.getByText(/Sera Voss \(mage and summoner\)/)).toBeVisible();
  await recruit.click();
  await expect(crew.getByRole('checkbox')).toHaveCount(5);
  const sera = crew.getByRole('checkbox', { name: /Sera Voss/ });
  await expect(sera).toBeChecked();
  const magic = page.getByRole('checkbox', { name: /^Magic:/ });
  await magic.uncheck();
  await expect(sera).toBeDisabled();
  await expect(sera).not.toBeChecked();
  await magic.check();
  await expect(sera).toBeChecked();
  await page.getByRole('button', { name: 'Roll out' }).click();
  await expect(page).toHaveURL(/slot\/2$/);
  await expect(page.getByRole('button', { name: 'Crew and rig' })).toBeVisible();
  await page.goto('/#/chrome/wastes');
  await expect(page.getByRole('region', { name: 'Slot 2' })).toContainText('Sera Voss');
});

test('opens character creation from the campaign and returns to the same map', async ({ page }) => {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  await page.goto('/#/chrome/wastes/seed/road-1');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
  await page.locator('[data-hex="3,12"]').click();
  const drive = page.getByRole('button', { name: 'Drive today only' });
  await expect(drive).toBeVisible();
  await page.getByRole('button', { name: 'Character creation' }).click();
  await expect(page.getByRole('navigation', { name: 'Operator steps' })).toBeVisible();
  await expect(drive).toBeHidden();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(drive).toBeVisible();
  await expect(page).toHaveURL(/seed\/road-1$/);
});

test('parks the chosen car at the Gate Nine checkpoint', async ({ page }, testInfo) => {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  await page.goto('/#/chrome/wastes/seed/road-1');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('combobox', { name: 'Chassis' }).selectOption('car');
  await page.getByRole('button', { name: 'Roll out' }).click();
  await hereAction(page, 'Visit Gate Nine');
  const heading = page.getByRole('heading', { name: 'Gate Nine', exact: true });
  await checkStreetMotion(heading, '.cargo-trolley');
  await expect(heading).toHaveScreenshot('gate-nine-desktop.png', { scale: 'css' });
  for (const [width, height] of [
    [320, 568],
    [568, 320],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(heading).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: testInfo.outputPath(`gate-nine-${width}.png`) });
  }
});

test('a roster operator joins the crew under way at Gate Nine, once', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 680 });
  const roster = JSON.parse(ROSTER);
  roster.operators.push({ ...roster.operators[0], id: 'vex', name: 'Vex' });
  await page.addInitScript((text) => {
    localStorage.setItem('wastes-crawler.chrome.operators', text);
  }, JSON.stringify(roster));
  await page.goto('/#/chrome/wastes/seed/road-1');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
  await hereAction(page, 'Visit Gate Nine');
  const heading = page.getByRole('heading', { name: 'Gate Nine', exact: true });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(heading).toHaveScreenshot('gate-nine-phone.png', { scale: 'css' });
  await expect(page.getByRole('button', { name: 'Fill up' })).toBeInViewport();
  const panel = page.getByRole('region', { name: 'Join the crew' });
  const rook = panel.getByRole('group', { name: 'Rook' });
  await expect(rook).toContainText('Rook is already in the crew');
  await expect(rook.getByRole('button', { name: 'Join' })).toBeDisabled();
  const vex = panel.getByRole('group', { name: 'Vex' });
  await expect(vex).toContainText('Joins at level 1.');
  const town = page.getByRole('region', { name: 'Town services' });
  const join = vex.getByRole('button', { name: 'Join' });
  await expect(join).not.toBeInViewport();
  await town.focus();
  await page.keyboard.press('End');
  await expect(join).toBeInViewport({ ratio: 1 });
  await join.click();
  await expect(page.getByRole('region', { name: 'Status' })).toContainText('Vex 8/8');
  await expect(page.getByRole('region', { name: 'Road log' })).toContainText('Vex joins the crew.');
  await expect(vex).toContainText('Vex is already in the crew');
  await expect(vex.getByRole('button', { name: 'Join' })).toBeDisabled();

  // An operator made from the campaign can join without a reload.
  await page.getByRole('button', { name: 'Character creation' }).click();
  await page.getByRole('button', { name: /^Place 14/ }).click();
  const scores = {
    Strength: '10',
    Dexterity: '14',
    Constitution: '12',
    Intelligence: '11',
    Wisdom: '9',
    Charisma: '7',
  };
  for (const [name, value] of Object.entries(scores)) {
    await page.getByRole('combobox', { name }).selectOption(value);
  }
  await page.getByRole('button', { name: /Next: Background/ }).click();
  await page.getByRole('combobox', { name: 'Background' }).selectOption('outlander');
  await page.getByRole('combobox', { name: 'Learning pick 1' }).selectOption({ label: 'Fix' });
  await page.getByRole('combobox', { name: 'Learning pick 2' }).selectOption({ label: 'Trade' });
  await page.getByRole('button', { name: /Next: Edges/ }).click();
  await page.getByRole('combobox', { name: 'Edge 1' }).selectOption('hard-to-kill');
  await page.getByRole('combobox', { name: 'Edge 2' }).selectOption('veterans-luck');
  await page.getByRole('button', { name: /Next: Foci/ }).click();
  await page.getByRole('combobox', { name: 'Focus pick 1' }).selectOption('ace-driver');
  await page.getByRole('button', { name: /Next: Cyber/ }).click();
  await page.getByRole('button', { name: /Next: Programs/ }).click();
  await page.getByRole('button', { name: /Next: Free skill/ }).click();
  await page.getByRole('combobox', { name: 'Free skill' }).selectOption('shoot');
  await page.getByRole('button', { name: /Next: Gear/ }).click();
  await page
    .getByRole('combobox', { name: /One item up to/ })
    .selectOption({ label: 'Heavy Pistol ($200)' });
  await page.getByRole('button', { name: /Next: Drones/ }).click();
  await page.getByRole('button', { name: /Next: Vehicles/ }).click();
  await page.getByRole('button', { name: /Next: Name and goal/ }).click();
  await page.getByRole('textbox', { name: 'Name' }).fill('Nova');
  await page.getByRole('button', { name: 'Create operator' }).click();
  const nova = panel.getByRole('group', { name: 'Nova' });
  await expect(nova).toContainText('Joins at level 1.');
  await expect(nova.getByRole('button', { name: 'Join' })).toBeEnabled();
});

// The rig's mods: built at the Gate Nine garage, kept up by a tech, and stripped off again.
test('builds a mod onto the rig at the Gate Nine garage', async ({ page }) => {
  const tech = ROSTER.replace('"drive":0}', '"drive":1,"fix":1}').replace(
    '"cash":210',
    '"cash":5000',
  );
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, tech);
  await page.goto('/#/chrome/wastes/seed/road-1');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
  await page.getByRole('button', { name: 'Crew and rig' }).click();
  const mods = page.getByRole('region', { name: 'Rig mods' });
  const tanks = mods.getByRole('listitem').filter({
    hasText: 'Supplementary Tanks',
    has: page.getByRole('button', { name: 'Strip it' }),
  });
  await expect(tanks).toHaveCount(1);
  await expect(tanks).not.toContainText('no one to keep it up');
  // The stock tanks came with the rig: labelled on the garage list and the rig sheet.
  await expect(tanks).toContainText('factory-fitted, no upkeep');
  await expect(mods).toContainText('factory-fitted mods need no upkeep');
  const sheet = page.getByRole('region', { name: 'The rig' });
  await expect(
    sheet.getByRole('listitem').filter({ hasText: 'Supplementary Tanks' }),
  ).toContainText('(factory-fitted, no upkeep)');
  await expect(mods).toContainText('Chassis I · Fix-1/Drive-1 · 1 components');
  await expect(mods).toContainText('needs 1 special components');
  await mods.getByRole('combobox', { name: 'Pay the garage in' }).selectOption('credits');
  const seating = mods.getByRole('listitem').filter({ hasText: 'Extra Seating' });
  await expect(seating).toContainText('4 days · $2,750');
  await seating.getByRole('button', { name: 'Build' }).click();
  await expect(page.getByRole('heading', { name: 'The City Edge: day 5' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Road log' })).toContainText(
    'Day 5. Extra Seating is done.',
  );
  await seating.getByRole('button', { name: 'Strip it' }).click();
  await expect(page.getByRole('heading', { name: 'The City Edge: day 6' })).toBeVisible();
  await tanks.getByRole('button', { name: 'Strip it' }).click();
  await expect(mods).toContainText('No mods yet.');
  await expect(mods.getByRole('listitem').filter({ hasText: 'factory-fitted' })).toHaveCount(0);
  await expect(sheet).not.toContainText('factory-fitted');
  await expect(page.getByRole('heading', { name: 'The City Edge: day 7' })).toBeVisible();
});

// Chrome Wastes phase 9c: building the rig at the start, and its sheet.
test('builds a rig, the crew chipping in, and reads its sheet', async ({ page }) => {
  const rich = ROSTER.replace('"cash":210', '"cash":9000');
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, rich);
  await page.goto('/#/chrome/wastes/seed/road-1');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  const rig = page.getByRole('group', { name: 'The rig' });
  await expect(rig).toContainText('$29,000 of the $30,000 budget');
  await rig.getByRole('combobox', { name: 'Chassis' }).selectOption('car');
  await rig.getByText(/^Fittings: none/).click();
  await rig.getByRole('button', { name: 'Add Armor Plating' }).click();
  await rig.getByRole('button', { name: 'Add Advanced Sensors' }).click();
  await rig.getByRole('button', { name: 'Add Afterburners' }).click();
  await expect(rig).toContainText('$23,000 of the $30,000 budget');
  await rig
    .getByRole('combobox', { name: 'Gun mount 1' })
    .selectOption({ label: 'Hvy Machine Gun ($10,000)' });
  await expect(rig).toContainText(/and \$3,000 from the crew's own cash/);
  await page.getByRole('button', { name: 'Roll out' }).click();
  await page.getByRole('button', { name: 'Crew and rig' }).click();
  const sheet = page.getByRole('region', { name: 'The rig' });
  await expect(sheet).toContainText('The Rig: Car');
  await expect(sheet).toContainText('Afterburners');
  await expect(sheet).toContainText('Hvy Machine Gun');
  await expect(sheet).toContainText('Guns (1 of 1 mounts)');
  await expect(page.getByRole('region', { name: 'Status' })).not.toContainText('$9,000');
});

test('won’t roll out in a rig the crew can’t afford, unless the budget is unlimited', async ({
  page,
}) => {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  await page.goto('/#/chrome/wastes/seed/road-1');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('combobox', { name: 'Chassis' }).selectOption('apc');
  await expect(page.getByRole('alert')).toContainText('that costs $60000; the crew has $30210');
  await expect(page.getByRole('button', { name: 'Roll out' })).toBeDisabled();
  // With an unlimited budget the same rig rolls out, and the crew keeps its cash.
  await page.getByRole('checkbox', { name: /Unlimited rig budget/ }).check();
  await expect(page.getByRole('group', { name: 'The rig' })).toContainText(
    '$60,000, with no budget to keep to.',
  );
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.getByRole('button', { name: 'Roll out' }).click();
  await expect(page.getByRole('heading', { name: 'The City Edge: day 1' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Status' })).toContainText('$210');
});
