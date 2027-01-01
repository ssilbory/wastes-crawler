import type { Page } from '@playwright/test';
import { beginWith } from './inventory.ts';
import { HERD, loadButton, RIDDEN_COMPANION, riderButton } from './mounts.ts';
import { expectNoScroll, expectNoScrollPaged } from './no-scroll.ts';
import { openWindow, turnToControl } from './windows.ts';

/** Six animals, then one card's load open, and another's riders with the reasons against them. */
export async function walkMounts(page: Page): Promise<void> {
  await beginWith(page, HERD + RIDDEN_COMPANION);
  const mounts = await openWindow(page, 'Mounts');
  await expectNoScrollPaged(page, 'mounts');
  for (const [what, button] of [
    ['a load', loadButton(mounts, 'Riding Aurochs')],
    ['the riders', riderButton(mounts, 'Riding Aurochs')],
  ] as const) {
    await turnToControl(mounts, button);
    await button.click();
    await expectNoScroll(page, `mounts: ${what}`);
    await page.keyboard.press('Home');
    await expectNoScrollPaged(page, `mounts: ${what}, from the first page`);
  }
}
