import { expect, type Page } from '@playwright/test';

/**
 * What breaks the no-scroll rule on the page as it stands, each named: a box that scrolls or cuts
 * off its content, and a control that a click can't land on. `data-scrolls` marks what may:
 * a `log` or a `map` scrolls, `art` is cut off on purpose, and `pages` hold their rest off to the
 * side, where a text page's own checks apply.
 */
function problems(): string[] {
  const found: string[] = [];
  const name = (el: Element) => {
    const words = el.getAttribute('aria-label') ?? (el.textContent ?? '').trim().slice(0, 40);
    const classes = [...el.classList].map((c) => `.${c}`).join('');
    return `${el.tagName.toLowerCase()}${classes} "${words}"`;
  };
  const kept = (el: Element) => el.closest('[data-scrolls]')?.getAttribute('data-scrolls') ?? null;
  const shows = (el: Element) =>
    el.checkVisibility({ visibilityProperty: true }) && el.getClientRects().length > 0;

  // A sheet, or a window from the ☰ menu, covers the screen, whose own walk checks it.
  const sheet =
    [...document.querySelectorAll('.sheet-dialog-backdrop, .map-window')].at(-1) ?? document;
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

  const controls = 'button, a[href], select, input, textarea, summary, [role="option"]';
  for (const el of sheet.querySelectorAll<HTMLElement>(controls)) {
    const r = el.getClientRects()[0];
    if (!r || r.width === 0 || r.height === 0 || !shows(el) || el.closest('[inert]')) continue;
    let within = { top: 0, left: 0, right: innerWidth, bottom: innerHeight };
    let turned = false;
    for (let up = el.parentElement; up; up = up.parentElement) {
      if (getComputedStyle(up).overflow === 'visible') continue;
      const b = up.getBoundingClientRect();
      const off = r.top >= b.bottom || r.bottom <= b.top || r.left >= b.right || r.right <= b.left;
      // Scrolled or paged away, it comes back the same way.
      if (up.matches('[data-scrolls], [data-scrolls="log"] *') && off) turned = true;
      within = {
        top: Math.max(within.top, b.top),
        left: Math.max(within.left, b.left),
        right: Math.min(within.right, b.right),
        bottom: Math.min(within.bottom, b.bottom),
      };
    }
    if (turned) continue;
    const slack = 2;
    if (
      r.top < within.top - slack ||
      r.left < within.left - slack ||
      r.right > within.right + slack ||
      r.bottom > within.bottom + slack
    ) {
      found.push(`is cut off or outside the window: ${name(el)}`);
      continue;
    }
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (hit && el.contains(hit)) continue;
    // A card covers the view under it until it is answered, but never the ☰ menu.
    const card = hit?.closest('.pop-out');
    if (card && !card.contains(el) && !el.matches('.app-menu-button')) continue;
    found.push(`is covered by ${hit ? name(hit) : 'nothing'}: ${name(el)}`);
  }
  return found;
}

/** Nothing on the page scrolls or is cut off but a log or a map, and every control can be clicked. */
export async function expectNoScroll(page: Page, where: string): Promise<void> {
  await page.evaluate(async () => {
    await document.fonts.ready;
    // A page is measured and cut within a frame of showing.
    for (let i = 0; i < 2; i += 1) await new Promise((done) => requestAnimationFrame(done));
  });
  await expectFitsNow(page, where);
}

/** The same without waiting for a frame, for a page whose clock stands still. */
export async function expectFitsNow(page: Page, where: string): Promise<void> {
  expect(await page.evaluate(problems), where).toEqual([]);
}

/** The same on every page of the text or the list that shows, turned with Next. */
export async function expectNoScrollPaged(page: Page, where: string): Promise<void> {
  await expectNoScroll(page, where);
  const next = page.getByRole('button', { name: 'Next', exact: true });
  for (
    let n = 2;
    (await next.count()) && (await next.getAttribute('aria-disabled')) !== 'true';
    n += 1
  ) {
    await next.click();
    await expect(page.getByText(new RegExp(`^${n} of \\d+$`))).toBeVisible();
    await expectNoScroll(page, `${where}, page ${n}`);
  }
}
