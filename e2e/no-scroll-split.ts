import { expect, type Locator, type Page } from '@playwright/test';
import { editWorld, openHeavyCampaign, openTab, toScreen } from './campaign-saves.ts';
import { expectNoScroll } from './no-scroll.ts';

// The walk of no-scroll.spec.ts over a crew that has left its rig, with the heavy save.
const button = (within: Page | Locator, name: string | RegExp) =>
  within.getByRole('button', { name, exact: typeof name === 'string' });

/** Half the crew on foot in the town, and the rig robbed and parked a hex west with the others. */
export const SPLIT = `
  const empty = { scrap: 0, components: 0, supplies: 0, remoteLinks: 0, paydata: [], cargo: [], implants: [], magic: [], grimoires: [] };
  const night = { event: 'robbed', entry: null, fuel: 14.5, bullets: 3120, scrap: 1560 };
  w.away = {
    rigAt: { col: w.position.col - 1, row: w.position.row }, stayed: w.crew.filter((o, i) => i % 2 === 1).map((o) => o.id),
    bullets: 3120, fuel: 6.5, finds: { ...empty, scrap: 240, magic: w.stash.magic.splice(1, 1) },
    nights: 4, lostRest: false, rigEncounter: null, beaten: false,
    lastNight: { ...night, event: 'quiet', fuel: 0, bullets: 0, scrap: 0 }, trouble: { ...night, day: 195 }, newsRead: 0,
  };`;
export const AT_RIG = `w.encounter = { entry: 0, count: 4, hostile: true, scouted: false, caught: false, group: 'rig' };`;
export const HANDOVER = `
  w.position = w.away.rigAt; w.away = null; w.encounter = null;
  w.handover = { brought: w.crew.slice(0, 8).map((o) => o.name), bullets: 3120, scrap: 240, fuel: 6.5, cargo: ['the water filter', 'a sealed crate'] };`;

/** Checks every page of a popup, turned with its own Next. */
async function checkPages(page: Page, dialog: Locator, where: string) {
  await expect(dialog).toBeVisible();
  await expectNoScroll(page, where);
  const next = button(dialog, 'Next');
  for (
    let n = 2;
    (await next.count()) && (await next.getAttribute('aria-disabled')) !== 'true';
    n++
  ) {
    await next.click();
    await expectNoScroll(page, `${where}, page ${n}`);
  }
}

/** Leaving the rig, then everything that differs on foot, at the rig in a fight, and back at it. */
export async function walkSplit(page: Page): Promise<void> {
  await openHeavyCampaign(page, 16);
  await button(page, 'Here').click();
  await button(page.getByRole('dialog', { name: 'Here' }), 'Leave the rig').click();
  await checkPages(page, page.getByRole('dialog', { name: 'Leave the rig' }), 'leaving the rig');
  await page.keyboard.press('Escape');

  await editWorld(page, SPLIT);
  const chip = button(page, /^Rig parked/);
  await expect(chip).toContainText('News from the rig');
  await expectNoScroll(page, 'the map on foot');
  await chip.click();
  await checkPages(page, page.getByRole('dialog', { name: 'The parked rig' }), 'the parked rig');
  await page.keyboard.press('Escape');
  await expect(chip).not.toContainText('News');
  await button(page, 'Here').click();
  await checkPages(page, page.getByRole('dialog', { name: 'Here' }), 'Here, on foot');
  await page.keyboard.press('Escape');

  await toScreen(page, /^Last Stop/);
  await expectNoScroll(page, 'the town on foot');
  for (const tab of ['Trade', 'Doc', 'Guards', 'Recruit']) {
    await openTab(page, tab);
    await expectNoScroll(page, `${tab} tab on foot`);
  }
  await toScreen(page, /^Crew and rig/);
  for (const tab of ['Crew', 'Magic', 'Hacking', 'Rig', 'Garage', 'Drones']) {
    await openTab(page, tab);
    await expectNoScroll(page, `${tab} tab on foot`);
  }
  await button(page, /^Crew 16, \d+ hurt, 8 at the rig/).click();
  await checkPages(page, page.getByRole('dialog', { name: 'Crew' }), 'the crew popup on foot');
  await page.keyboard.press('Escape');

  await editWorld(page, AT_RIG);
  await expect(page.getByText(/^At the parked rig/)).toBeVisible();
  await checkPages(page, page.getByRole('group', { name: 'Encounter' }), 'a fight at the rig');
  await editWorld(page, HANDOVER);
  await checkPages(
    page,
    page.getByRole('dialog', { name: 'The party was beaten' }),
    'play back at the rig',
  );
}
