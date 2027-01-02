import { expect, test, type Page } from '@playwright/test';
import { attack, findOrder, logLines, orders, pressBar } from './fight-orders.ts';
import { openCrowd } from './no-scroll-arena.ts';
import { withSettings } from './settings.ts';

// The fantasy fight's orders: what one press gives, and to whom.
const turn = (page: Page) => orders(page).getByRole('heading');
const focusIn = (page: Page) =>
  page.evaluate(() => document.activeElement?.closest('.commands') !== null);

test('gives one order for a double click, never the next fighter’s too', async ({ page }) => {
  await openCrowd(page, 'mage');
  await expect(turn(page)).toHaveText('Fizzwick’s turn');
  await (await findOrder(page, 'Fight', 'Wait')).dblclick();
  await expect(turn(page)).toHaveText('Snag’s turn');
  // The second click landed on Snag's Hold.
  await expect(page.locator('.aim-bar')).toHaveCount(0);
  await (await findOrder(page, 'Fight', 'Hold')).click();
  await expect(page.locator('.aim-bar')).toContainText('Hold');
});

test('keeps the focus with the orders from turn to turn', async ({ page }) => {
  await openCrowd(page, 'ordinary');
  for (const next of ['Fizzwick’s turn', 'Grukk’s turn']) {
    await (await findOrder(page, 'Fight', 'Wait')).focus();
    await page.keyboard.press('Enter');
    await expect(turn(page)).toHaveText(next);
    expect(await focusIn(page)).toBe(true);
  }
  // An order picked and put back leaves it there too.
  await (await findOrder(page, 'Fight', 'Hold')).focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => focusIn(page)).toBe(true);
  await page.keyboard.press('Backspace');
  await expect.poll(() => focusIn(page)).toBe(true);
});

test('plays on by itself while the Fighters window opens and closes', async ({ page }) => {
  await withSettings(page, { combatSpeed: 'slow' });
  await openCrowd(page, 'crowd');
  const round = page.locator('.round');
  await expect(round).toHaveText('Round 12');
  await page.getByRole('button', { name: 'Auto-resolve' }).click();
  // Each redraws the screen sooner than a round takes, which must not start its wait again.
  for (let i = 0; i < 12 && (await round.textContent()) === 'Round 12'; i += 1) {
    await page.getByRole('button', { name: 'Fighters' }).click();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
  }
  expect(await round.textContent()).not.toBe('Round 12');
});

test('offers a fighter who is mist the one order they have', async ({ page }) => {
  await openCrowd(page, 'misted');
  await expect(turn(page)).toHaveText('Snag’s turn');
  await expect(page.locator('.order')).toHaveText(['1Take form again']);
  await page.keyboard.press('1');
  await expect(turn(page)).not.toHaveText('Snag’s turn');
});

test('greys out Attack with no one in reach, and key 1 then does nothing', async ({ page }) => {
  await openCrowd(page, 'unreached');
  await expect(turn(page)).toHaveText('Grukk’s turn');
  await expect(attack(page)).toHaveAttribute('aria-disabled', 'true');
  await expect(attack(page)).toHaveAttribute('aria-keyshortcuts', '1');
  await expect(attack(page)).toContainText('no one in reach');
  await page.keyboard.press('1');
  await attack(page).click({ force: true });
  await expect(page.locator('.aim-bar')).toHaveCount(0);
  await expect(turn(page)).toHaveText('Grukk’s turn');
  // The next order keeps its own number.
  await expect(page.locator('.order').nth(1)).toHaveAttribute('aria-keyshortcuts', '2');
});

test('starts each turn on the Fight tab, and remembers each fighter’s weapon', async ({ page }) => {
  await openCrowd(page, 'ordinary');
  const weapon = orders(page).locator('.pick-line [aria-pressed="true"]');
  const first = await weapon.textContent();
  await page.keyboard.press('ArrowDown');
  await expect(weapon).not.toHaveText(first ?? '');
  const second = await weapon.textContent();
  await page.keyboard.press('ArrowRight');
  const fight = orders(page).getByRole('group', { name: 'Fight orders' });
  await expect(fight).toHaveCount(0);
  await page.getByRole('combobox', { name: 'Default action' }).selectOption('Total Defense');
  await page.locator('.round').click();
  await page.keyboard.press('d');
  await expect(turn(page)).toHaveText('Fizzwick’s turn');
  await expect(fight).toBeVisible();
  for (let i = 0; i < 4 && (await turn(page).textContent()) !== 'Snag’s turn'; i += 1)
    await (await findOrder(page, 'Fight', 'Wait')).click();
  await expect(turn(page)).toHaveText('Snag’s turn');
  await expect(weapon).toHaveText(second ?? '');
});

test('keeps every card where it is when an order is picked', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await openCrowd(page, 'crowd');
  const places = () =>
    page
      .locator('.slot:not(.empty)')
      .evaluateAll((all) =>
        all.map((c) => [c.getAttribute('data-slot'), Math.round(c.getBoundingClientRect().top)]),
      );
  const before = await places();
  await attack(page).click();
  await expect(page.locator('.slot.target').first()).toBeVisible();
  expect(await places()).toEqual(before);
});

