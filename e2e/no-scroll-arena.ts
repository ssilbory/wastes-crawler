import { expect, type Page } from '@playwright/test';
import { edit } from './barrow.ts';
import { attack, findOrder, orderTabs, pressBar, withLog } from './fight-orders.ts';
import { pack } from './fight-harness.ts';
import { beginWith } from './inventory.ts';
import { expectNoScroll, expectNoScrollPaged, pickTab, tabNames } from './no-scroll.ts';
import { EIGHT } from './no-scroll-popups.ts';

// The walks of no-scroll.spec.ts through the fantasy fights, at their most crowded.
const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' });
const next = (page: Page) =>
  page.locator('.order-foot').getByRole('button', { name: 'Next', exact: true });

let built: Promise<string> | undefined;

/** Opens a fight of harness/crowd.tsx. */
export async function openCrowd(page: Page, kind: string): Promise<void> {
  const body = await (built ??= pack('e2e/harness/crowd.tsx'));
  await page.route('**/crowd', (route) => route.fulfill({ contentType: 'text/html', body }));
  // A new document, as only the address's hash changes otherwise.
  await page.goto('about:blank');
  await page.goto(`/crowd#${kind}`);
  await expect(page.locator('.battlefield[data-cards]')).toBeVisible();
}

/** The page showing and the last one: every page is built the same way. */
async function expectEnds(page: Page, where: string): Promise<void> {
  await expectNoScroll(page, where);
  const more = next(page);
  if (!(await more.count()) || (await more.getAttribute('aria-disabled')) === 'true') return;
  while ((await more.getAttribute('aria-disabled')) !== 'true') await more.click();
  await expectNoScroll(page, `${where}, its last page`);
}

/** Every fighter still in the fight has a card in view, with a name and a health bar. */
async function expectField(page: Page, fighters: number, targets = 0): Promise<void> {
  const cards = await page.locator('.battlefield .slot:not(.empty)').evaluateAll((all) => {
    const field = (document.querySelector('.battlefield') as HTMLElement).getBoundingClientRect();
    return all.map((card) => {
      const size = (what: string) => card.querySelector(what)?.getBoundingClientRect();
      const box = card.getBoundingClientRect();
      const inside = box.top >= field.top - 2 && box.bottom <= field.bottom + 2;
      const name = size('.slot-name');
      return {
        target: card.matches('button.target'),
        fits: inside && box.left >= 0 && box.right <= innerWidth,
        reads: (name?.height ?? 0) >= 8 && (name?.width ?? 0) >= 12 && !!size('.hp-bar')?.width,
      };
    });
  });
  const shown = cards.filter((c) => c.fits && c.reads);
  expect(shown).toHaveLength(fighters);
  expect(shown.filter((c) => c.target)).toHaveLength(targets);
}

/** Twenty-four foes against thirteen: every tab, every weapon, and a notice over it all. */
async function walkOrders(page: Page): Promise<void> {
  await openCrowd(page, 'crowd');
  await expectField(page, 37);
  await expect(attack(page)).toHaveAttribute('aria-keyshortcuts', '1');
  for (const tab of await tabNames(orderTabs(page))) {
    await pickTab(orderTabs(page), tab);
    await expectEnds(page, tab);
  }
  await pickTab(orderTabs(page), 'Fight');
  for (let i = 1; i < 3; i += 1) {
    await page.keyboard.press('ArrowDown');
    await expectNoScroll(page, `Fight, weapon ${i + 1}`);
  }
  await openCrowd(page, 'crowd/noticed');
  await expectField(page, 37);
  await expectEnds(page, 'under a notice');
  await openCrowd(page, 'ordinary');
  await expectField(page, 8);
  await expectNoScroll(page, 'an ordinary fight');
}

/** Whom each kind of order is for, in the list and on the field. */
async function walkTargets(page: Page): Promise<void> {
  const back = () => page.keyboard.press('Backspace');
  const choices = page.locator('.aim-choice');
  for (const kind of ['crowd', 'crowd/noticed']) {
    await openCrowd(page, kind);
    // The staff reaches the front row only.
    await attack(page).click();
    await expect(choices.first()).toBeVisible();
    await expectField(page, 37, 8);
    await expectNoScroll(page, `${kind}: whom to attack`);
    await choices.first().click();
    await expectEnds(page, `${kind}: whom to attack, one picked`);
    await back();
  }
  await (await findOrder(page, 'Items', /^Scroll of The Coruscating Coffin/)).click();
  await expectField(page, 37, 24);
  // One picked on the field turns the list to its page.
  const far = page.locator('[data-slot="foe-2-7"]');
  await far.click();
  await expect(far).toHaveAttribute('aria-pressed', 'true');
  const picked = page.locator('.aim-choice[aria-pressed="true"]');
  await expect(picked).toContainText('[3-8]');
  await expect(picked).toBeInViewport({ ratio: 1 });
  await expectNoScroll(page, 'a foe of 24 picked on the field');
  await back();
  await (await findOrder(page, 'Spells', 'The Wind of the Final Repose')).click();
  await choices.first().click();
  await expect(page.locator('.far .aimed')).toHaveCount(8);
  await expectNoScroll(page, 'a whole row');
  await back();
  for (const name of ['Hold', 'Change slot']) {
    await (await findOrder(page, 'Fight', name)).click();
    await expect(page.locator('.aim-confirm')).toHaveCount(0);
    await expectEnds(page, name);
    await back();
  }
}

