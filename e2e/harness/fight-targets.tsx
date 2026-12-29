import { scriptedThen } from '../../tests/helpers/scripted-rng.ts';
import '../../src/main.ts';
import { render } from 'preact';
import snag from '../../tools/sim/parties/starter/snag.json';
import grukk from '../../tools/sim/parties/starter/grukk.json';
import fizzwick from '../../tools/sim/parties/starter/fizzwick.json';
import { importCharacter } from '../../src/game/character/io.ts';
import { createBattle } from '../../src/game/combat/battle.ts';
import { createRng } from '../../src/rules/rng.ts';
import { data } from '../../src/ui/builder/data.ts';
import { FightScreen } from '../../src/ui/arena/FightScreen.tsx';

const spell = location.hash === '#row';
const party = [spell ? fizzwick : snag, grukk].map((file, column) => {
  const entry = importCharacter(JSON.stringify(file), data);
  if (!entry.ok) throw new Error(entry.errors.join(', '));
  return { character: entry.character, row: 0, column };
});
const battle = createBattle({
  data,
  rng: createRng('targets'),
  party,
  log: true,
  enemies: [Array(spell ? 8 : 2).fill('thug-or-militia'), ['veteran-soldier']],
});
battle.round = 1;
battle.queue = battle.combatants.map((c) => c.id);
const [actor, ally, first] = battle.combatants;
if (!actor || !ally || !first) throw new Error('Missing fighters');
if (!spell && !location.hash) ally.status = 'dying';
if (location.hash === '#ward') {
  first.wardRounds = 1;
  battle.rng = scriptedThen([19, 1], battle.rng);
}
if (location.hash === '#scroll' && actor.character) {
  actor.skills.magic = 0;
  actor.character.inventory.push({
    id: 'scroll',
    location: 'readied',
    quantity: 1,
    spell: 'the-coruscating-coffin',
    casterLevel: 3,
  });
}
// Simulate a marked enemy leaving between selection and confirmation.
addEventListener('lose-target', () => {
  first.status = 'fled';
});
// Hurts or heals the acting fighter mid-fight, to a share of their HP; their saved HP stays as it was.
addEventListener('wound', (e) => {
  actor.hp = Math.floor(actor.maxHp * (e as CustomEvent<number>).detail);
});
addEventListener('read-turn', () => {
  document.body.dataset.saved = JSON.stringify(actor.character?.hp);
  document.body.dataset.turn = JSON.stringify([
    battle.queue,
    battle.log,
    actor.caster,
    actor.character?.inventory,
  ]);
});
render(
  <div class="arena">
    <FightScreen
      createBattle={() => battle}
      presets={['auto', 'auto']}
      canLeave={false}
      doneLabel="Return"
      onDone={() => {}}
    />
  </div>,
  document.body,
);
