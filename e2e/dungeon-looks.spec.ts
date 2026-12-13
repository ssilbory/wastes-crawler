import { checkAtmosphere } from './atmosphere.ts';
import { expect, test } from '@playwright/test';
import { edit, startAtBarrow } from './barrow.ts';

// The six dungeon looks (docs/presentation-plan.md, Dungeon looks), each at a dungeon's entrance.
test.use({ viewport: { width: 1440, height: 900 } });

const LOOKS = [
  ['crypt', 'wardens-sepulchre', 'sepulchre-wards', 0, 0, 'e'],
  ['keep', 'ashgate-keep', 'ashgate-ward', 4, 9, 'n'],
  ['waterworks', 'mire-vats', 'vats-pens', 0, 7, 'n'],
  ['mine', 'karsh-mines', 'karsh-mines-1', 1, 6, 'e'],
  ['library', 'night-archive', 'archive-stacks', 0, 0, 's'],
  ['shrine', 'ember-shrine', 'shrine-nave', 0, 0, 'e'],
] as const;

for (const [style, dungeon, level, x, y, facing] of LOOKS) {
  test(`draws the ${style} look at the entrance of ${dungeon}`, async ({ page }) => {
    await startAtBarrow(page);
    await page.getByRole('button', { name: 'Enter The Old Barrow' }).click();
    await edit(
      page,
      `Object.assign(save.dungeon, {
         dungeon: '${dungeon}', level: '${level}', at: { x: ${x}, y: ${y} }, facing: '${facing}',
       });`,
    );
    const view = page.getByRole('img', { name: 'Dungeon view' });
    await expect(view).toBeVisible();
    await expect(view).toHaveScreenshot(`look-${style}.png`);
    if (style === 'waterworks') await checkAtmosphere(page, view, style);
  });
}
