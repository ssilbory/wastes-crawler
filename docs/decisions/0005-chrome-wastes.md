# 0005: Chrome Wastes, a second game on the Cities Without Number rules

Status: accepted, 2026-11-23

## Context

Sam wants a new mode built on the Cities Without Number SRD (vendor/cwn-srd/) instead of Worlds Without Number: the wasteland outside a city, focused on cars, drones, and cybernetics. CWN's character model (no classes; Edges, foci, and Contacts), its combat (Trauma Dice, Damage Soak), and its gear (cyberware, drones, vehicles) don't slot into the WWN ruleset the game plays now.

## Decision

Sam's calls, 2026-11-23:

- **Separate mode, named Chrome Wastes.** Picked on the title screen. It shares the engine (grid crawler, hex overland, saves, the seeded RNG) but has its own ruleset, content, character roster, and save slots. It is not a realm of the fantasy game.
- **Humans only.** Characters differ by background, Edges, foci, and cyberware.
- **Magic later.** CWN 6.0 is left out for now, and the design keeps room to add it.
- **Hacking later.** Cyberspace (CWN 4.0) is left out for now and comes in a later phase.
- **The city is never entered.** It stays on the horizon and sends contracts, trade, and threats out into the wastes.
- **Vehicles.** The party's car drives on the hex map, so travel is by car unless it is disabled. The rig is the party's home base, and road encounters are fought as vehicle combat (CWN 2.4.8, chases 2.6.2). A car at zero hit points is disabled and can be towed or repaired, not totaled (a house rule; the SRD totals it).
- **Drones** fight in crawl fights and in vehicle combat, and scout the overland map.
- **Crawl levels** are pre-collapse ruins, the city's dumping grounds (abandoned labs, waste zones, test sites), raider strongholds, and underground sites (metro tunnels, storm drains, silos).
- **Foes** are gangs and raiders (CWN 5.5), corp security (CWN 5.4), and rogue machines.
- **Money** is CWN dollars at SRD prices.
- **Starting gear** uses CWN 1.6.2's focus gear budgets.
- **Story** is a ladder of bosses, like the Wastes' warlords.
- **Settlements** (truck stops, scrap markets, water holds) are for trade; the rig is for rest and repairs.

## Consequences

- The rules layer needs a ruleset boundary so WWN and CWN code don't import each other. Shared pieces (dice, RNG, grid, hex) stay common.
- CWN content is extracted from the vendored SRD by its own extractor into its own generated folder, under the same never-edit-by-hand rule as data/srd/.
- Fantasy saves and characters are untouched.
- Every rule Chrome Wastes uses cites vendor/cwn-srd/ by section number. House rules go in docs/rules-adaptation.md under Chrome Wastes.

## Phases

1. Foundation: CWN SRD extraction, the ruleset switch, and CWN's combat core (Trauma, Soak, Shock).
2. Operators: character creation with Edges, foci, backgrounds, and focus gear budgets.
3. Cybernetics: installing cyberware, System Strain, maintenance, and alienation.
4. Drones: deploying them, control boards and Remote Control Units, and drone combat in the crawler.
5. Vehicles: the car on the hex map, the rig as home base, vehicle combat and chases, fittings and mods, and disabling and towing.
6. The wastes: maps, settlements, crawl levels, foes, and the boss ladder.
7. Cyberspace hacking.
8. Magic (Sam's calls, 2026-11-26): optional, set at new game. The current wastes are the normal world; a separate magical world has magic on by default and adds orcs, trolls, dragons, and zombies as foes. Mages, summoners, the Graced, and magic items all go in, and races (orcs, elves, goblins, trolls, dwarves) are backgrounds. Details in docs/rules-adaptation.md, Chrome Wastes magic.
