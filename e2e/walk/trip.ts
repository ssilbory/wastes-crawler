import { expect, type Locator, type Page } from '@playwright/test';
import { edit } from '../barrow.ts';
import { pickTab, tabNames } from '../no-scroll.ts';
import { pickRow } from '../rows.ts';
import { goTo, openQuest, ownTabs, townTabs } from '../town-tabs.ts';
import { PARTIES, equip, setUp, type PartyId } from './parties.ts';
import type { Recorder } from './recorder.ts';

const button = (within: Page | Locator, name: string | RegExp) =>
  within.getByRole('button', { name, exact: typeof name === 'string' });
const map = (page: Page) => page.getByRole('group', { name: 'Overland map' });
const slug = (name: string) => name.toLowerCase().replaceAll(/\W+/g, '-');
const meet = (rows: string[][], text: string) => `save.encounter = {
  enemies: ${JSON.stringify(rows)}, nature: 'hostile', reaction: 'expected', parleyed: false,
  captive: null, offer: null, quest: null, hostile: true, spotted: true,
  text: ${JSON.stringify(text)} };`;

async function pickFromMenu(page: Page, name: string): Promise<Locator> {
  const menu = button(page, 'Menu');
  await menu.click();
  await button(page.getByRole('navigation', { name: 'Windows' }), name).click();
  return menu;
}

/** The title, the setup and the introduction, up to the map. */
export async function setOut(rec: Recorder, party: PartyId) {
  const { page } = rec;
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Wastes Crawler', level: 1 })).toBeVisible();
  await rec.at('title');
  await setUp(page, party);
  await rec.at('setup');
  await button(page, /^Start a new world/).click();
  await expect(button(page, 'Begin the journey')).toBeVisible();
  await rec.at('intro');
  await button(page, 'Begin the journey').click();
  await expect(map(page)).toBeVisible();
  await equip(page, party);
  await expect(map(page)).toBeVisible();
  await rec.at('map');
}

/** The keys, the journal and every window the ☰ menu offers here. */
export async function lookAbout(rec: Recorder) {
  const { page } = rec;
  const escape = () => page.keyboard.press('Escape');
  const key = button(page, 'Key');
  if (await key.count()) await rec.returns(key, 'map-key', escape);
  const actions = button(page, 'Actions');
  // On a phone the dungeon's journal is behind Actions, which has the focus back once it closes.
  const viaActions = async () => {
    await button(page, 'Journal').click();
    await rec.at('journal');
  };
  if (await actions.count()) await rec.returns(actions, 'actions', escape, viaActions);
  else await rec.returns(button(page, 'Journal'), 'journal', escape);
  await button(page, 'Menu').click();
  await rec.at('menu');
  const names = await page
    .getByRole('navigation', { name: 'Windows' })
    .getByRole('button')
    .allInnerTexts();
  await escape();
  const skip = /^(Characters|Formation|Inventory|Return to|Full screen)/;
  for (const name of names.filter((n) => !skip.test(n))) {
    const menu = await pickFromMenu(page, name);
    await rec.at(`window-${slug(name)}`);
    await escape();
    if (!(await menu.evaluate((el) => el === document.activeElement)))
      rec.note(`focus did not go back to ☰ after the ${name} window`);
  }
}

/** Each member's sheet and inventory, from their card on the strip. */
export async function meetParty(rec: Recorder, party: PartyId) {
  const { page } = rec;
  for (const name of PARTIES[party].members) {
    const card = button(page, `Open ${name}'s character sheet`);
    await card.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('character-sheet')).toContainText(name);
    await rec.at(`sheet-${slug(name)}`);
    if (name === PARTIES[party].caster) await rec.turned(`sheet-${slug(name)}`);
    await button(page, 'Inventory').first().click();
    await expect(page.getByRole('region', { name: 'Inventory' })).toBeVisible();
    await rec.at(`inventory-${slug(name)}`);
    await button(page, 'Back to the map').click();
    await expect(card).toBeVisible();
    if (!(await card.evaluate((el) => el === document.activeElement)))
      rec.note(`focus did not go back to ${name}'s card from their sheet`);
  }
  await pickFromMenu(page, 'Formation');
  await rec.at('formation');
  await button(page, 'Back to the map').click();
}

