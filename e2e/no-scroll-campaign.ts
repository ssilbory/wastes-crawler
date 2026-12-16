import { expect, type Page } from '@playwright/test';
import { editWorld, openHeavyCampaign, openTab, pickRow, toScreen } from './campaign-saves.ts';
import { expectNoScroll } from './no-scroll.ts';

const CREW_TABS = ['Crew', 'Magic', 'Hacking', 'Rig', 'Garage', 'Drones', 'Upkeep'];
/** Rows whose detail is a form or a long text; every tab's first row is checked besides. */
const ROWS: Record<string, string | RegExp> = {
  Crew: /^Captured water hauler/,
  Garage: /^Build: an Ace Driver/,
  Doc: /^Mod Jin Park/,
};

/** Every tab of the page open: its list, its first row, and the row that has the most to show. */
async function walkTabs(page: Page, tabs: readonly string[]) {
  for (const tab of tabs) {
    await openTab(page, tab);
    if (tab === 'Doc')
      await page.getByRole('combobox', { name: 'Patient' }).selectOption({ label: 'Jin Park' });
    await expectNoScroll(page, `${tab} tab`);
    const back = page.getByRole('button', { name: 'Back to the list' });
    const alone = (await page.locator('.list-detail.one:visible').count()) > 0;
    if (alone) {
      await page.locator('.list-detail:visible').getByRole('option').first().click();
      await expectNoScroll(page, `${tab} tab, its first row`);
      await back.click();
    }
    const row = ROWS[tab];
    if (!row) continue;
    await pickRow(page, row);
    await expectNoScroll(page, `${tab} tab, ${String(row)}`);
    if (alone) await back.click();
  }
}

/** The town and crew pages with sixteen crew and over 80 items, then the bar with six. */
export async function walkCampaign(page: Page): Promise<void> {
  await openHeavyCampaign(page, 16);
  await toScreen(page, /^Last Stop/);
  await expectNoScroll(page, 'the town');
  await walkTabs(page, ['Jobs', 'Trade', 'Doc', 'Recruit']);
  await openTab(page, 'Trade');
  await page.getByRole('tab', { name: 'Sell', exact: true }).click();
  await expectNoScroll(page, 'Trade tab, selling');
  await toScreen(page, /^Crew and rig/);
  await walkTabs(page, CREW_TABS);
  await page.getByRole('button', { name: /^Crew 16, \d+ hurt/ }).click();
  await expect(page.getByRole('dialog', { name: 'Crew' })).toBeVisible();
  await expectNoScroll(page, 'the crew popup');
  await page.keyboard.press('Escape');
  const log = page.getByRole('button', { name: 'Road log', exact: true });
  if (await log.count()) {
    await log.click();
    await expectNoScroll(page, 'the road log');
    await page.keyboard.press('Escape');
  }
  await editWorld(page, 'w.crew.length = 6; w.enlisted.length = 6;');
  await toScreen(page, /^Crew and rig/);
  await expectNoScroll(page, 'the crew page with six');
}
