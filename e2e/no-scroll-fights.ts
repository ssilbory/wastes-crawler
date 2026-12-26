import { expect, type Locator, type Page } from '@playwright/test';
import { ARMORY, JIN, MAXINE, seedRoster, TWELVE } from './chrome-fighters.ts';
import { more, own } from './chrome-turns.ts';
import { openFight } from './fight-harness.ts';
import { expectNoScroll } from './no-scroll.ts';

// The walks of no-scroll.spec.ts through the Chrome fights, at their most crowded.
type Check = (page: Page, where: string) => Promise<void>;
type Named = readonly { name: string }[];
const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' });

async function openSkirmish(page: Page, seed: string, operators: Named) {
  await seedRoster(page, operators);
  // A new document, as only the address's hash changes otherwise. WebKit can hang on a reload here.
  await page.goto('about:blank');
  await page.goto(`/#/chrome/skirmish/seed/${seed}`);
}

const enlist = async (page: Page, operators: Named) => {
  for (const { name } of operators) await page.getByRole('checkbox', { name, exact: true }).check();
};

async function fightOnFoot(page: Page, operators: Named, foes: [string, string][]) {
  await openSkirmish(page, 'e2e-2', operators);
  await enlist(page, operators);
  for (let n = 1; n < foes.length; n++) await button(page, 'Add foes').click();
  for (const [i, [npc, count]] of foes.entries()) {
    await page.getByRole('combobox', { name: `Foes ${i + 1}` }).selectOption(npc);
    await page.getByRole('combobox', { name: `How many (${i + 1})` }).selectOption(count);
  }
  await page.getByRole('combobox', { name: 'Starting range' }).selectOption('far');
  await button(page, 'Fight').click();
  await expect(page.getByRole('heading', { name: /^Skirmish, round/ })).toBeVisible();
}

/** Turns to one of the crew with the row's arrow, wherever they stand in it. */
async function act(page: Page, name: string) {
  const one = page.getByRole('region', { name: `${name}'s orders` });
  const next = button(page, 'Next operator');
  for (let n = 0; n < 14 && !(await one.count()); n++) {
    // A crew that all fits in its line has no arrows.
    if (await next.isVisible()) await next.click();
    else await page.keyboard.press('ArrowRight');
  }
  await expect(one).toBeVisible();
}

/** Checks each of the acting operator's tabs, shown as tabs or as a select. */
async function walkTabs(page: Page, where: string, check: Check) {
  const tabs = await page.locator('.battle-orders .tabs-copy button').allTextContents();
  const select = page.locator('.battle-orders .tabs-fit > select');
  if (tabs.length === 0) await check(page, where);
  for (const tab of tabs) {
    if (await select.count()) await select.selectOption({ label: tab });
    else await page.getByRole('tab', { name: tab, exact: true }).click();
    await check(page, `${where}: ${tab}`);
    await walkChoices(page, `${where}: ${tab}`, check);
  }
}

/** The choices that change what a panel shows. */
async function walkChoices(page: Page, where: string, check: Check) {
  const hack = page.getByRole('combobox', { name: 'Hack', exact: true });
  if (await hack.count()) {
    await hack.selectOption('hijack');
    await check(page, `${where}, hijacking`);
  }
  const spell = page.getByRole('combobox', { name: 'Spell', exact: true });
  for (const id of (await spell.count()) ? ['compulsion', 'emotion'] : []) {
    await spell.selectOption(id);
    await check(page, `${where}, ${id}`);
  }
}

/** Checks an operator's two lists of orders on foot, and each tab of the More window. */
async function walkMore(page: Page, where: string, check: Check) {
  await check(page, `${where}: on a foe`);
  await own(page);
  await check(page, `${where}: their own`);
  await more(page);
  const tabs = await page.locator('.foot-more .tabs-copy button').allTextContents();
  const select = page.getByRole('combobox', { name: 'Kinds of order' });
  if (tabs.length === 0) await check(page, `${where}: More`);
  for (const tab of tabs) {
    if (await select.count()) await select.selectOption({ label: tab });
    else await page.getByRole('tab', { name: tab, exact: true }).click();
    await check(page, `${where}: ${tab}`);
    await walkChoices(page, `${where}: ${tab}`, check);
  }
  await button(page, 'Close').click();
}

/** Picks the weapon that brings the most orders, and tells how many. */
async function pickBusiest(page: Page): Promise<number> {
  const orders = page.locator('.battle-orders .foot-order');
  const next = button(page, 'Next weapon');
  const counts = [await orders.count()];
  const held = page.getByRole('group', { name: 'Weapon' }).getByRole('button', { pressed: true });
  const first = await held.innerText();
  for (await next.click(); (await held.innerText()) !== first; await next.click())
    counts.push(await orders.count());
  for (let n = counts.indexOf(Math.max(...counts)); n > 0; n--) await next.click();
  return Math.max(...counts);
}

/** Picks the dying one by one, each with their own order for first aid. */
async function pickDying(page: Page, check: Check) {
  const crew = page.getByRole('region', { name: 'Your crew' });
  for (const n of [0, 1]) {
    await turnTo(crew, /mortally wounded/);
    await crew
      .getByTitle(/mortally wounded/)
      .last()
      .click();
    await expect(button(page, /^First aid:/)).toBeVisible();
    await check(page, `a crowded fight, one of the dying, ${n + 1}`);
  }
  await more(page);
  await expect(button(page, /^First aid:/).nth(1)).toBeVisible();
  await check(page, 'a crowded fight, several dying');
  await button(page, 'Close').click();
}

