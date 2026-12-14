import { useLayoutEffect, useRef, useState } from 'preact/hooks';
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
import { networkMap, type MapNode } from '../../render/net-map.ts';
import { DEFENDER_ART } from '../../render/net-defenders.ts';
import { hackerEffect, programEffect, type NetEffect } from '../../render/net-fx.ts';
import { NetPulse } from './NetPulse.tsx';
import { NetMap } from './NetMap.tsx';
import { Select } from '../builder/Field.tsx';
import './net-screen.css';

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
  const state = h.state.net;
  const nodes = networkMap(nodesOf(ctx, h, s.level), state, s);
  const defenders = activeDefenders(ctx, world);
  const verbs = o.loaded.filter((id) => ctx.data['program-verbs'].some((v) => v.id === id));
  const subjects = o.loaded.filter((id) => ctx.data['program-subjects'].some((x) => x.id === id));
  const [verb, setVerb] = useState(verbs[0] ?? '');
  const [subject, setSubject] = useState(subjects[0] ?? '');
  const [choice, setChoice] = useState(s.node);
  const [feedback, setFeedback] = useState<'move' | 'action' | null>(null);
  const [effect, setEffect] = useState<NetEffect | null>(null);
  const resultRef = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    if (effect) resultRef.current?.scrollIntoView({ block: 'nearest' });
  }, [effect]);
  const result = effect && (
    <span ref={resultRef} key={s.log.length} class={effect.kind}>
      {effect.message}
    </span>
  );
  const setTarget = (key: string) => {
    setChoice(key);
    setFeedback(null);
    setEffect(null);
  };
  const defender = defenders.find((d) => d.key === choice);
  const target = defender || nodes.some((n) => n.key === choice) ? choice : '';
  const net = networkOf(ctx, s.site) as NonNullable<ReturnType<typeof networkOf>>;
  const files = state.files[s.level] ?? { taken: 0, decrypted: 0 };
  const name = (id: string) =>
    [...ctx.data['program-verbs'], ...ctx.data['program-subjects']].find((p) => p.id === id)
      ?.name ?? id;
  const deck = deckOf(ctx.data, o);
  const hacker = o.edges.includes('hacker');
  const act = (fn: Parameters<Play>[0], program = false) => {
    play((w, rng) => {
      const { shield, node } = s;
      const hp = o.hp;
      const before = { botches: state.botches, damage: state.damage[target] ?? 0 };
      const why = fn(w, rng);
      if (why || !w.net) setEffect(null);
      else if (program)
        setEffect(programEffect(nodes, target, subject, before, state, s.log.at(-1) as string));
      else setEffect(hackerEffect(node, shield - s.shield, hp - hackerOf(w).hp));
      return why;
    });
  };
  const btn = (label: string, fn: Parameters<Play>[0], program = false) => (
    <button
      type="button"
      onClick={() => {
        setFeedback('action');
        act(fn, program);
      }}
    >
      {label}
    </button>
  );
  const detail = (n: MapNode) => {
    const info = [];
    if (n.barrierState) info.push('barrier ' + n.barrierState);
    if (n.status) info.push(n.status);
    if (n.kind === 'core' && !state.devices[n.key]?.state)
      info.push(
        `Sabotage Machine shuts it down (difficulty ${coreDifficulty(ctx, world, net)}). A miss wakes it.`,
      );
    if (n.key === SERVER) {
      const left = net.paydata.files - files.taken;
      info.push(`${left} datafile${left === 1 ? '' : 's'}`);
      if (net.paydata.encrypted)
        info.push(`${Math.max(0, files.decrypted - files.taken)} decrypted`);
    }
    return info.map((text) => ' · ' + text).join('');
  };
  return (
    <main class="net-screen">
      <div class="net-console">
        <div class="net-header">
          <h1 aria-label={`${h.site.name}: the network, round ${s.round}`}>
            {h.site.name} <span>Network · Round {s.round}</span>
          </h1>
          <div class="net-stats">
            <strong>{o.name}</strong>
            <span class="net-vital">
              HP {o.hp}/{o.maxHp}
              {!!effect?.hp && (
                <span key={s.log.length} aria-hidden="true" class="net-loss">
                  −{effect.hp}
                </span>
              )}
            </span>
            <span class="net-vital">
              Shielding {s.shield}
              {!!effect?.shield && (
                <span key={s.log.length} aria-hidden="true" class="net-loss shield">
                  −{effect.shield}
                </span>
              )}
            </span>
            <span>Access {world.access[o.id] ?? 0}</span>
            <span>{s.via}</span>
            <span>Main {s.main ? 'spent' : 'ready'}</span>
            <span>Move {s.move ? 'spent' : 'ready'}</span>
            {hacker && <span>Free Main {s.free ? 'spent' : 'ready'}</span>}
            {state.alertSteps > 0 && (
              <b>{state.alertSteps >= 2 ? 'NETWORK ALERTED' : 'One alert'}</b>
            )}
            {s.outUntil !== null && <b>OUT COLD</b>}
          </div>
        </div>
        <NetMap
          nodes={nodes}
          effect={
            effect?.defender && defenders.some((d) => d.key === effect.defender) ? null : effect
          }
          sequence={s.log.length}
          moveResult={feedback === 'move' ? result : null}
          level={s.level}
          defender={defender?.name}
          target={target}
          select={setTarget}
          detail={detail}
          wireless={s.via === 'wireless'}
          error={feedback === 'move' ? props.message : null}
          move={(key) => {
            setFeedback('move');
            act((w, rng) => moveNode(ctx, w, rng, key));
          }}
        />
        <div class="net-tools">
          <section aria-label="Run a program">
            {feedback === 'action' && props.message && (
              <p class="error" role="alert">
                {props.message}
                {props.message === 'the deck’s Memory is full' && (
                  <>
                    . Jack out, open {o.name}’s character sheet and offload a program to a memory
                    stick.
                  </>
                )}
              </p>
            )}
            <h2>Run a program</h2>
            <div class="net-fields">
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
            </div>
            <div class="net-actions">
              {btn(
                'Run (Main)',
                (w, rng) => runProgram(ctx, w, rng, verb, subject, target, 'main'),
                true,
              )}
              {hacker &&
                btn(
                  'Run (free Main)',
                  (w, rng) => runProgram(ctx, w, rng, verb, subject, target, 'free'),
                  true,
                )}
              {btn('Copy a datafile', (w) => copyFile(ctx, w))}
              {s.outUntil === null
                ? btn('End round', (w, rng) => endRound(ctx, w, rng))
                : btn('Wait it out', (w, rng) => waitOut(ctx, w, rng))}
              {btn('Jack out', (w) => jackOut(w))}
              <button type="button" onClick={props.onCrew}>
                Back to the crew
              </button>
            </div>
            <div role="status" aria-label="Action result" class="net-result">
              {feedback === 'action' && result}
            </div>
          </section>
          <section aria-label="Defenders">
            <h2>Server defenders</h2>
            <ul class="net-defenders">
              {defenders.map((d) => (
                <li key={d.key}>
                  <button
                    type="button"
                    class={d.human ? 'watchdog' : 'demon'}
                    aria-pressed={target === d.key}
                    onClick={() => setTarget(d.key)}
                  >
                    {effect?.defender === d.key && <NetPulse key={s.log.length} effect={effect} />}
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      {DEFENDER_ART.get(d.id)?.map(([fill, path]) => (
                        <path key={fill} fill={fill} d={path} />
                      ))}
                    </svg>
                    <span class="net-profile">
                      <strong>{d.name}</strong>
                      <span>
                        HP {d.left}/{d.hp}
                      </span>
                      <span class="net-health" aria-hidden="true">
                        <span style={{ width: `${(100 * d.left) / d.hp}%` }} />
                      </span>
                      <span class="net-commands">
                        {!d.human && 'Demon · '}Skill +{d.skill} · {d.lines.join(', ')}
                      </span>
                    </span>
                  </button>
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
        <section aria-label="Net log" class="net-log">
          <h2>Net log</h2>
          {s.log.length === 0 && <p>Connected to {h.site.name}.</p>}
          <ol>
            {s.log.slice(-15).map((l, i) => (
              <li key={i}>{l}</li>
            ))}
          </ol>
        </section>
      </div>
    </main>
  );
}
