import { useState } from 'preact/hooks';
import type { Operator, WastesWorld } from '../../data/schemas/cwn/index.ts';
import { isMage, preparedLimitOf } from '../../game/cwn/magic.ts';
import {
  castHealInjury,
  castMendMachine,
  effortLeft,
  effortCap,
  prepare,
  strainRoom,
} from '../../game/cwn/wastes/magic.ts';
import { rigStats, type WastesContext } from '../../game/cwn/wastes/world.ts';
import type { Rng } from '../../rules/rng.ts';
import { Select } from '../builder/Field.tsx';
import { SpellPicks } from './SpellPicks.tsx';
import { Summoner } from './SummonerPanel.tsx';
import { isSummoner } from '../../game/cwn/summoning.ts';
import { isGraced } from '../../game/cwn/graced.ts';
import { Graced } from './GracedPanel.tsx';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

/** One mage: Effort, prepared spells, and Heal Injury between fights (CWN 6.1.1, 6.1.3). */
function Mage(props: { ctx: WastesContext; world: WastesWorld; o: Operator; play: Play }) {
  const { ctx, world, o, play } = props;
  const [picked, setPicked] = useState<string[]>(o.prepared);
  const [patient, setPatient] = useState(world.crew[0]?.id ?? '');
  const left = effortLeft(ctx, world, o);
  const max = effortCap(ctx, world, o);
  const known = ctx.data.spells.filter((s) => o.spells.includes(s.id));
  return (
    <div role="group" aria-label={`${o.name}'s spells`}>
      <h3>
        {o.name}: Effort {left} of {max}
      </h3>
      <SpellPicks
        label="Prepared"
        spells={known}
        picked={picked}
        max={preparedLimitOf(o)}
        onChange={setPicked}
      />
      <div class="actions">
        <button
          type="button"
          disabled={left < max}
          onClick={() => play((w) => prepare(ctx, w, o.id, picked))}
        >
          Prepare these
        </button>
      </div>
      {left < max && <p class="hint">Prepared spells change when no Effort is committed.</p>}
      {o.prepared.includes('mend-machine') && (
        <div class="actions">
          <button
            type="button"
            onClick={() =>
              play((w, rng) => castMendMachine(ctx, w, rng, o.id, rigStats(ctx, w).hp))
            }
          >
            Cast Mend Machine on the rig (Effort for the day)
          </button>
        </div>
      )}
      {o.prepared.includes('heal-injury') && (
        <>
          <Select
            label="Heal Injury on"
            value={patient}
            options={world.crew.map((x) => ({
              value: x.id,
              label: `${x.name} (${x.hp}/${x.maxHp})`,
            }))}
            onChange={setPatient}
          />
          <div class="actions">
            <button
              type="button"
              onClick={() => play((w, rng) => castHealInjury(ctx, w, rng, o.id, patient))}
            >
              Cast Heal Injury (Effort for the day)
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/** The crew's mages, and everyone's System Strain (2.5.2), between fights. */
export function MagicPanel(props: { ctx: WastesContext; world: WastesWorld; play: Play }) {
  const { ctx, world, play } = props;
  const mages = world.crew.filter(isMage);
  const summoners = world.crew.filter(isSummoner);
  const graced = world.crew.filter(isGraced);
  const strained = world.crew.filter(
    (o) => (world.strain[o.id] ?? 0) > 0 || world.infected.includes(o.id),
  );
  if ([mages, summoners, graced, strained].every((l) => l.length === 0)) return null;
  return (
    <section class="sheet" aria-label="Magic">
      <h2>Magic</h2>
      {strained.map((o) => (
        <p key={o.id}>
          {o.name}: {world.strain[o.id] ?? 0} System Strain, room for {strainRoom(ctx, world, o)}{' '}
          more
          {world.infected.includes(o.id)
            ? ' · Infected: 2 more every shift, none eased; Heal Injury, a doc, or an elixir cures it'
            : ' (a point eases each night)'}
        </p>
      ))}
      {mages.map((o) => (
        <Mage key={o.id} ctx={ctx} world={world} o={o} play={play} />
      ))}
      {summoners.map((o) => (
        <Summoner key={o.id} ctx={ctx} world={world} o={o} play={play} />
      ))}
      {graced.map((o) => (
        <Graced key={o.id} ctx={ctx} world={world} o={o} play={play} />
      ))}
    </section>
  );
}
