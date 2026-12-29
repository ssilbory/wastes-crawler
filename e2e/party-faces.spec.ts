import { expect, test, type Page } from '@playwright/test';
import { edit } from './barrow.ts';
import { beginWith } from './inventory.ts';
import { largeText } from './settings.ts';
import { audit } from './walk/audit.ts';

// Presentation F8a: where the party's cards don't fit, everyone shares one row of faces.
test.use({ hasTouch: true, isMobile: true });

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: true });
const footer = (page: Page) => page.locator('footer.exploration-party');
const cards = (page: Page) => page.getByRole('region', { name: 'Party' }).getByRole('listitem');

/** Eight members: one Frail and poisoned, one dead, the last hungry. */
const EIGHT = `
  for (const i of [1, 2]) {
    const m = structuredClone(save.members[i]);
    m.id = 'extra-' + i;
    m.character.id = 'char-0000001' + i;
    m.character.name = 'Extra ' + i;
    Object.assign(m, { row: i - 1, column: 3 });
    save.members.push(m);
  }
  Object.assign(save.members[0], { frail: true, sleepless: true });
  save.members[1].dead = true;
  save.members[7].hungry = true;`;
const TRAP = `
  Object.assign(save, { position: { col: 5, row: 10 }, dungeon: { ...save.dungeon,
    level: 'barrow-upper', at: { x: 4, y: 7 }, facing: 'n',
    traps: { 'barrow-upper': { '4,6': 'noticed' } } } });`;
const FOES = `
  save.bestiary = ['barrow-rat', 'gnawing-dead'];
  save.encounter = { enemies: [['barrow-rat', 'barrow-rat'], ['gnawing-dead']], nature: 'hostile',
    reaction: 'expected', parleyed: false, captive: null, offer: null, quest: null, hostile: true,
    spotted: true, text: 'The dead bar the way.' };`;

/** One row of whole cards, nothing scrolling, and everything a full card says still there. */
async function faces(page: Page, where: string, width: number) {
  await expect(footer(page), where).toHaveClass(/\bfaces\b/);
  const boxes = await cards(page).evaluateAll((all) =>
    all.map((li) => {
      const r = li.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, width: r.width, height: r.height };
    }),
  );
  expect(boxes, where).toHaveLength(8);
  expect(new Set(boxes.map((b) => b.top)).size, where).toBe(1);
  // Eight across 320 pixels leave each 35.
  const least = width < 400 ? 34 : 44;
  for (const b of boxes) {
    expect(b.width, where).toBeGreaterThanOrEqual(least);
    expect(b.height, where).toBeGreaterThanOrEqual(44);
    expect(b.bottom, where).toBeLessThanOrEqual(page.viewportSize()?.height ?? 0);
  }
  expect(
    await footer(page).evaluate((el) =>
      [el, ...el.querySelectorAll('*')]
        .filter((e) => /auto|scroll/.test(getComputedStyle(e).overflowY))
        .map((e) => e.className),
    ),
    where,
  ).toEqual([]);
  for (const part of ['.character-portrait', '.hp-bar'])
    for (const i of [0, 7])
      await expect(cards(page).nth(i).locator(part), where).toBeInViewport({ ratio: 1 });
  await expect(footer(page)).toMatchAriaSnapshot(`
    - listitem:
      - strong: Gretar
      - text: /HP \\d+\\/\\d+ · Str \\d+\\/\\d+ Frail Sleepless/
  `);
  for (const [i, marked] of [
    [0, 1],
    [1, 0],
    [2, 0],
    [7, 1],
  ] as const)
    await expect(cards(page).nth(i).locator('.face-mark:visible'), where).toHaveCount(marked);
  expect(await audit(page), where).toEqual([]);
}

for (const [width, height, big] of [
  [568, 320, false],
  [568, 320, true],
  [320, 568, true],
] as const)
  test(`fits eight in one row at a trap and an encounter at ${width}x${height}, ${big ? 'large' : 'normal'} text`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    if (big) await largeText(page);
    await beginWith(page, `${EIGHT} save.position = { col: 5, row: 10 };`);
    await button(page, 'Enter The Old Barrow').click();
    await edit(page, TRAP);
    await button(page, 'Forward').click();
    await expect(button(page, /^Disarm/)).toBeVisible();
    await faces(page, 'the trap', width);
    const view = await page.getByRole('img', { name: 'Dungeon view' }).boundingBox();
    expect(view?.height).toBeGreaterThanOrEqual(48);

    // The sheet names what the mark stands for.
    await button(page, "Open Gretar's character sheet").tap();
    await expect(page.locator('.character-state')).toHaveText('Frail · Sleepless');
    await button(page, 'Back to the dungeon').tap();

    await edit(page, FOES);
    await expect(page.getByRole('region', { name: 'Known foes' })).toBeVisible();
    await faces(page, 'the encounter', width);

    // Full cards come back with the room for them.
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(footer(page)).not.toHaveClass(/\bfaces\b/);
    await expect(cards(page).first().locator('strong')).toBeInViewport({ ratio: 1 });
  });

