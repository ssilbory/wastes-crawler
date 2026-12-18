import { expect, test, type Page } from '@playwright/test';
import { build } from 'vite';
import type { Harness } from './harness/pieces.tsx';
import { steadyLoads } from './steady-loads.ts';

test.beforeEach(({ page }) => steadyLoads(page));

// The pager, the log that follows its newest line, and a popup around a pager, on a page of their
// own: no screen shows them yet, and Vitest has no browser to measure rows in.
const STYLE = '#column { display: flex; height: 300px; width: 300px; } main { padding: 10px; }';
let files: Map<string, string>;

test.beforeAll(async () => {
  const built = await build({
    configFile: false,
    logLevel: 'error',
    oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
    build: {
      write: false,
      rollupOptions: { input: 'e2e/harness/pieces.tsx' },
    },
  });
  const output = [built].flat().flatMap((b) => ('output' in b ? b.output : []));
  files = new Map(
    output.map((f) => [
      f.fileName.endsWith('.css') ? 'pieces.css' : 'pieces.js',
      f.type === 'chunk' ? f.code : String(f.source),
    ]),
  );
});

test.beforeEach(async ({ page }) => {
  // A fresh document, which has the touch events that `hasTouch` turns on.
  await page.goto('about:blank');
  await page.setContent(`<style>${files.get('pieces.css')}${STYLE}</style>`);
  await page.addScriptTag({ type: 'module', content: files.get('pieces.js') ?? '' });
  await expect(page.getByRole('listbox', { name: 'Stock' })).toBeVisible();
});

const tell = <K extends keyof Harness>(page: Page, name: K, ...args: string[]) =>
  page.evaluate(
    ([k, rest]) => {
      const { harness } = globalThis as unknown as { harness: Harness };
      (harness[k as K] as (...a: string[]) => void)(...(rest as string[]));
    },
    [name, args] as const,
  );
const rows = (page: Page) => page.getByRole('listbox', { name: 'Stock' }).getByRole('option');
const row = (page: Page, name: string) =>
  page.getByRole('option', { name: new RegExp(`\\. ${name}$`) });

/** Sets a style and asks for a frame: WebKit can put off telling a ResizeObserver until the next. */
const restyle = (page: Page, selector: string, name: 'height' | 'fontSize', value: string) =>
  page.locator(selector).evaluate(
    (el: HTMLElement, [k, v]) => {
      el.style[k] = v;
      return new Promise((done) => requestAnimationFrame(done));
    },
    [name, value] as const,
  );

/** No row is cut off at the foot of the list, and another would not have fitted. */
async function expectFull(page: Page) {
  const room = await page.getByRole('listbox', { name: 'Stock' }).evaluate((list) => {
    const last = list.lastElementChild as HTMLElement;
    return list.getBoundingClientRect().bottom - last.getBoundingClientRect().bottom;
  });
  expect(room).toBeGreaterThanOrEqual(-0.5);
  expect(room).toBeLessThan(40);
}

test('fits whole rows to the box, and again when the box or the text changes', async ({ page }) => {
  await expectFull(page);
  const before = await rows(page).count();
  await restyle(page, '#column', 'height', '420px');
  await expect.poll(() => rows(page).count()).toBeGreaterThan(before);
  await expectFull(page);
  const tall = await rows(page).count();
  await restyle(page, 'html', 'fontSize', '24px');
  await expect.poll(() => rows(page).count()).toBeLessThan(tall);
  await expectFull(page);
});

test('keeps the picked row in view when the page size changes', async ({ page }) => {
  const size = await rows(page).count();
  await page.getByRole('button', { name: 'Next' }).click();
  await row(page, `Item ${size + 3}`).click();
  await expect(page.getByText(`Picked: Item ${size + 3}`)).toBeVisible();
  await restyle(page, '#column', 'height', '200px');
  await expect.poll(() => rows(page).count()).toBeLessThan(size);
  await expect(row(page, `Item ${size + 3}`)).toHaveAttribute('aria-selected', 'true');
});

test('moves by keys, with one Tab stop for the rows', async ({ page }) => {
  const size = await rows(page).count();
  await page.getByRole('searchbox', { name: 'Filter' }).focus();
  await page.keyboard.press('Tab');
  await expect(row(page, 'Item 1')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(row(page, 'Item 2')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Picked: Item 2')).toBeVisible();
  await page.keyboard.press('PageDown');
  await expect(row(page, `Item ${size + 2}`)).toBeFocused();
  await page.keyboard.press('End');
  await expect(row(page, 'Item 40')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(row(page, 'Item 40')).toBeFocused();
  await page.keyboard.press('Home');
  await expect(row(page, 'Item 1')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Prev' })).toBeFocused();
});

test('keeps focus on Next through the last page', async ({ page }) => {
  const next = page.getByRole('button', { name: 'Next' });
  await next.focus();
  const pages = Number((await page.getByText(/^1 of \d+$/).innerText()).split(' ').at(-1));
  for (let i = 1; i <= pages; i += 1) await page.keyboard.press('Enter');
  await expect(page.getByText(`${pages} of ${pages}`)).toBeVisible();
  await expect(next).toHaveAttribute('aria-disabled', 'true');
  await expect(next).toBeFocused();
});

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true });

  test('turns a page by a sideways swipe, which picks no row', async ({ page }) => {
    /** Drags over the list from one point to others; says whether the tap that follows is stopped. */
    const drag = (on: string, dx: number, dy: number, fingers = 1) =>
      page.evaluate(
        ([selector, x, y, count]) => {
          const el = document.querySelector(selector) as Element;
          const touch = (name: string, at: object[], changed: object[]) => {
            const e = new Event(name, { bubbles: true, cancelable: true });
            Object.assign(e, { touches: at, changedTouches: changed });
            return !el.dispatchEvent(e);
          };
          const from = { clientX: 200, clientY: 200 };
          touch('touchstart', Array(count).fill(from), [from]);
          return touch('touchend', [], [{ clientX: 200 + x, clientY: 200 + y }]);
        },
        [on, dx, dy, fingers] as const,
      );
    const at = (n: number) => expect(page.getByText(new RegExp(`^${n} of `))).toBeVisible();
    expect(await drag('.pager-row', -120, 15)).toBe(true);
    await at(2);
    expect(await drag('.pager-row', 120, 15)).toBe(true);
    await at(1);
    // Short, steep, or with two fingers, or begun in the filter box, it turns nothing.
    expect(await drag('.pager-row', -20, 0)).toBe(false);
    expect(await drag('.pager-row', -80, 90)).toBe(false);
    expect(await drag('.pager-row', -120, 0, 2)).toBe(false);
    expect(await drag('.pager-filter input', -120, 0)).toBe(false);
    await at(1);
  });
});

