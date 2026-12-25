import type { Page } from '@playwright/test';
import defaults from '../data/content/settings-defaults.json' with { type: 'json' };

/** The game opens with these settings in place of its own. */
export const withSettings = (page: Page, change: Partial<typeof defaults.settings>) =>
  page.addInitScript(
    (text) => localStorage.setItem('wastes-crawler.settings', text),
    JSON.stringify({ ...defaults.settings, ...change }),
  );

export const largeText = (page: Page) => withSettings(page, { textSize: 'large' });