async function walkSpectator(page: Page): Promise<void> {
  await openCrowd(page, 'spectator');
  await expectField(page, 48);
  await expectNoScroll(page, 'the start');
  await button(page, 'Step round').click();
  await button(page, 'Step round').click();
  await expect(page.locator('.round')).toHaveText('Round 3');
  await expectNoScroll(page, 'two rounds in');
  await withLog(page, () => expectNoScroll(page, 'the log'));
  await pressBar(page, 'Run to the end');
  await expect(page.locator('.result')).toBeVisible();
  await expectNoScroll(page, 'the end');
}

/** The dying with what could save them, the wounded, and a trap's fallen. */
async function walkRescue(page: Page): Promise<void> {
  const patient = page.locator('.rescue').getByRole('option');
  for (const kind of ['dying', 'wounded', 'aftermath']) {
    await openCrowd(page, kind);
    await expect(page.locator('.rescue')).toBeVisible();
    await expectNoScroll(page, kind);
    await pressBar(page, 'Fighters');
    await expectNoScroll(page, `${kind}, Fighters`);
    await page.keyboard.press('Escape');
    if (await page.locator('.rescue .list-detail.one').count()) await patient.first().click();
    await expectNoScrollPaged(page, `${kind}, one of them`, page.locator('.list-detail-pane'));
    await page.locator('.rescue-heals button').last().click();
    await expectNoScroll(page, `${kind}, after a heal`);
  }
}

/** A fight met on the road, through all its windows, to its result. */
async function walkOverland(page: Page): Promise<void> {
  await beginWith(page, EIGHT);
  await edit(
    page,
    `save.bestiary = ['barrow-rat', 'gnawing-dead'];
     save.encounter = { enemies: [Array(8).fill('barrow-rat'), Array(4).fill('gnawing-dead')],
       nature: 'hostile', reaction: 'expected', parleyed: false, captive: null, offer: null,
       quest: null, hostile: true, spotted: true, text: 'The dead bar the way.' };`,
  );
  await button(page, 'Fight').click();
  await expect(page.locator('.battlefield[data-cards]')).toBeVisible();
  await expectNoScroll(page, 'the first turn');
  const stage = page.locator('.world-stage');
  await stage.evaluate((el) => el.classList.add('noticed'));
  await expectNoScroll(page, 'under a notice');
  await stage.evaluate((el) => el.classList.remove('noticed'));
  const more = page.locator('.fight-bar').getByRole('button', { name: 'More', exact: true });
  if (await more.count()) {
    await more.click();
    await expectNoScroll(page, 'More');
    await page.keyboard.press('Escape');
  }
  await withLog(page, () => expectNoScroll(page, 'the log'));
  await pressBar(page, 'Fighters');
  const fighters = page.getByRole('dialog', { name: 'Fighters' });
  await expectNoScroll(page, 'Fighters');
  await fighters.getByRole('option').first().click();
  await expectNoScrollPaged(page, 'one of the fighters', fighters.locator('.list-detail-pane'));
  await page.keyboard.press('Escape');
  await expect(fighters).toHaveCount(0);
  await pressBar(page, 'Defaults for the round');
  await expectNoScroll(page, 'a round in');
  await pressBar(page, 'Auto-resolve');
  const done = button(page, 'Back to the map');
  const heal = button(page, /^(Done healing|Keep trying Heal checks)$/);
  await expect(done.or(heal).first()).toBeVisible();
  while (!(await done.count())) await heal.first().click();
  await expectNoScroll(page, 'the result');
  await pressBar(page, 'Fighters');
  await expect(fighters).toBeVisible();
  await expectNoScroll(page, 'Fighters after the fight');
}

export const ARENA_WALKS: Record<string, (page: Page) => Promise<void>> = {
  'arena-fight': walkOrders,
  'arena-fight, targets': walkTargets,
  'arena-spectator': walkSpectator,
  'rescue-panel': walkRescue,
  'fight-overland': walkOverland,
};
