import { expect, test, type Locator, type Page } from '@playwright/test';
import defaults from '../data/content/settings-defaults.json' with { type: 'json' };
import { edit } from './barrow.ts';
import { pack } from './fight-harness.ts';
import { line, openInventory, openLine } from './inventory.ts';

// Presentation F7a: the same face on the strip, the sheet, the Formation screen and in a fight.
const pixels = (portrait: Locator) => portrait.getAttribute('src');
const party = (page: Page) => page.getByRole('region', { name: 'Party' });
const card = (page: Page, name: string) =>
  party(page).getByRole('listitem').filter({ hasText: name });
const face = (page: Page, name: string) => pixels(card(page, name).locator('.character-portrait'));
const open = async (page: Page, screen: string) => {
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: screen, exact: true }).last().click();
};
const back = (page: Page) => page.getByRole('button', { name: 'Back to the map' }).click();
const member = (name: string) =>
  `const m = save.members.find((x) => x.character.name === '${name}');`;

const ARMOR = 'Cuirass and Greaves';

async function begin(page: Page) {
  await page.goto('/#/world/starters');
  await page.getByRole('button', { name: 'Begin the journey' }).click();
  await expect(party(page).locator('.character-portrait')).toHaveCount(6);
}

/** The face on a member's sheet, which the strip's button opens. */
async function sheetFace(page: Page, name: string) {
  await page.getByRole('button', { name: `Open ${name}'s character sheet` }).click();
  await expect(page.getByTestId('character-sheet')).toContainText(name);
  const seen = await pixels(page.locator('.character-heading .character-portrait'));
  await back(page);
  return seen;
}

/** Wears or stows a member's armor on the Inventory screen. */
async function carry(page: Page, name: string, item: string, how: 'Wear' | 'Stow') {
  await openInventory(page, name);
  await openLine(page, item);
  await line(page, item).getByRole('button', { name: how, exact: true }).click();
  await expect(line(page, item)).toContainText(how === 'Wear' ? 'worn' : 'stowed');
  await back(page);
}

test('keeps a face through its sheet, gear, wounds, a new formation and a reload', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await begin(page);
  await expect(party(page)).toHaveScreenshot('strip-desktop.png');
  const original = await face(page, 'Marsan');
  expect(await sheetFace(page, 'Marsan')).toBe(original);

  await carry(page, 'Marsan', ARMOR, 'Stow');
  const bare = await face(page, 'Marsan');
  expect(bare).not.toBe(original);
  expect(await sheetFace(page, 'Marsan')).toBe(bare);
  await carry(page, 'Marsan', ARMOR, 'Wear');
  expect(await face(page, 'Marsan')).toBe(original);

  const seen = new Set([original, bare]);
  for (const hp of [4, 2, 0]) {
    await edit(page, `${member('Marsan')} m.character.hp.current = ${hp}; m.dead = ${hp === 0};`);
    seen.add(await face(page, 'Marsan'));
  }
  await edit(
    page,
    `${member('Marsan')} m.character.hp.current = 8; m.dead = false; m.frail = true;`,
  );
  seen.add(await face(page, 'Marsan'));
  expect(seen.size).toBe(6);
  await page.getByRole('button', { name: "Open Marsan's character sheet" }).click();
  const heading = page.locator('.character-heading');
  await expect(heading).toContainText('Frail');
  await expect(heading).toHaveScreenshot('sheet-frail.png');
  await back(page);

  // Healed, at the other end of the party, beside a new member just like them but for the ID.
  await edit(
    page,
    `${member('Marsan')} m.frail = false;
     const twin = structuredClone(m);
     twin.id = 'twin';
     twin.character.id = 'char-00000001';
     twin.character.name = 'Twin';
     twin.row = 1;
     twin.column = 3;
     save.members = [...save.members.filter((x) => x !== m), twin, m];`,
  );
  await expect(party(page).getByRole('listitem').last()).toContainText('Marsan');
  expect(await face(page, 'Marsan')).toBe(original);
  expect(await face(page, 'Twin')).not.toBe(original);
  await open(page, 'Formation');
  expect(await face(page, 'Marsan')).toBe(original);
  await expect(party(page).locator('.character-portrait')).toHaveCount(7);
});

/** Eight fighters, hurt and Frail, against nine foes. */
const CROWD = `
  save.position = { col: 5, row: 10 };
  save.visited.push('4,9', '5,10');
  save.rng = [1, 2, 3, 4];
  for (const [i, name] of ['Hroswitha', 'Bo'].entries()) {
    const m = structuredClone(save.members[i + 1]);
    m.id = 'extra-' + i;
    m.character.id = 'char-0000001' + i;
    m.character.name = name;
    save.members.push(m);
  }
  save.members.forEach((m, i) => {
    m.row = Math.floor(i / 4);
    m.column = i % 4;
    if (i > 0) m.character.hp.current = Math.max(1, Math.floor(m.character.hp.max / (i % 2 ? 2 : 4)));
    if (i === 3) m.frail = true;
  });`;
const AMBUSH = `
  save.encounter = {
    enemies: [Array(8).fill('beastman-trooper'), ['predator-beastman']],
    nature: 'hostile', reaction: 'expected', parleyed: false, captive: null, offer: null,
    quest: null, hostile: true, spotted: false, text: 'Beastmen.',
  };`;

