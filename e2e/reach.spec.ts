import { expect, test, type Page } from '@playwright/test';
import defaults from '../data/content/settings-defaults.json' with { type: 'json' };
import { edit } from './barrow.ts';
import { beginWith, PACKS } from './inventory.ts';
import { audit } from './walk/audit.ts';

// Presentation F8a: what a player couldn't read or reach, or lost their place on, at the size it
// failed. e2e/walk/ looks for more of the same over a whole campaign.
test.use({ hasTouch: true, isMobile: true });

const large = (page: Page) =>
  page.addInitScript(
    (s) => localStorage.setItem('wastes-crawler.settings', s),
    JSON.stringify({ ...defaults.settings, textSize: 'large' }),
  );
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const strip = (page: Page) => page.getByRole('region', { name: 'Party' });

/** Two more members, and everyone with two-digit numbers. */
const EIGHT = `
  for (const i of [1, 2]) {
    const m = structuredClone(save.members[i]);
    m.id = 'extra-' + i;
    m.character.id = 'char-0000001' + i;
    m.character.name = 'Extra ' + i;
    Object.assign(m, { row: i - 1, column: 3 });
    save.members.push(m);
  }
  for (const m of save.members) Object.assign(m.character.hp, { current: 11, max: 12 });`;
const TRAP = `
  Object.assign(save, { position: { col: 5, row: 10 }, dungeon: { ...save.dungeon,
    level: 'barrow-upper', at: { x: 4, y: 7 }, facing: 'n',
    traps: { 'barrow-upper': { '4,6': 'noticed' } } } });`;
const FOES = `
  save.bestiary = ['barrow-rat', 'gnawing-dead'];
  save.encounter = { enemies: [['barrow-rat', 'barrow-rat'], ['gnawing-dead']], nature: 'hostile',
    reaction: 'expected', parleyed: false, captive: null, offer: null, quest: null, hostile: true,
    spotted: true, text: 'The dead bar the way.' };`;

test('has every way on from the title in reach on a short phone on its side', async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 });
  for (const size of ['normal', 'large']) {
    if (size === 'large') await large(page);
    await page.goto('/#/title');
    await page.reload();
    await expect(page.getByRole('link', { name: 'About' })).toBeVisible();
    expect(await audit(page), size).toEqual([]);
  }
});

for (const [width, height, text, change, rows] of [
  [568, 320, 'normal', '', 2],
  [667, 375, 'normal', EIGHT, 2],
  [320, 568, 'large', '', 3],
  [568, 320, 'large', EIGHT, 1],
] as const)
  test(`keeps the party's numbers on their cards at ${width}x${height}, ${text} text, ${change ? 8 : 6} members`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    if (text === 'large') await large(page);
    await beginWith(page, change);
    const cards = strip(page).getByRole('listitem');
    const tops = await cards.evaluateAll((all) => all.map((li) => (li as HTMLElement).offsetTop));
    if (rows === 1) await expect(page.locator('.exploration-party')).toHaveClass(/\bfaces\b/);
    expect(new Set(tops).size).toBeGreaterThanOrEqual(rows);
    expect(await audit(page), 'the map').toEqual([]);
    // The tightest the dungeon gets: three actions and a warning under the view.
    await edit(page, `save.position = { col: 5, row: 10 };`);
    await button(page, 'Enter The Old Barrow').click();
    await edit(page, TRAP);
    await button(page, 'Forward').click();
    await expect(page.getByRole('button', { name: /^Disarm/ })).toBeVisible();
    expect(await audit(page), 'the dungeon').toEqual([]);
    const view = await page.getByRole('img', { name: 'Dungeon view' }).boundingBox();
    expect(view?.height).toBeGreaterThan(40);
    // Foes the party knows fill the encounter, and its choices stay on the screen.
    await edit(page, FOES);
    await expect(page.getByRole('region', { name: 'Known foes' })).toBeVisible();
    expect(await audit(page), 'the encounter').toEqual([]);
  });

for (const [width, height, text, faces] of [
  [320, 568, 'normal', false],
  [320, 568, 'large', false],
  [568, 320, 'normal', false],
  [568, 320, 'large', true],
  [667, 375, 'normal', false],
  [667, 375, 'large', true],
] as const)
  test(`keeps the Frail mark on a ${faces ? 'face' : 'card'} with the longest numbers at ${width}x${height}, ${text} text`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    if (text === 'large') await large(page);
    await beginWith(
      page,
      `for (const m of save.members) {
        Object.assign(m.character.hp, { current: 98, max: 99 });
        m.character.strain.value = 10;
      }
      save.members[2].frail = true;`,
    );
    const card = strip(page).getByRole('listitem').nth(2);
    await expect(page.locator('.exploration-party.faces')).toHaveCount(faces ? 1 : 0);
    await expect(card.locator('.face-mark')).toBeVisible({ visible: faces });
    // The row of faces marks it with a "!", and leaves the name to screen readers.
    const marks = faces ? '.character-portrait, .face-mark' : 'strong, .frail-mark > [aria-hidden]';
    const past = await card.evaluate((li, marks) => {
      const [box, ...parts] = [li, ...li.querySelectorAll(marks)];
      const [left, right] = [box?.getBoundingClientRect().left, box?.getBoundingClientRect().right];
      return parts.map((el) => {
        const r = el.getBoundingClientRect();
        return Math.round(Math.max(0, r.right - Number(right), Number(left) - r.left));
      });
    }, marks);
    expect(past).toEqual([0, 0]);
    expect(await audit(page)).toEqual([]);
  });

