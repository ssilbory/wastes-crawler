import { expect, type Locator, type Page } from '@playwright/test';

/** Whether a control is on the page that shows, of the pages (Pages.tsx) it is in. */
const onShownPage = (control: Locator) =>
  control.evaluate((el) => {
    const at = el.getBoundingClientRect();
    const box = el.closest('[data-scrolls="pages"]')?.getBoundingClientRect();
    return !box || (at.left >= box.left - 1 && at.right <= box.right + 1);
  });

/**
 * Turns the pages in `within` to a control with Prev and Next, as a player would. Firefox under
 * Playwright scrolls it to the middle of the box instead, which can turn a page too far.
 */
export async function turnToControl(within: Locator, control: Locator): Promise<void> {
  for (const way of ['Next', 'Prev']) {
    const turn = within.getByRole('button', { name: way, exact: true });
    while (!(await onShownPage(control)) && (await turn.getAttribute('aria-disabled')) === 'false')
      await turn.click();
  }
  await expect
    .poll(() => onShownPage(control), { message: 'the control is on the page that shows' })
    .toBe(true);
}

/**
 * Opens one of the overland map's windows from the ☰ menu and returns its panel. The window
 * covers the map until closeWindow.
 */
export async function openWindow(page: Page, name: string): Promise<Locator> {
  await page.getByRole('button', { name: 'Menu' }).click();
  const menu = page.locator('.app-menu-list');
  const item = menu
    .getByRole('navigation', { name: 'Windows' })
    .getByRole('button', { name, exact: true });
  await turnToControl(menu, item);
  await item.click();
  return page.getByRole('dialog', { name, exact: true }).getByRole('region', { name, exact: true });
}

/** Closes the open window, back to the map. */
export async function closeWindow(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Close', exact: true }).click();
}

/** The names of the windows the ☰ menu offers now, leaving the menu closed again. */
export async function windowNames(page: Page): Promise<string[]> {
  await page.getByRole('button', { name: 'Menu' }).click();
  const names = await page
    .getByRole('navigation', { name: 'Windows' })
    .getByRole('button')
    .allInnerTexts();
  await page.getByRole('button', { name: 'Menu' }).click();
  return names;
}

/** Opens a window, does `look` with its panel, and closes it again. */
export async function inWindow(
  page: Page,
  name: string,
  look: (panel: Locator) => Promise<void>,
): Promise<void> {
  await look(await openWindow(page, name));
  await closeWindow(page);
}
