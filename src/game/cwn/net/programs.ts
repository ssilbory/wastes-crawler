// Running programs in a crawl site's network (vendor/cwn-srd/ 4.1.4, 4.2.1, 4.2.4, 4.2.6, 4.3.3,
// 4.3.4), and what they do there (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Networks).
import type {
  Cyberdeck,
  ProgramSubject,
  ProgramVerb,
  WastesWorld,
} from '../../../data/schemas/cwn/index.ts';
import { BASE_TRAUMA_TARGET, rollTrauma } from '../../../rules/cwn/combat.ts';
import {
  avatarDamage,
  cyberCheck,
  demonStunTarget,
  KILL_TRAUMA,
  opposedRoll,
  securityDifficulty,
} from '../../../rules/cwn/cyberspace.ts';
import type { Rng } from '../../../rules/rng.ts';
import { deckOf } from '../hacking.ts';
import { operatorSheet } from '../sheet.ts';
import { type Crawl, type SiteState } from '../crawl/levels.ts';
import type { WastesContext } from '../wastes/world.ts';
import { apply, sessionNodes } from './apply.ts';
import { coreDifficulty, coreProblem, hackCore } from './core.ts';
import { activeDefenders, botch, hackerOf, hackerRoll } from './defenders.ts';
import { netAlerted, networkOf, SERVER, type NetNode } from './graph.ts';
import { hackerPenalty } from './session.ts';

/** The Subjects that reach each kind of node; Sensor and Machine are general, at +1 difficulty. */
const FITS: Record<NetNode['kind'], string[]> = {
  camera: ['camera', 'sensor'],
  sentry: ['turret', 'machine'],
  door: ['door', 'machine'],
  safe: ['door', 'machine'],
  server: [],
  core: ['machine'],
};
const GENERAL = ['sensor', 'machine'];
/** The Verbs with a use here, by what they act on. */
const ON_DEVICES: Record<NetNode['kind'], string[]> = {
  camera: ['blind', 'delude', 'glitch', 'hijack', 'deactivate', 'sabotage'],
  sentry: ['blind', 'delude', 'glitch', 'hijack', 'deactivate', 'sabotage'],
  door: ['unlock', 'lock'],
  safe: ['unlock', 'lock'],
  server: [],
  // Sam's call (7d): Sabotage Machine finishes the Warden core.
  core: ['sabotage'],
};

const session = (w: WastesWorld) => w.net as NonNullable<WastesWorld['net']>;
const stateOf = (w: WastesWorld): SiteState['net'] => (w.sites[session(w).site] as SiteState).net;

export type Slot = 'main' | 'free';

/** Why the hacker can't take an action now, or null. */
export function cannot(w: WastesWorld, slot: Slot | 'move'): string | null {
  const s = w.net;
  if (!s) return 'no one is jacked in';
  if (s.outUntil !== null) return 'the hacker is out cold';
  if (slot === 'move') return s.move ? 'the Move action is spent' : null;
  if (slot === 'free')
    return !hackerOf(w).edges.includes('hacker') || s.free
      ? 'no free cyberspace action left'
      : null;
  return s.main ? 'the Main action is spent' : null;
}

/** Why a program can't run on a target from where the avatar is, or null. */
function targetProblem(
  ctx: WastesContext,
  w: WastesWorld,
  verb: ProgramVerb,
  subject: ProgramSubject,
  target: string,
): string | null {
  const s = session(w);
  if (subject.type === 'avatar') {
    if (s.node !== SERVER) return 'the defenders are in the server node';
    if (!activeDefenders(ctx, w).some((d) => d.key === target)) return 'no such defender here';
    if (verb.id === 'kill' && !activeDefenders(ctx, w).find((d) => d.key === target)?.human)
      return 'Kill Avatar does nothing to Demons';
    return verb.id === 'stun' || verb.id === 'kill' ? null : 'that does nothing here';
  }
  if (subject.id === 'datafile') {
    if (s.node !== SERVER) return 'datafiles are on the server';
    return verb.id === 'analyze' || verb.id === 'decrypt' ? null : 'that does nothing here';
  }
  if (subject.id === 'barrier') {
    if (s.node !== SERVER) return 'barriers are run from the server';
    if (verb.id !== 'lock' && verb.id !== 'unlock') return 'that does nothing here';
    if (target === SERVER) return verb.id === 'lock' ? null : 'that does nothing here';
    return sessionNodes(ctx, w).some((n) => n.key === target && n.barrier)
      ? null
      : 'no barrier there';
  }
  const node = sessionNodes(ctx, w).find((n) => n.key === target);
  if (!node || s.node !== target) return 'run it from inside that device’s node';
  if (!FITS[node.kind].includes(subject.id)) return `${subject.name} doesn't fit a ${node.kind}`;
  if (!ON_DEVICES[node.kind].includes(verb.id)) return 'that does nothing here';
  return node.kind === 'core' ? coreProblem(w, target) : null;
}

