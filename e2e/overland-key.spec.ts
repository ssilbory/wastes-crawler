import { expect, test } from '@playwright/test';
import defaults from '../data/content/settings-defaults.json' with { type: 'json' };
import { edit, startAtBarrow, WORLD_KEY } from './barrow.ts';

test.use({ viewport: { width: 1440, height: 900 }, hasTouch: true, reducedMotion: 'reduce' });

for (const graphics of ['pixel', 'vector']) {
  test(
    'distinguishes the Barrow, rumor, quest and party in ' + graphics,
    async ({ page }, info) => {
      await page.addInitScript(
        (s) => localStorage.setItem('wastes-crawler.settings', JSON.stringify(s)),
        { ...defaults.settings, graphics, textSize: 'large', finerMapZoom: true },
      );
      await startAtBarrow(page);
      await edit(
        page,
        `save.rumors=['old-barrow'];
    save.quests['barrow-bones']={status:'active',step:0,acceptedDay:0};
    save.destination={col:3,row:8};`,
      );
      const map = page.getByRole('group', { name: 'Overland map' });
      const cell = map.locator('[data-hex="5,10"]');
      await expect(cell).toHaveAccessibleName(
        /The Old Barrow, tavern rumor, The Barrow-Bones, the party is here/,
      );
      await expect(cell.locator('.quest-badge,.rumor-badge,.party,.dungeon')).toHaveCount(4);
      const fog = map.locator('[data-hex="20,8"]');
      await expect(fog).toHaveAccessibleName('Unexplored (20,8)');
      await expect(fog.locator('use,text')).toHaveCount(0);
      await expect(map.locator('.route').first()).toBeAttached();
      const zoom = page.getByRole('group', { name: 'Zoom' });
      const key = zoom.getByRole('button', { name: 'Key', exact: true });
      const guide = page.getByRole('dialog', { name: 'Map key' });
      const save = () => page.evaluate((k) => localStorage.getItem(k), WORLD_KEY);
      const before = await save();
      await page.mouse.move(0, 0);
      await page.locator('.map-wrap').screenshot({ path: info.outputPath('map.png') });
      await expect(cell).toHaveScreenshot('barrow-' + graphics + '.png');
      await key.focus();
      await page.keyboard.press('Enter');
      await expect(guide.getByRole('listitem')).toHaveCount(12);
      await expect(guide).toHaveScreenshot('key-' + graphics + '.png');
      await page.keyboard.press('Escape');
      await expect(key).toBeFocused();
      await zoom.getByText('Fit', { exact: true }).click();
      await zoom.getByRole('button', { name: 'Zoom in' }).click();
      await expect(zoom).toContainText('1.25×');
      for (const [width, height] of [
        [320, 568],
        [568, 320],
        [667, 375],
      ] as const) {
        await page.setViewportSize({ width, height });
        if (width > height)
          await expect(cell.locator('.place-icons')).toHaveAttribute('transform', /rotate\(-90\)/);
        await expect(key).toBeInViewport({ ratio: 1 });
        const chart = await page.locator('.map-wrap').boundingBox();
        const controls = await zoom.boundingBox();
        const actions = await page.locator('.exploration-actions').boundingBox();
        if (!chart || !controls || !actions) throw new Error('Missing map controls');
        await page.screenshot({ path: info.outputPath('map-' + width + '.png') });
        expect(chart.height).toBeGreaterThan(100);
        expect(controls.y + controls.height).toBeLessThanOrEqual(actions.y);
        expect(chart.x + chart.width <= controls.x || chart.y + chart.height <= controls.y).toBe(
          true,
        );
        await key.tap();
        await expect(guide.getByText('Siege camp')).toBeInViewport({ ratio: 1 });
        expect(
          await guide
            .locator('.popup-body')
            .evaluate(
              (el) =>
                el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1,
            ),
        ).toBe(true);
        await page.screenshot({ path: info.outputPath('key-' + width + '.png') });
        await guide.getByRole('button', { name: 'Close' }).tap();
      }
      expect(await save()).toBe(before);
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.reload();
      await page.getByRole('button', { name: 'Continue journey' }).click();
      await expect(cell).toHaveScreenshot('barrow-' + graphics + '.png');
      await page.setViewportSize({ width: 320, height: 568 });
      await page.getByRole('button', { name: 'Plan', exact: true }).tap();
      await page.getByRole('button', { name: 'Nearest town' }).tap();
      await page.keyboard.press('Escape');
      const feedback = page.locator('.exploration-feedback');
      await expect(feedback).toBeInViewport({ ratio: 1 });
      const message = await feedback.boundingBox();
      const tools = await zoom.boundingBox();
      if (!message || !tools) throw new Error('Missing feedback or tools');
      expect(message.y + message.height).toBeLessThanOrEqual(tools.y);
    },
  );
}
