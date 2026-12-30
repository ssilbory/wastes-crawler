import { expect, test } from '@playwright/test';
import { HOT_SWORD, PLAIN, seedRoster } from './chrome-fighters.ts';
import { more } from './chrome-turns.ts';
import { expectNoScroll } from './no-scroll.ts';

// The gear mods with an order of their own in a fight (docs/rules-adaptation.md, Chrome Wastes:
// Gear mods): Shock Burst and Thermal Charge on one sword.
const ROOK = {
  ...PLAIN,
  id: 'rook',
  name: 'Rook',
  inventory: [...PLAIN.inventory, HOT_SWORD],
};

const SWORD = 'Sword (Shock Burst, Thermal Charge)';

for (const [width, height] of [
  [1280, 720],
  [320, 568],
] as const)
  test(`charges and lights a sword at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await seedRoster(page, [ROOK]);
    await page.goto('/#/chrome/skirmish/seed/e2e-2');
    await page.getByRole('checkbox', { name: 'Rook' }).check();
    // A foe who outlasts one blow.
    await page.getByRole('combobox', { name: 'Foes 1' }).selectOption('legendary-hired-killer');
    await page.getByRole('combobox', { name: 'How many (1)' }).selectOption('1');
    await page.getByRole('combobox', { name: 'Starting range' }).selectOption('melee');
    await page.getByRole('button', { name: 'Fight', exact: true }).click();
    const orders = page.getByRole('region', { name: "Rook's orders" });
    const held = orders
      .getByRole('group', { name: 'Weapon' })
      .getByRole('button', { pressed: true });
    const next = orders.getByRole('button', { name: 'Next weapon' });
    const sword = async () => (await held.getAttribute('title')) === SWORD;
    for (let n = 0; n < 6 && !(await sword()); n++) await next.click();
    await expect(held).toHaveAttribute('title', SWORD);

    const kit = page.getByRole('dialog', { name: 'More orders' });
    const burst = kit.getByRole('button', { name: /^Arm Shock Burst:/ });
    const heat = kit.getByRole('button', { name: /^Thermal Charge:/ });
    await expectNoScroll(page, 'a sword with both orders');
    await more(page);
    await expect(burst).toContainText('next hit +2d6, or +2 Shock on a miss');
    await expect(heat).toContainText('+2 damage, +2 Shock this fight');
    await expectNoScroll(page, 'the kit with both orders');
    await burst.click();
    await more(page);
    await expect(burst).toBeDisabled();
    await expect(burst).toHaveAttribute('title', /already armed/i);
    await expect(burst).toHaveAccessibleName(/, Already armed\.$/);
    await expect(burst.getByText('Already armed.')).toBeVisible();
    await heat.click();
    await expect(held).toHaveText(/^Lit, armed: Sword/);
    await expect(held).toHaveAttribute('title', `Lit, armed: ${SWORD}`);
    await expect(page.locator('.acting-pips')).toHaveAttribute('title', 'Main ready, Move ready');
    await more(page);
    await expect(burst).toHaveAttribute('title', /already armed/i);
    await expect(heat).toBeDisabled();
    await expect(heat).toHaveAttribute('title', /already lit/i);
    await expect(heat).toHaveAccessibleName(/, Already lit\.$/);
    await expect(heat.getByText('Already lit.')).toBeVisible();
    await expectNoScroll(page, 'the kit with both spent');
    await kit.getByRole('button', { name: 'Close' }).click();
    // What the burst adds is in the order's own words.
    const strike = orders.getByRole('button', { name: /^Strike: Sword/ });
    await expect(strike).toHaveAccessibleName(/Shock Burst adds 2d6$/);
    await expectNoScroll(page, 'the sword lit and armed');

    await strike.click();
    await expect(held).toHaveAttribute('title', `Lit: ${SWORD}`);
    await more(page);
    await expect(kit).toContainText('Default order');
    await expect(burst).toBeDisabled();
    await expect(burst).toHaveAttribute('title', /used this fight/i);
    await expect(burst.getByText('Used this fight.')).toBeVisible();
    await expect(heat).toBeDisabled();
    await kit.getByRole('button', { name: 'Close' }).click();
    const open = page.getByRole('button', { name: 'Log', exact: true });
    await open.click();
    const log = page.getByRole('dialog', { name: 'Log' });
    await expect(log).toContainText(`Rook charges ${SWORD} for a Shock Burst.`);
    await expect(log).toContainText(`Rook lights the heat cells in ${SWORD}.`);
    await expect(log).toContainText("Rook's Shock Burst goes off");
  });
