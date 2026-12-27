import { expect, test, type Page } from '@playwright/test';
import { PLAIN } from './chrome-fighters.ts';
import { ANA, TOUGH, button, card, more, own, pass, round, skirmish } from './chrome-turns.ts';

// Someone who comes into a Chrome fight on foot with the order that ends the turn is on the scene
// as the foes' turn is told.
const SID = {
  ...PLAIN,
  ...{ id: 'sid', name: 'Sid', version: 10, level: 3, maxHp: 90, hp: 90, magic: true },
  ...{ skills: { ...PLAIN.skills, summon: 0 }, edges: ['summoner', 'on-target'] },
  designs: [{ id: 'wolf', name: 'Wolf', form: 'physical-form-i', powers: ['violent-will'] }],
};
/** Down to the first shot, so that the next foe has to choose again. */
const FRAIL = { ...ANA, maxHp: 1, hp: 1 };
const crew = (page: Page) => page.getByRole('region', { name: 'Your crew' });

test('shows a spirit called up by the last order while the foes attack it', async ({ page }) => {
  await skirmish(page, [FRAIL, SID], { foe: TOUGH, count: '3', told: true });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  // The turn ends at once only when no one has anything left to do.
  const moveBack = async () => {
    await own(page);
    await button(page, /^Move back:/).click();
    await pass(page);
  };
  await moveBack();
  await page.keyboard.press('1');
  await pass(page);
  await expect(card(page, 'Sid')).toHaveAttribute('aria-pressed', 'true');
  await moveBack();
  await more(page, 'Summons');
  await page.getByRole('button', { name: 'Summon', exact: true }).click();
  await pass(page);
  const telling = page.getByRole('region', { name: "Foes' turn" });
  await expect(telling).toContainText('Foes’ turn, 1 of ');
  await expect(crew(page).getByTitle(/Wolf/)).toBeVisible();
  await pass(page, 1200);
  await expect(telling.getByRole('status')).toContainText(/Killer 2 .*Wolf spirit/);
  await expect(page.locator('.foot-target .foot-plan')).toHaveText(/^Shooting .*Wolf/);
  await pass(page, 20_000);
  await round(page, 2);
  expect(errors).toEqual([]);
});
