import { useState } from 'preact/hooks';
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { here } from '../../game/cwn/crawl/levels.ts';
import { copyFile, moveNode, terminate } from '../../game/cwn/net/actions.ts';
import { coreDifficulty } from '../../game/cwn/net/core.ts';
import { activeDefenders, endRound, hackerOf, waitOut } from '../../game/cwn/net/defenders.ts';
import { networkOf, nodesOf, SERVER } from '../../game/cwn/net/graph.ts';
import { runProgram } from '../../game/cwn/net/programs.ts';
import { jackOut } from '../../game/cwn/net/session.ts';
import { deckOf } from '../../game/cwn/hacking.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import type { Rng } from '../../rules/rng.ts';
import { Select } from '../builder/Field.tsx';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

/**
 * A hacker in a crawl site's network (CWN 4.1, 4.2): the nodes and what's been done to them, the
 * defenders, and the actions of a round: run a program, move nodes, copy a file, end the round.
 */
export function NetScreen(props: {
  ctx: WastesContext;
  world: WastesWorld;
  play: Play;
  message: string | null;
  onCrew: () => void;
}) {
  const { ctx, world, play } = props;
  const s = world.net as NonNullable<WastesWorld['net']>;
  const o = hackerOf(world);
  const h = here(ctx, world);
  const nodes = nodesOf(ctx, h, s.level);
  const state = h.state.net;
  const defenders = activeDefenders(ctx, world);
  const verbs = o.loaded.filter((id) => ctx.data['program-verbs'].some((v) => v.id === id));
  const subjects = o.loaded.filter((id) => ctx.data['program-subjects'].some((x) => x.id === id));
  const [verb, setVerb] = useState(verbs[0] ?? '');
  const [subject, setSubject] = useState(subjects[0] ?? '');
  const [target, setTarget] = useState(s.node);
  const net = networkOf(ctx, s.site) as NonNullable<ReturnType<typeof networkOf>>;
  const files = state.files[s.level] ?? { taken: 0, decrypted: 0 };
  const name = (id: string) =>
    [...ctx.data['program-verbs'], ...ctx.data['program-subjects']].find((p) => p.id === id)
      ?.name ?? id;
  const deck = deckOf(ctx.data, o);
  const hacker = o.edges.includes('hacker');
  const btn = (label: string, fn: Parameters<Play>[0], disabled = false) => (
    <button type="button" disabled={disabled} onClick={() => play(fn)}>
      {label}
    </button>
  );
  return (
    <div class="builder chrome-list">
      <main>
        <h1>
          {h.site.name}: the network, round {s.round}
        </h1>
        <p>
          {o.name} · HP {o.hp}/{o.maxHp} · Shielding {s.shield} · Access {world.access[o.id] ?? 0} ·{' '}
          {s.via} · Main {s.main ? 'spent' : 'ready'}, Move {s.move ? 'spent' : 'ready'}
          {hacker ? `, free Main ${s.free ? 'spent' : 'ready'}` : ''}
          {state.alertSteps >= 2
            ? ' · NETWORK ALERTED'
            : state.alertSteps === 1
              ? ' · one alert'
              : ''}
          {s.outUntil !== null ? ' · OUT COLD' : ''}
        </p>
        <div class="skirmish-sides">
          <section class="sheet" aria-label="Network nodes">
            <h2>Nodes</h2>
            <ul>
              {nodes.map((n) => {
                const dev = state.devices[n.key]?.state;
                const held = s.running.filter((r) => r.node === n.key).map((r) => r.verb);
                return (
                  <li key={n.key}>
                    {n.key === s.node ? '▶ ' : ''}
                    <strong>{n.name}</strong>
                    {n.barrier && state.devices[`barrier:${n.key}`]?.state !== 'unlocked'
                      ? ' · barrier'
                      : ''}
                    {dev ? ` · ${dev}` : ''}
                    {held.length ? ` · ${held.join(', ')}` : ''}
                    {n.kind === 'core' && !dev
                      ? ` · Sabotage Machine shuts it down (difficulty ${coreDifficulty(ctx, world, net)}; a miss wakes it)`
                      : ''}
                    {n.key === SERVER
                      ? ` · ${net.paydata.files - files.taken} datafiles${net.paydata.encrypted ? ` (${Math.max(0, files.decrypted - files.taken)} decrypted)` : ''}`
                      : ''}{' '}
                    {n.key !== s.node && btn('Move here', (w, rng) => moveNode(ctx, w, rng, n.key))}
                  </li>
                );
              })}
            </ul>
          </section>
          <section class="sheet" aria-label="Defenders">
            <h2>Defenders (server node)</h2>
            <ul>
              {defenders.map((d) => (
                <li key={d.key}>
                  {d.name} · HP {d.left}/{d.hp} · skill +{d.skill} · {d.lines.join(', ')}
                </li>
              ))}
              {defenders.length === 0 && <li>None up.</li>}
            </ul>
            <h3>
              Running ({s.running.length} of {deck?.cpu ?? 0} CPU)
            </h3>
            <ul>
              {s.running.map((r, i) => (
                <li key={`${r.verb}-${r.node}-${i}`}>
                  {name(r.verb)} {name(r.subject)} on {r.node}
                  {r.until ? ` (to round ${r.until})` : ''}{' '}
                  {btn('Terminate', (w) => terminate(w, i))}
                </li>
              ))}
            </ul>
          </section>
        </div>
        <section class="sheet" aria-label="Run a program">
          <div class="actions">
            <Select
              label="Verb"
              value={verb}
              options={verbs.map((v) => ({ value: v, label: name(v) }))}
              onChange={setVerb}
            />
            <Select
              label="Subject"
              value={subject}
              options={subjects.map((v) => ({ value: v, label: name(v) }))}
              onChange={setSubject}
            />
            <Select
              label="Target"
              value={target}
              options={[
                ...nodes.map((n) => ({ value: n.key, label: n.name })),
                ...defenders.map((d) => ({ value: d.key, label: d.name })),
              ]}
              onChange={setTarget}
            />
            {btn('Run (Main)', (w, rng) => runProgram(ctx, w, rng, verb, subject, target, 'main'))}
            {hacker &&
              btn('Run (free Main)', (w, rng) =>
                runProgram(ctx, w, rng, verb, subject, target, 'free'),
              )}
          </div>
          <div class="actions">
            {btn('Copy a datafile', (w) => copyFile(ctx, w))}
            {s.outUntil === null
              ? btn('End round', (w, rng) => endRound(ctx, w, rng))
              : btn('Wait it out', (w, rng) => waitOut(ctx, w, rng))}
            {btn('Jack out', (w) => jackOut(w))}
            <button type="button" onClick={props.onCrew}>
              Back to the crew
            </button>
          </div>
          {props.message && (
            <p class="error" role="alert">
              {props.message}
            </p>
          )}
        </section>
        <section class="sheet" aria-label="Net log">
          <h2>Log</h2>
          <ol>
            {s.log.slice(-15).map((l, i) => (
              <li key={i}>{l}</li>
            ))}
          </ol>
        </section>
      </main>
    </div>
  );
}
