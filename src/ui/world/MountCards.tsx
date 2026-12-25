import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useState } from 'preact/hooks';
import { setRider } from '../../game/world/mounts.ts';
import type { TownResult } from '../../game/world/services.ts';
import type { World } from '../../game/world/types.ts';
import { animalGroups, type AnimalView } from '../../render/mounts-view.ts';
import { data } from '../builder/data.ts';
import { Pages } from '../Pages.tsx';
import { useOpenLine } from './ItemLine.tsx';
import { MountCard, type Refusal } from './MountCard.tsx';

/** All that a refusal can turn on, so that one is only shown while it still holds. */
const standing = (w: World) =>
  JSON.stringify([
    [w.mounts, w.npcs, w.dungeon !== null, w.encounter !== null],
    w.members.map((m) => [m.dead, m.companion]),
  ]);

/** The party's animals as cards in two groups, one open at a time (docs/presentation-plan.md, F7c). */
export function MountCards(props: {
  world: World;
  label: string;
  heading: ComponentChildren;
  /** Said with no animals. */
  empty: string;
  /** The buttons that part with an animal; `run` does it and moves the focus on. */
  parting: (animal: AnimalView, run: (act: () => TownResult) => void) => ComponentChildren;
  onChange: () => void;
}) {
  const w = props.world;
  const lines = useOpenLine();
  const [problem, setProblem] = useState<(Refusal & { id: string; at: string }) | null>(null);
  const refused = problem && problem.at === standing(w) ? problem : null;
  const groups = animalGroups(w, data);
  const ids = () => animalGroups(w, data).flatMap((g) => g.animals.map((a) => a.id));
  // A new animal can take a lost one's id, and starts closed.
  const { open, close } = lines;
  useLayoutEffect(() => {
    if (open !== null && !ids().some((id) => open.startsWith(`${id} `))) close();
  });
  /** Back to the animal's rider, or once it is gone, on to the one that takes its place. */
  const run = (id: string, act: () => TownResult) => {
    const at = ids().indexOf(id);
    const r = act();
    setProblem(r.ok ? null : { id, text: r.reason, at: standing(w), n: (problem?.n ?? 0) + 1 });
    if (r.ok) {
      const left = ids();
      const next = left[Math.min(at, left.length - 1)];
      lines.settle(left.includes(id) ? `${id} rider` : next ? `${next} load` : 'none', false);
    }
    props.onChange();
  };
  return (
    <section ref={lines.box} class="panel mounts-panel" aria-label={props.label} tabIndex={-1}>
      {props.heading}
      {groups.length === 0 && <p class="hint">{props.empty}</p>}
      {groups.length > 0 && (
        <Pages label="Animals" follow>
          {groups.map((g) => (
            <section key={g.title}>
              <div class="place-group">
                <h3 class="place-head">{g.title}</h3>
                <span class="hint">{g.note}</span>
              </div>
              <ul class="mount-cards">
                {g.animals.map((a) => (
                  <MountCard
                    key={a.id}
                    world={w}
                    animal={a}
                    lines={lines}
                    problem={refused?.id === a.id ? refused : null}
                    onRider={(to) => run(a.id, () => setRider(w, data, a.id, to))}
                  >
                    {props.parting(a, (act) => run(a.id, act))}
                  </MountCard>
                ))}
              </ul>
            </section>
          ))}
        </Pages>
      )}
    </section>
  );
}
