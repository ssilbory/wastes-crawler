import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { STILL_SCROLLS } from './no-scroll-allow.ts';
import { ARENA_WALKS } from './no-scroll-arena.ts';
import { walkCampaign, walkGarage, walkVehicleSale, walkWindows } from './no-scroll-campaign.ts';
import { FIGHT_WALKS } from './no-scroll-fights.ts';
import { walkInventory } from './no-scroll-inventory.ts';
import { walkMounts } from './no-scroll-mounts.ts';
import { walkNetwork } from './no-scroll-net.ts';
import { walkChromeMenu, walkHint, walkMenus } from './no-scroll-overlays.ts';
import { walkDungeon, walkMeetings, walkPlans } from './no-scroll-popups.ts';
import { walkCharacters, walkFormation } from './no-scroll-sheets.ts';
import { walkSplit } from './no-scroll-split.ts';
import {
  walkKeepers,
  walkLevelUp,
  walkPeople,
  walkTrade,
  walkTraining,
  walkTroubles,
  walkWork,
} from './no-scroll-town.ts';
import { walkCrawl, walkMap } from './no-scroll-wastes.ts';
import { walkNews, walkTasks, walkPowers } from './no-scroll-windows.ts';
import { expectNoScroll, expectNoScrollPaged } from './no-scroll.ts';
import { steadyLoads } from './steady-loads.ts';

// No screen scrolls as a page (Sam's rule): only a log does, in a window of its own. Each size is a
// browser of its own rather than a resize, since a resize can't turn on a phone's touch rules.
const SIZES = [
  { name: '1280x720', width: 1280, height: 720 },
  { name: '1280x720 in large text', width: 1280, height: 720, large: true },
  { name: '1366x768', width: 1366, height: 768 },
  { name: '1920x1080', width: 1920, height: 1080 },
  // 1280x720 zoomed to 125%.
  { name: '1024x576', width: 1024, height: 576 },
  { name: 'a 390x844 phone', width: 390, height: 844, phone: true },
  { name: 'a 320x568 phone', width: 320, height: 568, phone: true },
  { name: 'a 320x568 phone in large text', width: 320, height: 568, phone: true, large: true },
  { name: 'a 667x375 phone', width: 667, height: 375, phone: true },
  { name: 'an 844x390 phone', width: 844, height: 390, phone: true },
  { name: 'an 844x390 phone in large text', width: 844, height: 390, phone: true, large: true },
];

const WORLD = 'wastes-crawler.world';
const { settings: DEFAULTS } = JSON.parse(
  readFileSync('data/content/settings-defaults.json', 'utf8'),
);

// Lets CI cut this file, the longest, between its machines.
test.describe.configure({ mode: 'parallel' });
test.beforeEach(({ page }) => steadyLoads(page));

async function open(page: Page, route: string) {
  await page.goto(`/#/${route}`);
  await page.reload();
}

/** Checks every topic, each on all its pages, whether the topics show as tabs or as a select. */
async function walkTopics(page: Page, id: string) {
  await expect(page.getByRole('tabpanel')).toBeVisible();
  const tabs = page.getByRole('tab');
  const select = page.locator('.tabs-fit > select');
  const keys = await page.locator('.tabs-copy button').allTextContents();
  for (const [i, topic] of keys.entries()) {
    if (await select.count()) await select.selectOption({ index: i });
    else await tabs.nth(i).click();
    await expectNoScrollPaged(page, `${id}: ${topic}`);
  }
}

/** A campaign in slot 1, edited in place. */
async function editSave(page: Page, changes: Record<string, unknown>) {
  await page.evaluate(
    ([key, more]) => {
      const save = JSON.parse(localStorage.getItem(key as string) as string);
      localStorage.setItem(key as string, JSON.stringify({ ...save, ...(more as object) }));
    },
    [WORLD, changes] as const,
  );
  await open(page, 'title');
}

