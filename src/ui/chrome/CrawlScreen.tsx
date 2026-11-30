import { useEffect, useRef } from 'preact/hooks';
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { disarmTrap, lootCache, workLock } from '../../game/cwn/crawl/act.ts';
import { here, liveAt, lockKey, type Here } from '../../game/cwn/crawl/levels.ts';
import { leaveSite, stepCrew, takeStairs, turnCrew } from '../../game/cwn/crawl/walk.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { foeName } from '../../game/cwn/wastes/encounters.ts';
import { actionForKey } from '../../game/settings.ts';
import { crawlView, isTransitHub } from '../../render/crawl-view.ts';
import { ahead } from '../../rules/grid.ts';
import type { Rng } from '../../rules/rng.ts';
import { isShortcut } from '../keys.ts';
import { getSettings } from '../settings-store.ts';
import { DungeonView } from '../world/DungeonView.tsx';
import { JackInPanel } from './JackInPanel.tsx';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

const CELL = 18;

/** The squares the crew has seen on this level, with their walls, and the crew. */
function CrawlMap(props: { h: Here }) {
  const { h } = props;
  const seen = new Set(h.crawl.seen[h.crawl.level] ?? []);
  const lines: string[] = [];
  const squares: { x: number; y: number }[] = [];
  for (const key of seen) {
    const [x, y] = key.split(',').map(Number) as [number, number];
    squares.push({ x, y });
    const c = { x, y };
    const X = x * CELL;
    const Y = y * CELL;
    if (h.map.edge(c, 'n') !== 'open') lines.push(`M${X} ${Y}h${CELL}`);
    if (h.map.edge(c, 's') !== 'open') lines.push(`M${X} ${Y + CELL}h${CELL}`);
    if (h.map.edge(c, 'w') !== 'open') lines.push(`M${X} ${Y}v${CELL}`);
    if (h.map.edge(c, 'e') !== 'open') lines.push(`M${X + CELL} ${Y}v${CELL}`);
  }
  const { x, y } = h.crawl.at;
  const arrow = { n: '▲', e: '▶', s: '▼', w: '◀' }[h.crawl.facing];
  return (
    <svg
      class="crawl-map"
      viewBox={`-2 -2 ${h.map.width * CELL + 4} ${h.map.height * CELL + 4}`}
      role="img"
      aria-label="Crawl map"
    >
      {squares.map((s) => (
        <rect key={`${s.x},${s.y}`} x={s.x * CELL} y={s.y * CELL} width={CELL} height={CELL} />
      ))}
      <path d={lines.join('')} />
      {h.state.net.analyzed.includes(h.crawl.level) &&
        h.level.features
          .filter(
            (f) =>
              (f.kind === 'foes' || f.kind === 'boss' || f.kind === 'sentry') &&
              !h.state.done.includes(`${h.crawl.level}:${f.at.x},${f.at.y}:${f.kind}`),
          )
          .map((f) => (
            <circle
              key={`${f.at.x},${f.at.y}`}
              class="foe"
              cx={f.at.x * CELL + CELL / 2}
              cy={f.at.y * CELL + CELL / 2}
              r={CELL / 4}
            />
          ))}
      <text x={x * CELL + CELL / 2} y={y * CELL + CELL * 0.75}>
        {arrow}
      </text>
    </svg>
  );
}

/** What the crew sees where it stands and just ahead. */
function notes(ctx: WastesContext, h: Here): string[] {
  const out: string[] = [];
  const cell = h.map.cell(h.crawl.at);
  if (cell === 'up') out.push(h.crawl.level === 0 ? 'The way out to the rig.' : 'Stairs up.');
  if (cell === 'down') out.push('Stairs down.');
  for (const f of liveAt(h, h.crawl.at)) {
    if (f.kind === 'cache') out.push('A cache of salvage.');
    if (f.kind === 'safe') out.push(`A locked safe (difficulty ${f.difficulty}).`);
    if (f.kind === 'terminal') out.push('A dead terminal: it wants a hacker.');
  }
  const front = ahead(h.crawl.at, h.crawl.facing);
  const { at, facing } = h.crawl;
  if (h.map.locked(at, facing) && !h.state.unlocked.includes(lockKey(h.crawl.level, at, facing))) {
    const lock = h.level.locks.find(
      (l) => lockKey(h.crawl.level, l.at, l.side) === lockKey(h.crawl.level, at, facing),
    );
    out.push(`A locked door ahead (difficulty ${lock?.difficulty ?? '?'}).`);
  }
  if (h.map.inBounds(front))
    for (const f of liveAt(h, front))
      if (
        f.kind === 'trap' &&
        h.state.spotted.includes(`${h.crawl.level}:${f.at.x},${f.at.y}:trap`)
      )
        out.push(`${ctx.crawl.traps.find((t) => t.id === f.trap)?.name ?? 'A trap'} ahead.`);
  return out;
}

