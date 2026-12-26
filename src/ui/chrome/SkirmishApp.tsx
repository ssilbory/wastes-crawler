import { useRef, useState } from 'preact/hooks';
import type { Operator } from '../../data/schemas/cwn/index.ts';
import { toPartyTurn } from '../../game/cwn/combat/ai.ts';
import { skirmishBattle, type FoeGroup } from '../../game/cwn/combat/skirmish.ts';
import type { Battle } from '../../game/cwn/combat/types.ts';
import { BattleView } from './BattleView.tsx';
import type { Band } from '../../rules/cwn/bands.ts';
import { createRng } from '../../rules/rng.ts';
import { freshRng } from '../builder/data.ts';
import { Select } from '../builder/Field.tsx';
import { chromeRules, cwn } from './data.ts';
import { OperatorPicks } from './OperatorPicks.tsx';
import { RoadSkirmish } from './RoadSkirmish.tsx';

/**
 * `#/chrome/skirmish`: a practice fight. Nothing is saved back to the operators. A seed in the
 * address (`#/chrome/skirmish/seed/<seed>`) makes the dice repeatable.
 */
export function SkirmishApp(props: { operators: readonly Operator[]; seed: string | null }) {
  const rng = useRef(props.seed ? createRng(props.seed) : freshRng());
  const [picked, setPicked] = useState<string[]>([]);
  const [foes, setFoes] = useState<FoeGroup[]>([{ npc: 'gang-member', count: 3 }]);
  const [band, setBand] = useState<Band>('close');
  const [battle, setBattle] = useState<Battle | null>(null);
  // On foot, or a road skirmish in vehicles (Sam's call, 2026-11-29).
  const [road, setRoad] = useState(false);

  if (!battle) {
    return (
      <div class="builder chrome-list">
        <main>
          <h1>Skirmish</h1>
          <p class="hint">A practice fight. Wounds, spent ammo, and deaths here aren’t saved.</p>
          {props.operators.length === 0 && (
            <p class="hint">
              <a href="#/chrome/new">Create an operator</a> before starting a skirmish.
            </p>
          )}
          <div class="actions choice-toggle" role="group" aria-label="Where">
            <button type="button" aria-pressed={!road} onClick={() => setRoad(false)}>
              On foot
            </button>
            <button type="button" aria-pressed={road} onClick={() => setRoad(true)}>
              On the road
            </button>
          </div>
          {road ? (
            <RoadSkirmish
              operators={props.operators}
              rng={rng.current}
              onBattle={(b) => {
                toPartyTurn(b, rng.current);
                setBattle(b);
              }}
            />
          ) : (
            <>
              <OperatorPicks operators={props.operators} picked={picked} onChange={setPicked} />
              {foes.map((g, i) => (
                <div key={i} class="grid">
                  <Select
                    label={`Foes ${i + 1}`}
                    value={g.npc}
                    options={cwn.npcs.map((n) => ({ value: n.id, label: n.name }))}
                    onChange={(v) =>
                      setFoes(
                        v === ''
                          ? foes.filter((_, j) => j !== i)
                          : foes.map((x, j) => (j === i ? { ...x, npc: v } : x)),
                      )
                    }
                  />
                  <Select
                    label={`How many (${i + 1})`}
                    value={String(g.count)}
                    options={[1, 2, 3, 4, 5, 6, 8, 10].map((n) => ({
                      value: String(n),
                      label: String(n),
                    }))}
                    onChange={(v) =>
                      v !== '' &&
                      setFoes(foes.map((x, j) => (j === i ? { ...x, count: Number(v) } : x)))
                    }
                  />
                </div>
              ))}
              <button
                type="button"
                onClick={() => setFoes([...foes, { npc: 'vicious-guard-dog', count: 1 }])}
              >
                Add foes
              </button>
              <Select
                label="Starting range"
                value={band}
                options={[
                  { value: 'close', label: 'Close (about 10 m)' },
                  { value: 'far', label: 'Far (about 50 m)' },
                  { value: 'melee', label: 'Melee' },
                ]}
                onChange={(v) => v !== '' && setBand(v as Band)}
              />
              <p>
                <button
                  type="button"
                  class="create"
                  disabled={picked.length === 0 || foes.length === 0}
                  onClick={() => {
                    const ops = props.operators.filter((o) => picked.includes(o.id));
                    const b = skirmishBattle(cwn, chromeRules, ops, foes, band, rng.current);
                    toPartyTurn(b, rng.current);
                    setBattle(b);
                  }}
                >
                  Fight
                </button>
              </p>
            </>
          )}
        </main>
      </div>
    );
  }

  return (
    <BattleView title="Skirmish" battle={battle} operators={props.operators} rng={rng.current}>
      <button type="button" onClick={() => setBattle(null)}>
        New skirmish
      </button>
    </BattleView>
  );
}