/** The screens walked here, by the ids of no-scroll-allow.ts. */
const WALKS: Record<string, (page: Page) => Promise<void>> = {
  about: async (page) => {
    await open(page, 'about');
    await walkTopics(page, 'about');
  },
  ...ARENA_WALKS,
  ...FIGHT_WALKS,
  // One campaign for the town and crew pages, two for the garage, and one each for what opens over
  // them, the map with its popups, a crawl through to the ending, and a crew away from its rig.
  'chrome-garage': walkGarage,
  'chrome-town': walkCampaign,
  'chrome-vehicle-sale': walkVehicleSale,
  'chrome-windows': walkWindows,
  'chrome-map': walkMap,
  'chrome-crawl': walkCrawl,
  'chrome-split': walkSplit,
  'chrome-network': (page) => walkNetwork(page),
  'chrome-help': async (page) => {
    await open(page, 'title');
    await page.getByRole('button', { name: 'Chrome Wastes', exact: true }).click();
    // The Help link moves down as the Chrome title loads in above it.
    await expect(page.getByRole('heading', { name: 'Chrome Wastes', exact: true })).toBeVisible();
    await page.getByRole('link', { name: 'Help' }).click();
    await expect(page.getByRole('heading', { name: 'Chrome Wastes Help' })).toBeVisible();
    await walkTopics(page, 'chrome-help');
  },
  'chrome-title': async (page) => {
    await open(page, 'title');
    await page.getByRole('button', { name: 'Chrome Wastes', exact: true }).click();
    const start = page.getByRole('button', { name: /^New campaign with the starter crew/ });
    await expect(start).toBeVisible();
    await expectNoScroll(page, 'chrome-title: first visit');
    await start.click();
    await expect(page).toHaveURL(/slot\/1$/);
    await page.evaluate(() => {
      const key = 'wastes-crawler.chrome.operators';
      const roster = JSON.parse(localStorage.getItem(key) as string);
      roster.operators.push({ name: 'Lost operator' });
      localStorage.setItem(key, JSON.stringify(roster));
    });
    await open(page, 'title');
    await start.click();
    await expectNoScroll(page, 'chrome-title: replacing a save');
    await page.getByRole('button', { name: 'Replace slot 1' }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await expectNoScroll(page, 'chrome-title: with an error');
  },
  help: async (page) => {
    await open(page, 'help');
    await walkTopics(page, 'help');
  },
  settings: async (page) => {
    await open(page, 'settings');
    await walkTopics(page, 'settings');
  },
  inventory: walkInventory,
  mounts: walkMounts,
  // The windows with a list of a party deep in its campaign, then the powers of one in trouble.
  'windows-tasks': walkTasks,
  'windows-news': walkNews,
  'windows-magic': walkPowers('magic'),
  'windows-gifts': walkPowers('gifts'),
  'windows-doses': walkPowers('doses'),
  'windows-cures': walkPowers('cures'),
  // Foes, the freed and the surrendered; the asks before moving on, with the map's own actions; and
  // the dungeon with its popups.
  'fantasy-popups': walkMeetings,
  'overland-map': walkPlans,
  dungeon: walkDungeon,
  // The fantasy town by what its tabs are for, one in trouble, and a mage's level-up.
  'town-trade': walkTrade,
  'town-keepers': walkKeepers,
  'town-work': walkWork,
  'town-training': walkTraining,
  'town-people': walkPeople,
  'town-troubles': walkTroubles,
  'level-up-fantasy': walkLevelUp,
  // The menu, with the keys and the notices; Chrome's menu; every sheet of a heavy party; its places
  // with a dose of Tabula Rasa; and what a touch on an ⓘ opens.
  'app-menu': walkMenus,
  'chrome-menu': walkChromeMenu,
  'characters-screen': walkCharacters,
  formation: walkFormation,
  'hint-sheet': walkHint,
  // One journey for the title, the introduction, and the full journal.
  title: async (page) => {
    await open(page, 'title');
    const start = page.getByRole('button', { name: /^New journey with the starter party/ });
    await expect(start).toBeVisible();
    await expectNoScroll(page, 'title: first visit');
    await start.click();
    const begin = page.getByRole('button', { name: 'Begin the journey' });
    await expect(begin).toBeVisible();
    await expectNoScrollPaged(page, 'intro');
    await begin.click();
    await expect(page.getByRole('group', { name: 'Overland map' })).toBeVisible();

    const line = 'raiders jumped the party on the old road, and it took their loot: 2d6 crowns.';
    await editSave(page, { log: Array.from({ length: 200 }, (_, i) => `Day ${i + 1}: ${line}`) });
    await start.click();
    await expectNoScroll(page, 'title: replacing a save');
    await page.getByRole('button', { name: /^Continue journey/ }).click();
    await page.getByRole('button', { name: 'Journal', exact: true }).click();
    const log = page.getByRole('region', { name: 'Journey log' });
    await expect(log.getByRole('listitem')).toHaveCount(200);
    await expectNoScroll(page, 'journal');
  },
  ending: async (page) => {
    await open(page, 'world');
    await page.getByRole('button', { name: 'Use the starter party' }).click();
    await page
      .getByRole('combobox', { name: 'Play on' })
      .selectOption({ label: 'The Sealed Vale' });
    await page.getByRole('button', { name: /^Start a new world/ }).click();
    const begin = page.getByRole('button', { name: 'Begin the journey' });
    await expect(begin).toBeVisible();
    await expectNoScrollPaged(page, "intro: a realm's");
    await begin.click();
    await expect(page.getByRole('group', { name: 'Overland map' })).toBeVisible();
    await editSave(page, { realmEnd: 'reached' });
    await page.getByRole('button', { name: /^Continue journey/ }).click();
    await expect(page.getByRole('region', { name: "Journey's end" })).toBeVisible();
    await expectNoScrollPaged(page, 'ending');
  },
};

for (const { name, width, height, large, phone } of SIZES)
  test.describe(`on ${name}`, () => {
    test.use({
      viewport: { width, height },
      hasTouch: !!phone,
      // Firefox has no mobile mode in Playwright; its size and touch still apply.
      isMobile: ({ browserName }, use) => use(!!phone && browserName !== 'firefox'),
      contextOptions: { reducedMotion: 'reduce' },
    });
    test.beforeEach(async ({ page }) => {
      if (!large) return;
      await page.addInitScript(
        (text) => localStorage.setItem('wastes-crawler.settings', text),
        JSON.stringify({ ...DEFAULTS, textSize: 'large' }),
      );
    });
    for (const [id, walk] of Object.entries(WALKS))
      test(`${id} fits without scrolling`, async ({ page }) => walk(page));
  });

test('lists the screens left to convert in order, and none that is done', () => {
  const left = Object.keys(STILL_SCROLLS);
  expect(left).toEqual([...left].sort());
  const done = [
    ...Object.keys(WALKS),
    ...['chrome-camp-plan', 'chrome-chase', 'chrome-crew', 'chrome-ending', 'chrome-level-up'],
    ...['chrome-map-popups', 'chrome-operator-sheet', 'intro', 'journal'],
    ...['keys-sheet', 'sheet-popup', 'tabula-rasa', 'toasts'],
  ];
  expect(left.filter((id) => done.includes(id))).toEqual([]);
});

test('turns the pages of Help by keys, and shows a control on another page', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page, 'help');
  const text = page.getByRole('group', { name: 'Too hard?', exact: true });
  await text.focus();
  await page.keyboard.press('PageDown');
  await expect(page.getByText(/^2 of /)).toBeVisible();
  await page.keyboard.press('Home');
  await expect(page.getByText(/^1 of /)).toBeVisible();

  await open(page, 'settings');
  // The second key of the last action is on the last page: Tab turns to it, and back.
  const first = page.getByRole('button', { name: 'Forward key 1', exact: true });
  const last = page.getByRole('button', { name: 'Take the stairs key 2' });
  await expect(last).not.toBeInViewport();
  await last.focus();
  await expect(last).toBeInViewport({ ratio: 1 });
  await expectNoScroll(page, 'settings: paged by focus');
  await first.focus();
  await expect(first).toBeInViewport({ ratio: 1 });
  await expect(page.getByText(/^1 of /)).toBeVisible();

  // Turned away from a control by a key, the page takes the focus.
  await page.keyboard.press('PageDown');
  await expect(page.getByText(/^2 of /)).toBeVisible();
  await expect(page.getByRole('group', { name: 'Keys', exact: true })).toBeFocused();
  await page.keyboard.press('PageUp');
  await expect(first).toBeInViewport({ ratio: 1 });

  // A key that turns pages can still be bound, and then turns none.
  await first.click();
  await page.keyboard.press('PageDown');
  await expect(first).toHaveText('PageDown');
  await expect(page.getByText(/^1 of /)).toBeVisible();
});
