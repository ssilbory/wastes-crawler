import { expect, test, type Page } from '@playwright/test';
import { openSheet, openTab } from './campaign-saves.ts';
import { pickRow } from './rows.ts';
import { more } from './chrome-turns.ts';
import { hereAction } from './chrome-wastes-world.ts';

test.use({ viewport: { width: 320, height: 568 } });

async function start(page: Page) {
  await page.goto('/#/chrome/wastes');
  await page
    .getByRole('region', { name: 'Slot 1' })
    .getByRole('button', { name: 'New game' })
    .click();
  await page.getByRole('button', { name: 'Use the starter crew' }).click();
  await page.goto('/#/chrome/wastes/seed/crawl-1');
  for (const name of ['Mara Vale', 'Jin Park']) await page.getByRole('checkbox', { name }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
}

test('shows the gear, and moves a program between the deck, a stick and the rig', async ({
  page,
}) => {
  await start(page);
  const sheet = await openSheet(page, 'Jin Park', 'Gear');
  const gear = sheet.getByRole('region', { name: 'Inventory' });
  const code = sheet.getByRole('region', { name: 'Program storage' });
  await expect(gear.getByRole('option').first()).toContainText('Street Leathers · Worn');
  await expect(gear).toHaveScreenshot('gear-phone.png');
  await pickRow(page, /Memory Stick/, sheet);
  await openTab(page, 'Deck', sheet);
  await expect(code).toContainText('Full');
  const drone = await pickRow(page, /^Drone · /, sheet);
  await drone.getByRole('button', { name: 'Offload Drone' }).click();
  await expect(sheet.getByRole('status')).toHaveText('Moved Drone to memory stick.');
  await expect(drone).toContainText('on a memory stick');
  await expect(code.locator('.storage-summary')).toHaveScreenshot('memory-phone.png');
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(code).toHaveScreenshot('deck-desktop.png');
  // The button pressed is gone, so the next one of its row takes the focus.
  await drone.getByRole('button', { name: 'Return Drone to rig' }).press('Enter');
  await expect(drone.getByRole('button', { name: 'Load Drone', exact: true })).toBeFocused();
  await expect(code.getByRole('option', { selected: true })).toContainText('in the rig library');
  await openTab(page, 'Gear', sheet);
  const deck = await pickRow(page, /Scrap Deck/, sheet);
  await deck.getByRole('button', { name: /Put away/ }).press('Enter');
  await expect(gear).toContainText('No active deck');
  await openTab(page, 'Deck', sheet);
  await expect(code.getByRole('option', { name: /in the rig library/ })).toHaveCount(8);
});

test('loads, unloads and drops programs at the rig without a memory stick', async ({ page }) => {
  await start(page);
  await page.evaluate(() => {
    const key = 'wastes-crawler.chrome.world';
    const world = JSON.parse(localStorage.getItem(key) as string);
    const jin = world.crew[1];
    jin.inventory = jin.inventory.filter((i: { id: string }) => i.id !== 'memory-stick');
    jin.programs.push({ id: 'sabotage', kind: 'verb', from: 'written' });
    localStorage.setItem(key, JSON.stringify(world));
  });
  await page.reload();
  await page.getByRole('button', { name: 'Crew and rig' }).click();
  await openTab(page, 'Hacking');
  const jinRow = await pickRow(page, /^Jin Park/);
  await jinRow.getByRole('button', { name: "Open Jin Park's inventory" }).click();
  const sheet = page.getByRole('dialog', { name: 'Characters' });
  const storage = sheet.getByRole('region', { name: 'Program storage' });
  const button = (name: string) => sheet.getByRole('button', { name, exact: true });
  await expect(storage).toContainText('Deck memory 8/8 · CPU 2 · Shielding 5');
  await pickRow(page, /^Drone · /, sheet);
  await expect(storage).toContainText('1 of 2 written programs kept up');
  await expect(storage.getByRole('button', { name: /Offload/ })).toHaveCount(0);
  await button('Return Drone to rig').press('Enter');
  await expect(storage).toContainText('Deck memory 7/8');
  await expect(button('Load Drone')).toBeFocused();
  const sabotage = await pickRow(page, /^Sabotage · /, sheet);
  await button('Load Sabotage').press('Enter');
  await expect(button('Return Sabotage to rig')).toBeFocused();
  await expect(sabotage).toContainText('on the deck');
  await pickRow(page, /^Drone · /, sheet);
  await expect(button('Load Drone')).toBeDisabled();
  await expect(storage).toContainText('Deck full.');

  await pickRow(page, /^Sabotage · /, sheet);
  await button('Drop Sabotage').press('Enter');
  await expect(button('Keep')).toBeFocused();
  await button('Keep').press('Enter');
  await expect(button('Drop Sabotage')).toBeFocused();
  await button('Drop Sabotage').click();
  await button('Drop Sabotage for good').press('Enter');
  await expect(sheet.getByRole('status')).toHaveText('Dropped Sabotage.');
  await expect(storage.getByRole('option', { name: /^Sabotage/ })).toHaveCount(0);
  await openTab(page, 'Gear', sheet);
  await pickRow(page, /Scrap Deck/, sheet);
  await button('Put away Scrap Deck').click();
  await expect(sheet).toContainText('Memory 8 · CPU 2 · Shielding 5');
  await openTab(page, 'Deck', sheet);
  await pickRow(page, /^Drone · /, sheet);
  await expect(storage).toContainText('only onto a deck in use');
});

test('shows combined space for two sticks and disables offloading when full', async ({ page }) => {
  await start(page);
  await page.evaluate(() => {
    const key = 'wastes-crawler.chrome.world';
    const world = JSON.parse(localStorage.getItem(key) as string);
    const jin = world.crew[1];
    jin.inventory.find((i: { id: string }) => i.id === 'memory-stick').quantity = 2;
    jin.onStick = jin.loaded.splice(0, 5);
    localStorage.setItem(key, JSON.stringify(world));
  });
  await page.reload();
  const sheet = await openSheet(page, 'Jin Park', 'Gear');
  await expect(sheet.getByRole('option', { name: '2× Memory Stick' })).toHaveCount(1);
  await openTab(page, 'Deck', sheet);
  await expect(sheet).toContainText('Memory stick storage 5/6');
  await pickRow(page, /^\w+ · .*on the deck/, sheet);
  await sheet.getByRole('button', { name: /Offload/ }).press('Enter');
  await expect(sheet).toContainText('Memory stick storage 6/6');
  await pickRow(page, /^\w+ · .*on the deck/, sheet);
  await expect(sheet.getByRole('button', { name: /Offload/ })).toBeDisabled();
});

test('gives a worn item and moves a program onto another active deck', async ({ page }) => {
  await start(page);
  await page.evaluate(() => {
    const key = 'wastes-crawler.chrome.world';
    const world = JSON.parse(localStorage.getItem(key) as string);
    const mara = world.crew[0];
    mara.inventory.push({ kind: 'deck', id: 'tanto', quantity: 1 });
    mara.deck = 'tanto';
    localStorage.setItem(key, JSON.stringify(world));
  });
  await page.reload();
  const sheet = await openSheet(page, 'Jin Park', 'Give');
  const stun = await pickRow(page, /^Stun · /, sheet);
  await stun.getByLabel('Move to active deck').selectOption({ index: 1 });
  await sheet.getByRole('button', { name: 'Move program' }).click();
  await expect(sheet.getByRole('status')).toHaveText('Moved Stun to Mara Vale.');
  // The taker stays picked for the next thing.
  await pickRow(page, /^Street Leathers/, sheet);
  await sheet.getByRole('button', { name: 'Give item' }).click();
  await expect(sheet.getByRole('status')).toHaveText('Moved Street Leathers to Mara Vale.');
  await openTab(page, 'Gear', sheet);
  await expect(sheet).toContainText('No armor worn');
  await openTab(page, 'Deck', sheet);
  await expect(sheet).toContainText('Deck memory 7/8');
  await page.reload();
  await openSheet(page, 'Mara Vale', 'Deck');
  await expect(sheet).toContainText('Deck memory 1/10');
  await expect(sheet.getByRole('option', { name: /^Stun · .*on the deck/ })).toHaveCount(1);
  await openTab(page, 'Gear', sheet);
  await expect(sheet.getByRole('option', { name: /Street Leathers/ })).toHaveCount(2);
});

test('frees space for the transit records in the crawl with a full starter deck', async ({
  page,
}) => {
  await start(page);
  await hereAction(page, 'Visit Gate Nine');
  await openTab(page, 'Jobs');
  await page.getByRole('button', { name: 'Accept contract' }).click();
  await page.getByRole('button', { name: 'Map', exact: true }).click();
  await page.locator('[data-hex="12,7"]').click();
  await page.getByRole('button', { name: 'Travel there' }).click();
  await hereAction(page, 'Go into Old Transit Hub');
  // The cable access point for this seed is the safe at 2,6.
  const entrance = await page.evaluate(() => {
    const key = 'wastes-crawler.chrome.world';
    const world = JSON.parse(localStorage.getItem(key) as string);
    const entry = world.crawl.at;
    world.crawl.at = { x: 2, y: 6 };
    localStorage.setItem(key, JSON.stringify(world));
    return entry;
  });
  await page.reload();
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const connect = async (full: boolean) => {
    await button('Jack in').click();
    await expect(page.getByText(/Deck full. Copying a file/)).toHaveCount(full ? 1 : 0);
    await button('Jack in here').click();
    await button('To cyberspace').click();
    await button('Server').click();
    await button('Move here').click();
    await page.getByRole('tab', { name: 'Run', exact: true }).click();
    await button('End round').click();
  };
  await connect(true);
  await button('Back to the crew').click();
  const sheet = await openSheet(page, 'Jin Park', 'Deck');
  const storage = page.getByRole('region', { name: 'Program storage' });
  await pickRow(page, /^Drone · /, sheet);
  await expect(storage).toContainText('Jack out before transferring');
  await expect(storage.getByRole('button', { name: /Drone/ })).toHaveCount(0);
  await button('Close').click();
  await button('Jack in').click();
  await button('To cyberspace').click();
  await page.getByRole('tab', { name: 'Run', exact: true }).click();
  await button('Copy a datafile').click();
  await expect(page.getByRole('alert')).toContainText('Jack out');
  await button('Jack out').click();
  await openSheet(page, 'Jin Park', 'Deck');
  await expect(storage).toContainText('Deck memory 8/8');
  await pickRow(page, /^Drone · /, sheet);
  await button('Offload Drone').click();
  await expect(storage).toContainText('Memory stick storage 1/3');
  await expect(storage).toContainText('Deck memory 7/8');
  await expect(button('Reload Drone in 15 minutes')).toBeEnabled();
  await page.reload();
  await connect(false);
  await button('Copy a datafile').click();
  await expect(page.locator('.net-latest')).toContainText('copies a datafile');
  await button('Jack out').click();
  await openSheet(page, 'Jin Park', 'Deck');
  await pickRow(page, /^Drone · /, sheet);
  await expect(storage).toContainText('Finish the encounter first');
  await expect(button('Reload Drone in 15 minutes')).toHaveCount(0);
  await expect(storage).toContainText('Deck memory 8/8');
  await button('Close').click();
  await button('Fight').click();
  await more(page);
  await button('Auto-resolve').click();
  await button('Back to the crawl').click();
  await openSheet(page, 'Jin Park', 'Deck');
  await pickRow(page, /^Drone · /, sheet);
  await expect(button('Reload Drone in 15 minutes')).toBeDisabled();
  await expect(storage).toContainText('Paydata takes up 1 slot');
  // Skip the return walk and drive, keeping the actual file, loadout and contract.
  await page.evaluate((at) => {
    const key = 'wastes-crawler.chrome.world';
    const world = JSON.parse(localStorage.getItem(key) as string);
    world.crawl.at = at;
    localStorage.setItem(key, JSON.stringify(world));
  }, entrance);
  await page.reload();
  await button('Back to the rig').click();
  await page.evaluate(() => {
    const key = 'wastes-crawler.chrome.world';
    const world = JSON.parse(localStorage.getItem(key) as string);
    world.position = { col: 2, row: 12 };
    localStorage.setItem(key, JSON.stringify(world));
  });
  await page.reload();
  await hereAction(page, 'Visit Gate Nine');
  await openTab(page, 'Jobs');
  await page.getByRole('button', { name: /Deliver datafile/ }).click();
  await button('Map').click();
  await openSheet(page, 'Jin Park', 'Deck');
  await pickRow(page, /^Drone · /, sheet);
  await button('Reload Drone').click();
  await expect(storage).toContainText('Memory stick storage 0/3');
  await expect(storage).toContainText('Deck memory 8/8');
});
