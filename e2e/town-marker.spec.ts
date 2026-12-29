import { expect, test, type Page } from '@playwright/test';
import { at, hike, ready, settled, zoomIn } from './trips.ts';

// F8b: a town steps left while the party is in its hex, so the marker covers neither it nor its name.
const elk = (n: number) => ({
  id: 'mount-' + n,
  type: 'riding-elk',
  name: 'Elk ' + n,
  hp: 9,
  maxHp: 9,
  rider: 'm-' + n,
  inventory: [],
});
const elks = { mounts: [elk(0), elk(1)] };

const TOWN = '[data-hex="3,8"]';
const boxOf = async (page: Page, part: string) => {
  const box = await page.locator(part).boundingBox();
  if (!box) throw new Error(`${part} isn't drawn`);
  return { ...box, right: box.x + box.width, bottom: box.y + box.height };
};
/** The text's own box is a little taller than its letters. */
const nameFoot = async (page: Page) => {
  const name = await boxOf(page, '.site-name');
  return name.bottom - name.height * 0.2;
};

for (const [way, change] of [
  ['on foot', {}],
  ['riding', elks],
] as const)
  for (const [width, height] of [
    [1000, 700],
    [568, 320],
  ] as const)
    test(`keeps the town, its name and a party ${way} apart at ${width}x${height}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await ready(page, change, 'vector');
      for (const zoom of ['Fit', 'closer']) {
        if (zoom === 'closer') await zoomIn(page);
        else {
          const fit = page.getByRole('button', { name: 'Fit', exact: true });
          if (await fit.isEnabled()) await fit.click();
        }
        const town = await boxOf(page, '.place-icon.site');
        const party = await boxOf(page, '.place-icon.party');
        // The marks leave a little of their boxes clear.
        expect(town.right, zoom).toBeLessThan(party.x + party.width * 0.12);
        expect(await nameFoot(page), zoom).toBeLessThanOrEqual(party.y + party.height * 0.05);
        const hex = await boxOf(page, `${TOWN} .hit`);
        const middle = town.x + town.width / 2;
        expect(middle, zoom).toBeGreaterThan(hex.x);
        expect(party.x + party.width / 2, zoom).toBeLessThan(hex.right);
      }
    });

test('keeps the pixel marker off the town’s name', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 700 });
  await ready(page, elks);
  await zoomIn(page);
  const party = await boxOf(page, '.pixel-party');
  // The marker's picture has clear pixels all round; find the first row with paint.
  const top = await page.locator('.pixel-party').evaluate(async (el) => {
    const image = new Image();
    image.src = el.getAttribute('href') ?? '';
    await image.decode();
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [image.width, image.height];
    const pen = canvas.getContext('2d') as CanvasRenderingContext2D;
    pen.drawImage(image, 0, 0);
    const { data } = pen.getImageData(0, 0, image.width, image.height);
    const first = data.findIndex((v, i) => i % 4 === 3 && v > 0);
    return Math.floor(first / 4 / image.width) / image.height;
  });
  expect(await nameFoot(page)).toBeLessThanOrEqual(party.y + party.height * top);
});

test('puts the town back once the party has left, and aside again on its return', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1000, height: 700 });
  await ready(page, { destination: at(7, 9) }, 'vector');
  const x = async () => (await boxOf(page, '.place-icon.site')).x;
  const aside = await x();
  await hike(page);
  expect(await x()).toBeCloseTo(aside, 0);
  await page.clock.runFor(1500);
  await settled(page, '5,8');
  const alone = await boxOf(page, '.place-icon.site');
  const hex = await boxOf(page, `${TOWN} .hit`);
  expect(alone.x).toBeGreaterThan(aside + 2);
  expect(alone.x + alone.width / 2).toBeCloseTo(hex.x + hex.width / 2, 0);
  await page.locator(TOWN).click();
  await hike(page);
  await page.clock.runFor(1500);
  await settled(page, '3,8');
  const back = await boxOf(page, '.place-icon.site');
  const spot = await boxOf(page, `${TOWN} .hit`);
  expect(back.x + back.width / 2).toBeLessThan(spot.x + spot.width / 2 - 2);
});
