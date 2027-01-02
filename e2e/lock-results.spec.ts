import { expect, test } from '@playwright/test';
import { edit, startAtBarrow } from './barrow.ts';

test('keeps lock results in the prompt on failure and by the pad after opening', async ({
  page,
}) => {
  await startAtBarrow(page);
  await page.getByRole('button', { name: 'Enter The Old Barrow' }).click();
  await edit(
    page,
    `const d=save.dungeon;
   save.chests.push({at:d.dungeon+'/'+d.level+'/'+d.at.x+','+d.at.y,difficulty:100,
     trap:null,trapState:'hidden',looked:true,heavy:false,vault:false,spoils:null,cache:null,loot:null,animated:null});`,
  );
  const lock = page.getByRole('dialog', { name: 'A locked chest' });
  const pick = lock.getByRole('button', { name: /Pick the lock/ });
  await pick.click();
  const told = lock.getByRole('status');
  await expect(told).toContainText("can't pick the chest's lock.");
  await expect(lock.getByRole('alert')).toHaveCount(0);
  await edit(
    page,
    `save.encounter=null; Object.assign(save.chests.at(-1), {difficulty:1, trapState:'noticed',
    trap:{name:'spring blade',save:'evasion',effect:{kind:'damage',dice:{count:1,sides:2,modifier:0}}}});`,
  );
  await expect(told).toBeEmpty();
  await lock.getByRole('button', { name: /^Disarm the trap/ }).click();
  await expect(told).toContainText('disarms');
  await expect(lock.getByRole('alert')).toHaveCount(0);
  await expect(lock.getByRole('button', { name: /^Disarm the trap/ })).toHaveCount(0);
  // Keep the hit small so rescue does not replace the controls.
  await edit(
    page,
    `save.encounter=null; Object.assign(save.chests.at(-1), {difficulty:1, trapState:'noticed',
    trap:{name:'spring blade',save:'evasion',effect:{kind:'damage',dice:{count:1,sides:2,modifier:0}}}});`,
  );
  await page.setViewportSize({ width: 320, height: 568 });
  await lock.getByRole('button', { name: /Force it open/ }).click();
  await expect(lock).toHaveCount(0);
  await expect(page.locator('.work-result')).toContainText(
    'forces the chest open. The spring blade springs!',
  );
  await expect(page.locator('.work-result')).toBeInViewport();
  await page.getByRole('button', { name: 'Turn left', exact: true }).click();
  await expect(page.locator('.work-result')).toHaveCount(0);
});

test('spends one turn on a double click that disarms a chest', async ({ page }) => {
  await startAtBarrow(page);
  await page.getByRole('button', { name: 'Enter The Old Barrow' }).click();
  await edit(
    page,
    `const d = save.dungeon;
     save.chests.push({ at: d.dungeon + '/' + d.level + '/' + d.at.x + ',' + d.at.y, difficulty: 1,
       trap: { name: 'spring blade', save: 'evasion',
         effect: { kind: 'damage', dice: { count: 1, sides: 2, modifier: 0 } } },
       trapState: 'noticed', looked: true, heavy: false, vault: false, spoils: null, cache: null,
       loot: null, animated: null });`,
  );
  const lock = page.getByRole('dialog', { name: 'A locked chest' });
  await lock.getByRole('button', { name: /^Disarm the trap/ }).dblclick();
  // The lock's own button is where the trap's was, and waits to be pressed.
  await expect(lock.getByRole('status')).toContainText('disarms');
  await expect(lock.getByRole('button', { name: /^Pick the lock/ })).toBeVisible();
});