test('keeps every card and its size as the turn passes', async ({ page }) => {
  for (const [width, height] of [
    [1280, 720],
    [1366, 768],
    [1920, 1080],
  ] as const) {
    await page.setViewportSize({ width, height });
    await openCrowd(page, 'crowd');
    const field = () =>
      page.locator('.battlefield').evaluate((f: HTMLElement) => [
        f.dataset.cards,
        ...[...f.querySelectorAll('.slot:not(.empty)')].map((c) => {
          const { top, height: tall } = c.getBoundingClientRect();
          return `${c.getAttribute('data-slot')} ${Math.round(top)} ${Math.round(tall)}`;
        }),
      ]);
    const before = await field();
    for (const next of ['Snag', 'Grukk', 'Lirael', 'Hroswitha', 'Marsan']) {
      await (await findOrder(page, 'Fight', 'Wait')).click();
      await expect(turn(page)).toHaveText(`${next}’s turn`);
      expect(await field()).toEqual(before);
    }
  }
});

test('marks whose turn it is without wrapping a name, however wide the cards', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await openCrowd(page, 'crowd');
  const grown = await page.locator('.battlefield').evaluate((field: HTMLElement) => {
    const found: string[] = [];
    const cards = [...field.querySelectorAll<HTMLElement>('.near .slot:not(.empty)')];
    const marker = field.querySelector('.acting');
    const names = cards.map((c) => c.querySelector('.fighter-name'));
    for (const size of ['full', 'filled', 'compact'])
      for (let width = 420; width <= 900; width += 8) {
        field.style.width = `${width}px`;
        field.dataset.cards = size;
        marker?.remove();
        const plain = cards.map((c) => c.offsetHeight);
        names.forEach((name, i) => {
          if (marker) name?.prepend(marker);
          if (cards[i]?.offsetHeight !== plain[i]) found.push(`${size} ${width} ${i}`);
        });
      }
    return marker ? found : ['no marker'];
  });
  expect(grown).toEqual([]);
});

