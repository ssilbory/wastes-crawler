import { checkStreetMotion } from './street-life.ts';
import { readJournal } from './journal.ts';
import { expect, test, type Page } from '@playwright/test';
import { saved } from './inventory.ts';
import { pickRow } from './rows.ts';
import { goTo, openTown } from './town-tabs.ts';

// Phase 6a: the town hub. The inn, healer, shop, tavern, and training work in the browser; the
// rules behind them are covered by unit tests.
const starters = ['snag', 'grukk', 'lirael'].map((n) => `tools/sim/parties/starter/${n}.json`);
const WORLD_KEY = 'wastes-crawler.world';

async function startInRubblegate(page: Page) {
  await page.goto('/#/arena');
  await page.getByLabel('Import character files').setInputFiles(starters);
  await expect(page.getByRole('region', { name: 'Roster' }).getByRole('listitem')).toHaveCount(3);
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('link', { name: 'Overland' }).click();
  // The arena has a formation of its own: wait for the Overland page before picking slots.
  await expect(page.getByRole('heading', { name: 'Overland', level: 1 })).toBeVisible();
  await page.getByRole('combobox', { name: 'Front row, slot 1' }).selectOption({ label: 'Snag' });
  await page.getByRole('combobox', { name: 'Front row, slot 2' }).selectOption({ label: 'Grukk' });
  await page.getByRole('textbox', { name: 'Seed (optional)' }).fill('town-e2e');
  await page.getByRole('button', { name: 'Start a new world' }).click();
  await page.getByRole('button', { name: 'Begin the journey' }).click();
  await page.getByRole('button', { name: 'Visit Rubblegate' }).click();
  await expect(page.getByRole('heading', { name: 'Rubblegate' })).toBeVisible();
}

const purse = async (page: Page) =>
  Number((await page.locator('.world-bar').innerText()).match(/Purse: ([\d.]+) crown/)?.[1]);

test('rests at the inn, shops, and changes the party at the tavern', async ({ page }, testInfo) => {
  await startInRubblegate(page);
  const start = await purse(page);
  await goTo(page, 'Inn and healer', 'Inn');
  await page.getByRole('button', { name: /^Stay the night \(6 crowns\)$/ }).click();
  expect(await purse(page)).toBe(start - 6);
  expect(await readJournal(page)).toContain('The party stays the night at the inn in Rubblegate.');

  await goTo(page, 'Shop', 'Buy');
  const shop = page.getByRole('region', { name: 'Buy', exact: true });
  const message = page.locator('.town-message');
  // A lantern is a staple: every shop has one, whatever else it stocks this month.
  await pickRow(page, 'Lantern · 10 crowns', shop);
  await shop.getByRole('button', { name: 'Buy', exact: true }).click();
  await expect(message).toHaveText('Snag buys Lantern for 10 crowns.');
  expect(await purse(page)).toBe(start - 16);
  await goTo(page, 'Shop', 'Pack');
  const pack = page.getByRole('region', { name: "Snag's pack" });
  const lantern = await pickRow(page, 'Lantern (stowed)', pack);
  await lantern.getByRole('button', { name: /^Sell / }).click();
  await expect.poll(() => saved(page, 'Snag')).not.toContain('lantern 1 stowed');
  expect(await purse(page)).toBe(start - 11);
  // Several of one thing in one purchase.
  await goTo(page, 'Shop', 'Buy');
  await pickRow(page, 'Torch · 0.2 crowns', shop);
  await shop.getByRole('spinbutton', { name: 'How many' }).fill('3');
  await shop.getByRole('button', { name: 'Buy', exact: true }).click();
  await expect(message).toHaveText('Snag buys Torch ×3 for 0.6 crowns.');
  await goTo(page, 'Shop', 'Pack');
  await pickRow(page, 'Torch ×3 (stowed)', pack);
  // Gear in use asks before it sells (Sam's ask).
  const before = await purse(page);
  const inUse = await pickRow(page, /\((worn|readied)\)/, pack);
  await inUse.getByRole('button', { name: /^Sell / }).click();
  await expect(inUse.getByRole('button', { name: 'Sell for good' })).toBeVisible();
  await inUse.getByRole('button', { name: 'Keep' }).click();
  expect(await purse(page)).toBe(before);
  await page.screenshot({ path: testInfo.outputPath('town-shop.png'), fullPage: true });

  await goTo(page, 'Tavern', 'New faces');
  const faces = page.getByRole('region', { name: 'New faces' });
  await pickRow(page, 'Lirael', faces);
  await faces.getByRole('button', { name: 'Recruit' }).click();
  await goTo(page, 'Tavern', 'Party');
  const people = page.locator('.town-tab:visible').getByRole('region', { name: 'Party' });
  await pickRow(page, 'Lirael · in the party', people);
  await pickRow(page, 'Grukk · in the party', people);
  await people.getByRole('button', { name: 'Leave at the tavern' }).click();
  await pickRow(page, 'Grukk · at the tavern', people);
  await people.getByRole('button', { name: 'Rejoin' }).click();
  await expect(people.getByRole('option', { name: /in the party$/ })).toHaveCount(3);
  await page.screenshot({ path: testInfo.outputPath('town-tavern.png'), fullPage: true });

  await page.getByRole('button', { name: 'Back to the map' }).click();
  await expect(page.getByRole('group', { name: 'Overland map' })).toBeVisible();
});

