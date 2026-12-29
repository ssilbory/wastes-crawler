import type { Page } from '@playwright/test';
import { build } from 'vite';
import { seedRoster } from './chrome-fighters.ts';
import { untold } from './settings.ts';

/** The harness page, built once for each worker that opens it. */
let built: Promise<string> | undefined;

export async function pack(input: string): Promise<string> {
  const out = await build({
    configFile: false,
    logLevel: 'error',
    oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
    build: {
      write: false,
      assetsInlineLimit: Infinity,
      cssCodeSplit: false,
      rollupOptions: { input, output: { codeSplitting: false } },
    },
  });
  const files = [out].flat().flatMap((b) => ('output' in b ? b.output : []));
  // The game's workers come out as assets too.
  const css = files
    .flatMap((f) => (f.type === 'asset' && f.fileName.endsWith('.css') ? [String(f.source)] : []))
    .join('\n');
  const js = files.flatMap((f) => (f.type === 'chunk' ? [f.code] : [])).join('\n');
  return `<!doctype html><html lang="en"><head><meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <style>${css}</style></head>
    <body><script type="module">${js.replaceAll('</script', '<\\/script')}</script></body></html>`;
}

/** Opens a fight of harness/fight.tsx: foes still to come, on foot or with a vehicle
 * among them, machines to hack, a crowd, every team move in force, or pins and covering fire.
 * The foes' turn isn't told unless `told`. */
export async function openFight(
  page: Page,
  kind: 'waves' | 'wheels' | 'machines' | 'crowd' | 'teams' | 'pins',
  operators: object[],
  told = false,
) {
  if (!told) await untold(page);
  built ??= pack('e2e/harness/fight.tsx');
  const body = await built;
  await seedRoster(page, operators);
  await page.route('**/fight-harness', (route) =>
    route.fulfill({ contentType: 'text/html', body }),
  );
  await page.goto(`/fight-harness#${kind}`);
  await page.getByRole('heading', { level: 1 }).waitFor();
  // The fight listens for keys only after its first paint.
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 50))),
  );
}
