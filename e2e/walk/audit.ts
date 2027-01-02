import type { Page } from '@playwright/test';
import { topLayer } from '../top-layer.ts';

/**
 * What a player couldn't read or reach on the page as it stands, each named: a control no scroll
 * brings under the pointer, text cut off or run past its card, and a page wider than the window.
 * Unlike no-scroll.ts, it lets a screen scroll.
 */
function problems(layer: Element | Document): string[] {
  const found = new Set<string>();
  const words = (el: Element) =>
    (el.getAttribute('aria-label') ?? el.textContent ?? '')
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, 50);
  const name = (el: Element) => {
    const classes = [...el.classList].map((c) => `.${c}`).join('');
    return `${el.tagName.toLowerCase()}${classes} "${words(el)}"`;
  };
  const shows = (el: Element) =>
    el.checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
    el.getClientRects().length > 0;
  const turnedAway = (el: Element) => {
    const box = el.closest('[data-scrolls="pages"]')?.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    return !!box && (r.left >= box.right || r.right <= box.left);
  };
  // Only what is on top can be used: an open layer, a card, then the screen.
  const card = [...document.querySelectorAll('.pop-out, [role="dialog"][aria-modal="true"]')]
    .filter(shows)
    .at(-1);
  const top: ParentNode = layer === document ? (card ?? document) : layer;
  // Notices pass or can be dismissed, so what they cover for now is one problem of its own.
  const notices = document.querySelector<HTMLElement>('.toasts');
  const behind = [...top.querySelectorAll<HTMLElement>('button, select, input')].filter((el) => {
    const r = el.getBoundingClientRect();
    const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
    // Scrolled out of its own box, it isn't there to be covered. No scroll brings back one a box hides.
    for (let up = el.parentElement; up; up = up.parentElement) {
      const b = up.getBoundingClientRect();
      const scrolls =
        /auto|scroll/.test(getComputedStyle(up).overflowY) && up.scrollHeight > up.clientHeight;
      if (scrolls && (y < b.top || y > b.bottom)) return false;
    }
    const hit = document.elementFromPoint(x, y);
    return !!hit && !!notices?.contains(hit) && !notices.contains(el);
  });
  if (behind.length > 0) found.add(`covered by a notice: ${behind.map(words).join(', ')}`);
  if (notices && notices !== top) notices.style.display = 'none';

  const wide = document.documentElement.scrollWidth - innerWidth;
  if (wide > 1) found.add(`page is ${wide}px too wide`);

  // A fight cuts these short on purpose: a count, the bar over the targets, and Fighters have the rest.
  const short = '.turns, .aim-stem, .aim-place, .slot-name';
  for (const el of top.querySelectorAll<HTMLElement>('*')) {
    if (el.closest('svg, .sr-only, .tabs-copy, option, [aria-hidden="true"]')) continue;
    if (el.closest(short)) continue;
    if (!shows(el) || turnedAway(el)) continue;
    const texts = [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent?.trim());
    for (const text of texts) {
      const range = document.createRange();
      range.selectNodeContents(text);
      const rects = [...range.getClientRects()].filter((r) => r.width > 1 && r.height > 1);
      let edge = false;
      for (let up: HTMLElement | null = el; up; up = up.parentElement) {
        const style = getComputedStyle(up);
        if (style.display === 'inline' || style.display === 'contents') continue;
        const b = up.getBoundingClientRect();
        const past = (r: DOMRect) => Math.round(Math.max(r.right - b.right, b.left - r.left));
        const under = (r: DOMRect) => Math.round(r.bottom - b.bottom);
        const x = Math.max(0, ...rects.map(past));
        const y = Math.max(0, ...rects.map(under));
        const cuts = /hidden|clip/;
        if (style.textOverflow === 'ellipsis' && up.scrollWidth > up.clientWidth + 1) {
          found.add(`shortened: ${name(up)}`);
          break;
        }
        // Paged text runs on to the next page, and hidden headings are for screen readers.
        if (up.matches('.pages-box') || /inset/.test(style.clipPath)) break;
        if ((x > 1 && cuts.test(style.overflowX)) || (y > 4 && cuts.test(style.overflowY))) {
          found.add(`cut off by ${x}x${y}: ${name(el)} in ${up.className || up.tagName}`);
          break;
        }
        if (/auto|scroll/.test(style.overflowX + style.overflowY)) break;
        const edged =
          style.borderLeftWidth !== '0px' || style.backgroundColor !== 'rgba(0, 0, 0, 0)';
        if (!edge && edged) {
          edge = true;
          if (x > 1 || y > 4) found.add(`runs ${x}x${y} past its card: ${name(el)}`);
        }
      }
    }
  }

  const controls = 'button, a[href], select, input, textarea, summary, [role="option"]';
  const scrolled: [Element, number, number][] = [];
  const scrollers = (el: Element) => {
    const all: Element[] = [];
    for (let up = el.parentElement; up && up !== document.body; up = up.parentElement)
      if (/auto|scroll/.test(getComputedStyle(up).overflow)) all.push(up);
    return [...all, document.documentElement];
  };
  /** Scrolls it to the middle of what scrolls, or toward an end that a pinned bar leaves clear. */
  const reach = (el: HTMLElement, share: number) => {
    for (const up of scrollers(el)) {
      const [r, b] = [el.getBoundingClientRect(), up.getBoundingClientRect()];
      const page = up === document.documentElement;
      const [top, height] = page ? [0, innerHeight] : [b.top, b.height];
      const [left, width] = page ? [0, innerWidth] : [b.left, b.width];
      scrolled.push([up, up.scrollLeft, up.scrollTop]);
      up.scrollTop += r.top + r.height / 2 - (top + height * share);
      up.scrollLeft += r.left + r.width / 2 - (left + width / 2);
    }
    // A link's first line: its box can hold other text once it wraps.
    const r = el.getClientRects()[0] ?? el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    const own = !!hit && (el.contains(hit) || !!hit.closest('label')?.contains(el));
    return { own, by: hit ? name(hit) : 'the window’s edge', r };
  };
  for (const el of top.querySelectorAll<HTMLElement>(controls)) {
    if (!shows(el) || el.closest('[inert], .tabs-copy, svg') || turnedAway(el)) continue;
    let seen = reach(el, 0.5);
    for (const share of [0.85, 0.15]) if (!seen.own) seen = reach(el, share);
    const { own, by, r } = seen;
    if (r.width < 1 || r.height < 1) continue;
    if (!own) found.add(`out of reach under ${by}: ${name(el)}`);
    else if (r.left < -1 || r.right > innerWidth + 1)
      found.add(`runs off the side of the window: ${name(el)}`);
    else if (
      matchMedia('(pointer: coarse)').matches &&
      el.offsetHeight < 43 &&
      // A fighter on the field is also in the list, at full size.
      el.matches('button:not(.slot), select')
    )
      found.add(`only ${el.offsetHeight}px tall to tap: ${name(el)}`);
  }
  for (const [box, left, was] of scrolled.reverse()) {
    box.scrollLeft = left;
    box.scrollTop = was;
  }
  return [...found];
}

export async function audit(page: Page): Promise<string[]> {
  await page.evaluate(async () => {
    await document.fonts.ready;
    for (let i = 0; i < 3; i += 1) await new Promise((done) => requestAnimationFrame(done));
  });
  try {
    const top = await topLayer(page);
    return await top.evaluate(problems);
  } finally {
    // `problems` hides the notices to see behind them.
    await page.evaluate(() =>
      document.querySelector<HTMLElement>('.toasts')?.style.removeProperty('display'),
    );
  }
}