for (const big of [false, true])
  test(`has every control in reach in a window too short to hold them, ${big ? 'large' : 'normal'} text`, async ({
    page,
  }) => {
    if (big) await largeText(page);
    const sizes = [
      [480, 270],
      [568, 280],
      [800, 280],
      [320, 480],
    ] as const;
    const reached = async (where: string) => {
      for (const [width, height] of sizes) {
        await page.setViewportSize({ width, height });
        // Eight cards' numbers are close on a wide one; only what can be pressed counts here.
        const lost = (await audit(page)).filter((p) => /^(out of reach|runs off|page is)/.test(p));
        expect(lost, `${where} at ${width}x${height}`).toEqual([]);
      }
      // The smallest windows it is made for keep the page still.
      for (const [width, height] of [
        [568, 320],
        [320, 568],
      ] as const) {
        await page.setViewportSize({ width, height });
        await expect(page.locator('.world'), where).toHaveCSS('overflow-y', 'hidden');
      }
    };
    await beginWith(page, `${EIGHT} save.position = { col: 5, row: 10 };`);
    await reached('the map');
    await button(page, 'Enter The Old Barrow').click();
    await edit(page, TRAP);
    await button(page, 'Forward').click();
    await expect(button(page, /^Disarm/)).toBeVisible();
    await reached('the trap');
    await edit(page, FOES);
    await expect(page.getByRole('region', { name: 'Known foes' })).toBeVisible();
    await reached('the encounter');
  });

/** Whether each card's numbers, and its Frail mark, stay on the card at a size that can be read. */
const numbersFit = (page: Page, least: number) =>
  footer(page).evaluate((el, smallest) => {
    if (el.classList.contains('faces')) return [];
    return [...el.querySelectorAll('li')].flatMap((li) => {
      const card = li.getBoundingClientRect();
      const stats = li.querySelector('.slot-stats') as HTMLElement;
      const size = parseFloat(getComputedStyle(stats).fontSize);
      const past = [...stats.childNodes, li.querySelector('.frail-mark > [aria-hidden]')]
        .filter((n) => n?.textContent && !(n as Element).matches?.('.frail-mark'))
        .map((n) => {
          const range = document.createRange();
          range.selectNodeContents(n as Node);
          return Math.round(range.getBoundingClientRect().right - card.right);
        });
      const over = Math.max(...past);
      return !past.length || over > 0 || size < smallest
        ? [`${over}px past its card at ${size}px`]
        : [];
    });
  }, least);

for (const big of [false, true])
  test(`keeps eight members' numbers on their cards in a wide, short window, ${big ? 'large' : 'normal'} text`, async ({
    page,
  }) => {
    if (big) await largeText(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await beginWith(
      page,
      `${EIGHT} save.position = { col: 5, row: 10 };
       Object.assign(save.members[2].character.hp, { current: 45, max: 45 });`,
    );
    const fits = async (where: string) => {
      for (const width of [768, 800, 900, 1024])
        for (const height of [280, 300, 340, 500, 640]) {
          await page.setViewportSize({ width, height });
          await expect
            .poll(() => numbersFit(page, big ? 13 : 11), `${where} at ${width}x${height}`)
            .toEqual([]);
        }
    };
    await fits('the map');
    // Where there is room for them, they are cards and not only faces.
    await page.setViewportSize({ width: 900, height: 500 });
    await expect(footer(page)).not.toHaveClass(/\bfaces\b/);
    if (!big) {
      await page.setViewportSize({ width: 800, height: 340 });
      await expect(footer(page)).not.toHaveClass(/\bfaces\b/);
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    await button(page, 'Enter The Old Barrow').click();
    await expect(page.getByRole('img', { name: 'Dungeon view' })).toBeVisible();
    await fits('the dungeon');
  });
