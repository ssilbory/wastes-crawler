import { expect, type Locator, type Page } from '@playwright/test';
import { topLayer } from './top-layer.ts';

/**
 * What breaks the no-scroll rule on the page as it stands, each named: a box that scrolls or cuts
 * off its content, and a control that a click can't land on. `data-scrolls` marks what may:
 * a `log` or a `map` scrolls, `art` is cut off on purpose, and `pages` hold their rest off to the
 * side, where a text page's own checks apply. Only the layer on top is looked at: it covers the
 * screen, whose own walk checks it.
 */
function problems(sheet: Element | Document): string[] {
  const found: string[] = [];
  const name = (el: Element) => {
    const words = el.getAttribute('aria-label') ?? (el.textContent ?? '').trim().slice(0, 40);
    const classes = [...el.classList].map((c) => `.${c}`).join('');
    return `${el.tagName.toLowerCase()}${classes} "${words}"`;
  };
  const kept = (el: Element) => el.closest('[data-scrolls]')?.getAttribute('data-scrolls') ?? null;
  const shows = (el: Element) =>
    el.checkVisibility({ visibilityProperty: true }) && el.getClientRects().length > 0;

  for (const el of sheet.querySelectorAll<HTMLElement>('*')) {
    if (el.closest('svg') || !shows(el)) continue;
    const overY = el.scrollHeight - el.clientHeight;
    const overX = el.scrollWidth - el.clientWidth;
    if (overY <= 1 && overX <= 1) continue;
    const { width, height } = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    const keeps = kept(el);
    const scrolls = (over: number, flow: string) => over > 1 && /auto|scroll/.test(flow);
    if (scrolls(overY, style.overflowY) || scrolls(overX, style.overflowX)) {
      if (keeps !== 'log' && keeps !== 'map')
        found.push(`scrolls by ${overY}x${overX}: ${name(el)}`);
      continue;
    }
    if (keeps || style.textOverflow === 'ellipsis' || style.whiteSpace === 'nowrap') continue;
    const cuts = (over: number, flow: string) => over > 4 && /hidden|clip/.test(flow);
    if (
      (cuts(overY, style.overflowY) && height > 60) ||
      (cuts(overX, style.overflowX) && width > 120)
    )
      found.push(`cuts off ${overY}x${overX}: ${name(el)}`);
  }

  // A page of text must hold its column: nothing under it, and nothing wider.
  for (const box of sheet.querySelectorAll<HTMLElement>('[data-scrolls="pages"]')) {
    if (!shows(box)) continue;
    if (box.scrollHeight > box.clientHeight + 1) found.push(`runs under its page: ${name(box)}`);
    for (const el of box.querySelectorAll('.pages-text *'))
      for (const r of el.getClientRects())
        if (r.width > box.clientWidth + 1) found.push(`is wider than its page: ${name(el)}`);
  }

  /** What it sits in, for clipping: past a fixed layer, only a box that holds fixed ones counts. */
  const clipper = (el: Element) => {
    let up = el.parentElement;
    if (getComputedStyle(el).position !== 'fixed') return up;
    for (; up; up = up.parentElement) {
      const { transform, filter, contain } = getComputedStyle(up);
      const holds = /layout|paint|content|strict/.test(contain) && up.getClientRects().length > 0;
      if (transform !== 'none' || filter !== 'none' || holds) return up;
    }
    return null;
  };
  const controls = 'button, a[href], select, input, textarea, summary, [role="option"]';
  for (const el of sheet.querySelectorAll<HTMLElement>(controls)) {
    const r = el.getClientRects()[0];
    if (!r || r.width === 0 || r.height === 0 || !shows(el) || el.closest('[inert]')) continue;
    let within = { top: 0, left: 0, right: innerWidth, bottom: innerHeight };
    let turned = false;
    /** The part of it that a log it has partly scrolled away still shows. */
    const seen = { top: r.top, bottom: r.bottom };
    for (let up = clipper(el); up; up = clipper(up)) {
      if (getComputedStyle(up).overflow === 'visible') continue;
      const b = up.getBoundingClientRect();
      const above = r.top >= b.bottom || r.bottom <= b.top;
      const aside = r.left >= b.right || r.right <= b.left;
      const log = up.matches('[data-scrolls="log"], [data-scrolls="log"] *');
      // Scrolled or paged away, it comes back the same way; a log only scrolls up and down.
      if (above && (log || up.matches('[data-scrolls]'))) turned = true;
      if (aside && !log && up.matches('[data-scrolls]')) turned = true;
      if (log && up.scrollHeight > up.clientHeight) {
        seen.top = Math.max(seen.top, b.top);
        seen.bottom = Math.min(seen.bottom, b.bottom);
      }
      within = {
        top: Math.max(within.top, b.top),
        left: Math.max(within.left, b.left),
        right: Math.min(within.right, b.right),
        bottom: Math.min(within.bottom, b.bottom),
      };
    }
    const slack = 2;
    if (turned || seen.bottom - seen.top <= slack) continue;
    if (
      seen.top < within.top - slack ||
      r.left < within.left - slack ||
      r.right > within.right + slack ||
      seen.bottom > within.bottom + slack
    ) {
      found.push(`is cut off or outside the window: ${name(el)}`);
      continue;
    }
    const hit = document.elementFromPoint(r.left + r.width / 2, (seen.top + seen.bottom) / 2);
    if (hit && el.contains(hit)) continue;
    // A card covers the view under it until it is answered, but never the ☰ menu.
    const card = hit?.closest('.pop-out');
    if (card && !card.contains(el) && !el.matches('.app-menu-button')) continue;
    found.push(`is covered by ${hit ? name(hit) : 'nothing'}: ${name(el)}`);
  }
  return found;
}

