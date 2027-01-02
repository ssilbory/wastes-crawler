import { expect, test, type Page } from '@playwright/test';
import { at, hike, known, press, ready, settled, traveler, zoomIn, zoomInTo } from './trips.ts';

const WEST = { position: at(5, 9), destination: at(1, 7) };

/** How far the map is scrolled, and the page about it. */
const scrolls = (page: Page) =>
  page.evaluate(() => {
    const map = document.querySelector('.map-wrap') as HTMLElement;
    let around = scrollX + scrollY;
    for (let el = map.parentElement; el; el = el.parentElement)
      around += el.scrollLeft + el.scrollTop;
    return { left: map.scrollLeft, top: map.scrollTop, around };
  });

/** Whether the party's marker is all inside the map's frame. */
const inView = (page: Page) =>
  page.evaluate(() => {
    const map = (document.querySelector('.map-wrap') as HTMLElement).getBoundingClientRect();
    const party = (document.querySelector('.hex-map .party') as Element).getBoundingClientRect();
    return (
      party.left >= map.left &&
      party.right <= map.right &&
      party.top >= map.top &&
      party.bottom <= map.bottom
    );
  });

/** A phone on its side, zoomed in, so the hike to Rubblegate ends above the frame. */
async function west(page: Page, change: object = WEST) {
  await page.setViewportSize({ width: 568, height: 320 });
  await ready(page, change);
  await zoomInTo(page, '2×');
  await page.mouse.move(0, 0);
  return scrolls(page);
}

test('brings a stop outside the frame into view once the trip is over', async ({ page }) => {
  const before = await west(page);
  await hike(page);
  await page.clock.runFor(850);
  await expect(traveler(page)).toHaveCount(1);
  expect(await scrolls(page)).toEqual(before);
  await page.clock.runFor(1000);
  await settled(page, '3,8');
  const after = await scrolls(page);
  expect(after.top).toBeLessThan(before.top);
  expect(after.around).toBe(before.around);
  expect(await inView(page)).toBe(true);
  await page.clock.runFor(1000);
  expect(await scrolls(page)).toEqual(after);
});

test('brings a stop out from under the zoom buttons', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 700 });
  await ready(page, { position: at(5, 9), destination: at(3, 8) });
  await zoomIn(page);
  await page.mouse.move(0, 0);
  // The hex they are bound for starts out under the middle of the buttons, inside the frame.
  await page.evaluate(() => {
    const map = document.querySelector('.map-wrap') as HTMLElement;
    const hex = (document.querySelector('[data-hex="3,8"]') as Element).getBoundingClientRect();
    const zoom = (document.querySelector('.zoom-controls') as Element).getBoundingClientRect();
    map.scrollLeft += hex.left + hex.width / 2 - (zoom.left + zoom.width / 2);
    map.scrollTop += hex.top + hex.height / 2 - (zoom.top + zoom.height / 2);
  });
  const covered = () =>
    page.evaluate(() => {
      const r = (document.querySelector('.hex-map .party') as Element).getBoundingClientRect();
      const zoom = (document.querySelector('.zoom-controls') as Element).getBoundingClientRect();
      return (
        r.left < zoom.right && r.right > zoom.left && r.top < zoom.bottom && r.bottom > zoom.top
      );
    });
  const before = await scrolls(page);
  await hike(page);
  await page.clock.runFor(2000);
  await settled(page, '3,8');
  expect(await scrolls(page)).not.toEqual(before);
  expect(await covered()).toBe(false);
  expect(await inView(page)).toBe(true);
});

