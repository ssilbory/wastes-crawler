import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { here } from '../../game/cwn/crawl/levels.ts';
import { deckOf } from '../../game/cwn/hacking.ts';
import { copyFile, moveNode, terminate } from '../../game/cwn/net/actions.ts';
import { coreDifficulty } from '../../game/cwn/net/core.ts';
import { activeDefenders, endRound, hackerOf, waitOut } from '../../game/cwn/net/defenders.ts';
import { networkOf, nodesOf, SERVER } from '../../game/cwn/net/graph.ts';
import { runProgram } from '../../game/cwn/net/programs.ts';
import { jackOut } from '../../game/cwn/net/session.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { hackerEffect, programEffect, type NetEffect } from '../../render/net-fx.ts';
import { networkMap, type MapNode } from '../../render/net-map.ts';
import type { Rng } from '../../rules/rng.ts';
import { LogWindow } from '../LogWindow.tsx';
import { Popup } from '../Popup.tsx';
import { panelProps, Tabs } from '../tabs.tsx';
import { onPhone, useFightLayout } from '../fight-layout.ts';
import { NetDefenders } from './NetDefenders.tsx';
import { NetHead } from './NetHead.tsx';
import { NetMap } from './NetMap.tsx';
import { NetRun } from './NetRun.tsx';
import { NetRunning } from './NetRunning.tsx';
import './net-screen.css';
import './net-layout.css';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;
type NetTab = 'map' | 'run' | 'defenders' | 'running';
const TABS: { key: NetTab; label: string }[] = [
  { key: 'map', label: 'Map' },
  { key: 'run', label: 'Run' },
  { key: 'defenders', label: 'Defenders' },
  { key: 'running', label: 'Running' },
];

/**
 * A hacker in a crawl site's network (CWN 4.1, 4.2): the nodes and what's been done to them, the
 * defenders, and the actions of a round: run a program, move nodes, copy a file, end the round. A
 * tall window has the map and the programs side by side, the defenders under them; a short one
 * puts the programs in a tab, and a phone held upright the map as well.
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
  const [tab, setTab] = useState<NetTab | null>(null);
  const [reading, setReading] = useState(false);
  const layout = useFightLayout();
  const tabs = TABS.filter(
    ({ key }) => (key !== 'map' || layout === 'tall') && (key !== 'run' || layout !== 'stacked'),
  );
  const shown = tabs.find((t) => t.key === tab)?.key ?? (tabs[0]?.key as NetTab);

  const result = effect && (
    <span key={s.log.length} class={effect.kind}>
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
  const act = (as: 'move' | 'action', fn: Parameters<Play>[0], program = false) => {
    setFeedback(as);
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
  const log = (
    <LogWindow
      label="Net log"
      newest="bottom"
      rows={4}
      fill={onPhone(layout)}
      live={!onPhone(layout)}
      lines={(s.log.length ? s.log : [`Connected to ${h.site.name}.`]).map((text, key) => ({
        key,
        text,
      }))}
    />
  );
  const options = (list: string[]) => list.map((v) => ({ value: v, label: name(v) }));
  const panels: Record<NetTab, () => ComponentChildren> = {
    map: () => (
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
        move={(key) => act('move', (w, rng) => moveNode(ctx, w, rng, key))}
      />
    ),
    run: () => (
      <NetRun
        verbs={options(verbs)}
        verb={verb}
        onVerb={setVerb}
        subjects={options(subjects)}
        subject={subject}
        onSubject={setSubject}
        targets={[...nodes, ...defenders].map((x) => ({ value: x.key, label: x.name }))}
        target={target}
        onTarget={setTarget}
        freeMain={o.edges.includes('hacker')}
        out={s.outUntil !== null}
        onRun={(with_) =>
          act('action', (w, rng) => runProgram(ctx, w, rng, verb, subject, target, with_), true)
        }
        onCopy={() => act('action', (w) => copyFile(ctx, w))}
        onEnd={() => act('action', (w, rng) => endRound(ctx, w, rng))}
        onWait={() => act('action', (w, rng) => waitOut(ctx, w, rng))}
        onJackOut={() => act('action', (w) => jackOut(w))}
        onCrew={props.onCrew}
      />
    ),
    defenders: () => (
      <NetDefenders
        defenders={defenders}
        target={target}
        onTarget={setTarget}
        effect={effect}
        sequence={s.log.length}
      />
    ),
    running: () => (
      <NetRunning
        running={s.running}
        cpu={deckOf(ctx.data, o)?.cpu ?? 0}
        name={name}
        onTerminate={(at) => act('action', (w) => terminate(w, at))}
      />
    ),
  };
  const latest = s.log.at(-1);
  const told = feedback === 'action' && (props.message !== null || effect !== null);
  const outcome = shown !== 'map' && (
    <div class="net-outcome">
      {onPhone(layout) && latest && !told && (
        <p class="net-latest" title={latest}>
          {latest}
        </p>
      )}
      {feedback === 'action' && props.message && (
        <p class="error" role="alert">
          {props.message}
          {props.message === 'the deck’s Memory is full' && (
            <>
              . Jack out, open {o.name}’s character sheet and offload a program to a memory stick.
            </>
          )}
        </p>
      )}
      <div role="status" aria-label="Action result" class="net-result">
        {feedback === 'action' && result}
      </div>
    </div>
  );
  return (
    <main class={`net-screen net-${layout}`}>
      <NetHead
        site={h.site.name}
        world={world}
        hacker={o}
        alerts={state.alertSteps}
        effect={effect}
        onLog={onPhone(layout) ? () => setReading(true) : null}
      />
      {layout !== 'tall' && panels.map()}
      <div class="net-tools">
        {layout === 'stacked' && (
          <>
            {panels.run()}
            {outcome}
          </>
        )}
        <Tabs
          id="net"
          label="Network"
          tabs={tabs}
          selected={shown}
          onSelect={setTab}
          fallback="select"
        />
        <div class="net-panel" {...panelProps('net', shown)}>
          {panels[shown]()}
        </div>
        {layout !== 'stacked' && outcome}
      </div>
      {!onPhone(layout) && log}
      {reading && (
        <Popup size="screen" label="Log" title="Log" onClose={() => setReading(false)}>
          {log}
        </Popup>
      )}
    </main>
  );
}
