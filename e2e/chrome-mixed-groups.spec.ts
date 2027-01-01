import { expect, test } from '@playwright/test';
import { editWorld } from './campaign-saves.ts';
import { pickRow } from './rows.ts';
import { seedRoster, TWELVE } from './chrome-fighters.ts';
import { hereAction } from './chrome-wastes-world.ts';

// A mixed group met on the road (docs/rules-adaptation.md, Chrome Wastes: Mixed groups).
const SIX = TWELVE.slice(1, 7);

test('a full crew meets a leader and followers, who fight together', async ({ page }) => {
  await seedRoster(page, SIX);
  // A fixed seed: a veteran gang bruiser and four gang members wait at 5,12.
  await page.goto('/#/chrome/wastes/seed/group-11');
  for (const { name } of SIX) await page.getByRole('checkbox', { name }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
  await page.locator('[data-hex="10,12"]').click();
  await page.getByRole('button', { name: 'Drive today only' }).click();
  const encounter = page.getByRole('group', { name: 'Encounter' });
  await expect(encounter).toContainText(
    'Veteran Gang Bruiser and 4 Gang Members come at the rig on foot.',
  );
  await expect(encounter).toContainText(/On foot, [a-z ]+: the crew wins \d+% of trial fights/);
  await encounter.getByRole('button', { name: 'Fight on foot' }).click();

  const field = page.getByRole('group', { name: 'The fight' });
  await expect(field.getByTitle(/^Gang Member \d ·/)).toHaveCount(4);
  await expect(field.getByTitle(/^Veteran Gang Bruiser 1 · .*leader, fights as a/)).toHaveCount(1);
  await expect(field.getByTitle(/^Gang Member \d · .*leader/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Auto-resolve' }).click();
  await expect(page.getByRole('status')).toHaveText(/Victory\.|Defeat\./);
  await page.getByRole('button', { name: 'Back to the road' }).click();

  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page
    .getByRole('navigation', { name: 'Windows' })
    .getByRole('button', { name: 'Known foes' })
    .click();
  const foes = page.getByRole('dialog', { name: 'Known foes' });
  await expect(foes.getByRole('option')).toHaveCount(2);
  await expect(await pickRow(page, /^Veteran Gang Bruiser/, foes)).toContainText('Met 1 time');
  await expect(await pickRow(page, /^Gang Member/, foes)).toContainText('Met 1 time');
});

test('a full crew meets a leader and followers waiting in a crawl site', async ({ page }) => {
  await seedRoster(page, SIX);
  await page.goto('/#/chrome/wastes/seed/group-11');
  for (const { name } of SIX) await page.getByRole('checkbox', { name }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
  await expect(page.getByRole('region', { name: 'Status' })).toBeVisible();
  await editWorld(
    page,
    "w.map = 'dead-suburbs'; w.position = { col: 5, row: 6 }; w.stockSeed = 1; w.stash.bullets = 200;",
  );
  await hereAction(page, 'Go into Saint Agnes Ruins');
  // With this stock a gang lieutenant's group waits at 1,5.
  await editWorld(page, "Object.assign(w.crawl, { at: { x: 1, y: 4 }, facing: 's' });");
  await page.getByRole('button', { name: 'Forward', exact: true }).click();
  const foes = page.getByRole('dialog', { name: 'Foes' });
  await expect(foes).toContainText(
    /Gang Lieutenant, (2 )?Veteran Gang Gunm[ae]n, and [23] Gang Members/,
  );
  await foes.getByRole('button', { name: 'Fight', exact: true }).click();
  const field = page.getByRole('group', { name: 'The fight' });
  await expect(field.getByTitle(/^Gang Lieutenant.* 1 · .*leader, fights as a/)).toHaveCount(1);
  await expect(field.getByTitle(/^(Gang Member|Veteran Gang Gunman) \d · .*leader/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Auto-resolve' }).click();
  await expect(page.getByRole('status')).toHaveText(/Victory\.|Defeat\./);
});
