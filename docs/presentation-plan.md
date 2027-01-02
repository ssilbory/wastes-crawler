# Presentation plan

The plan for continued development after the rules and content phases in
`docs/plan.md`. Those phases held the renderer to wireframe until the game
loop was complete (plan.md, Risks: Renderer rabbit hole). The loop is
complete now, so this plan turns to how the game looks and how its fights
read.

## Ground rules (Sam's calls)

- **No external assets for now.** Every texture, glyph, and portrait is
  generated in code: SVG geometry from `src/render/`, drawn by `src/ui/`. If
  generated art doesn't hold up, the fallback is images made from prompts to
  an image model, checked into the repo with their prompts. The Chrome crawl
  and fantasy encounter portraits follow [ADR 0006](decisions/0006-generated-encounter-art.md).
  No third-party art packs.
- **Layers stay as they are.** `src/render/` returns plain drawing data
  (points, path strings, colors) and stays covered at 100%. `src/ui/` only
  turns that data into elements and CSS.
- **Deterministic.** Variation (which stone is cracked, where a joint
  falls) comes from a hash of the cell and side, never from an RNG, so a
  view looks the same on every visit and in every screenshot. Game
  randomness still goes only through the seeded RNG.
- **Motion is optional.** Flicker and transitions are CSS animations, off
  under `prefers-reduced-motion`. Playwright screenshots freeze animations,
  so baselines stay stable.
- **Presentation is not rules.** Nothing here changes a roll, a number, or a
  turn. Any combat change that does (stage V5) needs a ruling in
  `docs/rules-adaptation.md` first.
- **Screenshots.** Each stage that changes the look updates the e2e
  baselines in the same PR, so the diff shows the change.

## Stages

