import { expect, type Page } from '@playwright/test';
import { editWorld, openHeavyCampaign, openTab } from './campaign-saves.ts';
import { expectNoScroll } from './no-scroll.ts';

// The walks of no-scroll.spec.ts over the Chrome map and through a crawl, with the heavy save.
const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' });

/** Opens a popup by its button, checks it, and puts it aside. */
async function checkPopup(page: Page, name: string, title = name) {
  await button(page, name).click();
  await expect(page.getByRole('dialog', { name: title })).toBeVisible();
  await expectNoScroll(page, `the ${title} popup`);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: title })).toHaveCount(0);
}

const FREED = `w.freedCaptive = 'convoy-driver';
  w.passengers = [...w.passengers.filter((p) => p.kind === 'guard'), ...['water-hauler', 'gate-clerk', 'rig-mechanic', 'fence-watcher'].map((source, i) => (
    { id: 'captive-' + source, kind: 'captive', source, name: 'Captured ' + source, npc: 'unaffiliated-street-thug', hp: 2 + i }))];`;
const MET = (entry: number) => `w.freedCaptive = null;
  w.encounter = { entry: ${entry}, count: 4, hostile: true, scouted: false, caught: false };`;
/** The group with the longest names: a gang lieutenant, four gunmen, and two bruisers. */
const GROUP = `w.encounter = { entry: 17, count: 1, followers: [4, 2], hostile: true, scouted: false, caught: false };`;

/** The map and its popups, then what stops the crew there: a freed captive, foes, and a chase. */
export async function walkMap(page: Page): Promise<void> {
  await openHeavyCampaign(page, 16);
  await expectNoScroll(page, 'the map');
  const crew = button(page, /^Crew 19, \d+ hurt/);
  if (await crew.count()) {
    await crew.click();
    await expectNoScroll(page, 'the crew, from the map');
    await page.getByRole('dialog', { name: 'Crew' }).getByRole('option', { name: /^Jin/ }).click();
  } else await button(page, "Open Jin Park's character sheet").click();
  await expect(page.getByRole('dialog', { name: 'Characters' })).toBeVisible();
  await page.keyboard.press('Escape');
  for (const name of ['Here', 'Leads', 'Legend', 'Road log']) await checkPopup(page, name);
  const more = button(page, /^More: /);
  if (await more.count()) {
    await more.click();
    await expectNoScroll(page, 'the rest of a hex');
    await page.keyboard.press('Escape');
  }
  await button(page, 'Make camp').click();
  const camp = page.getByRole('dialog', { name: 'Camp' });
  await expectNoScroll(page, 'the camp plan');
  const job = camp.getByRole('combobox', { name: 'Jin Park' });
  await job.selectOption('watch');
  await openTab(page, 'Weapon and armor mods', camp);
  await expectNoScroll(page, 'mods at camp');
  await openTab(page, 'Jobs', camp);
  await expect(job).toHaveValue('watch');
  await page.keyboard.press('Escape');

  await editWorld(page, FREED);
  await expect(page.getByRole('dialog', { name: 'A freed captive' })).toBeVisible();
  await expectNoScroll(page, 'a freed captive');
  await editWorld(page, MET(0));
  await expect(button(page, 'Fight on foot')).toBeVisible();
  await expectNoScroll(page, 'an encounter');
  await editWorld(page, GROUP);
  await expect(page.getByText('Gang Lieutenant, 4 Veteran Gang Gunmen, and')).toBeVisible();
  // Its trial fights take several seconds in a busy browser.
  await expect(page.getByText(/the crew wins \d+%/).first()).toBeVisible({ timeout: 20_000 });
  await expectNoScroll(page, 'a mixed group');
  await editWorld(page, `${MET(6)} w.crew.length = 6; w.enlisted.length = 6;`);
  await expect(page.getByRole('region', { name: 'Chase' })).toBeVisible();
  await expectNoScroll(page, 'a chase');
  await button(page, 'Run').click();
  await expect(button(page, /^(Fight|Drive on)$/)).toBeVisible();
  await expectNoScroll(page, 'a chase, run');

  // Beside the Saltmen's fort at 12,9 on the Deep Wastes, its lead bought: the card for driving in.
  await editWorld(
    page,
    "w.encounter = null; w.position = { col: 12, row: 10 }; w.leads = [...w.leads, 'saltmen-fort'];",
  );
  await button(page, 'Here').click();
  await page
    .getByRole('dialog', { name: 'Here' })
    .getByRole('button', { name: 'Drive in…' })
    .click();
  const driveIn = page.getByRole('dialog', { name: 'Drive in' });
  await expect(driveIn).toContainText('Two of them carry anti-materiel rifles');
  await expectNoScroll(page, 'the Drive in card');
  await expect(driveIn.getByText(/the crew wins \d+%/)).toBeAttached({ timeout: 20_000 });
  await expectNoScroll(page, 'the Drive in card, its odds weighed');
  await page.keyboard.press('Escape');

  // Driven in: the camp's encounter card, the longest there is.
  await editWorld(
    page,
    "w.encounter = { entry: 0, count: 17, hostile: true, scouted: false, caught: true, raid: 'saltmen-fort' };",
  );
  const chase = page.getByRole('region', { name: 'Chase' });
  await expect(chase).toContainText('Two of them carry anti-materiel rifles');
  await expect(page.getByText(/the crew wins \d+%/).first()).toBeAttached({ timeout: 20_000 });
  await expectNoScroll(page, 'a camp driven into');
}

const BOSS = `
  const group = (id, count) => ({ foes: { kind: 'npc', id, count: 1, weight: 1, bullets: null, scrap: null, fuel: null }, count });
  w.crawl.alerted = true;
  w.crawl.fight = { key: null, sentry: null, rung: 'rattlesnake', ...group('veteran-corp-guard-city-cop-or-swat-team', 3),
    also: [group('gang-lieutenant-or-minor-boss', 2), group('veteran-gang-gunman', 4)] };`;

/** A crawl with its popups, a boss and three kinds of guard, then the ending and a level up. */
export async function walkCrawl(page: Page): Promise<void> {
  await openHeavyCampaign(page, 16);
  await editWorld(page, 'w.position = { col: 22, row: 5 };');
  await button(page, 'Here').click();
  await button(page, /^Go into/).click();
  await expectNoScroll(page, 'a crawl');
  await button(page, 'Expand crawl map').click();
  await expectNoScroll(page, 'the crawl map');
  await page.keyboard.press('Escape');
  for (const name of ['Actions', 'Jack in'])
    if (await button(page, name).count())
      await checkPopup(page, name, name === 'Jack in' ? 'Network' : name);
  await editWorld(page, BOSS);
  await expect(button(page, 'Fight')).toBeVisible();
  await expectNoScroll(page, 'foes in a crawl');

  await editWorld(
    page,
    "w.crawl = null; w.ladder = { beaten: ['razor', 'dogfather', 'halvorsen', 'rattlesnake', 'warden'], ended: false };",
  );
  await expect(button(page, 'Keep roaming')).toBeVisible();
  await expectNoScroll(page, 'the ending');
  await editWorld(
    page,
    `w.ladder.ended = true; Object.assign(w.crew[4], { level: 2, skillPoints: 3, pendingFoci: 1, pendingEdges: 1 });
    w.levelUps = { [w.crew[4].id]: { level: 1, maxHp: 8 } };`,
  );
  await expect(page.getByRole('dialog', { name: 'Level up: Mara Vale' })).toBeVisible();
  await expectNoScroll(page, 'a level up');
}