async function endTurns(page: Page, turns: number) {
  for (let n = 0; n < turns && (await button(page, 'End turn').count()); n++)
    await button(page, 'End turn').click();
}

const crowdedFight = (page: Page) =>
  fightOnFoot(page, TWELVE, [
    ['gang-member', '10'],
    ['gang-drone-pilot', '4'],
    ['vicious-guard-dog', '4'],
  ]);

async function onFoot(page: Page, check: Check) {
  await crowdedFight(page);
  await check(page, 'a crowded fight');
  await act(page, 'Maxine Vandergelt');
  await walkMore(page, 'a crowded fight, every kind of order', check);
  await act(page, 'Armory');
  expect(await pickBusiest(page)).toBeGreaterThan(2);
  await check(page, 'a crowded fight, many weapons');
}

async function roundsIn(page: Page, check: Check) {
  await crowdedFight(page);
  await endTurns(page, 3);
  await check(page, 'a crowded fight, rounds in');
  await pickDying(page, check);
  const log = button(page, 'Log');
  if (await log.count()) {
    await log.click();
    await expect(page.getByRole('dialog', { name: 'Log' })).toBeVisible();
    await check(page, 'the fight log');
    await button(page, 'Close').click();
  }
  const auto = button(page, 'Auto-resolve');
  if (!(await auto.isVisible())) await more(page);
  await auto.click();
  await expect(page.getByRole('status')).toHaveText(/Victory\.|Defeat\./);
  await check(page, 'a crowded fight, decided');
}

async function hackers(page: Page, check: Check) {
  await openFight(page, 'machines', [MAXINE, JIN]);
  for (const { name } of [MAXINE, JIN]) {
    await act(page, name);
    await walkMore(page, `a small fight, ${name} hacking`, check);
  }
}

/** Turns through the ones there's no room for until this one shows. */
async function turnTo(side: Locator, who: RegExp) {
  const one = side.getByTitle(who).first();
  for (let n = 0; n < 24 && !(await one.count()); n++)
    for (const more of await side.locator('.foot-more-here').all()) await more.click();
  await expect(one).toBeVisible();
}

async function reinforced(page: Page, check: Check) {
  await openFight(page, 'waves', TWELVE);
  const foes = page.getByRole('region', { name: 'Foes' });
  await act(page, 'Maxine Vandergelt');
  await button(page, 'Next weapon').click();
  const held = page.getByRole('group', { name: 'Weapon' }).getByRole('button', { pressed: true });
  const weapon = (await held.getAttribute('title')) ?? '';
  await check(page, 'before the reinforcements');
  for (const last of ['Gang Member 24', 'Gang Member 34']) {
    await button(page, 'End turn').click();
    await turnTo(foes, new RegExp(`^${last} ·`));
    await check(page, `with ${last} joined`);
  }
  await act(page, 'Maxine Vandergelt');
  await expect(held).toHaveAttribute('title', weapon);
}

async function onTheRoad(page: Page, check: Check) {
  const crew = [MAXINE, JIN, ARMORY, ...TWELVE.slice(3, 9)];
  await openSkirmish(page, 'road-2', crew);
  await button(page, 'On the road').click();
  await enlist(page, crew);
  const rig = page.getByRole('group', { name: 'Your rig' });
  await rig.getByRole('combobox', { name: 'Chassis' }).selectOption('apc');
  for (let n = 1; n < 3; n++) await button(page, 'Add foe vehicles').click();
  for (let n = 1; n <= 3; n++)
    await page.getByRole('combobox', { name: `Vehicles (${n})` }).selectOption('4');
  await page.getByRole('combobox', { name: 'Opening' }).selectOption('fight');
  await page.getByRole('combobox', { name: 'Starting range' }).selectOption('far');
  await button(page, 'Roll out').click();
  await expect(page.getByRole('group', { name: 'The road' })).toBeVisible();
  await check(page, 'a crowded road fight');
  await act(page, 'Maxine Vandergelt');
  await walkTabs(page, 'a crowded road fight, every kind of order', check);
  await endTurns(page, 3);
  await check(page, 'a crowded road fight, rounds in');
}

async function leaving(page: Page, check: Check) {
  const crew = TWELVE.slice(3, 4);
  await openSkirmish(page, 'exit-4', crew);
  await button(page, 'On the road').click();
  await enlist(page, crew);
  await page.getByLabel('Who rides (1)').selectOption('npc:legendary-hired-killer');
  await page.getByLabel('Vehicles (1)').selectOption('1');
  await page.getByLabel('Opening').selectOption('fight');
  await button(page, 'Roll out').click();
  await check(page, 'a road fight with one a side');
  await button(page, 'Auto-resolve').click();
  await expect(page.getByRole('region', { name: 'Leave the fight' })).toBeVisible();
  await check(page, 'a road fight, leaving');
}

/** `check` runs at each state: the fit check, unless something else wants the same walk. */
export const FIGHT_WALKS: Record<string, (page: Page, check?: Check) => Promise<void>> = {
  'chrome-fight': async (page, check = expectNoScroll) => onFoot(page, check),
  'chrome-fight, rounds in': async (page, check = expectNoScroll) => roundsIn(page, check),
  'chrome-fight, hackers': async (page, check = expectNoScroll) => hackers(page, check),
  'chrome-fight, reinforced': async (page, check = expectNoScroll) => reinforced(page, check),
  'chrome-road-fight': async (page, check = expectNoScroll) => onTheRoad(page, check),
  'chrome-road-fight, leaving': async (page, check = expectNoScroll) => leaving(page, check),
};