/** Presses a town's button, and checks that what the town says about it is in sight. */
async function deal(rec: Recorder, what: Locator, as: string) {
  await what.first().click();
  await rec.at(as);
  const message = rec.page.locator('.town-message');
  const text = (await message.innerText()).trim();
  const seen = await message.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + 4, r.top + r.height / 2);
    return !!hit && el.contains(hit);
  });
  await rec.dismiss();
  if (text && !seen) rec.note(`the town's message is out of sight: ${text.slice(0, 60)}`);
}

/** Every service in Rubblegate, with something done at the ones a trip starts from. */
export async function visitTown(rec: Recorder) {
  const { page } = rec;
  await button(page, 'Visit Rubblegate').click();
  const open = page.locator('.town-tab:visible');
  /** By the tab, and the one of its own: the row to pick, the button, and the checkpoint. */
  const deals: Record<string, [RegExp | null, string | RegExp, string]> = {
    Quests: [/^The Raider Camp/, 'Take on The Raider Camp', 'quest-taken'],
    'Shop Buy': [/^Torch/, 'Buy', 'shop-too-dear'],
    'Inn and healer Inn': [null, /^Stay the night/, 'inn-stayed'],
    'Tavern Rumors': [null, /^Buy a round/, 'rumor-bought'],
    'Stable Buy': [/^War Boar/, /^Buy/, 'stable-refused'],
  };
  for (const tab of await tabNames(townTabs(page))) {
    await pickTab(townTabs(page), tab);
    await rec.at(slug(tab));
    const own = await tabNames(ownTabs(page));
    for (const name of own.length > 0 ? own : [null]) {
      if (name) await pickTab(ownTabs(page), name);
      const at = name ? `${tab} ${name}` : tab;
      if (name) await rec.at(slug(at));
      const [row, what, as] = deals[at] ?? [];
      if (row) await pickRow(page, row, open);
      if (at === 'Shop Buy') await open.getByRole('spinbutton', { name: 'How many' }).fill('999');
      if (what && as) await deal(rec, button(page, what), as);
    }
  }
  const log = page.locator('.town-foot').getByRole('button', { name: /^(Journal|Full log)$/ });
  await rec.returns(log, 'journal', () => page.keyboard.press('Escape'));
  await button(page, 'Back to the map').click();
}

/** Picks a target, reads the plan, hikes, then meets raiders on the road. */
export async function travel(rec: Recorder) {
  const { page } = rec;
  await edit(page, `save.encounter = null; save.position = { col: 3, row: 8 };`);
  await page.locator('[data-hex="5,10"]').click();
  await rec.at('target');
  await rec.returns(
    button(page, 'Plan'),
    'plan',
    () => page.keyboard.press('Escape'),
    () => rec.turned('plan'),
  );
  await button(page, 'Hike for the quarter').click();
  await expect(page.locator('.traveler, .travel-trail, .arrival-pulse')).toHaveCount(0);
  await rec.at('hiked');
  await edit(page, meet([['thug-or-militia', 'thug-or-militia'], ['veteran-soldier']], 'Raiders.'));
  await rec.at('encounter');
  await button(page, 'Menu').click();
  await rec.at('encounter-menu');
  await page.keyboard.press('Escape');
}

/** Orders by hand: what to do it with, whom to, the result; then the rest of the fight. */
export async function fight(rec: Recorder, back: string) {
  const { page } = rec;
  await button(page.getByRole('region', { name: 'Encounter' }), /^(Fight|Attack them)$/).click();
  await expect(page.locator('.fight')).toBeVisible();
  await rec.at('orders');
  await page.locator('.cmd.attack').first().click();
  await rec.at('targets');
  if (await page.locator('.aim-choice').count()) await page.locator('.aim-choice').first().click();
  await rec.at('aimed');
  const newest = page.getByRole('region', { name: 'Battle log' }).getByRole('listitem').first();
  const before = await newest.innerText();
  if (await page.locator('.aim-confirm').count()) await page.locator('.aim-confirm').click();
  else await page.locator('.choices button').first().click();
  await rec.at('result');
  if ((await newest.innerText()) === before) rec.note('the newest log line is not first');
  if (await button(page, 'Auto-resolve').count()) await button(page, 'Auto-resolve').click();
  const done = button(page, back);
  const heal = button(page, /^(Done healing|Keep trying Heal checks)$/);
  await expect(done.or(heal).first()).toBeVisible();
  if (await heal.count()) await rec.at('tending');
  while (!(await done.count())) await heal.first().click();
  await expect(page.locator('.fight .result')).toBeVisible();
  // The XP line waits on a simulation, and a lost fight has none.
  await page
    .getByText(/fight: [\d.]+ XP each\./)
    .waitFor({ timeout: 20_000 })
    .catch(() => rec.note('no XP line'));
  await rec.at('won');
  await done.click();
  const yielded = page.getByRole('dialog', { name: 'The surrendered' });
  await expect(yielded.or(page.getByRole('region', { name: 'Party' })).first()).toBeVisible();
  if (!(await yielded.count())) return;
  await rec.at('surrendered');
  await button(yielded, 'Let them go').click();
}

