import '../../src/main.ts';
import { render } from 'preact';
import { useState } from 'preact/hooks';
import snag from '../../tools/sim/parties/starter/snag.json';
import grukk from '../../tools/sim/parties/starter/grukk.json';
import lirael from '../../tools/sim/parties/starter/lirael.json';
import fizzwick from '../../tools/sim/parties/starter/fizzwick.json';
import { importCharacter } from '../../src/game/character/io.ts';
import { createBattle } from '../../src/game/combat/battle.ts';
import { sideView } from '../../src/render/arena-view.ts';
import { reachOf } from '../../src/render/fight-reach.ts';
import { createRng } from '../../src/rules/rng.ts';
import { data } from '../../src/ui/builder/data.ts';
import { Field } from '../../src/ui/arena/Field.tsx';
import { useFightLayout } from '../../src/ui/fight-layout.ts';

const party = [snag, grukk, lirael, fizzwick].map((file, i) => {
  const entry = importCharacter(JSON.stringify(file), data);
  if (!entry.ok) throw new Error(entry.errors.join('; '));
  return { character: entry.character, row: Math.floor(i / 2), column: i % 2 };
});
const battle = createBattle({
  data,
  rng: createRng('formation'),
  party,
  mounts: [{ monster: 'war-boar', name: 'Bristle', rider: 0, hp: 12, maxHp: 16 }],
  npcs: [
    {
      monster: 'thug-or-militia',
      name: 'Rook',
      row: 0,
      column: 2,
      hp: 5,
      maxHp: 6,
      noncombatant: false,
    },
    { monster: 'dire-wolf', name: 'Ash', row: 0, column: 3, hp: 0, maxHp: 6, noncombatant: false },
  ],
  enemies: [
    [
      'thug-or-militia',
      'dire-wolf',
      'war-boar',
      'hill-giant',
      'saber-toothed-tiger',
      'barbarian-fighter',
      'cave-bear',
      'manticore',
    ],
  ],
});
const archer = battle.combatants[2];
if (!archer) throw new Error('Missing archer');
const reach = reachOf(battle, archer);
const activeId = archer.id;
function Formation() {
  const [picked, pick] = useState('');
  return (
    <div class="world-stage">
      <div class="arena">
        <div class={`fight fight-${useFightLayout()} fight-idle fight-watched`}>
          <Field
            near={sideView(battle, 'party')}
            far={sideView(battle, 'enemy')}
            activeId={activeId}
            reach={reach}
            targetIds={new Set(['pc-0', 'mount-0'])}
            effects={undefined}
            onPick={pick}
          />
        </div>
        <output>{picked}</output>
      </div>
    </div>
  );
}
render(<Formation />, document.body);
