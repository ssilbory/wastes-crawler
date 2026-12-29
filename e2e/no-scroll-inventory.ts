import type { Page } from '@playwright/test';
import { beginWith, openInventory, openLine, PACKS, pickMember } from './inventory.ts';
import { expectNoScroll, expectNoScrollPaged } from './no-scroll.ts';

/** Opens a line, which stays in sight on whatever page it is, then walks every page of the list. */
async function walkOpen(page: Page, name: string) {
  await openLine(page, name);
  await expectNoScroll(page, `inventory: ${name} open`);
  if (await page.getByRole('button', { name: 'Prev', exact: true }).count())
    await page.keyboard.press('Home');
  await expectNoScrollPaged(page, `inventory: ${name} open, from the first page`);
}

/** An overloaded member's gear, a stack open with its gift choices, and one of the stash's lines. */
export async function walkInventory(page: Page): Promise<void> {
  await beginWith(page, PACKS);
  await openInventory(page, 'Gretar');
  await expectNoScrollPaged(page, 'inventory');
  await pickMember(page, 'Marsan');
  await expectNoScroll(page, 'inventory: another member');
  await pickMember(page, 'Gretar');
  await walkOpen(page, 'Rations, one week');
  await walkOpen(page, 'd6 loot dice');
}
