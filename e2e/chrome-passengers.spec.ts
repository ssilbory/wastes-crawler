import { expect, test, type Page } from '@playwright/test';
import { openTab } from './campaign-saves.ts';
import { pickRow } from './rows.ts';
import { expectRoadLog, hereAction, ROSTER } from './chrome-wastes-world.ts';
import { inWindow, openWindow } from './windows.ts';

// Chrome Wastes passengers (docs/rules-adaptation.md, Chrome Wastes: Passengers, Rescues): an
// escort from the job to the pay, and captives freed on the road.

const MIDWIFE = 'A Midwife for the Cul-de-Sac';

/** Starts a game in the wastes with Rook alone, then changes it. */
async function rollOut(page: Page, seed: string, patch: string) {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  await page.goto(`/#/chrome/wastes/seed/${seed}`);
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
  await expect(page.getByRole('button', { name: 'Here', exact: true })).toBeVisible();
  await editWorld(page, patch);
}

/** Changes the saved game, then reloads it. */
async function editWorld(page: Page, patch: string) {
  await page.evaluate((code) => {
    const key = 'wastes-crawler.chrome.world';
    const w = JSON.parse(localStorage.getItem(key) as string);
    new Function('w', code)(w);
    localStorage.setItem(key, JSON.stringify(w));
  }, patch);
  await page.reload();
}

const job = (page: Page, name: string) => page.getByRole('group', { name, exact: true });
const passengers = (page: Page) => page.getByRole('option', { name: /, passenger · / });
const crewPage = (page: Page) => page.getByRole('button', { name: 'Crew and rig' }).click();

const MARKET = `w.position = { col: 20, row: 4 };
  for (const id of ['transit-records', 'job-razor'])
    w.quests[id] = { status: 'done', step: 1, acceptedDay: 1 };`;
const CREW = (n: number) => `for (let i = 1; i < ${n}; i++)
  w.crew.push({ ...structuredClone(w.crew[0]), id: 'rook' + i, name: 'Rook ' + i });`;

test('an escort rides with the crew and is delivered for pay', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 740 });
  await rollOut(page, 'escort', MARKET);
  await hereAction(page, 'Visit Sawtooth Market');
  await openTab(page, 'Jobs');
  await job(page, MIDWIFE).getByRole('button', { name: 'Accept contract' }).click();
  await crewPage(page);
  const amparo = await pickRow(page, /^Amparo Reyes, passenger/);
  await expect(amparo).toContainText('HP 5/5');
  await expect(amparo).toContainText('Escorted to Cul-de-Sac Seven · The Dead Suburbs (8,7)');
  await expect(amparo).toContainText('2 of the rig’s 10 seats are taken.');
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(0);

  // Next door to where she is bound, with that hex scouted empty.
  await editWorld(
    page,
    "w.map = 'dead-suburbs'; w.position = { col: 8, row: 6 }; w.scouted = { '8,7': -1 };",
  );
  const journal = await openWindow(page, 'Contracts');
  await journal.getByRole('button', { name: `Set course for ${MIDWIFE}` }).click();
  await expect(journal).toHaveCount(0);
  await page.getByRole('button', { name: 'Travel there' }).click();
  await expectRoadLog(page, 'Return to June Abara in Cul-de-Sac Seven for the reward.');
  await hereAction(page, 'Visit Cul-de-Sac Seven');
  await openTab(page, 'Jobs');
  await job(page, MIDWIFE).getByRole('button', { name: 'Collect the pay' }).click();
  await expectRoadLog(page, `June Abara pays for ${MIDWIFE}: 200 bullets, 40 scrap.`);
  await crewPage(page);
  await expect(page.getByRole('option', { name: /^Rook/ })).toBeVisible();
  await expect(passengers(page)).toHaveCount(0);
});

test('a full rig takes no escort, and one put off fails the job', async ({ page }) => {
  await rollOut(page, 'escort-full', `${MARKET} ${CREW(10)}`);
  await hereAction(page, 'Visit Sawtooth Market');
  await expect(job(page, MIDWIFE)).toContainText('Make room in the rig for Amparo Reyes.');
  await editWorld(page, 'w.crew.pop();');
  await hereAction(page, 'Visit Sawtooth Market');
  await job(page, MIDWIFE).getByRole('button', { name: 'Accept contract' }).click();
  await crewPage(page);
  const amparo = await pickRow(page, /^Amparo Reyes, passenger/);
  await amparo.getByRole('button', { name: 'Put off: Amparo Reyes' }).click();
  await amparo.getByRole('button', { name: `Put them off, and fail ${MIDWIFE} for good` }).click();
  await expect(passengers(page)).toHaveCount(0);
  await expectRoadLog(page, `${MIDWIFE} has failed: Amparo Reyes was put off the rig.`);
});

test('a freed captive with no seat takes another’s, and goes home', async ({ page }) => {
  await rollOut(
    page,
    'captive',
    `${CREW(9)} w.position = { col: 14, row: 12 };
     w.passengers = [{ id: 'captive-gate-clerk', kind: 'captive', source: 'gate-clerk',
       name: 'Captured gate clerk', npc: 'unaffiliated-street-thug', hp: 3 }];
     w.freedCaptive = 'water-hauler';`,
  );
  const freed = page.getByRole('dialog', { name: 'A freed captive' });
  await expect(freed).toContainText('Captured water hauler is free');
  await freed.getByRole('button', { name: 'Put off to make room: Captured gate clerk' }).click();
  await freed.getByRole('button', { name: 'Leave them here' }).click();
  await expect(freed).toHaveCount(0);
  await inWindow(page, 'Contracts', async (journal) => {
    const entry = await pickRow(page, /^Captured water hauler/, journal);
    await expect(entry).toContainText('Sawtooth Market · The City Edge (20,4)');
    await expect(entry).toContainText('60 bullets, 10 scrap');
  });
  await expect(page.locator('[data-hex="20,4"]')).toHaveAccessibleName(/Captured water hauler/);
  await editWorld(page, "w.position = { col: 20, row: 5 }; w.scouted = { '20,4': -1 };");
  await page.locator('[data-hex="20,4"]').click();
  await page.getByRole('button', { name: 'Travel there' }).click();
  await expectRoadLog(page, 'Captured water hauler is home safe');
});

test('a freed captive with no seat can go their own way', async ({ page }) => {
  await rollOut(page, 'captive-leaves', `${CREW(10)} w.freedCaptive = 'water-hauler';`);
  const freed = page.getByRole('dialog', { name: 'A freed captive' });
  await freed.getByRole('button', { name: 'Let them go their own way' }).click();
  await expect(freed).toHaveCount(0);
  await expectRoadLog(page, 'Captured water hauler thanks the crew and goes their own way.');
});