/** Inside a crawl site: the first-person view, the map, and what the crew can do. */
export function CrawlScreen(props: {
  ctx: WastesContext;
  world: WastesWorld;
  play: Play;
  onFight: () => void;
  onCyber: () => void;
  message: string | null;
}) {
  const { ctx, world, play } = props;
  const h = here(ctx, world);
  const fight = h.crawl.fight;
  const scene = crawlView(h);
  const exhibit = scene.panels.some((p) => p.furniture?.kind === 'transit-display');
  const latest = useRef(play);
  latest.current = play;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const action = isShortcut(e) ? actionForKey(getSettings(), e.key) : null;
      if (!action || action === 'search') return;
      e.preventDefault();
      const go = latest.current;
      if (action === 'turn-left') go((w) => turnCrew(w, 'left'));
      else if (action === 'turn-right') go((w) => turnCrew(w, 'right'));
      else if (action === 'stairs') go((w, rng) => takeStairs(ctx, w, rng));
      else {
        const way = action === 'step-left' ? 'left' : action === 'step-right' ? 'right' : action;
        go((w, rng) => stepCrew(ctx, w, rng, way));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ctx]);
  const button = (label: string, fn: Parameters<Play>[0]) => (
    <button type="button" onClick={() => play(fn)}>
      {label}
    </button>
  );
  return (
    <div class="builder chrome-list">
      <main>
        <h1>
          {h.site.name}: {h.level.name}
        </h1>
        <p>
          {h.crawl.minutes} minutes inside{h.crawl.alerted ? ' · the site is alerted' : ''} · Crew:{' '}
          {world.crew.map((o) => `${o.name} ${o.hp}/${o.maxHp}`).join(' · ')}
        </p>
        <div class="skirmish-sides">
          <section
            class={`sheet crawl-view${isTransitHub(h) ? ' transit-view' : ''}`}
            aria-label="Crawl view"
          >
            <DungeonView {...scene} label={`${h.site.name} view`} />
          </section>
          <section class="sheet" aria-label="Crawl map panel">
            <CrawlMap h={h} />
            <ul>
              {exhibit && <li>An abandoned ticket terminal and an inactive sentry stand ahead.</li>}
              {notes(ctx, h).map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </section>
        </div>
        {fight ? (
          <div role="group" aria-label="Foes" class="actions">
            <p>
              <strong>
                {fight.sentry
                  ? 'A sentry gun'
                  : `${fight.count} × ${fight.foes ? foeName(ctx, fight.foes) : 'foes'}`}
              </strong>{' '}
              attack.
            </p>
            <button type="button" class="create" onClick={props.onFight}>
              Fight
            </button>
          </div>
        ) : (
          <div class="actions" role="group" aria-label="Crawl moves">
            {button('Turn left', (w) => turnCrew(w, 'left'))}
            {button('Forward', (w, rng) => stepCrew(ctx, w, rng, 'forward'))}
            {button('Turn right', (w) => turnCrew(w, 'right'))}
            {button('Back', (w, rng) => stepCrew(ctx, w, rng, 'back'))}
            {button('Turn around', (w) => turnCrew(w, 'around'))}
            {button('Stairs', (w, rng) => takeStairs(ctx, w, rng))}
            {button('Loot', (w, rng) => lootCache(ctx, w, rng))}
            {button('Pick the lock', (w, rng) => workLock(ctx, w, rng, 'pick'))}
            {button('Force it', (w, rng) => workLock(ctx, w, rng, 'force'))}
            {button('Disarm', (w, rng) => disarmTrap(ctx, w, rng))}
            {button('Back to the rig', (w) => leaveSite(ctx, w))}
          </div>
        )}
        <JackInPanel ctx={ctx} world={world} play={play} onCyber={props.onCyber} />
        {props.message && (
          <p class="error" role="alert">
            {props.message}
          </p>
        )}
        <section class="sheet" aria-label="Road log">
          <h2>Log</h2>
          <ol>
            {world.log.slice(-15).map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ol>
        </section>
      </main>
    </div>
  );
}
