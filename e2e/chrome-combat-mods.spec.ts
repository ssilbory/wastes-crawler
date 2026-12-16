import { expect, test } from '@playwright/test';
import { HOT_SWORD, PLAIN, seedRoster } from './chrome-fighters.ts';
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

    const burst = orders.getByRole('button', { name: 'Shock Burst: next hit +2d6, miss +2 Shock' });
    const heat = orders.getByRole('button', {
      name: 'Thermal Charge: +2 damage, +2 Shock this fight',
    });
    await expectNoScroll(page, 'a sword with both orders');
    await burst.click();
    await heat.click();
    await expect(held).toHaveText(/^Lit, armed: Sword/);
    await expect(held).toHaveAttribute('title', `Lit, armed: ${SWORD}`);
    await expect(burst).toBeDisabled();
    await expect(burst).toHaveAttribute('title', 'already armed');
    await expect(heat).toHaveAttribute('title', 'already lit');
    await expect(orders.getByRole('heading', { level: 2 })).toContainText('Main ready, Move ready');
    await expectNoScroll(page, 'the sword lit and armed');

    await orders.getByRole('button', { name: /^Sword .*\(d20/ }).click();
    await expect(held).toHaveAttribute('title', `Lit: ${SWORD}`);
    await expect(burst).toHaveAttribute('title', 'used this fight');
    const open = page.getByRole('button', { name: 'Log', exact: true });
    if (await open.count()) await open.click();
    const log = page.getByRole('region', { name: 'Fight log' });
    await expect(log).toContainText(`Rook charges ${SWORD} for a Shock Burst.`);
    await expect(log).toContainText(`Rook lights the heat cells in ${SWORD}.`);
    await expect(log).toContainText("Rook's Shock Burst goes off");
  });
