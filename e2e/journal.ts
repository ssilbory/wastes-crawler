import { expect, type Page } from '@playwright/test';

export async function readJournal(page: Page): Promise<string> {
  const compact = page.getByRole('button', { name: 'Journal', exact: true });
  const strip = page.getByRole('region', { name: 'Journey log' });
  await expect(compact.or(strip).first()).toBeVisible();
  if (!(await compact.isVisible())) return strip.getByRole('log').innerText();
  await compact.click();
  const journal = page.getByRole('dialog', { name: 'Journey log' });
  const text = await journal.innerText();
  await journal.getByRole('button', { name: 'Close', exact: true }).click();
  return text;
}