for (const [name, width, height] of [
  ['desktop', 1280, 720],
  ['phone', 320, 568],
] as const)
  test(`shows a full party on its cards and the fighter whose turn it is, on a ${name}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await begin(page);
    await edit(page, CROWD);
    await expect(party(page).locator('.character-portrait')).toHaveCount(8);
    await expect(party(page)).toHaveScreenshot(`strip-full-${name}.png`);
    // No name is cut short, and the page still fits the window.
    expect(
      await page.evaluate(() => ({
        cut: [...document.querySelectorAll('.party-strip strong')]
          .filter((el) => el.scrollWidth > el.clientWidth)
          .map((el) => el.textContent),
        scrolls: document.documentElement.scrollHeight > innerHeight,
      })),
    ).toEqual({ cut: [], scrolls: false });
    const names = await party(page).locator('strong').allTextContents();
    const faces = new Map<string, string | null>();
    for (const who of names) faces.set(who, await face(page, who));
    expect(new Set(faces.values()).size).toBe(8);

    await edit(page, AMBUSH);
    await page.getByRole('button', { name: 'Fight', exact: true }).click();
    const orders = page.getByRole('region', { name: 'Commands' });
    const turn = orders.getByRole('heading', { level: 3 });
    const acting = async () => (await turn.innerText()).replace(/’s turn$/i, '');
    const drawn = orders.locator('.character-portrait');
    const first = await acting();
    const known = [...faces].find(([who]) => who.toLowerCase() === first.toLowerCase());
    await expect(drawn).toHaveAttribute('aria-hidden', 'true');
    expect(await pixels(drawn)).toBe(known?.[1]);
    await expect(orders.locator('.log-head')).toHaveScreenshot(`turn-${name}.png`);

    // An order still shows whom it reaches, and its result.
    const attack = page.locator('.cmd.attack').first();
    await attack.scrollIntoViewIfNeeded();
    await expect(attack).toBeInViewport({ ratio: 1 });
    const lines = page.getByRole('region', { name: 'Battle log' }).getByRole('listitem');
    const before = await lines.allTextContents();
    await attack.click();
    await expect(page.locator('.far .target').first()).toBeVisible();
    await page.locator('.aim-choice').first().click();
    await page.locator('.aim-confirm').click();
    await expect.poll(() => lines.allTextContents()).not.toEqual(before);
    await expect.poll(acting).not.toBe(first);
    const next = await acting();
    const other = [...faces].find(([who]) => who.toLowerCase() === next.toLowerCase());
    expect(other).toBeDefined();
    expect(await pixels(drawn)).toBe(other?.[1]);
  });

test('shows the acting fighter’s HP in the fight, not on their saved sheet', async ({ page }) => {
  const body = await pack('e2e/harness/fight-targets.tsx');
  await page.route('**/targets', (route) => route.fulfill({ contentType: 'text/html', body }));
  await page.goto('/targets#hurt');
  const drawn = page.locator('.commands .character-portrait');
  await expect(drawn).toHaveCount(1);
  const saved = () =>
    page.evaluate(() => {
      dispatchEvent(new Event('read-turn'));
      return JSON.parse(document.body.dataset.saved ?? '') as { max: number; current: number };
    });
  /** The face once the fighter is at this share of their HP, seen after opening an order. */
  const at = async (share: number) => {
    await page.evaluate((detail) => dispatchEvent(new CustomEvent('wound', { detail })), share);
    await page.locator('.cmd.attack').first().click();
    await page.keyboard.press('Backspace');
    await expect(page.locator('.cmd.attack').first()).toBeVisible();
    const { max, current } = await saved();
    expect(current).toBe(max);
    return pixels(drawn);
  };
  const well = await pixels(drawn);
  const [half, quarter] = [await at(0.5), await at(0.25)];
  expect(new Set([well, half, quarter]).size).toBe(3);
  expect(await at(1)).toBe(well);
});

test('keeps large text large in the strip, with every name whole', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await begin(page);
  /** The smallest name and numbers on the cards, the strip's height and any names cut short. */
  const strip = async (textSize: string, change = '') => {
    await page.evaluate((s) => localStorage.setItem('wastes-crawler.settings', JSON.stringify(s)), {
      ...defaults.settings,
      textSize,
    });
    await edit(page, change);
    await expect(party(page).getByRole('listitem').first()).toBeVisible();
    return page.evaluate(() => {
      const all = (part: string) => [...document.querySelectorAll('.party-strip ' + part)];
      const smallest = (part: string) =>
        Math.min(...all(part).map((el) => parseFloat(getComputedStyle(el).fontSize)));
      return {
        name: smallest('strong'),
        numbers: smallest('.slot-stats'),
        height: document.querySelector('.party-strip')?.clientHeight ?? 0,
        cut: all('strong').filter((el) => el.scrollWidth > el.clientWidth).length,
        scrolls: document.documentElement.scrollHeight > innerHeight,
      };
    });
  };
  const [normal, large] = [await strip('normal'), await strip('large')];
  // As large as the strip's text was before it had faces: 0.9 and 0.8 of large text's 19px.
  expect(large.name).toBeCloseTo(17.1);
  expect(large.numbers).toBeCloseTo(15.2);
  expect(large).toMatchObject({ cut: 0, scrolls: false });
  expect(large.height - normal.height).toBeLessThanOrEqual(2);
  // Eight cards across are too narrow for that, but still get larger text.
  await page.setViewportSize({ width: 1280, height: 720 });
  const crowded = await strip('normal', CROWD);
  const crowdedLarge = await strip('large');
  expect(crowdedLarge.name).toBeGreaterThan(crowded.name);
  expect(crowdedLarge.numbers).toBeGreaterThan(crowded.numbers);
  expect(crowdedLarge).toMatchObject({ cut: 0, scrolls: false });
});