test('brings a stop out from under the message about the trip', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 700 });
  await ready(page, { position: at(5, 9), destination: at(3, 8) });
  await zoomIn(page);
  await page.mouse.move(0, 0);
  // The hex they are bound for starts out in the frame's lower left corner, where the message goes.
  await page.evaluate(() => {
    const map = document.querySelector('.map-wrap') as HTMLElement;
    const hex = (document.querySelector('[data-hex="3,8"]') as Element).getBoundingClientRect();
    const frame = map.getBoundingClientRect();
    map.scrollLeft += hex.left + hex.width / 2 - (frame.left + 60);
    map.scrollTop += hex.top + hex.height / 2 - (frame.bottom - 40);
  });
  const placed = await scrolls(page);
  const covered = () =>
    page.evaluate(
      ([left, top]) => {
        const map = document.querySelector('.map-wrap') as HTMLElement;
        const r = (document.querySelector('.hex-map .party') as Element).getBoundingClientRect();
        const note = (
          document.querySelector('.exploration-feedback') as Element
        ).getBoundingClientRect();
        const [dx, dy] = [map.scrollLeft - (left ?? 0), map.scrollTop - (top ?? 0)];
        const under = (x: number, y: number) =>
          r.left + x < note.right &&
          r.right + x > note.left &&
          r.top + y < note.bottom &&
          r.bottom + y > note.top;
        return { before: under(dx, dy), after: under(0, 0) };
      },
      [placed.left, placed.top],
    );
  await press(page, 'Travel on');
  await page.clock.runFor(2000);
  await settled(page, '3,8');
  expect(await covered()).toEqual({ before: true, after: false });
  expect(await inView(page)).toBe(true);
});

test('leaves the map alone when the stop already shows, and at Fit', async ({ page }) => {
  const before = await west(page, { position: at(4, 9), destination: at(5, 10) });
  await hike(page);
  await page.clock.runFor(2000);
  await settled(page, '5,10');
  expect(await inView(page)).toBe(true);
  expect(await scrolls(page)).toEqual(before);
  await press(page, 'Fit');
  await page.locator('[data-hex="7,9"]').dispatchEvent('click');
  await hike(page);
  await page.clock.runFor(2000);
  // An arrival at Fit is not made up for on zooming in.
  await zoomIn(page);
  const zoomed = await scrolls(page);
  await page.clock.runFor(1000);
  expect(await scrolls(page)).toEqual(zoomed);
});

for (const input of ['wheel', 'pan', 'zoom', 'level', 'pick'] as const)
  test('never scrolls against a ' + input + ' on the map during a trip', async ({ page }) => {
    const before = await west(page);
    await hike(page);
    await page.clock.runFor(100);
    await page.mouse.move(200, 150);
    if (input === 'wheel') {
      await page.mouse.wheel(0, 60);
      await expect.poll(async () => (await scrolls(page)).top).toBe(before.top + 60);
    } else if (input === 'pan') {
      await page.mouse.down();
      await page.mouse.move(200, 120);
      await page.mouse.move(200, 100);
      await page.mouse.up();
    } else if (input === 'zoom') await zoomIn(page);
    else if (input === 'level') await page.locator('.zoom-level').click();
    else await page.locator('[data-hex="5,10"]').click();
    await expect(traveler(page)).toHaveCount(0);
    const chosen = await scrolls(page);
    if (input !== 'pick' && input !== 'level') expect(chosen).not.toEqual(before);
    // Zooming closes in on the party, where the trip left them.
    expect(await inView(page)).toBe(input === 'zoom');
    await page.clock.runFor(2000);
    expect(await scrolls(page)).toEqual(chosen);
  });

test('scrolls after a trip cut short, and stops for the next input', async ({ page }) => {
  const before = await west(page);
  await hike(page);
  await page.clock.runFor(100);
  await page.keyboard.press('Shift');
  await settled(page, '3,8');
  expect(await scrolls(page)).toEqual(before);
  await page.clock.runFor(200);
  const part = await scrolls(page);
  expect(part.top).toBeLessThan(before.top);
  await page.keyboard.press('Shift');
  await page.clock.runFor(1000);
  expect(await scrolls(page)).toEqual(part);
});

test('forgets a held key once the window loses focus', async ({ page }) => {
  const before = await west(page);
  await hike(page);
  await page.clock.runFor(100);
  await page.keyboard.down('Shift');
  await settled(page, '3,8');
  await page.evaluate(() => {
    dispatchEvent(new Event('blur'));
    document.body.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
  });
  await page.clock.runFor(1000);
  expect(await scrolls(page)).toEqual(before);
  await page.keyboard.up('Shift');
});

