import { expect, type Locator, type Page } from '@playwright/test';
import { pickTab } from './no-scroll.ts';

// Shared by the specs that give orders in a fantasy fight: what a phone keeps behind More and Log,
// and the tabs and pages the orders are in.
const button = (within: Page | Locator, name: string | RegExp) =>
  within.getByRole('button', { name, exact: typeof name === 'string' });

export const orders = (page: Page) => page.getByRole('region', { name: 'Commands' });
/** The attack with the weapon in hand, which is always the first order. */
export const attack = (page: Page) => page.locator('.order.attack').first();

/** Presses one of the fight's own buttons, on its bar or behind More. */
export async function pressBar(page: Page, name: string): Promise<void> {
  const more = button(page.locator('.fight-bar'), 'More');
  const own = button(page, name);
  await expect(more.or(own).first()).toBeVisible();
  if (await more.count()) await more.click();
  await own.click();
}

/** What `read` makes of the battle log, opened and closed again where it is behind Log. */
export async function withLog<T>(page: Page, read: (log: Locator) => Promise<T>): Promise<T> {
  const open = button(page.locator('.fight-bar'), 'Log');
  const log = page.getByRole('region', { name: 'Battle log' });
  await expect(open.or(log).first()).toBeVisible();
  const behind = (await open.count()) > 0;
  if (behind) await open.click();
  await expect(log).toBeVisible();
  const found = await read(log);
  if (behind) await page.keyboard.press('Escape');
  return found;
}

/** The log's lines, newest first. */
export const logLines = (page: Page) =>
  withLog(page, (log) => log.getByRole('listitem').allInnerTexts());

export const orderTabs = (page: Page) => page.locator('.orders-box .tabs-fit');

/** An order by its name, its tab opened and the pages turned to it. */
export async function findOrder(page: Page, tab: string, name: string | RegExp): Promise<Locator> {
  if (await orderTabs(page).count()) await pickTab(orderTabs(page), tab);
  const order = page.locator('.order').filter({
    has: page.locator('.order-name').getByText(name, { exact: typeof name === 'string' }),
  });
  const next = button(page.locator('.order-foot'), 'Next');
  while (!(await order.count()) && (await next.getAttribute('aria-disabled')) === 'false')
    await next.click();
  return order.first();
}
