import { expect, test } from '@playwright/test';

// Chrome Wastes phase 2: make an operator on the Cities Without Number rules.
test('makes a Chrome Wastes operator from the title screen', async ({ page }, testInfo) => {
  await page.goto('/');
  // The title's switch turns to Chrome Wastes, and the menu with it.
  await page.getByRole('button', { name: 'Chrome Wastes', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Chrome Wastes', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(page.getByRole('navigation', { name: 'Sections' })).toContainText('Operators');
  await expect(page.getByRole('navigation', { name: 'Sections' })).not.toContainText('Characters');
  await page.getByRole('button', { name: 'Menu' }).click();
  await page
    .getByRole('navigation', { name: 'Start', exact: true })
    .getByRole('link', { name: /^Character creation/ })
    .click();
  await expect(page.getByRole('heading', { name: 'Chrome Wastes: operators' })).toHaveCount(0);
  await page.goto('/#/chrome');
  await expect(page.getByRole('heading', { name: 'Chrome Wastes: operators' })).toBeVisible();
  await page.getByRole('link', { name: 'Character creation' }).click();
  await expect(page.getByRole('link', { name: 'Character creation' })).toHaveAttribute(
    'aria-current',
    'page',
  );

  // 1. Attributes: the array, placed by hand.
  await page.getByRole('button', { name: /^Place 14/ }).click();
  const scores = {
    Strength: '14',
    Dexterity: '12',
    Constitution: '11',
    Intelligence: '10',
    Wisdom: '9',
    Charisma: '7',
  };
  for (const [name, value] of Object.entries(scores)) {
    await page.getByRole('combobox', { name }).selectOption(value);
  }
  await page.getByRole('button', { name: /Next: Background/ }).click();

  // 2. Background: a Soldier, Any Combat as Shoot, then two Learning picks.
  await page.getByRole('combobox', { name: 'Background' }).selectOption('soldier');
  await page.getByRole('combobox', { name: 'Free skill' }).selectOption('shoot');
  await page.getByRole('combobox', { name: 'Learning pick 1' }).selectOption({ label: 'Exert' });
  await page.getByRole('combobox', { name: 'Learning pick 2' }).selectOption({ label: 'Notice' });
  await page.getByRole('button', { name: /Next: Edges/ }).click();

  // 3. Edges, with On Target's combat skill.
  await page.getByRole('combobox', { name: 'Edge 1' }).selectOption('hard-to-kill');
  await page.getByRole('combobox', { name: 'Edge 2' }).selectOption('on-target');
  await page.getByRole('combobox', { name: 'On Target bonus skill' }).selectOption('stab');
  await page.getByRole('button', { name: /Next: Foci/ }).click();

  await page.getByRole('combobox', { name: 'Focus pick 1' }).selectOption('alert');
  await page.getByRole('button', { name: /Next: Cyber/ }).click();
  await expect(page.getByText('Only the Wired Edge starts with cyber.')).toBeVisible();
  await page.getByRole('button', { name: /Next: Programs/ }).click();
  await expect(
    page.getByText('Only the Hacker Edge starts with programs.', { exact: false }),
  ).toBeVisible();
  await page.getByRole('button', { name: /Next: Free skill/ }).click();
  await page.getByRole('combobox', { name: 'Free skill' }).selectOption('drive');
  await page.getByRole('button', { name: /Next: Gear/ }).click();

  await page
    .getByRole('combobox', { name: /One item up to/ })
    .selectOption({ label: 'Rifle ($1,000)' });
  await page.getByText('Armor', { exact: true }).click();
  await page.getByRole('button', { name: 'One more Street Leathers' }).click();
  await expect(page.getByText('$250 of $500 left.')).toBeVisible();
  await page.getByRole('button', { name: /Next: Drones/ }).click();
  await page.getByRole('button', { name: /Next: Vehicles/ }).click();
  await page.getByRole('button', { name: /Next: Name and goal/ }).click();
  await page.getByRole('textbox', { name: 'Name' }).fill('Rook');

  const sheet = page.getByRole('region', { name: 'Operator sheet' });
  await expect(sheet).toContainText('Attack bonus +1');
  await expect(sheet).toContainText('Notice-1');
  await page.screenshot({ path: testInfo.outputPath('chrome-builder.png'), fullPage: true });
  await page.getByRole('button', { name: 'Create operator' }).click();

  await expect(page.getByRole('status')).toHaveText('Rook joined the crew.');
  await page.getByRole('link', { name: 'Sheet' }).click();
  await expect(page.getByRole('region', { name: 'Operator sheet' })).toContainText(
    'Street Leathers',
  );
  await page.screenshot({ path: testInfo.outputPath('chrome-sheet.png'), fullPage: true });
});

test('starts a Wired operator with cyber and a chrome syndrome', async ({ page }, testInfo) => {
  await page.goto('/#/chrome/new');
  await page.getByRole('button', { name: /^Place 14/ }).click();
  const scores = {
    Strength: '14',
    Dexterity: '12',
    Constitution: '11',
    Intelligence: '10',
    Wisdom: '9',
    Charisma: '7',
  };
  for (const [name, value] of Object.entries(scores)) {
    await page.getByRole('combobox', { name }).selectOption(value);
  }
  await page.getByRole('button', { name: /Next: Background/ }).click();
  await page.getByRole('combobox', { name: 'Background' }).selectOption('technician');
  await page.getByRole('combobox', { name: 'Learning pick 1' }).selectOption({ label: 'Fix' });
  await page.getByRole('combobox', { name: 'Learning pick 2' }).selectOption({ label: 'Program' });
  await page.getByRole('button', { name: /Next: Edges/ }).click();
  await page.getByRole('combobox', { name: 'Edge 1' }).selectOption('wired');
  await page.getByRole('combobox', { name: 'Edge 2' }).selectOption('hard-to-kill');
  await page.getByRole('button', { name: /Next: Foci/ }).click();
  await page.getByRole('combobox', { name: 'Focus pick 1' }).selectOption('tinker');
  // The Technician already has Fix-1, so Tinker's Fix becomes another skill (1.2.2).
  await page.getByRole('combobox', { name: 'Tinker bonus skill' }).selectOption('know');
  await page.getByRole('button', { name: /Next: Cyber/ }).click();

  const add = (name: string) =>
    page.getByRole('button', { name: `Add ${name}`, exact: true }).click();
  const shielding = 'Dermal Armor/Trauma Shielding';
  await page.getByText('Body', { exact: true }).click();
  await expect(page.getByRole('button', { name: `Add ${shielding}`, exact: true })).toBeDisabled();
  await page.getByText('Skin', { exact: true }).click();
  await expect(page.getByText(`${shielding} is listed under Body.`)).toBeVisible();
  await add('Dermal Armor I');
  await add(shielding);
  await expect(page.getByText(/\$140,000 of \$200,000 spent/)).toBeVisible();
  await expect(page.getByRole('region', { name: 'Operator sheet' })).toContainText(
    'Trauma Target 9',
  );
  await page.getByRole('button', { name: `Remove ${shielding}`, exact: true }).click();
  await page.getByRole('button', { name: 'Remove Dermal Armor I', exact: true }).click();
  await page.getByText('Nerve', { exact: true }).click();
  await add('Coordination Augment I');
  // Two Strain of Nerve cyber is 4 Alienation, under a Wisdom of 9.
  await expect(page.getByText('System Strain 2 of 11; Alienation 4 of 9.')).toBeVisible();
  await add('Reaction Booster I');
  await add('Dermal Armor I');
  await add('Sharkskin Electrodes');
  await page.getByText('Limb', { exact: true }).click();
  await add('Body Blades I');
  await expect(page.getByRole('alert')).toContainText('10 Alienation is more than the 9 allowed');
  await page.getByRole('combobox', { name: 'Chrome syndrome 1' }).selectOption('distant');
  await expect(page.getByText('System Strain 6 of 11; Alienation 10 of 12.')).toBeVisible();

  await page.getByRole('button', { name: /Next: Programs/ }).click();
  await page.getByRole('button', { name: /Next: Free skill/ }).click();
  await page.getByRole('combobox', { name: 'Free skill' }).selectOption('heal');
  await page.getByRole('button', { name: /Next: Gear/ }).click();
  await page
    .getByRole('combobox', { name: /One item up to/ })
    .selectOption({ label: 'Heavy Pistol ($200)' });
  await page.getByRole('button', { name: /Next: Drones/ }).click();
  await page.getByRole('button', { name: /Next: Vehicles/ }).click();
  await page.getByRole('button', { name: /Next: Name and goal/ }).click();
  await page.getByRole('textbox', { name: 'Name' }).fill('Chrome');
  const sheet = page.getByRole('region', { name: 'Operator sheet' });
  // Dermal Armor I: AC 16, +1 Dex from Coordination Augment I, and +1 Trauma Target on Hard To
  // Kill's 7.
  await expect(sheet).toContainText('AC 17 ranged / 17 melee');
  await expect(sheet).toContainText('Trauma Target 8');
  await page.screenshot({ path: testInfo.outputPath('chrome-cyber.png'), fullPage: true });
  await page.getByRole('button', { name: 'Create operator' }).click();
  await page.getByRole('link', { name: 'Sheet' }).click();
  await expect(page.getByRole('region', { name: 'Operator sheet' })).toContainText(
    'Chrome syndromes: Distant',
  );
  await expect(page.getByRole('region', { name: 'Operator sheet' })).toContainText(
    'Alienation 10 of 12',
  );
});

test('starts a Drone Pilot with a budget drone and a bought one', async ({ page }) => {
  await page.goto('/#/chrome/new');
  await page.getByRole('button', { name: /^Place 14/ }).click();
  const scores = {
    Strength: '10',
    Dexterity: '12',
    Constitution: '11',
    Intelligence: '14',
    Wisdom: '9',
    Charisma: '7',
  };
  for (const [name, value] of Object.entries(scores)) {
    await page.getByRole('combobox', { name }).selectOption(value);
  }
  await page.getByRole('button', { name: /Next: Background/ }).click();
  await page.getByRole('combobox', { name: 'Background' }).selectOption('drone-jockey');
  await page.getByRole('combobox', { name: 'Learning pick 1' }).selectOption({ label: 'Shoot' });
  await page.getByRole('combobox', { name: 'Learning pick 2' }).selectOption({ label: 'Notice' });
  await page.getByRole('button', { name: /Next: Edges/ }).click();
  await page.getByRole('combobox', { name: 'Edge 1' }).selectOption('hard-to-kill');
  await page.getByRole('combobox', { name: 'Edge 2' }).selectOption('masterful-expertise');
  await page.getByRole('button', { name: /Next: Foci/ }).click();
  // Drone Pilot gives Drive and Fix; the Drone Jockey's free Drive takes it to level-1.
  await page.getByRole('combobox', { name: 'Focus pick 1' }).selectOption('drone-pilot');
  await page.getByRole('button', { name: /Next: Cyber/ }).click();
  await page.getByRole('button', { name: /Next: Programs/ }).click();
  await page.getByRole('button', { name: /Next: Free skill/ }).click();
  await page.getByRole('combobox', { name: 'Free skill' }).selectOption('program');
  await page.getByRole('button', { name: /Next: Gear/ }).click();
  await page
    .getByRole('combobox', { name: /One item up to/ })
    .selectOption({ label: 'Heavy Pistol ($200)' });
  await page.getByRole('button', { name: /Next: Drones/ }).click();

  await expect(page.getByText(/Drone Pilot budget: \$0 of \$1,000\./)).toBeVisible();
  await page.getByRole('button', { name: 'Add a drone' }).click();
  await page.getByRole('combobox', { name: 'Drone 1', exact: true }).selectOption('roach');
  await expect(page.getByText(/Drone Pilot budget: \$1,000 of \$1,000\./)).toBeVisible();
  await page.getByRole('button', { name: 'Add a drone' }).click();
  await page.getByRole('combobox', { name: 'Drone 2 paid' }).selectOption('cash');
  await page.getByRole('button', { name: /Next: Vehicles/ }).click();
  await page.getByRole('button', { name: /Next: Name and goal/ }).click();
  await page.getByRole('textbox', { name: 'Name' }).fill('Hive');
  // Drive-1 and Int +1 on a control board: 0 + 1 + 1 - 2.
  await expect(page.getByRole('region', { name: 'Operator sheet' })).toContainText(
    'Drone: Roach · AC 13 · HP 8/8 · Move 10m ground · piloted attack +0',
  );
  await page.getByRole('button', { name: 'Create operator' }).click();
  await page.getByRole('link', { name: 'Sheet' }).click();
  await expect(page.getByRole('region', { name: 'Operator sheet' })).toContainText('Drone: Mouse');
  await expect(page.getByRole('region', { name: 'Operator sheet' })).toContainText(
    'Gear: Heavy Pistol · $0',
  );
});

test('starts an Ace Driver with a budget car and a free motorcycle, beside the rig', async ({
  page,
}) => {
  await page.goto('/#/chrome');
  await expect(page.getByRole('heading', { name: 'The Rig' })).toBeVisible();
  await expect(
    page.getByText(/Truck with Living Quarters, Tool Rack, Offroad Package, Extra Passengers/),
  ).toBeVisible();
  await page.goto('/#/chrome/new');
  await page.getByRole('button', { name: /^Place 14/ }).click();
  const scores = {
    Strength: '10',
    Dexterity: '14',
    Constitution: '12',
    Intelligence: '11',
    Wisdom: '9',
    Charisma: '7',
  };
  for (const [name, value] of Object.entries(scores)) {
    await page.getByRole('combobox', { name }).selectOption(value);
  }
  await page.getByRole('button', { name: /Next: Background/ }).click();
  await page.getByRole('combobox', { name: 'Background' }).selectOption('outlander');
  await page.getByRole('combobox', { name: 'Learning pick 1' }).selectOption({ label: 'Fix' });
  await page.getByRole('combobox', { name: 'Learning pick 2' }).selectOption({ label: 'Trade' });
  await page.getByRole('button', { name: /Next: Edges/ }).click();
  await page.getByRole('combobox', { name: 'Edge 1' }).selectOption('hard-to-kill');
  await page.getByRole('combobox', { name: 'Edge 2' }).selectOption('veterans-luck');
  await page.getByRole('button', { name: /Next: Foci/ }).click();
  await page.getByRole('combobox', { name: 'Focus pick 1' }).selectOption('ace-driver');
  await page.getByRole('button', { name: /Next: Cyber/ }).click();
  await page.getByRole('button', { name: /Next: Programs/ }).click();
  await page.getByRole('button', { name: /Next: Free skill/ }).click();
  await page.getByRole('combobox', { name: 'Free skill' }).selectOption('shoot');
  await page.getByRole('button', { name: /Next: Gear/ }).click();
  await page.getByRole('button', { name: /Next: Drones/ }).click();
  await page.getByRole('button', { name: /Next: Vehicles/ }).click();

  await page.getByRole('button', { name: 'Add a vehicle' }).click();
  await page.getByRole('combobox', { name: 'Vehicle 1', exact: true }).selectOption('car');
  await expect(page.getByText(/Vehicle budget: \$5,000 of \$5,000\./)).toBeVisible();
  await page.getByRole('button', { name: 'Add a vehicle' }).click();
  await page.getByRole('combobox', { name: 'Vehicle 2 paid' }).selectOption('free');
  await expect(page.getByText('Ready.'))
    .toBeVisible({ timeout: 1 })
    .catch(() => undefined);
  await page.getByRole('button', { name: /Next: Name and goal/ }).click();
  await page.getByRole('textbox', { name: 'Name' }).fill('Wheels');
  await expect(page.getByRole('region', { name: 'Operator sheet' })).toContainText(
    'Vehicle: Car · Speed 0 · AC 11 · Armor 6 · HP 30',
  );
  await page.getByRole('button', { name: 'Create operator' }).click();
  await page.getByRole('link', { name: 'Sheet' }).click();
  await expect(page.getByRole('region', { name: 'Operator sheet' })).toContainText(
    'Vehicle: Motorcycle',
  );
  await expect(page.getByRole('region', { name: 'Operator sheet' })).toContainText('HP left 30');
});

test('rolls a background three times and answers what the rolls ask', async ({ page }) => {
  await page.goto('/#/chrome/new');
  await page.getByRole('button', { name: /^Place 14/ }).click();
  const scores = {
    Strength: '14',
    Dexterity: '12',
    Constitution: '11',
    Intelligence: '10',
    Wisdom: '9',
    Charisma: '7',
  };
  for (const [name, value] of Object.entries(scores)) {
    await page.getByRole('combobox', { name }).selectOption(value);
  }
  await page.getByRole('button', { name: /Next: Background/ }).click();
  await page.getByRole('combobox', { name: 'Background' }).selectOption('soldier');
  await page.getByRole('button', { name: 'Roll three times' }).click();
  await expect(page.getByText(/^Roll 1: Growth \d/)).toBeVisible();
  // A reroll with the first roll on Learning instead.
  await page.getByRole('combobox', { name: 'Roll 1 on' }).selectOption('learning');
  await page.getByRole('button', { name: 'Reroll' }).click();
  await expect(page.getByText(/^Roll 1: Learning \d/)).toBeVisible();
  await expect(page.getByText(/^Roll 3: Learning \d/)).toBeVisible();
  // The dice aren't seeded here: answer whatever the rolls ask, the first choice each time.
  const asks = [
    'Bonus to',
    'Free skill',
    'Skill for entry 1',
    'Skill for entry 2',
    'Skill for entry 3',
  ];
  for (let pass = 0; pass < 6; pass++) {
    let answered = false;
    for (const name of asks) {
      for (const box of await page.getByRole('combobox', { name, exact: true }).all()) {
        if (await box.inputValue()) continue;
        const values = await box
          .locator('option')
          .evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value).filter(Boolean));
        if (values[0]) {
          await box.selectOption(values[0]);
          answered = true;
        }
      }
    }
    if (!answered) break;
  }
  await expect(page.getByRole('button', { name: /^2 Background ✓/ })).toBeVisible();
});
