import type { Page } from '@playwright/test';

async function swipe(page: Page, x: number, y: number, dx: number, dy: number) {
  const touch = await page.context().newCDPSession(page);
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (const part of [0.2, 0.45, 0.7, 1]) {
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: x + dx * part, y: y + dy * part }],
    });
  }
  // Pause the finger before lifting so the swipe stops without a momentum fling.
  await page.waitForTimeout(150);
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await touch.detach();
}

export const swipeUp = (page: Page, x: number, y: number) => swipe(page, x, y, 0, -210);

/** To the left for a negative distance, as a finger goes to turn to the next page. */
export const swipeAcross = (page: Page, x: number, y: number, dx: number) =>
  swipe(page, x, y, dx, 0);