/** Waits until the page is laid out: it is measured and cut within a frame of showing. */
const settled = (page: Page) =>
  page.evaluate(async () => {
    await document.fonts.ready;
    for (let i = 0; i < 2; i += 1) await new Promise((done) => requestAnimationFrame(done));
  });

/** Nothing on the page scrolls or is cut off but a log or a map, and every control can be clicked. */
export async function expectNoScroll(page: Page, where: string): Promise<void> {
  await settled(page);
  await expectFitsNow(page, where);
}

/** The same without waiting for a frame, for a page whose clock stands still. */
export async function expectFitsNow(page: Page, where: string): Promise<void> {
  const top = await topLayer(page);
  expect(await top.evaluate(problems), where).toEqual([]);
  await top.dispose();
}

/**
 * The same on every page of the text or the list that shows, turned with Next. `scope` holds the
 * one to turn, where more than one shows.
 */
export async function expectNoScrollPaged(
  page: Page,
  where: string,
  scope: Page | Locator = page,
): Promise<void> {
  await expectNoScroll(page, where);
  const next = scope.getByRole('button', { name: 'Next', exact: true });
  for (
    let n = 2;
    (await next.count()) && (await next.getAttribute('aria-disabled')) !== 'true';
    n += 1
  ) {
    await next.click();
    const at = scope.getByText(new RegExp(`^${n} of \\d+$`)).filter({ visible: true });
    await expect(at.first()).toBeVisible();
    await expectNoScroll(page, `${where}, page ${n}`);
  }
}

/** The names on a row of tabs, whether they show as tabs or as a select in their place. */
export const tabNames = (tabs: Locator) => tabs.locator('.tabs-copy button').allTextContents();

/** Picks a tab in the row, the same way. `tabs` is its `.tabs-fit`. */
export async function pickTab(tabs: Locator, name: string): Promise<void> {
  const list = tabs.locator(':scope > select');
  // By its text: what is due in a tab would come apart from its name in an accessible one.
  const text = new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);
  const tab = tabs.getByRole('tab').filter({ hasText: text });
  await expect(list.or(tab).first()).toBeVisible();
  // Whether the tabs fit is known only once the font is in.
  await settled(tabs.page());
  if (await list.count()) await list.selectOption({ label: name });
  else await tab.click();
}

/** Checks every tab in the row, each on all its pages. */
export async function walkTabs(page: Page, where: string, tabs: Locator, within: Page | Locator) {
  for (const name of await tabNames(tabs)) {
    await pickTab(tabs, name);
    await expectNoScrollPaged(page, `${where}: ${name}`, within);
  }
}
