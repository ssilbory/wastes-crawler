// A fight no screen sets up yet, built by fight-harness.ts: the saved operators against a gang
// reinforced in rounds 2 and 3 or, at `#machines`, against machines to hack.
import '../../src/main.ts';
import '../../src/ui/chrome/chrome.css';
import { render } from 'preact';
import type { Operator } from '../../src/data/schemas/cwn/index.ts';
import { toPartyTurn } from '../../src/game/cwn/combat/ai.ts';
import { skirmishBattle } from '../../src/game/cwn/combat/skirmish.ts';
import type { Combatant } from '../../src/game/cwn/combat/types.ts';
import { foeAt } from '../../src/game/cwn/wastes/road-fight.ts';
import { createRng } from '../../src/rules/rng.ts';
import { BattleView } from '../../src/ui/chrome/BattleView.tsx';
import { chromeRules, cwn, wastesCtx } from '../../src/ui/chrome/data.ts';
import { loadOperators } from '../../src/ui/chrome/storage.ts';

const foes = (kind: 'npc' | 'machine', id: string, count: number, from: number): Combatant[] =>
  Array.from({ length: count }, (_, i) =>
    foeAt(wastesCtx, { kind, id, count: 1 } as never, from + i, 'close'),
  ).flat();

const machines = location.hash === '#machines';
const rng = createRng('fight-5');
const operators: Operator[] = loadOperators().operators;
const gang = [{ npc: 'gang-member', count: machines ? 1 : 10 }];
const battle = skirmishBattle(cwn, chromeRules, operators, gang, 'close', rng);
if (machines) {
  battle.combatants.push(...foes('machine', 'feral-roach', 1, 20));
  battle.access = Object.fromEntries(operators.map((o) => [o.id, 9]));
} else {
  battle.waves = [2, 3].map((round) => ({
    round,
    combatants: foes('npc', 'gang-member', 4, round * 10),
  }));
}
toPartyTurn(battle, rng);
render(<BattleView title="Raid" battle={battle} rng={rng} />, document.body);
