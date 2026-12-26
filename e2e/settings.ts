import type { Page } from '@playwright/test';
import defaults from '../data/content/settings-defaults.json' with { type: 'json' };

/** The game opens with these settings in place of its own. */
export const withSettings = (page: Page, change: Partial<typeof defaults.settings>) =>
  page.addInitScript(
    (text) => localStorage.setItem('wastes-crawler.settings', text),
    JSON.stringify({ ...defaults.settings, ...change }),
  );

/** Chrome fights on foot go straight to the crew's next turn, with the other settings as they are. */
export const untold = (page: Page) =>
  page.addInitScript((settings) => {
    const key = 'wastes-crawler.settings';
    const stored = JSON.parse(localStorage.getItem(key) ?? JSON.stringify(settings));
    localStorage.setItem(key, JSON.stringify({ ...stored, tellFoesTurn: false }));
  }, defaults.settings);

export const largeText = (page: Page) => withSettings(page, { textSize: 'large' });
