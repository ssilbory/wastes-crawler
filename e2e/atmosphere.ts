import { expect, type Locator, type Page } from '@playwright/test';

/** Stop on two different frames, then check that changing the OS preference restores the still view. */
export async function checkAtmosphere(page: Page, view: Locator, name: string) {
  const air = view.locator('.atmosphere');
  await expect(air).toHaveAttribute('aria-hidden', 'true');
  const seek = (time: number) =>
    view.evaluate((el, ms) => {
      for (const animation of el.getAnimations({ subtree: true })) {
        animation.pause();
        animation.currentTime = ms;
      }
      return Array.from(el.querySelectorAll<HTMLCanvasElement>('.atmosphere > canvas'))
        .filter((g) => getComputedStyle(g).visibility === 'visible')
        .map((g) => g.toDataURL());
    }, time);
  const first = await seek(50);
  expect(first).toHaveLength(1);
  const second = await seek(name === 'waterworks' ? 3800 : 800);
  expect(second).toHaveLength(1);
  expect(second).not.toEqual(first);
  await expect(view).toHaveScreenshot(`${name}-motion.png`, {
    animations: 'allow',
    threshold: 0.05,
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(air.locator('canvas').first()).toHaveCSS('animation-name', 'none');
  expect(await seek(800)).toHaveLength(0);
}