test('shows the Rubblegate gatehouse above the services', async ({ page }, testInfo) => {
  await startInRubblegate(page);
  const heading = page.getByRole('heading', { name: 'Rubblegate' });
  await checkStreetMotion(heading, '.gate-walker');
  await expect(heading).toHaveScreenshot('rubblegate-desktop.png');
  await page.setViewportSize({ width: 390, height: 680 });
  await goTo(page, 'Town');
  await expect(page.locator('.town-panorama')).toHaveScreenshot('rubblegate-phone.png');
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [844, 390],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(heading).toBeInViewport({ ratio: 1 });
    await expect(openTown(page)).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: testInfo.outputPath(`rubblegate-${width}.png`) });
  }
  await goTo(page, 'Inn and healer', 'Inn');
  const stay = page.getByRole('button', { name: /^Stay the night/ });
  await expect(stay).toBeInViewport({ ratio: 1 });
});

test('moves between the town tabs with the arrow keys', async ({ page }) => {
  await startInRubblegate(page);
  const tabs = page.getByRole('tablist', { name: 'Town' });
  const tab = (name: string) => tabs.getByRole('tab', { name, exact: true });
  const selected = tabs.locator('[aria-selected="true"]');
  await selected.focus();
  // One stop in the Tab order: only the selected tab takes it.
  await expect(tabs.locator('[tabindex="0"]')).toHaveCount(1);
  await page.keyboard.press('End');
  await expect(tab('Arena')).toHaveAttribute('aria-selected', 'true');
  await expect(tab('Arena')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(tab('Quests')).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowRight');
  await expect(tab('Inn and healer')).toBeFocused();
  await expect(page.getByRole('tabpanel', { name: 'Inn and healer' })).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Home');
  await expect(tab('Quests')).toHaveAttribute('aria-selected', 'true');
});

async function editPartyAtTitle(page: Page) {
  await startInRubblegate(page);
  // Wait for the autosave to hold the party, then edit it from the title screen, where nothing
  // autosaves over the change (a pending town autosave could, which made this test flaky).
  await expect
    .poll(() =>
      page.evaluate((key) => {
        const save = JSON.parse(localStorage.getItem(key) ?? 'null');
        return save?.members?.some(
          (m: { character: { name: string } }) => m.character.name === 'Snag',
        );
      }, WORLD_KEY),
    )
    .toBe(true);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Continue journey' })).toBeVisible();
}

test('wraps long trade notices beside the gatehouse on narrow desktops', async ({ page }) => {
  await editPartyAtTitle(page);
  await page.evaluate((key) => {
    const save = JSON.parse(localStorage.getItem(key) as string);
    const trader = save.members[0].character;
    trader.name = 'Fenn of the Western Marches';
    trader.skills.trade = 1;
    localStorage.setItem(key, JSON.stringify(save));
  }, WORLD_KEY);
  await page.setViewportSize({ width: 761, height: 720 });
  await page.reload();
  await page.getByRole('button', { name: 'Continue journey' }).click();
  await page.getByRole('button', { name: 'Visit Rubblegate' }).click();
  const notice = page.getByText(/Fenn of the Western Marches haggles/);
  await expect(notice).toBeInViewport({ ratio: 1 });
  expect(await notice.evaluate((el) => el.scrollHeight <= el.clientHeight)).toBe(true);
});

test('levels up a character with XP to spend', async ({ page }, testInfo) => {
  await editPartyAtTitle(page);
  // Grant Snag the 3 XP for 2nd level through the save, then pick the journey back up.
  await page.evaluate((key) => {
    const save = JSON.parse(localStorage.getItem(key) as string);
    const snag = save.members.find(
      (m: { character: { name: string } }) => m.character.name === 'Snag',
    );
    snag.character.xp = 3;
    localStorage.setItem(key, JSON.stringify(save));
  }, WORLD_KEY);
  await page.reload();
  await page.getByRole('button', { name: 'Continue journey' }).click();
  // Space visits the town the party stands in.
  await expect(page.getByRole('button', { name: 'Visit Rubblegate' })).toBeVisible();
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press(' ');
  await page.getByRole('tab', { name: 'Training' }).click();
  await page.getByRole('combobox', { name: 'Who' }).selectOption({ label: 'Snag' });
  await page
    .getByRole('region', { name: 'Training' })
    .getByRole('button', { name: 'Level up' })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Level up Snag' });
  await expect(dialog).toBeVisible();
  // Only the screens with something to pick: a warrior's level brings a focus, no spells.
  await expect(dialog.getByRole('list', { name: 'Steps' })).toHaveText(['Foci', 'Skills'].join(''));
  const form = dialog.getByRole('region', { name: 'Foci' });
  // Nothing picked yet: the screen says what it needs and holds the button back.
  await expect(dialog.getByRole('list', { name: 'Still needed' })).toContainText('Choose a focus.');
  const onward = dialog.getByRole('button', { name: 'On to skills' });
  await expect(onward).toBeDisabled();
  // Each focus shows the level already held: Snag has Alert, not Die Hard.
  await expect(
    form.getByRole('combobox', { name: 'Focus (any)' }).locator('option', { hasText: 'Alert' }),
  ).toHaveText('Alert (level 1 now)');
  await form.getByRole('combobox', { name: 'Focus (any)' }).selectOption({ label: 'Die Hard' });
  await expect(dialog.getByRole('list', { name: 'Still needed' })).toHaveCount(0);
  await onward.click();
  // The skills screen spends the new level's points before the level is taken.
  const skills = dialog.getByRole('region', { name: 'Skills' });
  await expect(dialog).toContainText('Points left: 3 skill points');
  await skills.getByRole('button', { name: 'Raise Lead' }).click();
  await expect(dialog).toContainText('Points left: 2 skill points');
  await expect(skills).toContainText('Planned: Lead');
  // Each attribute to boost shows its score and modifier now.
  await expect(skills.getByRole('table', { name: 'Attributes' })).toContainText(
    /Wisdom \d+ \([+-]\d\)/,
  );
  await page.screenshot({ path: testInfo.outputPath('town-level-up.png'), fullPage: true });
  await dialog.getByRole('button', { name: 'Level up' }).click();
  expect(await readJournal(page)).toMatch(/Snag reaches level 2/);
  const summary = dialog.getByRole('region', { name: 'Level up summary' });
  await expect(summary).toContainText('Skills: Lead-0.');
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(dialog).toHaveCount(0);
  // With no level ready, the popup opens straight on skills.
  await page.getByRole('button', { name: 'Spend skill points' }).click();
  await expect(page.getByRole('list', { name: 'Steps' })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Skills' })).toBeVisible();
  await expect(dialog).toContainText('Points left: 2 skill points');
});

test('prepares a newly learned spell and adds a beast form in the same level-up', async ({
  page,
}) => {
  await startInRubblegate(page);
  await page.evaluate((key) => {
    const save = JSON.parse(localStorage.getItem(key) as string);
    const c = save.members[0].character;
    const current = 'elementalist-partial-skinshifter';
    c.xp = 3;
    c.classes = { current, levels: { [current]: 1 } };
    c.arts = ['change-form', 'savage-talons'];
    c.spells = {
      known: ['apprehending-the-arcane-form'],
      prepared: ['apprehending-the-arcane-form'],
    };
    c.forms = [{ name: 'Wolf', humanoid: false, arts: ['savage-talons'] }];
    localStorage.setItem(key, JSON.stringify(save));
  }, WORLD_KEY);
  await page.reload();
  await page.getByRole('button', { name: 'Continue journey' }).click();
  await page.getByRole('button', { name: 'Visit Rubblegate' }).click();
  await goTo(page, 'Training', 'Forms');
  const forms = page.getByRole('region', { name: 'Forms', exact: true });
  await forms.getByRole('textbox', { name: 'Form 1 name' }).fill('Grey Wolf');
  await goTo(page, 'Training', 'Level');
  await page.getByRole('button', { name: 'Level up', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Level up Snag' });
  const next = dialog.getByRole('button', { name: /^On to / });
  await dialog.getByRole('combobox', { name: 'Focus (any)' }).selectOption({ label: 'Die Hard' });
  await next.click();
  await dialog.getByRole('checkbox', { name: 'Feral Prowess', exact: true }).check();
  await dialog.getByRole('checkbox', { name: /The Coruscating Coffin/ }).check();
  await next.click();
  await next.click();
  const preparation = dialog.getByRole('region', { name: 'Prepare spells' });
  await preparation.getByRole('checkbox', { name: 'Apprehending the Arcane Form' }).uncheck();
  await preparation.getByRole('checkbox', { name: 'The Coruscating Coffin' }).check();
  await next.click();
  await dialog.getByRole('button', { name: 'Add a form' }).click();
  await dialog.getByRole('textbox', { name: 'Form 2 name' }).fill('Hawk');
  await dialog.getByRole('checkbox', { name: 'Feral Prowess', exact: true }).check();
  const attribute = dialog.getByRole('combobox', { name: 'Form 2: Feral Prowess raises' });
  await expect(attribute.locator('option[value=""]')).toHaveCount(0);
  await attribute.selectOption('con');
  for (let i = 0; i < 3; i++)
    await dialog.getByRole('button', { name: 'Back', exact: true }).click();
  await dialog.getByRole('checkbox', { name: 'Feral Prowess', exact: true }).uncheck();
  await dialog.getByRole('checkbox', { name: 'Eyes of the Hawk', exact: true }).check();
  for (let i = 0; i < 3; i++) await next.click();
  await expect(attribute).toHaveCount(0);
  await expect(dialog.getByRole('textbox', { name: 'Form 2 name' })).toHaveValue('Hawk');
  await dialog.getByRole('checkbox', { name: 'Eyes of the Hawk', exact: true }).check();
  await dialog.getByRole('button', { name: 'Level up', exact: true }).click();
  await dialog.getByRole('button', { name: 'Done', exact: true }).click();
  await goTo(page, 'Training', 'Spells');
  await expect(
    page
      .getByRole('region', { name: 'Prepared spells' })
      .getByRole('checkbox', { name: 'The Coruscating Coffin' }),
  ).toBeChecked();
  await goTo(page, 'Training', 'Forms');
  await expect(forms.getByRole('textbox', { name: 'Form 1 name' })).toHaveValue('Grey Wolf');
  await expect(forms.getByRole('textbox', { name: 'Form 2 name' })).toHaveValue('Hawk');
  await expect(
    forms
      .getByRole('group', { name: 'Form 2' })
      .getByRole('checkbox', { name: 'Eyes of the Hawk' }),
  ).toBeChecked();
  await forms.getByRole('button', { name: 'Keep these forms' }).click();
  await expect(forms.getByRole('button', { name: 'Keep these forms' })).toHaveCount(0);
  await expect(forms.getByRole('textbox', { name: 'Form 2 name' })).toHaveValue('Hawk');
});

test('plays the common room for the party’s lodging', async ({ page }) => {
  await startInRubblegate(page);
  await page.getByRole('tab', { name: 'Inn and healer' }).click();
  const show = page.getByRole('group', { name: 'Perform' });
  await show.getByRole('combobox', { name: 'Performer' }).selectOption({ index: 1 });
  await show.getByRole('button', { name: "Play for the party's lodging" }).click();
  expect(await readJournal(page)).toMatch(/Grukk plays (to a cold room|the common room)/);
  // A notice says how it went, and a screen reader hears it in full.
  const title = /^(A cold room|A good night at the inn)$/;
  const told = /Grukk plays (to a cold room|the common room)/;
  await expect(page.locator('.toast-spoken')).toContainText(told);
  await page.getByRole('button', { name: title }).click();
  await expect(page.getByRole('group', { name: title })).toContainText(told);
});

test('buys a round for a rumor, and the map marks the way down', async ({ page }, testInfo) => {
  await startInRubblegate(page);
  const start = await purse(page);
  await goTo(page, 'Tavern', 'Rumors');
  const rumors = page.getByRole('region', { name: 'Rumors' }).last();
  await rumors.getByRole('button', { name: /^Buy a round for a rumor \(10 crowns\)$/ }).click();
  expect(await purse(page)).toBe(start - 10);
  expect(await readJournal(page)).toContain('a regular tells of');
  const heard = (await readJournal(page)).match(/a regular tells of (.+?), at /)?.[1] as string;
  await page.getByRole('button', { name: 'Back to the map' }).click();
  const map = page.getByRole('group', { name: 'Overland map' });
  await expect(map.locator('.dungeon title', { hasText: heard })).toHaveCount(1);
  await page.screenshot({ path: testInfo.outputPath('town-rumor.png'), fullPage: true });
});

test('buys a trade-route map, and the map shows the road to the next town', async ({ page }) => {
  await startInRubblegate(page);
  const start = await purse(page);
  await goTo(page, 'Tavern', 'Rumors');
  const routes = page.getByRole('region', { name: 'Trade routes' });
  await routes.getByRole('button', { name: /^Buy a trade-route map \(3 crowns\)$/ }).click();
  expect(await purse(page)).toBe(start - 3);
  expect(await readJournal(page)).toContain('buys a map of the road to Scrapmarch');
  // Nothing new is left to sell here.
  await expect(routes.getByRole('button')).toHaveCount(0);
  await expect(routes).toContainText('The party already knows these roads.');
  await page.getByRole('button', { name: 'Back to the map' }).click();
  await expect(page.locator('[data-hex="20,8"]')).not.toHaveClass(/\bfog\b/);
});