/**
 * 4.2.1: runs a Verb and Subject from the deck's loaded programs at a target: a free CPU, the
 * Access, a Main Action (or the Hacker Edge's free one), and an Int/Program check against the
 * network's security (or a Stun against a defender). A failed check botches; two botches are an alert.
 */
export function runProgram(
  ctx: WastesContext,
  w: WastesWorld,
  rng: Rng,
  verbId: string,
  subjectId: string,
  target: string,
  slot: Slot,
): string | null {
  const why = cannot(w, slot);
  if (why) return why;
  const s = session(w);
  const o = hackerOf(w);
  const deck = deckOf(ctx.data, o) as Cyberdeck;
  const verb = ctx.data['program-verbs'].find((v) => v.id === verbId);
  const subject = ctx.data['program-subjects'].find((x) => x.id === subjectId);
  if (!verb || !subject || !o.loaded.includes(verbId) || !o.loaded.includes(subjectId))
    return 'load the Verb and the Subject first';
  if (!verb.targets.includes(subject.type)) return `${verb.name} can't act on ${subject.name}`;
  const problem = targetProblem(ctx, w, verb, subject, target);
  if (problem) return problem;
  if (s.running.length >= deck.cpu) return 'no free CPU: terminate a program';
  const access = w.access[o.id] ?? 0;
  if (access < verb.access) return 'not enough Access';
  w.access = { ...w.access, [o.id]: access - verb.access };
  if (slot === 'free') s.free = true;
  else s.main = true;
  const int = operatorSheet(ctx.data, ctx.rules, o).modifiers.int;
  const program = o.skills.program ?? null;
  // Only Defend has no check modifier, and it has no use here (targetProblem).
  const mod = (verb.checkMod as number) + hackerPenalty(w, s, o);
  if (subject.type === 'avatar') {
    const d = activeDefenders(ctx, w).find((x) => x.key === target) as ReturnType<
      typeof activeDefenders
    >[number];
    // 2.3.4: the PC wins ties.
    const hit = d.human
      ? hackerRoll(ctx, w, rng) + (verb.checkMod as number) >= opposedRoll(rng, d.skill + d.int)
      : cyberCheck(rng, int, program, mod, demonStunTarget(d.skill)).success;
    if (!hit) {
      s.log.push(`${verb.name} Avatar misses the ${d.name}.`);
      return null;
    }
    const rolled = avatarDamage(rng, program ?? 0);
    // vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt 4.3.4 Kill: base Trauma Target.
    // Watchdogs carry no cyber or other Trauma Target modifiers.
    const traumatic =
      verb.id === 'kill' && rollTrauma(rng, KILL_TRAUMA, BASE_TRAUMA_TARGET).traumatic;
    const damage = traumatic ? rolled * KILL_TRAUMA.rating : rolled;
    const state = stateOf(w);
    state.damage = { ...state.damage, [d.key]: (state.damage[d.key] ?? 0) + damage };
    if (damage >= d.left) {
      const minutes =
        verb.id === 'kill'
          ? 1e9
          : d.human
            ? ctx.networks.rules.unconsciousMinutes
            : ctx.networks.rules.fraggedMinutes;
      state.fragged = { ...state.fragged, [d.key]: (w.crawl as Crawl).minutes + minutes };
    }
    s.log.push(
      `${verb.name} Avatar hits the ${d.name}${traumatic ? ', a Traumatic Hit,' : ''} for ${damage}${damage >= d.left ? `: it's ${d.human ? (verb.id === 'kill' ? 'dead' : 'out') : 'fragged'}` : ''}.`,
    );
    return null;
  }
  const net = networkOf(ctx, s.site) as NonNullable<ReturnType<typeof networkOf>>;
  if (sessionNodes(ctx, w).some((n) => n.key === target && n.kind === 'core')) {
    const hit = cyberCheck(rng, int, program, mod, coreDifficulty(ctx, w, net)).success;
    s.log.push(hackCore(ctx, w, rng, target, hit));
    return null;
  }
  const difficulty = securityDifficulty(
    net.security,
    netAlerted(stateOf(w)),
    GENERAL.includes(subject.id),
  );
  if (!cyberCheck(rng, int, program, mod, difficulty).success) {
    s.log.push(`${verb.name} ${subject.name} fails against the network's security.`);
    botch(ctx, w, rng);
    return null;
  }
  s.log.push(apply(ctx, w, verb, subject, target));
  return null;
}