test('leaves the result unread for no key still held from the winning blow', async ({ page }) => {
  await openCrowd(page, 'last');
  await attack(page).click();
  await page.locator('.aim-choice').first().click();
  await page.locator('.aim-confirm').focus();
  // Held, which repeats, then pressed again.
  for (let i = 0; i < 4; i += 1) await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await page.keyboard.press('Enter');
  await expect(page.locator('.result')).toBeFocused();
  await expect(page.locator('body')).not.toHaveAttribute('data-left');
  await page.getByRole('button', { name: 'Back to the map' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-left');
});

test('spends one round of the dying on a double click, and one spell on the hurt', async ({
  page,
}) => {
  await openCrowd(page, 'dying');
  const first = page.locator('.rescue').getByRole('option').first();
  await expect(first).toContainText('4 rounds left');
  await page.getByRole('button', { name: 'Keep trying Heal checks' }).dblclick();
  await expect(first).toContainText('3 rounds left');

  await openCrowd(page, 'wounded');
  const before = await logLines(page);
  await page.locator('.rescue-heals button').first().dblclick();
  const cast = (await logLines(page)).filter((l) => / uses | casts /.test(l)).length;
  expect(cast - before.filter((l) => / uses | casts /.test(l)).length).toBe(1);
  // One click is enough to be done.
  await page.getByRole('button', { name: 'Done healing' }).click();
  await expect(page.locator('.result')).toBeVisible();
});

test('settles on how many turns fit, whatever the width', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await openCrowd(page, 'crowd');
  const wrong = page.locator('.turn-strip').evaluate(async (strip: HTMLElement) => {
    const found: number[] = [];
    for (let width = 300; width <= 1176; width += 3) {
      strip.style.width = `${width}px`;
      await new Promise((drawn) => requestAnimationFrame(() => setTimeout(drawn)));
      const tags = [...strip.querySelectorAll<HTMLElement>('.turn')];
      const shown = tags.filter((t) => t.offsetTop === tags[0]?.offsetTop).length;
      if (!strip.textContent.includes(`1–${shown} of 37`)) found.push(width);
    }
    return found;
  });
  // A count that never settles locks up the page.
  const stuck = new Promise((no) => setTimeout(() => no('stuck'), 20_000));
  expect(await Promise.race([wrong, stuck])).toEqual([]);
});

test.describe('on the smallest phone', () => {
  test.use({ viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true });

  test('shows a touched fighter in the list before acting, where the cards are small', async ({
    page,
  }) => {
    await openCrowd(page, 'crowd');
    await (await findOrder(page, 'Fight', 'Hold')).tap();
    await page.locator('[data-slot="foe-2-7"]').tap();
    await expect(page.locator('.order.sought')).toContainText('After Barbarian Fighter [3-8]');
    await expect(page.locator('.order.sought')).toBeFocused();
    await expect(page.locator('.battlefield [aria-current="step"]')).toContainText('Fizzwick');
    await page.locator('.order.sought').tap();
    await expect(orders(page)).toHaveCount(1);
    await expect(turn(page)).not.toHaveText('Fizzwick’s turn');
  });

  test('gives the focus to a touched fighter already on the page, and only then', async ({
    page,
  }) => {
    await openCrowd(page, 'crowd');
    await (await findOrder(page, 'Fight', 'Hold')).tap();
    await expect(page.locator('.order').first()).toContainText('After Snag');
    await page.locator('[data-slot="pc-1"]').tap();
    await expect(page.locator('.order.sought')).toContainText('After Snag');
    await expect(page.locator('.order.sought')).toBeFocused();
    // Nothing is left over to pull the focus back.
    const next = page.locator('.order-foot').getByRole('button', { name: 'Next' });
    await next.focus();
    await next.press('Enter');
    await expect(next).toBeFocused();
  });

  for (const kind of ['ordinary', 'dying'])
    test(`reads out the closing line where it already listened: ${kind}`, async ({ page }) => {
      await openCrowd(page, kind);
      const heard = page.getByRole('log');
      await expect(heard).toHaveCount(1);
      // All that lands in this very element from now on.
      const said = await heard.evaluateHandle((el) => {
        const lines = new Set<string>();
        new MutationObserver(() => {
          for (const line of el.children) lines.add(line.textContent);
        }).observe(el, { childList: true, characterData: true, subtree: true });
        return { el, lines };
      });
      if (kind === 'ordinary') await pressBar(page, 'Auto-resolve');
      const over = page.locator('.result');
      const tend = page.getByRole('button', { name: /^(Done healing|Keep trying Heal checks)$/ });
      await expect(over.or(tend).first()).toBeVisible();
      while (!(await over.count())) await tend.click();
      await expect(heard).toHaveCount(1);
      const [newest] = await logLines(page);
      const all = await said.evaluate(({ el, lines }) => (el.isConnected ? [...lines] : []));
      expect(all).toContain(newest);
      // Nothing that came with its words is live as well, but for the outcome itself.
      await expect(page.locator('.fight [aria-live]')).toHaveCount(1);
    });

  test('marks which row each of the party starts, where the cards run on', async ({ page }) => {
    await openCrowd(page, 'crowd');
    await expect(page.locator('.battlefield')).toHaveAttribute('data-cards', 'tiny');
    const marks = await page.locator('.near .slots > :not(.empty)').evaluateAll((all) =>
      all.flatMap((card) => {
        const mark = /[A-Z]/.exec(getComputedStyle(card, '::before').content)?.[0];
        return mark ? [`${mark} ${card.querySelector('.slot-name')?.getAttribute('title')}`] : [];
      }),
    );
    expect(marks).toEqual(['F Fizzwick', 'R Hroswitha']);
  });

  test('opens the Fighters window while tending the dying and after', async ({ page }) => {
    for (const kind of ['dying', 'last']) {
      await openCrowd(page, kind);
      if (kind === 'last') {
        await attack(page).tap();
        await page.locator('.aim-choice').first().tap();
        await page.locator('.aim-confirm').tap();
        await expect(page.locator('.result')).toBeVisible();
      }
      await pressBar(page, 'Fighters');
      const fighters = page.getByRole('dialog', { name: 'Fighters' });
      await expect(fighters.getByRole('option').first()).toContainText(/Front|Rear/);
      await page.keyboard.press('Escape');
      await expect(fighters).toHaveCount(0);
    }
  });

  test('shows the odds over the health of each target', async ({ page }) => {
    await openCrowd(page, 'crowd');
    await attack(page).tap();
    const odds = page.locator('.far .slot.target .odds');
    await expect(odds).toHaveCount(8);
    const hidden = await odds.evaluateAll((all) =>
      all.filter((o) => {
        const { x, y, width, height } = o.getBoundingClientRect();
        const on = document.elementsFromPoint(x + width / 2, y + height / 2);
        const bar = o.closest('.slot')?.querySelector('.hp-bar');
        const over = on.includes(o) && !!bar && on.indexOf(o) < on.indexOf(bar);
        return !over || !bar.firstElementChild?.clientWidth;
      }),
    );
    expect(hidden).toHaveLength(0);
  });

  test('never confirms a target that its page no longer shows', async ({ page }) => {
    await openCrowd(page, 'crowd');
    await (await findOrder(page, 'Items', /^Scroll of The Coruscating Coffin/)).tap();
    const confirm = page.locator('.aim-confirm');
    const picked = page.locator('.aim-choice[aria-pressed="true"]');
    await page.locator('.aim-choice').first().tap();
    await expect(confirm).toBeEnabled();
    const first = await picked.getAttribute('data-aim');
    // By a key, the focus goes to the new page and previews what it lands on.
    await page.keyboard.press('PageDown');
    await expect(picked).toBeFocused();
    expect(await picked.getAttribute('data-aim')).not.toBe(first);
    await page.locator('.order-foot').getByRole('button', { name: 'Next' }).tap();
    await expect(picked).toHaveCount(0);
    await expect(confirm).toBeDisabled();
  });
});