| Stage | Scope                                                                                                                                                                                                                                                                                            | Exit                                                                                                               |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| V1    | Dungeon view. Light falloff and tint by source (torch, lantern, Light of Faith, sight without light), dimming as the light's die steps down, torch flicker. Perspective-correct procedural detail: coursed stone on walls, planks and iron bands on doors, flagstones on the floor, stair treads | Done: see V1 below. The level editor's test walk shares the same view                                              |
| V2    | Overland map. Terrain glyphs per hex (trees, hills, peaks, reeds, ripples) as SVG symbols, roads and rivers as paths joining hex edges, a parchment and ink theme, icons for towns, dungeons, groves, and exits, soft-edged fog, a party token, and a tint for the quarter of the day            | Every terrain in `data/content/terrains.json` has a glyph; map editor and game share them                          |
| V3    | Combat presentation. Generated silhouettes by monster type and by people and class, floating damage and Shock numbers, hit and miss flashes, a turn-order strip, hit chance and damage range on hover (read from `src/rules/attacks.ts`), reach lines from `formation.ts`, log filters by side   | The command menu shows odds before every attack; no change to `pnpm sim` results                                   |
| V4    | Dungeon furniture. Floor and wall features (rubble, bones, altars, fountains, braziers) as a new field in the level format and the editor, an encounter portrait over the view, a compass on the automap, step and turn transitions                                                              | `content-guide.md` documents the field; `pnpm validate:levels` passes                                              |
| V5    | Combat mechanics, only with rulings: mid-fight formation swaps, Fighting Withdrawal, readied actions                                                                                                                                                                                             | Each one has its ruling in `docs/rules-adaptation.md` and its SRD citation before code                             |
| V6    | Prompted art, only if V1 to V4 fall short: portraits and textures from an image model, kept in `public/art/`, with the prompt beside each file so it can be made again                                                                                                                           | A decision recorded as an ADR in `docs/decisions/`, including the license we put on the generated files            |
| V7    | Richer procedural art (Sam's call: route A, ahead of V6). Relief on dungeon surfaces, shaded overland glyphs and a parchment grain, two-tone silhouettes, pools of light on the floor. Still SVG built in code, no image files                                                                   | Each slice updates its e2e baselines; `src/render/` stays at 100%; no SVG filter in a view redrawn on every step   |
| V8    | Retro pixel renderer (Sam's call, ahead of V6): the dungeon view drawn at 320 by 240 on a canvas with procedural textures, per-pixel light, and an ordered dither to a limited palette, scaled up whole pixels; and the UI chrome redrawn as pixel art to match                                  | Every dungeon baseline shows the pixel view; `src/render/pixel/` stays at 100%; the smooth view stays as a setting |

## V1: dungeon view (done)

| Piece        | Where                                               | What it does                                                                                                                                                                                                                                                                                                          |
| ------------ | --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Light        | `src/render/dungeon-light.ts`                       | What lights the view and how: tint, reach, and whether it flickers. Torches flicker warm orange, lanterns burn steadier and further, Light of Faith is pale gold and still, and sight without light is a cold grey with short reach                                                                                   |
| Reach        | same                                                | Reach follows the light's die (1 + die / 4 cells): a fresh lantern lights the whole corridor, a guttering torch two cells. Each panel darkens by its distance, along it for walls and floors running away, so a near wall is never shadowed by the dark beyond it                                                     |
| Detail       | `src/render/dungeon-detail.ts`                      | Mortar lines and joints, door planks, bands, and ring, flagstones, ceiling beams, and stair treads, laid out in each panel's own perspective quad so they recede with it                                                                                                                                              |
| Dug walls    | `breach()` in `src/render/dungeon-detail.ts`        | A wall opened by The Burrower Below or the Decree of Lithic Dissolution shows a ragged hole open to the floor, with a broken rim and rubble at its foot, instead of vanishing. Keyed by the edge, so both sides show the same hole                                                                                    |
| View         | `src/render/dungeon-view.ts`, `dungeon-geometry.ts` | Floor cells now come back as panels so their flagstones draw, and every panel carries its detail path                                                                                                                                                                                                                 |
| Traps        | `src/render/trap-art.ts`                            | A known trap: a pressure plate with spike holes (damage), needle holes and a green stain (poison), or spilled filth (disease); a tripwire wall to wall at ankle height (alarm). The party's chalk ring circles each one. A disarmed trap stays in view, its plate wedged or its wire cut and its chalk struck through |
| Drawing      | `src/ui/world/DungeonView.tsx`                      | One SVG for the game and the editor's test walk: each panel with its detail and its shadow, then the light's tint glowing up from the party                                                                                                                                                                           |
| Flicker, CSS | `src/ui/world/world.css`                            | Torch flicker keyframes on the shadows and tint, off under `prefers-reduced-motion`                                                                                                                                                                                                                                   |

## V2: overland map (first pass done)

| Piece      | Where                      | What it does                                                                                                                                                                                                              |
| ---------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Glyphs     | `src/render/hex-art.ts`    | Where each terrain's glyphs sit in a known hex, nudged by a hash of the hex: grass tufts, trees, pines, hills, peaks, reeds, mesas, ripples, stepping stones. A hex with a town, dungeon, or grove keeps its middle clear |
| Roads      | same                       | One curve per hex from the edge a road enters by to the edge it leaves by, so a run of road hexes reads as one line, running on into the towns beside it                                                                  |
| Rivers     | same                       | The same through river and ford hexes, joining lakes beside them                                                                                                                                                          |
| Hour       | same                       | A tint for the quarter of the day: warm morning, clear day, red evening, dark night                                                                                                                                       |
| Symbols    | `src/ui/world/HexArt.tsx`  | The glyphs and the icons (town, dungeon mouth, grove, signpost, party banner) as SVG symbols                                                                                                                              |
| Drawing    | `src/ui/world/HexMap.tsx`  | Layers: parchment, terrain washes and glyphs, rivers and roads, the hour's tint, fog as a dark sheet with soft-edged holes over what the party knows, then one clickable group per hex with its icons and outlines        |
| Theme, CSS | `src/ui/world/hex-map.css` | Parchment and ink colours. Hexes seen but not visited take a pale wash                                                                                                                                                    |

Every terrain in `data/content/terrains.json` has a glyph, and the map editor uses the same map.

Added after the first pass (`src/render/hex-water.ts`): an ink shoreline with a pale wash of
shallows on every edge between known water and known dry land; a plank bridge, laid along the
road, wherever a road crosses a river or ford; a compass rose in the map's corner. Crossroads now
run each road straight into the hex centre instead of curving every pair. A scale bar sits in the bottom left: five hex-long blocks, 30 miles at the SRD's six-mile hex
(vendor/wwn-srd/2.0 The Rules of the Game/2.12.0 Wilderness Exploration and Expeditions.md).

Not presentation, but found while drawing roads: the hike planner now keeps to roads when a road
costs no more hike points than the way across country (Sam's call, docs/rules-adaptation.md,
Overland travel: Route).

## V3: combat presentation (first slice)

| Piece      | Where                                                                        | What it does                                                                                                                                                                                                         |
| ---------- | ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hit chance | `src/rules/attacks.ts` (`hitChance`)                                         | The exact chance of a hit: the d20 plus or minus a d6 per step of advantage, against the AC. Rolls nothing                                                                                                           |
| Same roll  | `src/game/combat/attack.ts` (`attackInput`)                                  | The attack and the odds build their roll from one function, so the odds can't drift from the roll. `pnpm sim` output is unchanged                                                                                    |
| Odds       | `src/render/fight-odds.ts`                                                   | Chance to hit, a hit's damage range (never under its Shock), and the Shock a miss still deals, with God Wills It, Flame Without End, Red Harvest, Smite the Wicked, and Call of the Tomb. Resistances aren't counted |
| Blows      | `Battle.events` (`src/game/combat/types.ts`)                                 | Each weapon blow as a hit, Shock, miss, or a blow turned aside (shield, ward, Master of Bones, a Rider's guard), kept only when the battle keeps a log                                                               |
| Numbers    | `src/render/fight-fx.ts`                                                     | Numbers that float up off each slot after a batch of turns: each blow, and any other change in HP (spells, healing). Up to four a slot, and a flash: struck, healed, or missed                                       |
| Turn order | same, and `src/ui/arena/TurnStrip.tsx`                                       | The turns left this round, in order, whose turn it is first, then the next round                                                                                                                                     |
| Drawing    | `src/ui/arena/Field.tsx`, `OrdersPanel.tsx`, `TargetPicker.tsx`, `fight.css` | The chance to hit sits on each target in the list and on the field. The full odds are over the list, and in the target's accessible name. Without motion, the numbers stay put until the next batch                  |

Silhouettes, added next:

| Piece   | Where                                                                                         | What it does                                                                                                                                                                                                                                                 |
| ------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Data    | `figure` in `monster-combat.json`, `look` in `peoples.json`, `held` in `equipment-rules.json` | Which figure a monster is drawn as (setting monsters take their base's), a people's build and head mark, and each SRD weapon's shape in hand. Presentation only; a content check wants a shape for every weapon                                              |
| Choice  | `src/render/figure-view.ts`                                                                   | A monster's figure from its entry (large ones drawn bigger); a character from its people's look, its armor (AC 14 or more reads as armor, else a robe for a caster or a cloak), its first weapon, and its shield; a Skinshifter in a beast's form as a beast |
| Art     | `src/render/figure-art.ts`, `monster-art.ts`, `figure-draw.ts`                                | Path data in a 48 by 48 box: people built from parts (a centaur's lower half is its lineage's deer, goat, lion or bison), monsters drawn whole, armed folk reusing the people's parts. Downed figures lie on their side, beasts on their back                |
| Drawing | `src/ui/arena/Figure.tsx`, `fight.css`                                                        | The silhouette at the right of each slot, in the ink colour for the near side and a rust red for the far side, with cut lines in the slot's colour carving out visors, belts, and eyes                                                                       |

Reach and log filters, last of V3:

| Piece       | Where                                                      | What it does                                                                                                                                                                                                              |
| ----------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reach       | `src/render/fight-reach.ts`, `Field.tsx`                   | On a turn awaiting a command, each foe the actor can strike is marked: "in reach" (solid edge) when a melee weapon gets there, "in range" (dashed) when only a missile does. Read from the same targeting the attacks use |
| Log sides   | `Battle.acting` and `Battle.logSides` (`src/game/combat/`) | The side whose turn is playing, set when a turn begins and cleared between rounds and once the fight is settled; every log line keeps it. Nothing the rules read, and `pnpm sim` output is unchanged                      |
| Log filters | `src/render/fight-log.ts`, `FightLog.tsx`                  | All, or one side's turns, named after the sides. Lines from between turns (deaths from wounds, the end of a round) and after the fight show only under All                                                                |

Reach marks instead of drawn lines: the field is laid out as a grid of slots, so a mark on each foe in reach says the same without measuring the page.

### F1a. Attacks and reactions

In fantasy fights a gold arrow marks the attacker as the figure steps
forward. The target recoils, dodges, blocks or shakes from Shock 90 ms
later, when the flash and result appear. A change in HP without a recorded
blow marks only the recipient.

The arena, spectator mode and campaign use the same timing as Chrome
Wastes V15. Reduced motion keeps the arrows and each target's last result
still until the next order. The battle log keeps the full exchange.

### F1b. Fighter silhouettes

Pixel and smooth fights share the same weapon profiles, stances and
creature outlines. A rider sits on the mount while both are active.
The linked cards keep separate HP bars, conditions and targets.

A triangle beside the name marks the current turn. A pennant marks a
party ally such as a hireling or companion. Names wrap so matching foes
keep their row and column numbers visible. When space is tight, the
portrait shrinks so the HP bar, reach and attack odds have room.

A fight never scrolls. The cards take the fullest of seven sizes that fits.
The smaller ones shorten names to initials and a place, and show a "!" for
any condition; the Fighters window gives everyone in full,
with row and slot. On a phone's smallest cards, F and R mark where the front
and rear rows start. Computers keep a
picture of every fighter. Phones drop the pictures only in the largest fights.
A crowded field leaves out fallen foes once their last hit has shown, and its
heading counts them.

### F1c. Movement between blows

Beasts breathe, people shift their weight and flying fighters hover up to
three pixels above their resting position. Each fighter starts at a different
point in the cycle. Attacks and reactions take priority. Fallen and
immobilized fighters stay still. The cards and their labels never move.

Dust drifts behind the cards in overland fights. Underground, a torch or
brazier casts a warm glow that follows the Torch flicker setting. Turning
flicker off keeps the glow steady. Darkness hides it. Both arenas keep
their usual backgrounds. Reduced motion stops the idle poses, dust and
firelight pulse.

### F2a. The Old Barrow

Carved stone arches frame the crypt niches in both graphics modes.
The party's light catches worn sills and the ribs of the vault. Shallow
leaf carvings run along the grave slabs. Wear and the placement of bones
stay with the cell when the party turns.

At the first door, turn left to see the broken ribs and skull on the
floor. The bones cast a shadow and give off no light. The other crypts
share this treatment. Plain dungeons and editor walks keep their own art.
The minimap sits under the right end of the status bar, independent of
the dungeon image. It shrinks on narrow screens to leave the middle of
the view clear. Tap it to expand the map.

### F2b. Five more dungeon entrances

In both graphics modes, iron straps fasten the joists in Ashgate Keep.
At the Mire Vats, water runs through barred drains and between chipped
curbs stained green at the waterline. In the Salt Mines of Karsh, pale
salt seams cross the rock between rough timber braces. Paired wheel ruts
cut into the dirt. The Night Archive has gilt book spines and a worn,
woven runner. Carved arches and raised sills frame the existing ember
bowls at Ember Shrine. The bowls add no light to the path.

These details follow each dungeon's style. Turning towards a wall keeps
its shelves, seams and masonry in place. The entrance comparisons in
`e2e/dungeon-looks.spec.ts` cover both graphics modes.

### F3a. Fantasy encounter portraits and formations

The 69 wandering tables use 118 distinct monster IDs. Fixed dungeon
guards and garrisons add 16 more. Seven of the 118 had portraits.
The two most frequent gaps were the Beastman Trooper (25 group entries)
and Predator Beastman (10). Both now have full-body portraits, bringing
the table total to nine. The trooper carries a war axe and has a ram's
horns. The predator carries a longsword and has a mountain lion's profile.
These are examples of herd and predator stock. The remaining creatures
keep their silhouettes.

The dungeon shows up to five foes per row. A lone figure behind three
or five stands in a gap between shoulders. When a group exceeds the
display limit, the encounter text gives the number out of view and the
total. Pitch darkness hides both the figures and this additional count.

The overland card tries each distinct portrait in formation order until
one loads. The description stands alone if all fail. In a dungeon, a
missing image leaves the creature's silhouette in its original slot.
The main choices and Journal stay together below the description.
On short landscape screens the dungeon view sits beside the choices.

### F3b. Creature shadows, channel reflections and embers

In the fantasy pixel view the floor carries the shadow. It tightens
where the feet meet the ground and breaks into dark bands and glints
on exposed water in the Mire Vats. The torch still warms the figure
as it breathes. The smooth view keeps its own shadows and lighting.

In the Ember Shrine a few sparks rise from visible coals within each
alcove. They share the four-second cycle with the dust and ripples.
Reduced motion hides that layer. Figures, trap marks and magical
darkness mask the effects. See `e2e/encounter-light.spec.ts` for
the three scenes in both graphics modes.

### F4a. Dungeon map and key

Sam’s choices for the fantasy map apply to both graphics modes.

- Tap explored floor to walk. Tap a mark to inspect it. Walk here
  appears only for a known route to a different explored square.
- One symbol and a small plus mark overlapping discoveries. Inspecting
  the square lists them all. Traps take priority. The party arrow stays
  visible over a marked square.
- The expanded map frames explored squares, the party, named stairs,
  located caches and sensed magic. These discoveries reveal no passages.
  The minimap leaves out furniture and plain floor.
- The key lists known places with their symbols and directions from the
  party. On phones, Key opens the list beside the selected details.
  Choosing a place brings it into view. The key turns by pages. Party returns to the party.

### F4b. Preview fight targets

Tap a fighter on the field or in the list, use a number key, or focus
a target to preview an attack, spell or aid action. Matching corners
mark the selection. The picker repeats the battle figures, names,
positions and available attack odds. A row choice brackets the fighters
in that row and counts them without predicting saves or immunities.

Use the action button or Enter to confirm. Back or Backspace cancels.
A preview spends no turn, ammunition, item or magic. The game checks
the action again before committing it. Orders with nothing to preview,
such as Hold and Change slot, commit on a press. On the smallest cards a tap
on the field finds the choice in the list instead.

Orders are on tabs: Fight, Spells, Arts and Items. Each turn starts on
Fight. Number keys give the orders shown, and Up and Down change the weapon.
Attack is always 1. It is greyed out, with the reason, when the weapon can
strike no one.

### F4c. Resolved effects

A strip above the battle log keeps the last command's results until
the next command. Affected fighters light up briefly when motion is
enabled. For a group, expand the counts to see each name and result.
A fighter who saves and still takes damage counts in both categories.
If more than four effects resolve together, show the first and the
last three. The battle log stays available below. A phone shows both in the
Log window.

Each cast records visible HP changes, successful saves, sleep and
wards before the next fighter acts. Turned blows identify a ward only
when the attack reports one. Costs appear separately, including scrolls,
device charges and System Strain. Effects without one of these outcomes,
including countered spells and changes to other conditions, keep their
existing log text.

A lock or disarm attempt repeats its journal result beside the dungeon
controls and in the lock prompt if it stays open. If the trap springs
during an attempt or a deliberate step, include that warning too.

### F5a. Grimcairn

A lantern-lit stair climbs between the cottages to a stepped burial
cairn. Smaller cairns mark the ridge against blue mountains and mist.
The pass comes from the Grimcairn coach project and the burial cairns
from the pilgrimage quest.

The heading keeps the village name as text over the lower left of the
320 × 72 scene. Phones crop seven pixels from the top and bottom so
the cairn stays visible above the stairs. The lanterns use Rubblegate's
glow and stay still with reduced motion.

### F5b. The pilgrimage

Thin bands of mist drift behind Grimcairn's cairns. Every sixteen
seconds a hooded pilgrim climbs the stairs carrying a lantern.
The pilgrim recedes into the entrance and the steps stay empty
between visits. With reduced motion the mist rests in the pass and
the pilgrim stands on a lower step, clear of the name and the cairn.
The scene is independent of the party and the pilgrimage quest.

### F5c. Regional streets

Each of the 21 named settlements has a 320 × 72 panorama. Cinderhold's
anvil and hammer stand against the forge fire. Saltwick's white heaps
overlook the brine pans. Dustwell has a gated well-house under a dead
sun. The Warden's Tower rises beyond Lastward's roofs inside the ring
of peaks.

Other streets share regional scenery and show local landmarks such
as Mirewatch's ferry and the ribs of Anchorage's sand-ship. The art
shows the settlement before any building projects. A site without a
panorama keeps its compact skyline.

The stable draws the party's own riding mounts, war mounts and pack
beasts beside their names. The market list stays text-only.

### F6a. Overland terrain and landmarks

On the fantasy chart, pale roads with dark edges run over the terrain
and under bridges. Stronger boundaries separate different kinds of
known land. Towns have twin red roofs over a gate. Steps descend into
a dark stone arch at a dungeon entrance.

A red-cloaked traveler stands beside the landmark. A round question
mark records a tavern rumor and a diamond with an exclamation mark
shows a quest. Both can sit below the same entrance, leaving the hex
edge for the dashed route or solid destination. These marks use the
existing discoveries and reveal no additional terrain.

Key beside Fit shows the same sprites and symbols as the chart. The
west-up phone view keeps the symbols upright. On small phones the zoom
controls sit below the chart in portrait and beside it in short landscape
windows.

### F6b. Travel

After a hike, Travel on or a coach ride, the traveler glides through the
hexes the party entered with a small step bob. A dark track with light
dots follows, then fades once the party stops. The whole playback takes
at most 1.5 seconds. The route ahead and the reason for stopping stay in
view.

The party's marker shows how it travels: on foot, as a coach, or once
everyone rides, on the animal under the first rider in party order (elk,
aurochs, goat or boar, in the stable's colors). A Beastmaster's ridden
companion shows as the closest of these, a bison, a bear, a wolf, a big
cat or a sand drake: `figure` under `companionMounts` in
`data/content/mount-rules.json`. The moving marker, the settled one and the
Key match, and a party leaving its coach gets down as the trail fades.
Where the way there isn't known, the stopping hex pulses once.

Travel and autosave resolve first. Any press or wheel, turning the map or a new
order ends playback. Encounters, dungeons, endings and reduced motion
skip it. The trail stays out of the save. If a trip ends outside a zoomed
map's frame, or under its zoom buttons or message, the map scrolls to the
stop, unless the player ended playback by moving the map or picking a hex.

### F6c. Light and weather

In the evening and at night, the windows and gate of each town the party
knows light up and a small pool of light falls outside. Evening is the
dimmer of the two. Towns under fog stay dark, the party casts no light
and the Key shows the town by day.

Thin banks of mist drift over known land in the Borderlands at night and
through the morning. Other regions have no weather yet. `weather` on a
region in `data/content/regions.json` names the kind and its quarters.

Mist and light lie above roads and rivers and below the trail, icons,
names and traveler. The fog of the unknown covers both. The banks lie
level on the screen in north-up and west-up maps, move by whole pixels in
pixel art and stand still for reduced motion. Neither changes travel or
the save.

### F7a. Party portraits

Each character has a 32 × 32 pixel portrait on the party strip, the
Formation screen's party panel, the character sheet and beside their name
when they act in a fight. The same portrait shows in pixel art and smooth
graphics. Allies with no character sheet have none.

The people or lineage sets the head, and the character ID picks the skin,
hair or horns, eyes and markings. Name, class, level, gear and party
order don't change the face, and the save has no new data. `face` in
`data/content/peoples.json` names the head.

The collar shows worn armor, or clothes when there is no armor. `garb` in
`data/content/equipment-rules.json` says how each looks. Weapons,
shields, packs and barding don't show.

Scratches appear at half HP, a bandage at a quarter and closed eyes at
zero. Healing clears them. Frail pales the skin and hollows the cheeks,
and the dead turn grey. HP, Frail and Dead are also written beside the
portrait or, in a fight, on the fighter's card.

Strip cards keep their height. A card too narrow for one line puts the
numbers under the name. A town card with under 110 pixels inside its
padding drops the face to leave room for the numbers. No window 320
pixels wide or more has cards that narrow.

Large text on a computer is full size, on one line or on two, and the
strip grows about 15 pixels to hold two. In the town bar of a phone on its
side it is a little smaller. On a phone's map, in a dungeon and in town
upright, as many cards share a row as leave room for the longest numbers,
and the strip takes the rows it needs. Cards on the map and in a dungeon
in a wider window also leave that room. Where the rows don't fit, the
cards become one row of faces (F8a).

### F7b. Illustrated inventory

The Inventory screen lists a member's gear under Worn, Readied and Stowed,
with the party stash below. Each heading has a marker and an empty place
says so. Every type of item has one 24 × 24 pixel icon beside its name.

A spark at an icon's top corner marks magic. At the bottom corner a star
marks mastercrafted gear and crossed patches mark jury-rigged gear. The
line also says each in words.

Weapons keep the shape they have in a fight and armor the look it has on
a portrait. `icons` in `data/content/equipment-rules.json` names the
picture for the rest, and a data check fails if an item has none.

Readied and Stowed list weapons, then magic, then supplies, then the
rest. The saved order doesn't change.

The Readied and Stowed headings show load as "5 of 8, 3 free" with a bar.
The hatched part of the bar is worn gear on Readied and the member's
share of the stash on Stowed, and the text says how much that is. Past a
limit the text says Overloaded or Too heavy to move and by how much, and
a red line on the bar marks the limit.

Tapping a line opens it in place, one at a time, to move, give, drop or
salvage all or part of it. Wear shows only on what is made to be worn.
Drop and Salvage ask first, and for a stack say how many they take. Give
shows each living member's portrait and their load with the gift. It
warns of an overload and gives the game's reason when they can't take it.
The focus follows a moved line, or goes to the next one when the line is
gone.

The screen never scrolls. A long list turns by pages, and stays on the
page that holds the focused control.

The stash, the Too laden popup, the shop, pack animals' loads, the
workshop, the craftsman and the alchemist use the same icons.

### F7c. Stable and mounts

The stable and the Mounts window show each animal the party owns as a
card: its picture, name and role, hit points, load, rider and actions.
Riding and war mounts are under Waits outside, and pack beasts under Goes
underground. The market list stays text-only, and an empty stable says so.

The five animals are drawn at one scale. At half its hit points or less
an animal shows scratches, and at a quarter or less a bandage too. Healing
clears them. Hit points and load are always in words beside their bars,
which line up from card to card. Load is measured against what the animal
can carry now, with or without a rider.

The rider's portrait and name are beside the animal, or an empty saddle.
Tapping it lists every living member. It gives the game's reason beside
anyone who can't ride and names the animal someone is on now. Picking them
moves them across. A pack beast has no saddle.

Tapping the load lists what the animal carries, in the inventory's icons
and order. Loading and unloading stay in the shop. One card is open at a
time.

Set loose asks once more by the animal's name. Selling takes one tap. A
refusal shows on the animal's card. In a dungeon the mounts show as
waiting at the entrance and can't change. A pack beast still can.

The Mounts window never scrolls. Its cards turn by pages, and an open card
breaks between its lines. The stable pages the same way, on a tab
beside the market.

### F8a. Navigation and layout

A whole trip was walked with the starter party and with a mixed one (a
caster with scrolls, a Centaur, a rider, a pack beast and a hireling), at
six sizes. Every size was walked in normal text with pixel graphics and
reduced motion, and only some in large text, smooth graphics or full
motion. Only the starter party went on to the ending and the workshop.
No rule changed.

- Closing the plan, or leaving a sheet, the Inventory or the Formation
  screen, puts the focus back on the button that opened it.
- A search in the browser that turns a page stays on it.
- A town's answer is always in sight: beside the journal's heading, or beside
  a phone's Journal button, whichever button asked for it. Nothing covers the
  focused control.
- The title uses its sideways layout from 520 pixels wide, so Help,
  Settings and About are on the screen at 568 × 320. The line under each
  way to start is no longer cut, except in large text beside a saved game
  or a warning.
- At 340 pixels tall or less, the map's zoom buttons share one row when
  the party takes two.
- The dungeon's buttons are at least 44 pixels tall on a phone.
- On a phone the dungeon keeps its likeliest actions in the bar. Actions opens the rest, with the Journal.

Sam's picks from the pictures of that walk:

- Notices take one line on a phone and in any window up to 1340 pixels
  wide (1560 in large text) or 600 tall. The line shows the newest and how
  many more there are, and opens to show them all. It lies over the
  readouts on the map and in a dungeon and has a row of its own at the
  foot elsewhere, so it covers no button. Escape closes the open list, and
  closing a notice keeps the keyboard's place.
- A town never scrolls. Its name, purse, loot and Back to the map stay at the
  top. In a window up to 760 pixels wide or 600 tall, the picture, the news
  and the party have a Town tab of their own, the first. On a phone a Journal
  button takes the place of the log.
- Where the party's cards don't fit on the map, in a dungeon or beside an
  encounter, they become one row of faces with HP bars. A "!" marks a
  member with a condition, and their sheet names it. Eight cards on a
  320-pixel phone are 35 pixels wide. The map and dungeon page scrolls only
  in a window smaller than 320 × 568 upright or 568 × 320 sideways.
- The newest line of the battle log also shows beside the orders on a phone
  held either way. Auto-resolve, Defaults for the round, the default action,
  the Fighters window and Leave fight are behind More until the result.
- The pack bison has its own fight figure, with a hump, short horns and
  packs.
- Setup and the Formation screen show two slots to a line on a phone, with
  the full names over the menus.
- A gift that only the party stash makes too heavy asks once more.
- A purchase that stops short says so at the shop as well as in
  the Journal.

Sam's picks from F8b:

- A Centaur's fight figure has the body, horns and face of its portrait's
  beast (`src/render/centaur-art.ts`). One with no lineage is a deer.
- The overland marker has a bear, a wolf, a big cat and a sand drake of
  its own (`src/render/companion-art.ts` and `pixel/bitmaps.ts`).
- While the party is in a town's hex, the town and its badges step left and
  the party stands lower on the right, clear of the name
  (`placeIcons` in `src/render/hex-view.ts`). When a trip starts,
  the town it is bound for steps aside at once, before the party arrives.
  The town being left stays aside while the party travels and goes back when
  the trip ends.
- A phone on its side has the same town bar as an upright one, with the tabs,
  the answer and the Journal button in a column on the left. Over 760 pixels
  wide the slim bar needs a touch screen (`SLIM_TOWN` in `src/ui/media.ts`), so a short
  desktop window keeps Characters, Formation and Inventory in the bar.
- The Predator Beastman has its own clawed figure.

`pnpm walk` repeats the walk against this build or another
(`docs/layout.md`). `e2e/journey.spec.ts` makes a shorter trip in CI.

## V5: combat mechanics

Each with Sam's ruling in `docs/rules-adaptation.md` (Formation rules) before code.

| Ruling              | Where                                                                    | What it does                                                                                                                                                                                                  |
| ------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Swapping            | `act` in `src/game/combat/actions.ts`, `moveChoices` in `commands.ts`    | Change slot now offers allies' slots too: "trade places with Grukk", for the mover's action alone. Works on a downed ally, to pull a fallen front-liner back                                                  |
| Fighting Withdrawal | none                                                                     | Stepping back out of melee draws no free attack, so the SRD's Fighting Withdrawal has no use. Noted on the Moving rows ruling                                                                                 |
| Holding             | `holdTurn` in `src/game/combat/round.ts`, `holdChoices` in `commands.ts` | Hold: pick anyone still to act this round, and the turn comes again right after theirs. Once a round; On Turn actions aren't taken twice. Monsters and default actions never hold, so `pnpm sim` is unchanged |

## V4: dungeon (first slice)

| Piece    | Where                                                                       | What it does                                                                                                                                                                                      |
| -------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Legend   | `automapLegend` in `src/render/automap-view.ts`, `src/ui/world/Automap.tsx` | Under the automap, a scale of up to five cell-long blocks in feet (10-foot cells, Turns in `rules-adaptation.md`) and a compass: the map is drawn north up                                        |
| Motion   | `src/render/dungeon-motion.ts`, `DungeonView.tsx`, `world.css`              | The view grows on a step forward, shrinks on a step back, slides on a sidestep, swings on a turn, and shakes when a wall stops the party. The light stays put. Off under `prefers-reduced-motion` |
| Portrait | `src/render/encounter-portrait.ts`, `DungeonView.tsx`                       | A pending encounter's foes stand in the corridor ahead as the fight screen's silhouettes, dark against the torchlight, each row further back smaller and dimmer. Pitch dark shows none            |
| Charts   | `src/game/dungeon/chart.ts`, `World.charted` (save version 35)              | Not presentation, asked for while this was built: the party keeps its map of a dungeon between visits (Sam's call, `rules-adaptation.md`, Charts). A changed layout starts a fresh map            |

Furniture, last of V4:

| Piece   | Where                                                                                       | What it does                                                                                                                                                                                                                   |
| ------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Format  | `furniture` on a level (`src/data/schemas/dungeon-content.ts`), `src/data/dungeon-check.ts` | Optional list of a cell and a kind: rubble, bones, altar, fountain, brazier. Only on plain floor, one a cell; `pnpm validate:levels` checks it. Decoration only: no rule reads it                                              |
| Editor  | `setFurniture` in `src/game/dungeon/level-details.ts`, `CellPanel.tsx`, `LevelGrid.tsx`     | A Furniture choice on a selected floor cell, a two-letter mark in the cell's corner, and painting a cell as anything but floor clears it. The test walk shows it                                                               |
| Art     | `src/render/furniture-art.ts`                                                               | Path data in the figures' 48 by 48 box; flames and water in their own colours                                                                                                                                                  |
| View    | `src/render/dungeon-furniture.ts`, `dungeon-view.ts`, `DungeonView.tsx`                     | Each piece stands mid-cell, a cell wide, after the cell's far wall and before nearer side walls, shaded like stone and dimmed by the light. Flames aren't dimmed. What lies in the party's own cell is underfoot and not drawn |
| Map     | `automap-view.ts`, `Automap.tsx`                                                            | A small copy of the piece on its cell, once seen                                                                                                                                                                               |
| Content | `data/content/dungeons.json`                                                                | The Old Barrow: bones and rubble in the upper west room, an altar between braziers by the captive, a fountain, rubble, and bones below                                                                                         |

`dungeon-view.ts` passed 300 lines with this, so its `Panel` type and shading moved to `dungeon-panel.ts`.

## Follow-ups after V1 to V5

An audit of the stages against their exit criteria, and asks since:

| Item                    | Where                                                                    | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ----------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Odds for every attack   | `src/game/combat/blast.ts`, `blastOdds` in `src/render/fight-odds.ts`    | Elemental Blast makes an attack roll too, so it shows its odds like a weapon; its roll moved to `blast.ts` so the odds and the roll share it, and it floats a hit or a miss                                                                                                                                                                                                                                                                                                                                                                                                              |
| Odds on hover           | `Field.tsx`, `TargetPicker.tsx`                                          | Each target's odds are also its tooltip                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| SRD citation            | `rules-adaptation.md`, Swapping                                          | Swapping notes that the SRD has no swap and that it builds on Run (2.4.4)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Map zoom (Sam's ask)    | `src/render/map-zoom.ts`, `src/ui/world/ZoomFrame.tsx`                   | −, +, and Fit over the overland map and the map editor, and Ctrl with the wheel or a pinch about the pointer. Zoomed in, the map scrolls; zooming in from Fit closes in on the party                                                                                                                                                                                                                                                                                                                                                                                                     |
| Side column (Sam's ask) | `MapScreen.tsx`, `DungeonScreen.tsx`, `layout.css`                       | First a column of quests, companions, and the like that minimized to a strip. Then (Sam's call) folded into the dock beside the main view: quests under the plan or the automap, the party and NPCs, then the panels of powers and places. The minimize went with the column. With no quest under way the quarter's plan says where to find one                                                                                                                                                                                                                                          |
| Map opening (Sam's ask) | `knownBounds`, `fitZoom` in `src/render/map-zoom.ts`, `ZoomFrame.tsx`    | The overland opens as close in as shows every hex the party knows, with a few hexes of fog about them, centred on them; Fit still shows the whole map                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Map keys (Sam's ask)    | `src/render/map-cursor.ts`, `src/ui/world/map-keys.ts`                   | Every hex is a button named for what lies there, with one Tab stop among them (Sam's call): Tab to the map, the arrow keys move from hex to hex, and Enter picks one as a click would                                                                                                                                                                                                                                                                                                                                                                                                    |
| Darkness (Sam's ask)    | `src/render/dungeon-darkness.ts`, `dungeon-view.ts`                      | A square of magical darkness seen from outside is a block of black the light doesn't enter, hiding what lies beyond. Those who see without light (sight arts, Apprehending the Arcane Form) see into it, as they see standing in it                                                                                                                                                                                                                                                                                                                                                      |
| Occupants (Sam's ask)   | `src/render/dungeon-occupants.ts`, `dungeon-view.ts`, `DungeonProps.tsx` | Who and what waits in the cells ahead stands there before the party arrives: a held captive between their guards, an unbeaten garrison, the active quest step's guardian, and its item as a chest. Each carries its name on hover. Sam's asks: every quest item's square carries a piece of furniture (content; `src/data/quest-check.ts` checks it), which stays after the item is taken, and a group on a cell the party has seen is marked on the automap (`groups` in `automap-view.ts`) until it is beaten or gone. Up to three figures per cell; the editor's test walk shows none |

## V7: richer procedural art

Sam's call: take the generated SVG further before reaching for prompted art (V6). The ground
rules above hold, plus one for phones: the dungeon view and the fight field redraw on every step
or turn, so they get no SVG filters (blur, turbulence, lighting). Depth comes from fills laid in
each panel's own quad. A filter may go on a layer that redraws only when it changes, such as the
overland's land layer.

| Slice       | Scope                                                                                                                                                                                                                   | State |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| Surfaces    | Relief on the dungeon's stone, flagstones, doors, and stairs                                                                                                                                                            | Done  |
| Overland    | Glyph colours fixed, glyphs lit from the north-west with a shaded side and a ground shadow, and a paper grain over the land. Softer washes between terrains left for later                                              | Done  |
| Silhouettes | A lit rim and a shaded edge on each standing figure, so people and monsters read as solid in the fight field and the dungeon. With it (Sam's ask), a hoard's or vault's guards stand over its chest in the dungeon view | Done  |
| Light       | Pools of light on the floor and walls nearest the party, and rims on furniture, foes, and hoards on the side that faces the party's light, in that light's colour                                                       | Done  |

Surfaces:

| Piece        | Where                                                 | What it does                                                                                                                                                                                                         |
| ------------ | ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Quad helpers | `src/render/dungeon-quad.ts`                          | Points, quads, laying lines and shapes inside a quad, and the hash, moved out of `dungeon-detail.ts` so the relief can draw with them without an import cycle. `dungeon-detail.ts` re-exports them                   |
| Stones       | `courses` in `src/render/dungeon-detail.ts`           | A wall's stones as fractions of its panel, shared by the mortar and the relief. The mortar and the darker stones are as before                                                                                       |
| Relief       | `src/render/dungeon-relief.ts`                        | Each stone lit along its top and shadowed along its foot, about one in seven a shade lighter, one in eight cracked, and grime in three bands up from a wall's foot. Flagstones are lit along their near edge instead |
| Wood, stairs | same, and `planks`, `treads` in `dungeon-detail.ts`   | Two wavering grain lines down each of a door's planks; each stair tread lit along its nosing, never cracked                                                                                                          |
| Drawing      | `ReliefShapes` in `src/ui/world/DungeonView.tsx`, CSS | Over the panel's fill and dark stones, under the mortar and the light's shadow, so the light dims the relief with the stone. The editor's test walk shares it                                                        |

Overland:

| Piece           | Where                                        | What it does                                                                                                                                                                                                                                                                            |
| --------------- | -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Glyph colours   | `src/ui/world/hex-terrain.css`               | A fix: the glyph rules began at `.hex-map`, which Chrome doesn't see from inside a `<use>` copy, so every glyph drew as a black shape with no ink line. They now begin at the symbol's own class, `hex-glyph` (renamed from `glyph`, which the level editor also uses)                  |
| Light and shade | `src/ui/world/HexArt.tsx`, `hex-terrain.css` | Lit from the north-west, as on a chart: a tree's crown shaded to the south-east with a glint to the north-west, a pine's east half darker, a hill's and a mesa's east face shaded, a dune's lee side; trees cast a shadow on the ground. Each filled shape keeps its ink outline on top |
| Paper grain     | `src/render/paper-grain.ts`, `HexMap.tsx`    | Specks and short fibres in a 97-unit tile, repeated as an SVG pattern over the land and under the hour's tint and the fog. A pattern rather than a filter, so zooming and scrolling cost nothing. An odd tile size keeps its repeat from lining up with the hexes                       |

Silhouettes:

| Piece          | Where                                                      | What it does                                                                                                                                                                                                                                                                                               |
| -------------- | ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Relief         | `RELIEF` in `src/render/figure-draw.ts`                    | How far a figure's body is shifted against itself to find its edges; none for a figure that is down, which lies flat                                                                                                                                                                                       |
| Drawing        | `FigureParts` in `src/ui/arena/Figure.tsx`, `fight-fx.css` | The figure as before, then two translucent bands over it: light on the upper-left rim (the body less itself moved down and right) and shade on the lower-right edge (less itself moved up and left), each a small mask. Lines and cuts keep their order, so nothing is restacked                           |
| Dungeon        | `dungeon-props.css`                                        | A foe in the corridor stays dark, its rim catching the party's light in the torch's colour                                                                                                                                                                                                                 |
| Hoards in view | `occupantsOf` in `src/render/dungeon-occupants.ts`         | Sam's ask: a level's boss is seen before the fight. A guarded hoard or a ruin's vault shows its guards (up to two, the first row) standing over its chest, named for its warlord if it has one. Once beaten, or its order ended, the chest stands alone until taken. Unguarded caches are left to be found |

Light:

| Piece   | Where                                                          | What it does                                                                                                                                                                                                                         |
| ------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Pool    | `pool` and `poolAt` in `src/render/dungeon-light.ts`           | Each light pools at the party's feet in its own colour (torch strongest, then lantern, then Light of Faith; sight casts none), easing off over the nearer 60% of its reach, so a guttering torch pools less far                      |
| Drawing | `Pool` in `src/ui/world/DungeonView.tsx`, `dungeon-view.css`   | Over each panel under the dark, flat or as a gradient along a panel running away, like the shadow. It holds steady while a torch flickers: fading it with the flicker would brighten and dim the view against the dark at once       |
| Facing  | `lightFrom` in `src/render/figure-draw.ts`                     | The party's light is held up in the middle of the corridor: a piece ahead catches it on its top, and one to either side on its top and the side toward the middle. Fights keep their light from the upper left                       |
| Rims    | `ReliefBands` in `src/ui/arena/Figure.tsx`, `DungeonProps.tsx` | The figures' light-and-shade bands, shared now by furniture, a hoard's chest, occupants, and the foes of a pending encounter, each with its own facing. In the dungeon the lit band takes the light's colour (`--light` on the view) |

Animals (Sam's ask, after the light):

| Piece    | Where                                                         | What it does                                                                                                                                                                                                                                                                                                |
| -------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Split    | `src/render/animal-art.ts`, `figure` in `monster-combat.json` | Seven more figures split from the shared beasts: vermin (rats, stoats, the death hare), big cats (the apex predator, the sabre-tooth, the stalkers), a boar, a tusker, a unicorn, a shelled beast (the giant turtle), and a lizard. The bear-like great beast, the canine beast, and the horned grazer stay |
| Override | `figure` on a setting monster, `withSettingMonsters`          | A setting monster that looks nothing like its base takes its own figure: the sand drake is a lizard, the bone crawler a crawler, the sand burrower a shelled beast                                                                                                                                          |
| Facing   | `facesMiddle` and `mirror` in `src/render/figure-draw.ts`     | Beasts are drawn facing left; in the dungeon one left of the corridor's middle turns round to face it, its light turning with it. Figures that stand upright face the viewer and are left alone                                                                                                             |

## V8: retro pixel renderer

Sam's call: past V7 the SVG view had reached its ceiling, so the dungeon view becomes pixel art in
the manner of 90s crawlers, and the chrome around it follows. Two ground rules bend, and only
here:

- **SVG only** gives way to a canvas for the dungeon view. `src/render/` still returns plain data
  (an unlit frame of materials, brightness, and depth, then RGBA), and `src/ui/` only puts it on a
  canvas. Still no image files: every texel is computed.
- **No filters in a view redrawn every step** holds in spirit: there are no filters at all. The
  frame is rebuilt only when what it shows changes, and a torch's flicker is three frames drawn
  once and stepped between by CSS.

| Piece    | Where                                                           | What it does                                                                                                                                                                                                                                                                      |
| -------- | --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Panels   | `quad` and `seed` on `Panel` (`src/render/dungeon-panel.ts`)    | Each surface keeps its unrounded corners and a key from its cell and side, so its texture recedes with it and stays put between steps                                                                                                                                             |
| Palette  | `src/render/pixel/palette.ts`                                   | Seventeen materials, each a ramp of eight shades from a shared near-black, shadows leaning violet and highlights gold, built afresh for each light so a torch warms the stone and sight without light leaves it cold. A 4 by 4 Bayer dither picks between two steps               |
| Textures | `walls.ts`, `floors.ts`, `texel.ts`                             | 64 texels a cell: coursed stone with bevels, cracks, grime, and moss low down; a planked door with iron bands, studs, and a ring in a timber frame; a ragged dug hole with rubble at its foot; flagstones; beams and slabs overhead; stair treads; a riveted trap plate           |
| Frame    | `frame.ts`, `homography.ts`                                     | Each panel's texels found through its perspective, far to near, with each pixel's distance in view planes: constant on a face square to the view, running along side walls, floors, and ceilings                                                                                  |
| Sprites  | `sprites.ts`, `mask.ts`, `affine.ts`                            | Furniture, occupants, an encounter's foes, and trap marks from the vector art, filled into whole pixels by the browser's own path filling (`src/ui/world/pixel-raster.ts`), then a black outline, a lit rim facing the party's light, a shaded edge, and a flame's white-hot core |
| Light    | `shade.ts`                                                      | Brightness dimmed by the dark with distance (`dungeon-light.ts`, with a little ambient so a wall past the light is a shape), lifted by the glow low in the middle, warmed by the pool at the feet, then dithered to the material's ramp. Fire and magical darkness keep their own |
| Drawing  | `src/ui/world/PixelDungeonView.tsx`, `pixel-view.css`           | One canvas per torch frame, scaled with `image-rendering: pixelated`, and invisible boxes over furniture and occupants carrying their names on hover. The step and turn motion is the vector view's. Reduced motion and screenshots hold the brightest frame                      |
| Setting  | `graphics` in `src/data/schemas/settings.ts`, `SettingsApp.tsx` | Graphics: pixel art (the default, and what settings stored before the choice read as) or smooth shapes, the V1 to V7 SVG views, for the dungeon, the fight's figures, and the overland map alike                                                                                  |
| Chrome   | `src/ui/theme/pixel.css`                                        | Panels, windows, buttons, fields, fieldsets, tags, and gauges with square corners notched a pixel in, a hard black outline, two-pixel bevels, a hard drop shadow, and a checkerboard dither on each plate. Outlines are drawn outside each box, so no layout moves                |

The fight screen, after the dungeon (Sam's ask):

| Piece     | Where                                                          | What it does                                                                                                                                                                                                                                                                                                             |
| --------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Portraits | `src/render/pixel/portrait.ts`, `figureSprite` in `sprites.ts` | Each slot's figure filled into 32 by 32 pixels and shown at twice that: the party bone-pale and its foes in a new rust ramp, lit from the upper left with the dungeon sprites' outline and rim, on a see-through ground shadow (longer for the fallen). Flat bands of colour, not dithered, as a sprite is drawn by hand |
| Drawing   | `src/ui/arena/PixelFigure.tsx`, `Figure.tsx`                   | One small canvas per slot, scaled with `image-rendering: pixelated`, as the Graphics setting picks; each portrait is drawn once and kept, as the field redraws on every turn                                                                                                                                             |
| Field     | `src/ui/arena/fight-pixel.css`                                 | Slots sunk into the plate with hard bevels, a stepped accent frame for whose turn it is and for a target, square turn tags, a hit's flash that blinks twice instead of fading, and numbers that rise a few pixels at a time with a hard black shadow                                                                     |

The overland map, last (Sam's ask), with a tooltip for every hex:

| Piece   | Where                                                                                               | What it does                                                                                                                                                                                                                                                                                                                                                                      |
| ------- | --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hexes   | `src/render/pixel/hexgrid.ts`                                                                       | One pixel for every two map units, so a hex is 18 pixels across; each pixel's hex found once per map size and kept                                                                                                                                                                                                                                                                |
| Ground  | `ground.ts`                                                                                         | Each terrain on one step of its ramp (grass, forest floor, moss with puddles, stone, red earth, sand, salt, water with rows of ripples), flecked a step lighter or darker here and there                                                                                                                                                                                          |
| Sprites | `bitmaps.ts`, `blit.ts`                                                                             | Hand-drawn in code as rows of letters, one per ramp step: a glyph for each terrain (tufts, trees, pines, hills, mountains, snowy peaks, reeds, mesas, cacti, dunes, salt cracks, an oasis, ripples, stepping stones) and icons for towns, dungeons, groves, lairs, camps, roads off the map, the party's banner, bridges, and the compass                                         |
| Land    | `overland.ts`                                                                                       | Ground, hex edges a dotted half-step darker and a full step where the terrain changes, foam and sand where a lake meets land, rivers with a pale thread and roads along the chart's own courses, glyphs placed where the chart places them, bridges, and fog with a dithered edge                                                                                                 |
| Icons   | `overland-marks.ts`                                                                                 | A layer of its own, so moving the party never redraws the land. Both layers are lit by the hour through the ramps: warm morning, plain day, red evening, dim blue night. Seen-but-unvisited hexes show paler, and fog dims less than land                                                                                                                                         |
| Drawing | `src/ui/world/PixelLand.tsx`, `HexMap.tsx`, `hex-pixel.css`                                         | The two layers as images inside the map's SVG, scaled with `image-rendering: pixelated`, so zoom, the keyboard, and clicks work as before. The vector icons stay on each hex unseen, for their names; town names are in the pixel font                                                                                                                                            |
| Tooltip | `src/render/map-tip.ts`, `questPlaces` in `quest-view.ts`, `src/ui/world/MapTip.tsx`, `map-tip.css` | Both views (Sam's asks): on hover with a mouse, a long press on a phone (a tap still picks the hex; the long press swallows the click and the browser's own menu), and keyboard focus. It names the place first (town, dungeon, `Quest:` and the quest's name, grove, lair, camp, road off the map), with any others there beneath; only a hex with none is named for its terrain |

Asked for alongside the overland:

| Piece         | Where                                                                                     | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Torch flicker | `flicker` in `src/data/schemas/settings.ts`, `flickers` in `shade.ts`, `dungeon-view.css` | A setting: off, low, normal (the default, and what settings stored before it read as), or high. The pixel view's three torch frames step further apart the higher it is, and the smooth view breathes harder; off holds the light steady                                                                                                                                                                                                                                                                                                                                                             |
| Lamps         | `src/render/dungeon-lamps.ts`, `shade.ts`, `DungeonView.tsx`                              | A brazier, or an altar's candles, lights its own square fully and fades out over the squares about it, a brazier more than candles. Its light ignores the reach of the party's torch but dims with distance from the party, so a lit brazier shows dimly down a dark corridor. The smooth view casts an oval glow about it. The glow is presentation; Sam's later call made a brazier light its own square for the rules too (`brazierLit`, rules-adaptation.md: Braziers), with its own warm, short light in the view, and magical darkness blacks out the automap for a party that can't see in it |

## Dungeon looks (Sam's call)

Each hand-made dungeon has one of six looks, named by `view.style` in
`data/content/dungeons.json`. The look restyles the walls, floors, ceilings, and the wall
round each door in both graphics modes. Traps, dug holes, magical darkness, stairs, occupants,
furniture, and the light stay as they were. Generated ruins, lairs, the city, hidden sites,
dungeons made in the editor, and the editor's test walk stay plain.

| Look       | Dungeons                                                                                       | Walls                                                     | Floor and ceiling                            |
| ---------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------- | -------------------------------------------- |
| Crypt      | Old Barrow, Warden's Sepulchre, Ossuary Halls, Tallyman's Ossuary, Sun King's Tomb, Mourncourt | Whitewashed blocks, burial niches with skulls and bones   | Grave slabs; a ribbed vault                  |
| Keep       | Ashgate Keep, Grisk's Hold, Hollow Citadel, Salt Keep, Harrowmere                              | Dressed blocks under a timber plate, posts at the corners | Floorboards; heavy joists                    |
| Waterworks | Mire Vats, Drowned Cisterns, Buried Waterworks, Scrap King's Pumpworks, Khan's Barge           | Wet bricks, moss at the foot, a culvert's arched mouth    | A water channel between curbs; a brick vault |
| Mine       | Salt Mines of Karsh, Vael's Bunker                                                             | Rough rock, timber pit props and a cap beam               | Trodden earth with cart ruts; rock and a cap |
| Library    | Night Archive, Sunken Library                                                                  | Bookshelves; wainscot round doors                         | Boards and a carpet runner; timber coffers   |
| Shrine     | Ember Shrine                                                                                   | Carved stone, a chevron frieze, ember-lit alcoves         | Checkered tiles; a carved coffer             |

Pixel textures are in `src/render/pixel/style-walls.ts` and `style-flats.ts`, and
`surfaces.ts` names them. The smooth shapes are in `style-wall-art.ts`, `style-art.ts`, and
`style-flat-art.ts`, and `styledView` in `style-view.ts` wraps `dungeonView`. A wall keeps
its cell and side as its seed, so each wall of a square differs. Floors and ceilings follow the
world as the party turns, and in an east-west corridor they turn a quarter so a channel, a
runner, ruts, or boards run along it. The embers glow on their own and leave the light's tint
alone. `e2e/dungeon-looks.spec.ts` holds entrance screenshots for all six looks.

## Chrome Wastes: Old Transit Hub prototype

The Hub uses the shared first-person view with cell-seeded riveted steel, worn tile, utility doors,
and ceiling conduits with green emergency strips. Cool lighting replaces torchlight here. The ticket
terminal and inactive sentry at the entrance are scenery. Real cameras, sentries, safes, and terminals
appear where the crawl has them and the crew can see them.

### V9a: Old Transit Hub lighting and entrance

In the pixel view, working ceiling strips cast green light over the tiles and down the steel
walls. Failed fixtures keep their housing dark. Each cell seeds its fixture and the light around
it, so a dark fixture stays dark when the crew doubles back. Painted stripes follow the floor
as the crew turns. Steel treads frame the stairs.

A hanging station sign marks the entrance display. The ticket terminal has recessed glass,
a payment slot, worn enamel, and a shadow at its feet. The sentry beside it stays dark. The
Playwright baselines cover the entrance on desktop and phone and the view down the side corridor.

### V9b: Chop Shop and Halvorsen Relay Station

The Chop Shop has ribbed walls, rusted shutters, oil-stained concrete, and warm work lights.
A chain hoist holds a stripped chassis beside the entry. Halvorsen Relay Station has pale
wall panels, raised access floors, and overhead cable trays. Red status lamps mark its
doors and the equipment rack at the entry.

Both sites use the crawl's existing perspective renderer. The pixel textures use the cell
seed and stay aligned as the crew turns. Desktop and phone screenshots cover both entrances.

### V9c: Combat silhouettes and road effects

Vehicle profiles share detail between the chase and combat views. Cars have sloped
windshields, trucks have tall cargo boxes, and tracked tanks and wheeled carriers read
differently at a glance. Crew carry packs, and flying, ground, and swimming drones have
different profiles.

On the road, dust trails sit behind vehicles and brake lights flash as they drop back.
The road keeps its range labels at a readable size on phones and scrolls to the selected
target when needed. Reduced-motion mode holds the dust still and skips the brake flash.

### V15. Living encounters

In Chrome Wastes fights a cyan mark identifies each attacker, including a
rider or a fighter whose picture has given way to a name on a small screen.
The target reacts as the result appears. A dodge, a blocked blow and Shock
each have their own movement. Blows in a volley start 180 ms apart. The
fifth and later blows start together so a long auto-resolve finishes quickly.
Giving another order replaces the effects immediately.

People shift their stance, machines scan, drones hover and vehicles ride
on their suspension. Dust rolls up behind moving vehicles. Lamps over a
crawl fight follow the Torch flicker setting. Reduced motion leaves the
marks and results still until the next order. The effects read resolved
blows and HP changes and stay out of saves.

### V6: Chrome crawl portraits

The Chrome crawl encounter card shows a generated pixel-art portrait when `wastes.json`
or `creatures.json` names one. The initial set covers the Feral Roach, Feral Pitbull,
Feral Javelin, Kerberos Sentinel, Rage Zombie, Zombie Dog, and Troll. The phone campaign
tests check that the portraits load and that the encounter controls stay in view.

### V10a: Creatures in the first-person view

During a pending encounter, the dungeon and Chrome crawl show the foes in the scene.
Both graphics modes use the full-body art from [ADR 0006](decisions/0006-generated-encounter-art.md).
Foes without art keep their silhouettes, including while an image loads. Pitch darkness
hides the formation. Overland encounters keep their illustrated cards.

`src/render/encounter-portrait.ts` places up to five figures per row in three rows.
Fantasy uses the encounter formation. Chrome shows bosses and cores with their guards,
using the group’s rolled count. The site view handles ordinary
sentries. The art takes the light's tint, dims with distance and picks
up light from nearby lamps. Shadows sit at floor level. Flying drones hover, grounded
machines stand still and other creatures breathe. Reduced motion holds them still.

The encounter dialog sits below the scene in place of the movement pad. Long choices
turn by pages, and Fight stays in view. The journal or road log and the crawl's network controls
remain available. The minimap and crawl notes return when the encounter closes.

### V10b: Dungeon lighting

In pixel mode, both campaigns use deeper shadows where walls meet floors and ceilings.
Doors, trap markings and creatures stay readable. Grounded figures and props cast
short shadows on exposed floor. Smooth mode keeps its existing lighting.

Flames and work lamps cast amber light, working transit strips cast green light and
relay indicators glow red. Broken highlights pick out water, wet floors and polished
metal. Their pattern holds steady through the torch flicker. Magical darkness stays black.

### V10c: Environmental animation

In both campaigns, dust drifts through the light in the first-person pixel view.
Ripples spread across channels and puddles in the waterworks. Red lamps on relay
equipment dim in sequence. The effects stay behind creatures and clear of trap markings.

The renderer builds a four-second loop from the visible surfaces and the current cell.
CSS steps through eight frames per second. Reduced motion keeps the still view.
Smooth mode, game time and the game's random sequence stay unchanged.

### V11a: Cyberspace network map

The Chrome Wastes network screen draws the hacker's level with the server in the centre.
Each device has a pixel icon and a link to the server. An amber lock marks a closed
barrier. The green marker follows the hacker and cyan brackets mark the program target.

Selecting a node on the map, in the expandable list or in the Target field changes the
same target. Only Move here attempts a move. Wireless sessions can select targets but
cannot move. Phones put the program controls below the map.

### V11b: Server defender portraits

Each active defender has a 24 × 24 pixel portrait, a segmented HP bar and its
commands in priority order. Demons have mirrored magenta silhouettes. Human
watchdogs wear amber headsets with cyan visors.

Selecting a defender by touch, mouse or keyboard updates the program target.
The hacker stays in place. Running an Avatar program still requires the server node.

### V11c: Hacking effects

A program scans its target in cyan. A failed check pulses amber. Opening a closed
barrier sends a packet down its link and scatters pixels around the lock. Defender
hits flash on the portrait, or at the server if the defender drops out. When
the hacker takes damage, Shielding and HP show their losses separately.

Results stay by the program controls or Move here until the next action or target selection.
Reduced motion keeps the text and skips the animated overlays. Effects draw
from resolved actions and never delay input or change saved game state.

### V12a: Settlement panoramas

Rubblegate's street runs through the broken arch of the old gatehouse.
At Gate Nine the crew's rig sits between the workshop and the checkpoint,
with the pumps across the road. The rig uses the same chassis art as a chase
and shows a fitted ram plate.

The two headings keep the town name as text over a 320 × 72 pixel scene.
Short screens use a smaller Rubblegate view to leave room for the tabs.
Other settlements keep their smaller skylines. The service controls and
keyboard navigation stay in place.

### V12b: Life on the street

At Rubblegate, smoke curls from chimneys, the inn sign swings and a traveler
crosses the lantern-lit street. At Gate Nine, a cargo trolley passes behind
the parked rig. The checkpoint beacons and pump lights cycle independently.
Both scenes use stepped animation. Reduced motion keeps a still view of each street.

### V12c: Rustwater and Last Haven

Rustwater's wind pump turns above the clinic. Sparks fly in the repair bay
across from the water tower. At Last Haven, lanterns light the street beneath
the broken arcology and small lights drift past the codesmith's stall.

Both towns show the crew's rig in a 320 × 72 panorama. Reduced motion keeps
the scenes still. Desktop and phone screenshots cover both towns.

### V13a. Chrome Wastes overland map

The City Wall has watchtowers, the Dead Suburbs have broken skylines, and
toxic water shows green ripples. Cracked asphalt and worn yellow lines
trace the highways. The legend uses the same terrain drawings as the map.

Cyan brackets frame the crew's chassis. Gates, settlements and crawl sites
have separate silhouettes. A gold drop marks a wreck until the crew siphons
it. Unexplored hexes show a dark grid. The opening view fits the known land
with a narrow margin, and Fit shows the entire map.

### V13b. Driving across the wastes

After a drive, the rig follows the hexes it entered, including those after
an overnight camp. A cyan line traces the trip, dust rises behind the rig
and the stopping hex pulses once. The whole animation takes at most
1.5 seconds. A partial drive leaves the remaining route marked.

Travel and autosave resolve immediately. Picking another hex or taking
another map action ends playback. Encounters, game over and reduced
motion skip it. The trail stays out of the save.

### V13c. Light and weather on the wastes map

The sky and terrain follow the driving day. Morning lasts through the first
quarter, midday through the middle half and dusk through the last quarter.
When the crew spends the last of the day, the moon rises. Gate lights and
settlement windows glow from dusk until camp.

Dust drifts over explored land. A storm crosses the distant skyline on
day two and every third day after that. Both stay still with reduced motion.
Weather affects only the view. Roads, route markers and labels keep their
contrast after dark.

### V14a. Chrome Wastes operator portraits

Each operator has a 32 × 32 pixel portrait on the map and crawl crew strips.
Open a character sheet to see the same face at twice the size on phones and
three times the size on desktop. The operator ID determines the hair, face
and clothing colors, so the portrait survives a reload or a gear change.

The collar and shoulders show armor, an active deck and exposed cyberware.
Visible eye implants glow cyan. The health gauge and portrait change together.
Scratches appear at half health, a bandage at a quarter and closed eyes at
zero. Healing clears those marks. The art uses existing save data.

### V14b. Illustrated inventory

The campaign character sheet shows worn armor and the active deck above
the pack. A spare copy stays in the pack. Empty slots keep a dim outline
of the gear that fits there.

The deck and memory sticks have separate gauges with used and free counts.
Copied files occupy deck space. An operator's sticks share one pool of
slots. The program lists and transfer picker show which programs are on
the deck, on a stick or back at the rig. While the operator is jacked in,
the lists stay readable and the transfer controls disappear.

### V14c. The garage

Campaign setup previews the car, truck, APC and GEV at the same scale.
The stock truck carries factory tanks. The picture updates as the crew
adds visible fittings such as armor plating or a ram plate.

The Rig tab shows the vehicle in a 240 × 108 pixel repair bay with an
HP gauge under it. On wide screens the Garage tab also shows the rig
beside the upgrade controls. The picture shows installed mods, including
the Ace Driver’s free mod. The list reports upkeep.

Damage scratches the paint. At half HP the glass cracks and a panel dents.
At a quarter HP the engine smokes. The lights go out at zero. Repairs
clear the damage as HP returns. The picture uses the current save data.
