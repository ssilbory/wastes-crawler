import { expect, type Page } from '@playwright/test';
import { WORLD_KEY } from './barrow.ts';
import { beginWith, PACKS, pickMember } from './inventory.ts';
import { expectNoScroll, expectNoScrollPaged, pickTab, tabNames, walkTabs } from './no-scroll.ts';
import { sheet, sheetTabs } from './party-sheets.ts';
import { openWindow } from './windows.ts';

/** A 10th-level mage with a long goal, a Skinshifter with four forms, and eight in the ranks. */
const HEAVY = `${PACKS}
  const mage = m('Telwin').character;
  mage.goal = 'Find every spell the Sealed Vale burned, copy them out twice, and hide one copy.';
  mage.classes = { current: 'full-high-mage', levels: { 'full-high-mage': 10 } };
  mage.spells.known = ['the-long-amber-moment', 'the-coruscating-coffin',
    'ineluctable-shackles-of-volition', 'the-excellent-transpicuous-transformation',
    'the-wind-of-the-final-repose', 'damnation-of-the-sense', 'wardpact-invocation',
    'query-the-skull', 'abdication-of-temporal-presence', ...more]
    .filter((id, i, all) => all.indexOf(id) === i);
  mage.spells.prepared = mage.spells.known.slice(0, 6);
  mage.arts = ['retain-sorcery', 'counter-magic', 'empowered-sorcery', 'inexorable-effect'];
  Object.assign(mage.skills, Object.fromEntries(skills.map((id, i) => [id, i % 5])));
  const wild = m('Wildera').character;
  wild.classes = { current: 'partial-warrior-skinshifter', levels: { 'partial-warrior-skinshifter': 9 } };
  wild.arts = ['change-form', 'savage-talons', 'warform', 'feral-prowess', 'serpents-kiss'];
  wild.forms = [
    { name: 'Wolf of the Long Winter', humanoid: false, arts: ['savage-talons', 'feral-prowess'], feral: 'dex' },
    { name: 'War Shape', humanoid: true, arts: ['warform'] },
    { name: 'Marsh Serpent', humanoid: false, arts: ['serpents-kiss', 'feral-prowess'], feral: 'con' },
    { name: 'Owl', humanoid: false, arts: ['savage-talons'] },
  ];
  for (const [i, name] of ['Hroswitha the Unforgiven', 'Bo'].entries()) {
    const twin = structuredClone(save.members[i]);
    twin.id = 'extra-' + i;
    twin.character.id = 'char-0000001' + i;
    twin.character.name = name;
    save.members.push(twin);
  }
  save.members.forEach((x, i) => {
    x.row = Math.floor(i / 4);
    x.column = i % 4;
    Object.assign(x, { sleepless: true, hungry: true, cold: i % 2 === 0 });
  });
  m('Bo').frail = true;`;

export const dose = `m('Telwin').character.inventory.push(
  { id: 'tabula-rasa', quantity: 1, location: 'stowed' });`;

/** The save of `HEAVY`, with the mage's other spells and skills from the game's own lists. */
export async function beginHeavy(page: Page, change = '') {
  const { default: spells } = await import('../data/srd/spells.json', { with: { type: 'json' } });
  const skills = [
    'exert',
    'heal',
    'know',
    'lead',
    'notice',
    'perform',
    'pray',
    'punch',
    'ride',
    'shoot',
    'sneak',
    'stab',
    'survive',
    'convince',
    'trade',
  ];
  const more = spells.filter((s) => s.tradition === 'high-magic').slice(5, 21);
  await beginWith(
    page,
    `const more = ${JSON.stringify(more.map((s) => s.id))};
     const skills = ${JSON.stringify(skills)}; ${HEAVY} ${change}`,
  );
}

async function openScreen(page: Page, name: string) {
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name, exact: true }).last().click();
}

/** Every tab of a long sheet and of a Skinshifter's, on the characters screen and in the popup. */
export async function walkCharacters(page: Page): Promise<void> {
  await beginHeavy(page);
  await openScreen(page, 'Characters');
  await pickMember(page, 'Telwin');
  expect(await tabNames(sheetTabs(page))).toEqual(['Summary', 'Skills and foci', 'Magic', 'Gear']);
  await walkTabs(page, 'characters: a mage', sheetTabs(page), sheet(page));
  await pickMember(page, 'Wildera');
  await pickTab(sheetTabs(page), 'Forms');
  await expectNoScrollPaged(page, 'characters: forms', sheet(page));
  // Without forms of their own, the next member's sheet is back on its summary.
  await pickMember(page, 'Hroswitha the Unforgiven');
  await expect(sheet(page).locator('.character-heading')).toBeVisible();
  await expectNoScrollPaged(page, 'characters: a long name', sheet(page));

  const mage = await page.evaluate((key) => {
    const save = JSON.parse(localStorage.getItem(key) as string);
    return save.members.find((x: { character: { name: string } }) => x.character.name === 'Telwin')
      .character;
  }, WORLD_KEY);
  await page.goto('/#/builder');
  await page.getByLabel('Import character files').setInputFiles({
    name: 'telwin.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(mage)),
  });
  // The starter party's own Telwin is on the list too, at 1st level.
  await page
    .getByRole('listitem')
    .filter({ hasText: 'Telwin, level 10' })
    .getByRole('button', { name: "Telwin's sheet" })
    .click();
  const popup = page.getByRole('dialog', { name: "Telwin's sheet" });
  await expect(popup).toBeVisible();
  await walkTabs(page, 'the sheet popup', sheetTabs(page), popup);
}

/** Eight to place, the party beside them or behind a tab, then a dose of Tabula Rasa. */
export async function walkFormation(page: Page): Promise<void> {
  await beginHeavy(page, dose);
  await openScreen(page, 'Formation');
  const tabs = page.getByRole('tab');
  const slots = page.getByRole('region', { name: 'Formation' });
  await expect(slots).toBeVisible();
  await expectNoScrollPaged(page, 'formation', slots);
  if (await tabs.count()) await tabs.filter({ hasText: 'Party' }).click();
  const party = page.getByRole('region', { name: 'Party' });
  await expect(party.getByRole('listitem')).toHaveCount(8);
  await expectNoScrollPaged(page, 'formation: the party', party);
  await page.getByRole('button', { name: 'Back to the map' }).click();

  const potions = await openWindow(page, 'Potions');
  await potions
    .getByRole('group', { name: 'Tabula Rasa' })
    .getByRole('button', { name: 'Drink' })
    .first()
    .click();
  const popup = page.getByRole('dialog', { name: /^Tabula Rasa/ });
  await expect(popup).toBeVisible();
  const rasa = popup.locator('.tabs-fit');
  await expect(rasa).toBeVisible();
  // Warned about first, then every pick laid out.
  await expectNoScroll(page, 'Tabula Rasa: as it opens');
  await popup.getByRole('combobox', { name: 'Learning pick 1' }).selectOption({ index: 2 });
  await popup.getByRole('combobox', { name: 'Learning pick 2' }).selectOption({ index: 3 });
  await walkTabs(page, 'Tabula Rasa', rasa, popup);
}
