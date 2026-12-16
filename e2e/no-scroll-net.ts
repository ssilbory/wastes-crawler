import { expect, type Page } from '@playwright/test';
import { JIN, seedRoster } from './chrome-fighters.ts';
import { hereAction } from './chrome-wastes-world.ts';
import { expectNoScroll } from './no-scroll.ts';

const WORLD = 'wastes-crawler.chrome.world';
const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' });

/** Changes the saved campaign in place: `code` is the body of a function of the world, `w`. */
async function editWorld(page: Page, code: string) {
  await page.evaluate(
    ([key, body]) => {
      const w = JSON.parse(localStorage.getItem(key as string) as string);
      new Function('w', body as string)(w);
      localStorage.setItem(key as string, JSON.stringify(w));
    },
    [WORLD, code] as const,
  );
  await page.reload();
}

/** The Silo's first level, the largest network there is, with a deck's whole CPU running. */
export async function walkNetwork(
  page: Page,
  check: (page: Page, where: string) => Promise<void> = expectNoScroll,
): Promise<void> {
  await seedRoster(page, [JIN]);
  await page.goto('/#/chrome/wastes/seed/crawl-1');
  await page.getByRole('checkbox', { name: 'Jin Park' }).check();
  await button(page, 'Roll out').click();
  await expect(page.getByRole('region', { name: 'Status' })).toBeVisible();
  await editWorld(page, `w.map = 'deep-wastes'; w.position = { col: 6, row: 17 };`);
  await hereAction(page, 'Go into The Silo');
  await editWorld(page, 'w.access = { [w.crew[0].id]: 4 }; w.crawl.at = { x: 2, y: 0 };');
  await button(page, 'Jack in').click();
  const ways = page.getByRole('dialog', { name: 'Network' });
  await button(page, 'Jack in here').click();
  await expect(ways.getByRole('button', { name: 'To cyberspace' })).toBeVisible();
  await editWorld(
    page,
    `w.sites['the-silo'].net.alertSteps = 2;
     w.net.running = Array.from({ length: 6 }, (_, i) => ({
       verb: 'glitch', subject: i % 2 ? 'machine' : 'drone', node: '0:6,2:camera', until: i % 2 ? 4 : null,
     }));
     w.net.log = Array.from({ length: 40 }, (_, i) =>
       'Round ' + i + ': Glitch Machine fails against the network’s security, and the server stirs.');`,
  );
  await button(page, 'Jack in').click();
  await ways.getByRole('button', { name: 'To cyberspace' }).click();
  const tabs = page.locator('.net-tools .tabs-copy button');
  const select = page.locator('.net-tools .tabs-fit > select');
  await expect(tabs.first()).toBeAttached();
  for (const tab of await tabs.allTextContents()) {
    if (await select.count()) await select.selectOption({ label: tab });
    else await page.getByRole('tab', { name: tab, exact: true }).click();
    await check(page, `the network: ${tab}`);
    const server = button(page, /^Server$/);
    if (!(await server.count())) continue;
    await button(page, /^Sentry gun at .*barrier closed/)
      .first()
      .click();
    await button(page, 'Move here').click();
    await expect(page.getByRole('alert')).toBeVisible();
    await check(page, `the network: ${tab}, a node refused`);
    await button(page, /^Node list/).click();
    await check(page, 'the node list');
    await button(page, 'Close').click();
  }
  if (await select.count()) await select.selectOption({ label: 'Run' });
  else if (await page.getByRole('tab', { name: 'Run', exact: true }).count())
    await page.getByRole('tab', { name: 'Run', exact: true }).click();
  await button(page, 'Run (Main)').click();
  await expect(page.locator('.net-outcome')).not.toBeEmpty();
  await check(page, 'the network: a program refused');
  const log = button(page, 'Log');
  if (await log.count()) {
    await log.click();
    await check(page, 'the network log');
  }
}
