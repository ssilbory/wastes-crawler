import { expect, test } from '@playwright/test';
import defaults from '../../data/content/settings-defaults.json' with { type: 'json' };
import type { PartyId } from './parties.ts';
import { Recorder } from './recorder.ts';
import { endings, workshops } from './screens.ts';
import * as trip from './trip.ts';

type Size = { width: number; height: number; phone?: true; zoom?: number };
type Look = { graphics?: 'vector'; large?: true; motion?: true };

const SIZES: Record<string, Size> = {
  '1440x900': { width: 1440, height: 900 },
  '1280x720': { width: 1280, height: 720 },
  // 1280x720 zoomed to 125%.
  '1024x576': { width: 1024, height: 576, zoom: 1.25 },
  '320x568': { width: 320, height: 568, phone: true },
  '568x320': { width: 568, height: 320, phone: true },
  '667x375': { width: 667, height: 375, phone: true },
};
/** Every size plain, then the ones that matter most in each other look. */
const LOOKS: Record<string, { look: Look; sizes: string[] }> = {
  '': { look: {}, sizes: Object.keys(SIZES) },
  '-large': { look: { large: true }, sizes: ['1280x720', '320x568', '568x320', '667x375'] },
  '-smooth': { look: { graphics: 'vector' }, sizes: ['1280x720', '320x568', '568x320'] },
  '-motion': { look: { motion: true }, sizes: ['1280x720', '320x568'] },
};

async function walk(rec: Recorder, party: PartyId) {
  await rec.part('01-setup', () => trip.setOut(rec, party));
  await rec.part('02-map', () => trip.lookAbout(rec));
  await rec.part('03-party', () => trip.meetParty(rec, party));
  await rec.part('04-town', () => trip.visitTown(rec));
  await rec.part('05-road', () => trip.travel(rec));
  await rec.part('06-fight', () => trip.fight(rec, 'Back to the map'));
  await rec.part('07-dungeon', () => trip.delve(rec));
  await rec.part('08-below', () => trip.lookAbout(rec));
  await rec.part('09-reload', () => trip.resume(rec));
  await rec.part('10-fight', () => trip.fight(rec, 'Back to the dungeon'));
  await rec.part('11-home', () => trip.goHome(rec, party));
  if (party === 'custom') return;
  await rec.part('12-ending', () => endings(rec));
  await rec.part('13-workshop', () => workshops(rec));
}

for (const [suffix, { look, sizes }] of Object.entries(LOOKS))
  for (const name of sizes)
    for (const party of ['quick', 'custom'] satisfies PartyId[]) {
      const size = SIZES[name] as Size;
      const id = `${party}/${name}${suffix}`;
      test.describe(id, () => {
        test.use({
          viewport: { width: size.width, height: size.height },
          deviceScaleFactor: size.zoom ?? 1,
          hasTouch: !!size.phone,
          isMobile: !!size.phone,
          contextOptions: { reducedMotion: look.motion ? 'no-preference' : 'reduce' },
        });
        test('walks the whole journey', async ({ page }) => {
          await page.addInitScript(
            (text) => localStorage.setItem('wastes-crawler.settings', text),
            JSON.stringify({
              ...defaults.settings,
              textSize: look.large ? 'large' : 'normal',
              graphics: look.graphics ?? 'pixel',
            }),
          );
          const rec = new Recorder(page, id);
          await walk(rec, party);
          const cut = rec.finish();
          if (!process.env.WALK_PARTIAL) expect(cut, 'parts cut short').toEqual([]);
        });
      });
    }
