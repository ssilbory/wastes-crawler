import defaults from '../data/content/settings-defaults.json' with { type: 'json' };
import { expect, test, type Locator, type Page } from '@playwright/test';

// docs/presentation-plan.md, V3: the fight shows its odds before every attack, the turns left in
// the round, and floats each blow off the slot it lands on.
const starters = ['snag', 'grukk', 'lirael', 'fizzwick'].map(
  (n) => `tools/sim/parties/starter/${n}.json`,
);

async function addMonster(picker: Locator, monster: string, row: string) {
  await picker.getByRole('combobox', { name: 'Monster' }).selectOption({ label: monster });
  await picker.getByRole('button', { name: `Add to ${row}` }).click();
}

async function startFight(
  page: Page,
  seed = 'fight-fx',
  front = 'Thug or Militia (HD 1, AC 13)',
  rear = 'Veteran Soldier (HD 1, AC 13)',
) {
  await page.goto('/#/arena');
  await page.getByLabel('Import character files').setInputFiles(starters);
  const slots: [string, string][] = [
    ['Front row, slot 1', 'Snag'],
    ['Front row, slot 2', 'Grukk'],
    ['Rear row, slot 1', 'Lirael'],
    ['Rear row, slot 2', 'Fizzwick'],
  ];
  for (const [slot, name] of slots)
    await page.getByRole('combobox', { name: slot }).selectOption({ label: name });
  const enemies = page.getByRole('region', { name: 'Enemies' });
  await addMonster(enemies, front, 'front row');
  await addMonster(enemies, front, 'front row');
  if (rear) await addMonster(enemies, rear, 'second row');
  await page.getByRole('textbox', { name: 'Seed (optional)' }).fill(seed);
  await page.getByRole('button', { name: 'Start fight' }).click();
}

test('shows the odds and turn order, and floats each blow', async ({ page }, testInfo) => {
  await startFight(page);

  // Whose turn it is leads the strip, and the next round closes it.
  const strip = page.getByRole('list', { name: /^Turn order, round 1/ });
  await expect(page.locator('.arena')).not.toHaveAttribute('data-air');
  await expect(strip.locator('[aria-current="step"]')).toHaveCount(1);
  await expect(strip.getByRole('listitem').last()).toHaveText('Round 2');

  // Before a command, the foes in reach are marked.
  await expect(page.locator('.slot.reach-melee .reach-tag').first()).toHaveText('in reach');
  await page.screenshot({ path: testInfo.outputPath('fight-reach.png'), fullPage: true });

  // Picking an attack shows its odds on every target, in the menu and on the field.
  const menu = page.getByRole('region', { name: 'Commands' });
  await menu.locator('button.cmd.attack').first().click();
  await expect(menu.locator('.choices .odds').first()).toHaveText(
    /^\d+% to hit, \d+(–\d+)? damage/,
  );
  const target = page.getByRole('button', { name: /^Target .*% to hit/ }).first();
  await expect(target).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('fight-odds.png'), fullPage: true });

  // The blow, and every turn after it up to the next command, floats off the slots it lands on.
  await target.click();
  await expect(target).toHaveAttribute('aria-pressed', 'true');
  await expect(menu.locator('.aim-choice').first()).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Attack', exact: true }).click();
  const snag = page.locator('.near .slot').filter({ hasText: 'Snag' });
  await expect(snag.locator('.strike-mark')).toHaveCSS('animation-delay', '0s');
  await expect(snag.locator('canvas.figure')).toHaveCSS(
    'animation-name',
    'idle-shift, strike-attack',
  );
  const landing = page.locator('.far .slot.gone').filter({ hasText: 'Thug or Militia [1-1]' });
  await expect(landing.locator('.figure')).toHaveCSS('animation-name', 'strike-hit');
  await expect(landing.locator('.fx.struck')).toHaveCSS('animation-delay', '0.09s');
  await expect(landing.locator('.float.hit')).toHaveCSS('animation-delay', '0.09s');
  await expect(landing.locator('.float.hit')).toHaveText('-6');
  await page.screenshot({ path: testInfo.outputPath('fight-floats.png'), fullPage: true });

  // The log shows one side's turns at a time.
  const log = page.getByRole('region', { name: 'Battle log' });
  const all = await log.getByRole('listitem').count();
  await log.getByRole('button', { name: 'The party' }).click();
  await expect(log.getByRole('button', { name: 'The party' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const ours = await log.getByRole('listitem').count();
  expect(ours).toBeGreaterThan(0);
  expect(ours).toBeLessThan(all);
  await expect(log.locator('ol')).toContainText('Snag');
  await log.getByRole('button', { name: 'All' }).click();
  await expect(log.getByRole('listitem')).toHaveCount(all);
});

test('keeps the archer marked when choosing a rear target on a phone', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await startFight(page);
  const menu = page.getByRole('region', { name: 'Commands' });
  const wait = menu.getByRole('button', { name: /Wait$/ });
  await wait.click();
  await wait.click();
  const actor = page.locator('.battlefield [aria-current="step"] .slot-name');
  await expect(actor).toHaveText('Lirael');
  const rear = page.locator('.far .slot').filter({ hasText: 'Veteran Soldier' });
  await expect(rear.locator('.reach-tag')).toHaveText('in range');
  await menu.locator('button.cmd.attack').filter({ hasText: /bow/i }).first().click();
  await expect(actor).toHaveText('Lirael');
  await expect(rear.locator('.odds')).toContainText('% to hit');
  const overlaps = await page.locator('.far .target').evaluateAll((cards) =>
    cards.some((card) => {
      const bar = card.querySelector('.hp-bar')?.getBoundingClientRect();
      const art = card.querySelector('.figure')?.getBoundingClientRect();
      return bar && art && bar.right > art.left && bar.bottom > art.top;
    }),
  );
  expect(overlaps).toBe(false);
  await page.locator('.battlefield').screenshot({ path: testInfo.outputPath('phone-bow.png') });
  await rear.focus();
  await expect(rear).toHaveAttribute('aria-pressed', 'true');
  await rear.press('Enter');
  await expect(rear.locator('.float').first()).toBeAttached();
  await expect(actor).toHaveText('Fizzwick');
});