test('scrolls only for the newest of two trips', async ({ page }) => {
  const before = await west(page, { position: at(5, 9), destination: at(10, 11) });
  await hike(page);
  await page.clock.runFor(100);
  const button = page.getByRole('button', { name: 'Hike for the quarter' });
  await button.hover();
  await page.mouse.down();
  await expect(traveler(page)).toHaveCount(0);
  await page.clock.runFor(600);
  expect(await scrolls(page)).toEqual(before);
  await page.mouse.up();
  await expect(traveler(page)).toHaveCount(1);
  await page.clock.runFor(300);
  expect(await scrolls(page)).toEqual(before);
  await page.clock.runFor(1700);
  expect(await scrolls(page)).not.toEqual(before);
  expect(await inView(page)).toBe(true);
});

test('jumps to the stop with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const before = await west(page);
  await hike(page);
  await settled(page, '3,8');
  expect((await scrolls(page)).top).toBeLessThan(before.top);
  expect(await inView(page)).toBe(true);
});

/** Steps in to the closest level, and where the party is at each. */
async function closer(page: Page) {
  const button = page.getByRole('button', { name: 'Zoom in' });
  const level = page.locator('.zoom-level');
  const seen: boolean[] = [];
  while (await button.isEnabled()) {
    const now = await level.innerText();
    await button.click();
    await expect(level).not.toHaveText(now);
    seen.push(await inView(page));
  }
  return seen;
}

// The party's stop is by the map's edge, far from the middle of what shows.
const south: string[] = [];
for (let col = 7; col < 16; col++) for (let row = 13; row < 18; row++) south.push(`${col},${row}`);
const EDGE = { position: at(9, 17), destination: at(13, 17), visited: [...known, ...south] };

for (const motion of ['reduce', 'no-preference'] as const)
  test(`zooms in on the party where a trip's scroll left them, motion: ${motion}`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: motion });
    const before = await west(page, EDGE);
    await hike(page);
    await page.clock.runFor(2500);
    await settled(page, '11,16');
    expect(await scrolls(page)).not.toEqual(before);
    expect(await closer(page)).toEqual([true, true]);
  });

test('zooms in on the party after the window shrank', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await ready(page, EDGE);
  await zoomInTo(page, '2×');
  const before = await scrolls(page);
  // The smaller map has less to scroll, which moves it.
  await page.setViewportSize({ width: 1000, height: 700 });
  await expect.poll(async () => (await scrolls(page)).top).not.toBe(before.top);
  expect(await closer(page)).toEqual([true, true]);
});

for (const how of ['wheel', 'drag'] as const)
  test(`keeps the player's own view on zooming in after a ${how}`, async ({ page }) => {
    await west(page);
    await hike(page);
    await page.clock.runFor(2000);
    await settled(page, '3,8');
    const arrived = await scrolls(page);
    await page.mouse.move(300, 200);
    if (how === 'wheel') await page.mouse.wheel(0, 150);
    else {
      await page.mouse.down();
      await page.mouse.move(300, 120);
      await page.mouse.move(300, 50);
      await page.mouse.up();
    }
    await expect.poll(async () => (await scrolls(page)).top).toBeGreaterThan(arrived.top + 100);
    /** The middle of what shows, as a share of the map. */
    const middle = () =>
      page.locator('.map-wrap').evaluate((el) => ({
        x: (el.scrollLeft + el.clientWidth / 2) / el.scrollWidth,
        y: (el.scrollTop + el.clientHeight / 2) / el.scrollHeight,
      }));
    const own = await middle();
    await closer(page);
    const now = await middle();
    expect(now.x).toBeCloseTo(own.x, 2);
    expect(now.y).toBeCloseTo(own.y, 2);
  });

test('does not scroll for an old trip when the map turns or opens again', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await ready(page, { destination: at(10, 11) });
  await hike(page);
  await page.clock.runFor(2000);
  await hike(page);
  await page.clock.runFor(100);
  await expect(traveler(page)).toHaveCount(1);
  await page.setViewportSize({ width: 568, height: 320 });
  await expect(page.locator('.hex-map')).toHaveAttribute('data-west-up', 'true');
  await zoomInTo(page, '2×');
  await page.locator('.map-wrap').evaluate((el) => el.scrollTo(0, 0));
  await page.clock.runFor(1000);
  expect(await scrolls(page)).toMatchObject({ left: 0, top: 0 });
  await page.reload();
  await press(page, 'Continue journey');
  const opened = await scrolls(page);
  await page.clock.runFor(1000);
  expect(await scrolls(page)).toEqual(opened);
});
