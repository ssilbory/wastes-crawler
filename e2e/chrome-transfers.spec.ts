import { expect, test, type Page } from '@playwright/test';
import { openTab, pickRow } from './campaign-saves.ts';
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

test('shows equipment, the pack and program locations at both widths', async ({ page }) => {
  await start(page);
  await page.getByRole('button', { name: "Open Jin Park's character sheet" }).click();
  const inventory = page.getByRole('region', { name: 'Inventory' });
  const storage = inventory.getByRole('region', { name: 'Program storage' });
  const pack = inventory.getByRole('list', { name: 'Pack' });
  await expect(pack).toContainText('Memory Stick');
  await expect(storage).toContainText('Full');
  await expect(inventory.getByRole('list', { name: 'Equipment slots' })).toHaveScreenshot(
    'slots-phone.png',
  );
  await inventory.getByRole('button', { name: 'Offload Drone' }).click();
  await expect(storage.getByRole('group', { name: 'Memory stick' })).toContainText('Drone');
  await expect(storage.locator('.storage-summary')).toHaveScreenshot('memory-phone.png');
  expect(await inventory.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.setViewportSize({ width: 1280, height: 1200 });
  await expect(inventory).toHaveScreenshot('inventory-desktop.png');
  await inventory.getByRole('button', { name: 'Return Drone to rig' }).press('Enter');
  await expect(storage.getByRole('button', { name: 'Load Drone', exact: true })).toBeFocused();
  await expect(storage.getByRole('group', { name: 'Rig library' })).toContainText('Drone');
  await inventory.getByRole('button', { name: /Put away/ }).press('Enter');
  await expect(inventory.getByRole('button', { name: /Use deck/ })).toBeFocused();
  await expect(
    storage.getByRole('group', { name: 'Rig library' }).getByRole('listitem'),
  ).toHaveCount(8);
  await expect(inventory).toContainText('No active deck');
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
  const inventory = page.getByRole('region', { name: 'Inventory' });
  const storage = inventory.getByRole('region', { name: 'Program storage' });
  const deck = storage.getByRole('group', { name: /Loaded on/ });
  const library = storage.getByRole('group', { name: 'Rig library' });
  const button = (name: string) => inventory.getByRole('button', { name, exact: true });
  await expect(storage).toContainText('Deck memory 8/8 · CPU 2 · Shielding 5');
  await expect(storage).toContainText('1 of 2 written programs kept up');
  await expect(storage.getByRole('button', { name: /Offload/ })).toHaveCount(0);
  await expect(button('Load Sabotage')).toBeDisabled();
  await expect(button('Load Sabotage')).toHaveAccessibleDescription(/Deck full/);
  await button('Return Drone to rig').press('Enter');
  await expect(button('Load Drone')).toBeFocused();
  await expect(library).toContainText('Drone');
  await expect(storage).toContainText('Deck memory 7/8');
  await button('Load Sabotage').press('Enter');
  await expect(button('Return Sabotage to rig')).toBeFocused();
  await expect(deck).toContainText('Sabotage');
  await expect(button('Load Drone')).toBeDisabled();
  expect(await inventory.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);

  const drop = inventory.getByRole('group', { name: 'Drop a program' });
  const pick = drop.getByRole('combobox');
  await pick.selectOption('sabotage');
  await button('Drop').press('Enter');
  await expect(button('Keep')).toBeFocused();
  await button('Keep').press('Enter');
  await expect(button('Drop')).toBeFocused();
  await expect(deck).toContainText('Sabotage');
  await button('Drop').click();
  await button('Drop Sabotage for good').press('Enter');
  await expect(pick).toBeFocused();
  await expect(drop.getByRole('status')).toHaveText('Dropped Sabotage.');
  await expect(storage).not.toContainText('Sabotage');
  await expect(storage).toContainText('0 of 2 written programs kept up');
  await button('Put away Scrap Deck').click();
  await expect(inventory.getByRole('list', { name: 'Pack' })).toContainText(
    'Memory 8 · CPU 2 · Shielding 5',
  );
  await expect(button('Load Drone')).toHaveAccessibleDescription(/deck in use/);
  await page.reload();
  await page.getByRole('button', { name: "Open Jin Park's character sheet" }).click();
  await expect(library.getByRole('listitem')).toHaveCount(8);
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
  await page.getByRole('button', { name: "Open Jin Park's character sheet" }).click();
  const sheet = page.getByRole('dialog', { name: 'Characters' });
  await expect(sheet.getByRole('list', { name: 'Pack' })).toContainText('2× Memory Stick');
  await expect(sheet).toContainText('Memory stick storage 5/6');
  const offload = sheet.getByRole('button', { name: /Offload/ }).first();
  await offload.press('Enter');
  await expect(sheet).toContainText('Memory stick storage 6/6');
  await expect(offload).toBeDisabled();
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
  await page.getByRole('button', { name: "Open Jin Park's character sheet" }).click();
  const sheet = page.getByRole('dialog', { name: 'Characters' });
  const box = sheet.getByRole('group', { name: 'Crew transfers' });
  const select = box.getByRole('combobox').first();
  await select.selectOption('program:stun');
  await box.getByLabel('Move to active deck').selectOption({ index: 1 });
  await box.getByRole('button', { name: 'Move program' }).click();
  await expect(box.getByRole('status')).toContainText('Mara Vale');
  await expect(sheet).toContainText('Deck memory 7/8');
  await select.selectOption({ value: 'armor:street-leathers' });
  await box.getByRole('button', { name: 'Give item' }).click();
  await expect(sheet).toContainText('Ordinary clothes');
  await page.reload();
  await page.getByRole('button', { name: "Open Mara Vale's character sheet" }).click();
  await expect(sheet).toContainText('Deck memory 1/10');
  await expect(sheet.getByRole('group', { name: /Loaded on Tanto/i })).toContainText('Stun');
  await expect(sheet).toContainText('9 free');
  await expect(sheet.getByRole('list', { name: 'Pack' })).toContainText('Street Leathers');
  await expect(sheet.getByRole('button', { name: /Take off Street Leathers/ })).toHaveCount(1);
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
  await button("Open Jin Park's character sheet").click();
  const storage = page.getByRole('region', { name: 'Program storage' });
  await expect(storage).toContainText('Jack out before transferring');
  await expect(storage).toContainText('Drone');
  await expect(storage.getByRole('button')).toHaveCount(0);
  await button('Close').click();
  await button('Jack in').click();
  await button('To cyberspace').click();
  await page.getByRole('tab', { name: 'Run', exact: true }).click();
  await button('Copy a datafile').click();
  await expect(page.getByRole('alert')).toContainText('Jack out');
  await button('Jack out').click();
  await button("Open Jin Park's character sheet").click();
  await expect(storage).toContainText('Deck memory 8/8');
  await button('Offload Drone').click();
  await expect(storage).toContainText('Memory stick storage 1/3');
  await expect(storage).toContainText('Deck memory 7/8');
  await expect(button('Reload Drone in 15 minutes')).toBeEnabled();
  expect(await storage.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.reload();
  await connect(false);
  await button('Copy a datafile').click();
  await expect(page.locator('.net-latest')).toContainText('copies a datafile');
  await button('Jack out').click();
  await button("Open Jin Park's character sheet").click();
  await expect(storage).toContainText('Finish the encounter first');
  await expect(button('Reload Drone in 15 minutes')).toHaveCount(0);
  await expect(storage).toContainText('Deck memory 8/8');
  await button('Close').click();
  await button('Fight').click();
  await button('Auto-resolve').click();
  await button('Back to the crawl').click();
  await button("Open Jin Park's character sheet").click();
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
  await button("Open Jin Park's character sheet").click();
  await button('Reload Drone').click();
  await expect(storage).toContainText('Memory stick storage 0/3');
  await expect(storage).toContainText('Deck memory 8/8');
});