// docs/rules-adaptation.md, Swapping and Holding.
test('trades places with an ally, and holds a turn until after another', async ({ page }) => {
  await startFight(page);
  const menu = page.getByRole('region', { name: 'Commands' });
  const strip = page.getByRole('list', { name: /^Turn order/ });
  await expect(strip.locator('[aria-current="step"]')).toHaveText('Snag');

  // Snag holds until after Grukk: Grukk acts now, and Snag's turn comes again right after.
  await menu.getByRole('button', { name: /Hold$/ }).click();
  await expect(menu).toContainText('choose whose turn to wait for');
  await menu.getByRole('button', { name: 'After Grukk' }).click();
  await expect(menu.getByRole('heading')).toHaveText('Grukk’s turn');
  await expect(strip.getByRole('listitem').nth(1)).toHaveText('Snag');

  // Grukk trades places with Lirael, behind him.
  await menu.getByRole('button', { name: /Change slot$/ }).click();
  await menu.getByRole('button', { name: 'Rear row, slot 1: trade places with Lirael' }).click();
  const log = page.getByRole('region', { name: 'Battle log' });
  await expect(log).toContainText('Grukk trades places with Lirael.');
  await expect(log).toContainText('Snag holds, waiting on Grukk.');
  await expect(menu.getByRole('heading')).toHaveText('Snag’s turn');
  // Snag can't hold twice in one round.
  await expect(menu.getByRole('button', { name: /Hold$/ })).toHaveCount(0);
});

test('interrupts the last exchange when picking the next attack on a phone', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(
    (settings) => {
      localStorage.setItem('wastes-crawler.settings', JSON.stringify(settings));
    },
    { ...defaults.settings, graphics: 'vector' },
  );
  await startFight(page);
  const grukk = page.locator('.near .slot').filter({ hasText: 'Grukk' });
  await expect(grukk.locator('.float')).toHaveText(['-4', 'miss']);
  await expect(grukk.locator('.figure')).toHaveCSS(
    'animation-name',
    'idle-shift, strike-hit, strike-miss',
  );
  await expect(grukk.locator('.fx.missed')).toHaveCSS('animation-delay', '0.27s');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(grukk.locator('.float:visible')).toHaveText(['miss']);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const menu = page.getByRole('region', { name: 'Commands' });
  await menu.locator('button.cmd.attack').first().click();
  await page
    .getByRole('button', { name: /^Target / })
    .first()
    .click();
  await page.locator('.aim-confirm').click();
  const actor = page.locator('.near .slot:has(.strike-mark)').first();
  await expect(actor.locator('svg.figure')).toHaveCSS('animation-name', /strike-attack/);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(actor.locator('.strike-mark').first()).toHaveCSS('opacity', '1');
  await expect(actor.locator('svg.figure')).toHaveCSS('animation-name', 'none');
  await expect(page.locator('.far .float:visible').first()).toHaveCSS('animation-name', 'none');
  await expect(page.locator('.far .slot.gone:has(.float)')).toHaveCSS('opacity', '1');
  await expect(page.locator('.far .float.hit')).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: testInfo.outputPath('phone-results.png'), fullPage: true });
  await menu.locator('button.cmd.attack').first().click();
  await expect(page.locator('.slot .strike-mark, .slot .fx')).toHaveCount(0);
  await page.keyboard.press('Backspace');
  await expect(page.locator('.slot .strike-mark, .slot .fx')).toHaveCount(0);
});

test('clears the opening blows while auto-resolve waits for its first round', async ({ page }) => {
  await page.addInitScript(
    (settings) => {
      localStorage.setItem('wastes-crawler.settings', JSON.stringify(settings));
    },
    { ...defaults.settings, combatSpeed: 'slow' },
  );
  await startFight(page);
  const effects = page.locator('.slot .strike-mark, .slot .fx');
  await expect(effects.first()).toBeAttached();
  await page.getByRole('button', { name: 'Auto-resolve' }).click();
  await expect(effects).toHaveCount(0);
  await expect(effects.first()).toBeAttached();
});

test('shows the shield block before the second blow deals Shock', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await startFight(page, 'block-0', 'Barbarian Warlord (HD 8, AC 16)', '');
  const snag = page.locator('.near .slot').filter({ hasText: 'Snag' });
  await expect(snag.locator('.figure')).toHaveCSS(
    'animation-name',
    'idle-shift, strike-turned, strike-shock',
  );
  await expect(snag.locator('.float.turned')).toHaveCSS('animation-delay', '0.45s');
  await expect(snag.locator('.fx.struck')).toHaveCSS('animation-delay', '0.63s');
  await expect(snag.locator('.float.shock')).toHaveCSS('animation-delay', '0.63s');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(snag.locator('.float:visible')).toHaveText(['-7 Shock']);
  await expect(page.getByRole('region', { name: 'Battle log' })).toContainText(
    "Snag's shield turns",
  );
  await page.screenshot({ path: testInfo.outputPath('phone-shock.png') });
});
