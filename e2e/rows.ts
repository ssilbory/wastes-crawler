import { expect, type Locator, type Page } from '@playwright/test';
import { expectNoScroll } from './no-scroll.ts';

// Shared by the specs of both games' lists with their picked row beside them (ListDetail.tsx).

/** Picks a row of the list showing, turning pages to reach it, and gives its detail. */
export async function pickRow(
  page: Page,
  name: string | RegExp,
  within: Page | Locator = page,
): Promise<Locator> {
  const list = within.locator('.list-detail:visible');
  await expect(list).toBeVisible();
  const back = within.getByRole('button', { name: 'Back to the list' });
  if (await back.isVisible()) await back.click();
  const row = list.getByRole('option', { name });
  const next = list.locator('.pager').getByRole('button', { name: 'Next' });
  const prev = list.locator('.pager').getByRole('button', { name: 'Prev' });
  for (const way of [next, prev])
    while (!(await row.count()) && (await way.getAttribute('aria-disabled')) === 'false')
      await way.click();
  await row.first().click();
  return within.locator('.list-detail-pane:visible');
}

/** A list, its first row, and the row that has the most to show. */
export async function walkList(
  page: Page,
  within: Page | Locator,
  where: string,
  row?: string | RegExp,
) {
  await expectNoScroll(page, where);
  const back = within.getByRole('button', { name: 'Back to the list' });
  const alone = (await within.locator('.list-detail.one:visible').count()) > 0;
  if (alone) {
    await within.locator('.list-detail:visible').getByRole('option').first().click();
    await expectNoScroll(page, `${where}, its first row`);
    await back.click();
  }
  if (!row) return;
  await pickRow(page, row, within);
  await expectNoScroll(page, `${where}, ${String(row)}`);
  if (alone) await back.click();
}
