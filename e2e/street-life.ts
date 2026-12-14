import { expect, type Locator } from '@playwright/test';

export async function checkStreetMotion(heading: Locator, moving: string) {
  const street = heading.locator('.town-panorama');
  const actor = street.locator(moving);
  const animations = () => street.evaluate((el) => el.getAnimations({ subtree: true }).length);
  const transform = () => actor.evaluate((el) => getComputedStyle(el).transform);
  const start = await transform();
  expect(await animations()).toBeGreaterThan(1);
  await expect.poll(transform).not.toBe(start);
  await heading.page().emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(animations).toBe(0);
  await expect(actor).toBeVisible();
}