test('filters, and says when nothing matches', async ({ page }) => {
  const filter = page.getByRole('searchbox', { name: 'Filter' });
  await filter.fill('item 4');
  await expect(rows(page)).toHaveCount(2);
  await filter.fill('rope');
  await expect(page.getByText('Nothing matches.')).toBeVisible();
  await tell(page, 'show', 'Item 33');
  await expect(row(page, 'Item 33')).toBeFocused();
  await expect(filter).toHaveValue('');
});

test('hands focus to the next row when the focused one goes', async ({ page }) => {
  await row(page, 'Item 3').click();
  await tell(page, 'remove', 'Item 3');
  await expect(row(page, 'Item 4')).toBeFocused();
  await page.keyboard.press('End');
  await expect(row(page, 'Item 40')).toBeFocused();
  await tell(page, 'remove', 'Item 40');
  await expect(row(page, 'Item 39')).toBeFocused();
});

test('follows a log that ends with its newest line, unless scrolled back', async ({ page }) => {
  const log = page.getByRole('region', { name: 'Fight log' }).getByRole('log');
  await expect(log.getByText('Item 40', { exact: true })).toBeInViewport();
  await tell(page, 'log', 'A shot rings out');
  await expect(log.getByText('A shot rings out')).toBeInViewport();
  await log.evaluate((el) => (el.scrollTop = 0));
  await expect(log.getByText('Item 1', { exact: true })).toBeInViewport();
  await tell(page, 'log', 'Another shot');
  await expect(log.getByText('Another shot')).toHaveCount(1);
  expect(await log.evaluate((el) => el.scrollTop)).toBe(0);
});

test('keeps focus where it is in a popup as its pages turn, and gives it back', async ({
  page,
}) => {
  const opener = page.getByRole('button', { name: 'Full log' });
  await opener.click();
  const popup = page.getByRole('dialog', { name: 'Stock list' });
  await expect(popup.getByRole('button', { name: 'Close' })).toBeFocused();
  await row(page, 'Item 2').click();
  await expect(row(page, 'Item 2')).toBeFocused();
  await popup.getByRole('button', { name: 'Next' }).click();
  await expect(popup.getByRole('button', { name: 'Next' })).toBeFocused();
  await expect(popup.getByRole('button', { name: 'Buy' })).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Escape');
  await expect(popup).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test('keeps Tab in a popup that starts and ends with buttons it hides', async ({ page }) => {
  await tell(page, 'ask');
  const popup = page.getByRole('dialog', { name: 'Short list' });
  const first = popup.getByRole('tab', { name: 'Food' });
  const last = popup.getByRole('listitem').filter({ hasText: 'Bread' });
  await first.focus();
  await page.keyboard.press('Shift+Tab');
  await expect(last).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(first).toBeFocused();
});

test('turns to the picked row when it opens and when the pick changes, and not otherwise', async ({
  page,
}) => {
  await tell(page, 'pick', 'Item 25');
  await expect(row(page, 'Item 25')).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('button', { name: 'Prev' }).click();
  await expect(row(page, 'Item 25')).toHaveCount(0);
  await tell(page, 'log', 'Something else changes');
  await expect(row(page, 'Item 25')).toHaveCount(0);
  await page.getByRole('button', { name: 'Full log' }).click();
  await expect(page.getByRole('dialog', { name: 'Stock list' })).toBeVisible();
  await expect(row(page, 'Item 25')).toBeVisible();
});

test('keeps its place when items come and go before the page', async ({ page }) => {
  const size = await rows(page).count();
  const middle = `Item ${Math.ceil(size * 1.5)}`;
  const at = (n: number) => page.getByText(new RegExp(`^${n} of `));
  await page.getByRole('button', { name: 'Next' }).click();
  await tell(page, 'remove', 'Item 1');
  await expect(row(page, `Item ${size + 2}`)).toBeVisible();
  await expect(at(2)).toBeVisible();
  await tell(page, 'add', ...Array.from({ length: size * 2 }, (_, i) => `New ${i}`));
  await expect(at(4)).toBeVisible();
  await expect(row(page, middle)).toBeVisible();
  // With the item it followed gone, it stays at the same place in the list.
  await tell(page, 'remove', middle);
  await expect(at(4)).toBeVisible();
});