/** Into the Old Barrow: its map and places, a trap, a locked chest and a camp. */
export async function delve(rec: Recorder) {
  const { page } = rec;
  const escape = () => page.keyboard.press('Escape');
  await edit(page, `save.encounter = null; save.position = { col: 5, row: 10 };`);
  await button(page, 'Enter The Old Barrow').click();
  await expect(page.getByRole('img', { name: 'Dungeon view' })).toBeVisible();
  await rec.at('entrance');
  for (const move of ['Forward', 'Forward', 'Turn left']) await button(page, move).click();
  await rec.at('corridor');
  await rec.returns(button(page, 'Expand dungeon map'), 'map', escape, async () => {
    const places = page.getByRole('dialog', { name: 'Dungeon map' }).locator('[aria-expanded]');
    if (!(await places.count())) return;
    await places.first().click();
    await rec.at('map-places');
  });
  await edit(
    page,
    `save.encounter = null; Object.assign(save.dungeon, { at: { x: 4, y: 7 }, facing: 'n' });
     save.dungeon.traps = { 'barrow-upper': { '4,6': 'noticed' } };`,
  );
  await button(page, 'Forward').click();
  await rec.at('trap');
  await edit(
    page,
    `const d = save.dungeon;
     save.chests.push({ at: d.dungeon + '/' + d.level + '/' + d.at.x + ',' + d.at.y,
       difficulty: 100, trap: null, trapState: 'hidden', looked: true, heavy: false, vault: false,
       spoils: null, cache: null, loot: null, animated: null });`,
  );
  await button(page, /Pick the lock/).click();
  await rec.at('chest');
  await edit(
    page,
    `save.chests = []; save.encounter = null;
     Object.assign(save.dungeon, { level: 'barrow-lower', at: { x: 1, y: 1 } });`,
  );
  const actions = button(page, 'Actions');
  const camp = async () => {
    await button(page, 'Camp').click();
    await rec.at('camp');
  };
  if (await actions.count()) await rec.returns(actions, 'actions-camp', escape, camp);
  else await rec.returns(button(page, 'Camp'), 'camp', escape);
}

/** Meets the dead in the barrow straight after a reload. */
export async function resume(rec: Recorder) {
  await edit(
    rec.page,
    `Object.assign(save.dungeon, { level: 'barrow-upper', at: { x: 1, y: 8 }, facing: 'n' });
     save.bestiary = ['barrow-rat', 'gnawing-dead'];
     ${meet([['barrow-rat', 'barrow-rat'], ['gnawing-dead']], 'The dead bar the way.')}`,
  );
  await rec.at('resumed');
}

/** Out of the barrow and home: the reward, then a level gained. */
export async function goHome(rec: Recorder, party: PartyId) {
  const { page } = rec;
  const who = PARTIES[party].caster;
  await edit(
    page,
    `save.encounter = null; save.chests = [];
     Object.assign(save.dungeon, { level: 'barrow-upper', at: { x: 1, y: 8 }, facing: 's' });`,
  );
  await button(page, 'Climb out of The Old Barrow').click();
  await expect(map(page)).toBeVisible();
  await rec.at('out');
  await edit(
    page,
    `save.encounter = null; save.position = { col: 3, row: 8 };
     save.quests['bandit-camp'] = { status: 'ready', step: 1, acceptedDay: 0 };
     save.members.find((m) => m.character.name === '${who}').character.xp = 3;`,
  );
  await button(page, 'Visit Rubblegate').click();
  await openQuest(page, /^The Raider Camp/);
  await deal(rec, button(page, 'Collect the reward'), 'reward');
  await goTo(page, 'Training', 'Level');
  for (const name of [...PARTIES[party].members.filter((n) => n !== who), who]) {
    await page.getByRole('combobox', { name: 'Who' }).selectOption({ label: name });
    await rec.at(`training-${slug(name)}`);
  }
  await button(page, 'Level up').first().click();
  const dialog = page.getByRole('dialog', { name: `Level up ${who}` });
  await expect(dialog).toBeVisible();
  await rec.at('level-up');
  await rec.turned('level-up');
}
