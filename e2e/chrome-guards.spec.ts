import { expect, test, type Page } from '@playwright/test';
import { editWorld, openTab, toScreen } from './campaign-saves.ts';
import { pickRow } from './rows.ts';
import { JIN, PLAIN, seedRoster } from './chrome-fighters.ts';
import { expectRoadLog, hereAction } from './chrome-wastes-world.ts';

// Hired guards (docs/rules-adaptation.md, Chrome Wastes: Hired guards): hired by the day in a
// town, listed with the crew, left with the rig or taken along, and dismissed.
const button = (within: Page | ReturnType<Page['locator']>, name: string | RegExp) =>
  within.getByRole('button', { name, exact: typeof name === 'string' });

test('hires a guard at Gate Nine, leaves them with the rig, and dismisses them', async ({
  page,
}) => {
  await seedRoster(page, [JIN, { ...PLAIN, id: 'rook', name: 'Rook' }]);
  await page.goto('/#/chrome/wastes/seed/road-1');
  await page.getByRole('checkbox', { name: 'Jin Park' }).check();
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await button(page, 'Roll out').click();
  await editWorld(page, 'w.stash.bullets = 80; w.stash.scrap = 0;');
  await hereAction(page, 'Visit Gate Nine');
  await openTab(page, 'Guards');
  const muscle = await pickRow(page, /^Street muscle · \$50 a day/);
  await expect(muscle).toContainText('Heavy Pistol +1 for 1d8');
  await button(muscle, 'Hire: Street muscle').click();
  await expect(page.getByText('Wages: $50 a day for 1 guard')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Status' })).toContainText('30 bullets');
  await expect(button(muscle, 'Hire: Street muscle')).toBeDisabled();
  await expect(muscle).toContainText('That’s $50, and the rig holds $30.');
  await expectRoadLog(page, /signs on for \$50 a day \(street muscle\)\./);

  await toScreen(page, /^Crew and rig/);
  const guard = await pickRow(page, /, guard · 5\/5 HP · Street muscle · \$50 a day$/);
  await expect(guard).toContainText('System Strain 0 of 10.');
  await expect(guard.getByRole('button', { name: /Sheet/ })).toHaveCount(0);
  const name = (await guard.getByRole('heading').textContent()) as string;

  await toScreen(page, /^Map/);
  await hereAction(page, 'Leave the rig');
  const plan = page.getByRole('dialog', { name: 'Leave the rig' });
  const stays = plan.getByRole('checkbox', { name: new RegExp(`^${name}`) });
  await expect(plan.getByRole('group', { name: 'Who stays with the rig' })).toContainText(
    `${name} Street muscle, HP 5/5Goes`,
  );
  await stays.check();
  await expect(plan).toContainText('2 go, 1 stays');
  await button(plan, 'Leave the rig').click();
  await button(page, /^Rig parked/).click();
  const rig = page.getByRole('dialog', { name: 'The parked rig' });
  await expect(rig).toContainText(`${name}, guard (HP 5/5)`);
  await page.keyboard.press('Escape');
  await expect(button(page, /^Rig parked/)).toBeFocused();

  await toScreen(page, /^Crew and rig/);
  const row = await pickRow(page, new RegExp(`^${name}, guard .* · at the rig$`));
  await expect(row).toContainText('With the rig.');
  await button(row, `Dismiss: ${name}`).click();
  await button(row, 'Dismiss them, with nothing back for today’s wage').click();
  await expect(page.getByRole('option', { name: new RegExp(`^${name}`) })).toHaveCount(0);
  await expectRoadLog(page, `${name} is paid off and leaves.`);
});
