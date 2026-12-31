import { expect, test, type Page } from '@playwright/test';
import { beginWith } from './inventory.ts';
import { largeText } from './settings.ts';

// Rearranging the formation outside combat (docs/rules-adaptation.md, Formation rules).
const starters = ['snag', 'fizzwick'].map((n) => `tools/sim/parties/starter/${n}.json`);

test('rearranges the party on the map, and the change is saved', async ({ page }) => {
  await page.goto('/#/arena');
  await page.getByLabel('Import character files').setInputFiles(starters);
  await expect(page.getByRole('region', { name: 'Roster' }).getByRole('listitem')).toHaveCount(
    starters.length,
  );
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('link', { name: 'Overland' }).click();
  await expect(page.getByRole('heading', { name: 'Overland', level: 1 })).toBeVisible();
  await page.getByRole('combobox', { name: 'Front row, slot 1' }).selectOption({ label: 'Snag' });
  await page
    .getByRole('combobox', { name: 'Rear row, slot 1' })
    .selectOption({ label: 'Fizzwick' });
  await page.getByRole('textbox', { name: 'Seed (optional)' }).fill('formation-e2e');
  await page.getByRole('button', { name: 'Start a new world' }).click();
  await page.getByRole('button', { name: 'Begin the journey' }).click();
  await page.getByRole('button', { name: 'Menu' }).click();
  await page
    .getByRole('navigation', { name: 'Windows' })
    .getByRole('button', { name: 'Formation' })
    .click();

  const panel = page.getByRole('region', { name: 'Formation' });
  const slot = (name: string) => panel.getByRole('combobox', { name });
  // Picking Fizzwick for Snag's slot swaps the two.
  await slot('Front row, slot 1').selectOption({ label: 'Fizzwick' });
  await expect(slot('Front row, slot 1').locator('option:checked')).toHaveText('Fizzwick');
  await expect(slot('Rear row, slot 1').locator('option:checked')).toHaveText('Snag');
  // Moving Snag to an empty slot leaves his old one empty, and the row closes up to the left
  // (Closing ranks, Sam's call).
  await slot('Front row, slot 3').selectOption({ label: 'Snag' });
  await expect(slot('Rear row, slot 1').locator('option:checked')).toHaveText('Empty');
  await expect(slot('Front row, slot 2').locator('option:checked')).toHaveText('Snag');
  await expect(slot('Front row, slot 3').locator('option:checked')).toHaveText('Empty');

  await page.reload();
  await page.getByRole('button', { name: 'Continue journey' }).click();
  await page.getByRole('button', { name: 'Menu' }).click();
  await page
    .getByRole('navigation', { name: 'Windows' })
    .getByRole('button', { name: 'Formation' })
    .click();
  await expect(slot('Front row, slot 1').locator('option:checked')).toHaveText('Fizzwick');
  await expect(slot('Front row, slot 2').locator('option:checked')).toHaveText('Snag');
  await page.getByRole('button', { name: 'Back to the map' }).click();
  await expect(page.getByRole('group', { name: 'Overland map' })).toBeVisible();
});

/** Two slots to a line, each name whole and on its own menu, and the rear in the front's order. */
async function readable(page: Page, panel: string, names: string[]) {
  const slots = page.getByRole('region', { name: panel }).locator('.slot-pick');
  await expect(slots).toHaveCount(8);
  const seen = await slots.evaluateAll((all) =>
    all.map((slot) => {
      const name = slot.querySelector('.slot-chosen') as HTMLElement;
      const text = document.createRange();
      text.selectNodeContents(name);
      const [box, ink] = [slot.getBoundingClientRect(), text.getBoundingClientRect()];
      // Placed in its own row, since the rows can fall on two pages.
      const row = slot.closest('.picker-row') as HTMLElement;
      const rows = [...document.querySelectorAll('.picker-row')];
      const from = row.getBoundingClientRect();
      return {
        name: name.innerText.trim(),
        at: [Math.round(box.left - from.left), Math.round(box.top - from.top)] as const,
        row: rows.indexOf(row),
        whole:
          ink.left >= box.left && ink.right <= box.right - 20 && ink.height <= box.height + 0.5,
        tall: (slot.querySelector('select') as HTMLElement).offsetHeight,
      };
    }),
  );
  expect(seen.map((s) => s.name)).toEqual(names);
  for (const s of seen) expect(s).toMatchObject({ whole: true });
  for (const s of seen) expect(s.tall).toBeGreaterThanOrEqual(43);
  expect(new Set(seen.map((s) => s.at[0])).size).toBe(2);
  expect(new Set(seen.map((s) => `${s.row}: ${s.at[1]}`)).size).toBe(4);
  await expect(page.getByText('each shielded by its number in front')).toBeVisible();
}

for (const large of [false, true])
  test.describe(`on a 320 pixel phone, ${large ? 'large' : 'normal'} text`, () => {
    test.use({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });

    test('shows every name whole, two slots to a line', async ({ page }) => {
      if (large) await largeText(page);
      await beginWith(
        page,
        `m('Wildera').character.name = 'Bartholomew Thistlewhistle of the Marshes';`,
      );
      await page.getByRole('button', { name: 'Menu' }).click();
      await page.getByRole('button', { name: 'Formation' }).click();
      await readable(page, 'Formation', [
        '1 Gretar',
        '2 Marsan',
        '3 Bartholomew Thistlewhistle of the Marshes',
        '4 Empty',
        '1 Talus',
        '2 Telwin',
        '3 Lashana',
        '4 Empty',
      ]);
      // The menus still work as before, by the same names.
      await page.getByRole('combobox', { name: 'Rear row, slot 1' }).selectOption('Gretar');
      await expect(page.locator('.slot-chosen').first()).toHaveText('1 Talus');
    });

    test('sets the party up two slots to a line', async ({ page }) => {
      if (large) await largeText(page);
      await page.goto('/#/world');
      await page.getByRole('button', { name: 'Use the starter party' }).click();
      await readable(page, 'Party formation', [
        '1 Gretar',
        '2 Marsan',
        '3 Wildera',
        '4 Empty',
        '1 Talus',
        '2 Telwin',
        '3 Lashana',
        '4 Empty',
      ]);
    });
  });

test("leaves the name to the menu's own text in forced colors", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/#/world');
  await page.getByRole('button', { name: 'Use the starter party' }).click();
  const menu = page.getByRole('combobox', { name: 'Front row, slot 1' });
  const name = page.locator('.slot-chosen').first();
  // What it is drawn in: Chromium's forced `color` leaves this transparent.
  const color = () => menu.evaluate((el) => getComputedStyle(el).webkitTextFillColor);
  await expect(name).toBeVisible();
  expect(await color()).toBe('rgba(0, 0, 0, 0)');
  await page.emulateMedia({ forcedColors: 'active' });
  await expect(name).toBeHidden();
  await expect.poll(color).toMatch(/^rgb\(/);
  await expect(menu.locator('option:checked')).toHaveText('Gretar');
});