test('goes back to the button that opened the plan', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await beginWith(page, '');
  const plan = button(page, 'Plan');
  await plan.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Quarter plan' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(plan).toBeFocused();
});

test('goes back to the card or the menu that opened a screen of the party’s', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await beginWith(page, '');
  const card = button(page, "Open Telwin's character sheet");
  await card.focus();
  await page.keyboard.press('Enter');
  await button(page, 'Inventory').click();
  await button(page, 'Back to the map').click();
  await expect(card).toBeFocused();

  await button(page, 'Menu').click();
  await button(page, 'Formation').click();
  await button(page, 'Back to the map').click();
  await expect(button(page, 'Menu')).toBeFocused();
});

test('stays on the page the browser’s own search turned to', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await beginWith(page, PACKS);
  await button(page, 'Menu').click();
  await button(page, 'Inventory').click();
  const box = page.locator('.pages-box');
  await box.locator('.item-head').first().focus();
  // Find-in-page scrolls the box and leaves the focus where it was.
  await box.evaluate((el) => (el.scrollLeft = el.clientWidth));
  const second = page.getByText(/^2 of /);
  await expect(second).toBeVisible();
  await expect(box).toBeFocused();
  await page.setViewportSize({ width: 320, height: 560 });
  await page.setViewportSize({ width: 320, height: 568 });
  await expect(second).toBeVisible();
});

test('keeps a town’s answer in sight of the button that was pressed', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await beginWith(page, 'save.purse = 0;');
  await button(page, 'Visit Rubblegate').click();
  const message = page.locator('.town-message');
  for (const [tab, buy] of [
    ['Stable', /^Buy \(/],
    ['Shop', /^Buy$/],
    ['Workshop', /^Buy the workshop/],
  ] as const) {
    await page.getByRole('tab', { name: tab, exact: true }).click();
    await expect(message).toBeEmpty();
    if (tab === 'Shop')
      await page.getByRole('combobox', { name: 'Item' }).selectOption({ index: 5 });
    await page.getByRole('button', { name: buy }).last().click();
    await expect(message, tab).toContainText('crowns');
    await expect(message, tab).toBeInViewport({ ratio: 1 });
    expect(await audit(page), tab).toEqual([]);
  }
});

for (const [width, height, size] of [
  [320, 568, 'normal'],
  [320, 568, 'large'],
  [568, 320, 'normal'],
  [568, 320, 'large'],
] as const)
  test(`never tabs to a town button under the bar or the answer at ${width}x${height}, ${size} text`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    if (size === 'large') await large(page);
    await beginWith(page, 'save.purse = 0;');
    await button(page, 'Visit Rubblegate').click();
    const message = page.locator('.town-message');
    /** What is pinned over the control in hand, and by how much. */
    const hidden = () =>
      page.evaluate(() => {
        const el = document.activeElement as HTMLElement;
        const bar = document.querySelector('.world-bar') as HTMLElement;
        const answer = document.querySelector('.town-message') as HTMLElement;
        if (!el.closest('.town') || el.matches('.town') || bar.contains(el)) return null;
        const [at, top, foot] = [el, bar, answer].map((e) => e.getBoundingClientRect()) as [
          DOMRect,
          DOMRect,
          DOMRect,
        ];
        const name = el.ariaLabel ?? el.textContent;
        const over = getComputedStyle(bar).position === 'sticky' ? top.bottom - at.top : 0;
        if (over > 1) return `the bar, ${Math.round(over)}px of ${name}`;
        const under = answer.textContent ? at.bottom - foot.top : 0;
        return under > 1 ? `the answer, ${Math.round(under)}px of ${name}` : null;
      });
    for (const tab of ['Stable', 'Shop']) {
      await page.getByRole('tab', { name: tab, exact: true }).click();
      await expect(message).toBeEmpty();
      const last = page.getByRole('button', { name: /^Buy( \(.*)?$/ }).last();
      const found: (string | null)[] = [];
      do {
        await page.keyboard.press('Tab');
        found.push(await hidden());
      } while (!(await last.evaluate((el) => el === document.activeElement)));
      // The answer comes up beside the button that asked for it, then stays for the rest.
      await page.keyboard.press('Enter');
      await expect(message).toContainText('crowns');
      await expect.poll(hidden, tab).toBeNull();
      for (const key of ['Tab', 'Shift+Tab'])
        for (let i = 0; i < 45; i++) {
          await page.keyboard.press(key);
          found.push(await hidden());
        }
      await expect(message).toContainText('crowns');
      expect([...new Set(found)].filter(Boolean), tab).toEqual([]);
    }
  });

test('has room for every town button beside an answer in large text', async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 });
  await large(page);
  await beginWith(page, 'save.purse = 0;');
  await button(page, 'Visit Rubblegate').click();
  await page.getByRole('tab', { name: 'Stable' }).click();
  await page
    .getByRole('button', { name: /^Buy \(/ })
    .last()
    .click();
  await expect(page.locator('.town-message')).toBeInViewport({ ratio: 1 });
  expect(await audit(page)).toEqual([]);
});

test('keeps the level editor on the page in large text', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await large(page);
  await page.goto('/#/editor');
  await expect(page.getByLabel('Import dungeons')).toBeVisible();
  expect(await audit(page)).toEqual([]);
});
