import { expect, type Locator, type Page } from '@playwright/test';
import { pickTab, tabNames } from './no-scroll.ts';
import { pickRow } from './rows.ts';

// Shared by the specs of the fantasy game's town (src/ui/town/): its tabs, and each one's own.

export const townTabs = (page: Page) => page.locator('.town-head .tabs-fit');
/** The open tab's own tabs. */
export const ownTabs = (page: Page) => page.locator('.town-main .tabs-fit:visible');

/** Opens a tab by its name, without what is due in it. */
export async function openTab(tabs: Locator, name: string): Promise<void> {
  await expect(tabs.getByRole('tablist').or(tabs.locator(':scope > select'))).toBeVisible();
  const named = (await tabNames(tabs)).find((t) => t === name || t.startsWith(`${name}: `));
  await pickTab(tabs, named ?? name);
}

/** Opens a tab of the town's, and then one of its own. */
export async function goTo(page: Page, tab: string, own?: string): Promise<void> {
  await openTab(townTabs(page), tab);
  if (own) await openTab(ownTabs(page), own);
}

/** A quest's row on the town's board, picked: its detail. */
export async function openQuest(page: Page, name: string | RegExp): Promise<Locator> {
  await goTo(page, 'Quests');
  return pickRow(page, name, page.getByRole('region', { name: 'Quests', exact: true }));
}

/** Collects the first reward due on the board. */
export async function collectReward(page: Page): Promise<void> {
  const quest = await openQuest(page, /done: reward due$/);
  await quest.getByRole('button', { name: 'Collect the reward' }).click();
}

/** The town's open tab, or the select in the tabs' place where they don't fit. */
export const openTown = (page: Page) =>
  townTabs(page).locator(':scope > select, [role="tab"][aria-selected="true"]');
