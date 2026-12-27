import type { Page } from '@playwright/test';

/** Plates and buttons that lie over one another, or are too small for a finger. */
export const crowding = (page: Page) =>
  page.evaluate(() => {
    const found: string[] = [];
    const boxes = [
      ...document.querySelectorAll(
        '.foot-plate, .foot-plan, .foot-chips > span, .foot-more-here, .foot-free-tag',
      ),
    ].map((el) => [el.textContent, el.getBoundingClientRect()] as const);
    boxes.forEach(([a, r], i) =>
      boxes.slice(i + 1).forEach(([b, q]) => {
        const over = r.left < q.right - 1 && q.left < r.right - 1;
        if (over && r.top < q.bottom - 1 && q.top < r.bottom - 1) found.push(`${a} over ${b}`);
      }),
    );
    for (const el of document.querySelectorAll('.foot-screen button')) {
      const { width, height } = el.getBoundingClientRect();
      if (width > 0 && (width < 24 || height < 24)) found.push(`${el.className} is tiny`);
    }
    return found;
  });

/** Every window a fight on foot has to fit. */
export const SIZES = [
  { width: 1440, height: 900 },
  { width: 1280, height: 800 },
  { width: 1024, height: 640 },
  { width: 390, height: 844, phone: true },
  { width: 320, height: 568, phone: true },
  { width: 844, height: 390, phone: true },
  { width: 667, height: 375, phone: true },
];
