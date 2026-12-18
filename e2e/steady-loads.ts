import type { Page } from '@playwright/test';

const CRASH = 'WebKit encountered an internal error';

/** WebKit fails about one page load in a thousand with an error of its own: that load is tried once more. */
export function steadyLoads(page: Page): void {
  const again = async <T>(load: () => Promise<T>): Promise<T> => {
    try {
      return await load();
    } catch (e) {
      if (!String(e).includes(CRASH)) throw e;
      console.log(`Loading again: ${CRASH}`);
      return load();
    }
  };
  const goto = page.goto.bind(page);
  const reload = page.reload.bind(page);
  page.goto = (...args) => again(() => goto(...args));
  page.reload = (...args) => again(() => reload(...args));
}
