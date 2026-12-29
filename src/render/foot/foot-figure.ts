// Who a combatant on foot is drawn as: operators from their own portrait's colours, jacket, and
// implants, and everyone else from what they were built from (data/content/chrome/figures.json).
// Presentation only: nothing here is a rule.
import type { ChromeFigures, FootBuild, PersonBuild } from '../../data/schemas/cwn/index.ts';
import type { Combatant, CombatWeapon } from '../../game/cwn/combat/types.ts';
import { nameParts } from '../chip-name.ts';
import { operatorColors, type OperatorLook } from '../pixel/operator.ts';
import { MAT, SHADES, type Mat, type Rgb } from '../pixel/palette.ts';
import {
  ARMS,
  COLLAR,
  DROP,
  face,
  fill,
  headOf,
  LEADER,
  person,
  shapeOf,
  type Ink,
  type Inked,
} from './foot-art.ts';

export type Pose = 'standing' | 'cover' | 'fallen';

export interface FootFigure {
  parts: Inked[];
  body: Ink;
  cut: Ink;
  /** Materials with colours of their own here: an operator's skin, hair, and clothes. */
  ramps: Partial<Record<Mat, Rgb[]>>;
  /** Against everyone's usual size. */
  size: number;
  /** How far down its 48-unit box the figure's top is, for the plate over it. */
  top: number;
  pose: Pose;
  /** Upright figures fall on their side; the rest roll over. */
  upright: boolean;
}

/** How much taller a mohawk makes someone. */
const MOHAWK = 4;
/** How much larger a leader stands, a boss or not. */
export const LEADER_SIZE = 1.16;

const SKIN = MAT.sand;
const HAIR = MAT.snow;
const CLOTH = MAT.cloth;

/** A portrait's few colours as a full ramp, darkest first. */
function rampOf(colors: readonly number[]): Rgb[] {
  const at = (i: number) => {
    const n = colors[Math.min(colors.length - 1, i)] as number;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255] as Rgb;
  };
  return Array.from({ length: SHADES }, (_, i) => {
    const place = (i / (SHADES - 1)) * (colors.length - 1);
    const [low, high] = [at(Math.floor(place)), at(Math.floor(place) + 1)];
    return low.map((c, k) => Math.round(c + ((high[k] as number) - c) * (place % 1))) as Rgb;
  });
}

/** What their implants and kit add over the jacket. */
function marksOf(look: OperatorLook): Inked[] {
  const glow: Ink = [MAT.strip, 0.8];
  const steel: Ink = [MAT.steel, 0.75];
  return [
    ...(look.heavy ? [fill('M12,20L14,14L20,13V20ZM36,20L34,14L28,13V20Z', steel)] : []),
    ...(look.shoulder ? [fill('M11,16L17,14L18,20L15,28L12,27Z', steel)] : []),
    ...(look.collar ? [fill('M20,13.4H28V15H20Z', glow)] : []),
    ...(look.deck
      ? [fill('M16,26H22V31H16Z', [MAT.iron, 0.4]), fill('M17,27H21V28.4H17Z', glow)]
      : []),
    ...(look.temple ? [fill('M20,7.4H22V10.4H20Z', steel)] : []),
    ...(look.eyes ? [fill('M24,8H28.4V9.8H24Z', glow)] : []),
  ];
}

const poseOf = (c: Combatant): Pose =>
  c.status !== 'up' ? 'fallen' : c.cover && c.band !== 'melee' ? 'cover' : 'standing';

/** The arms drawn for a weapon; a stat block's own, such as body blades, aren't in the SRD list. */
export const armsOf = (figures: ChromeFigures, w: CombatWeapon | undefined): Inked[] =>
  w ? ARMS[figures.weapons[w.id] ?? 'none'] : [];

/** The weapon a foe shows: a blade in melee if there is one, else a gun. */
export const shownWeapon = (c: Combatant): CombatWeapon | undefined =>
  c.weapons.find((w) => w.melee === (c.band === 'melee')) ?? c.weapons[0];

const upright = (parts: Inked[], pose: Pose, size: number, colors: Colors) => ({
  parts,
  ...colors,
  size,
  top: pose === 'cover' ? 2 + DROP : 2,
  pose,
  upright: true,
});
interface Colors {
  body: Ink;
  cut: Ink;
  ramps: FootFigure['ramps'];
}

/** An operator, in what they wear and with the weapon in their hand. */
export function operatorFigure(
  figures: ChromeFigures,
  c: Combatant,
  look: OperatorLook,
  weapon: CombatWeapon | undefined,
): FootFigure {
  const pose = poseOf(c);
  const { skin, hair, cloth } = operatorColors(look.id);
  const garb = ({ cloth: 'robe', leathers: 'cloak', plates: 'armor' } as const)[look.jacket];
  const over = [
    ...(garb === 'armor' ? [COLLAR] : []),
    ...face([SKIN, 0.72], [HAIR, 0.66]),
    ...marksOf(look),
    ...(pose === 'fallen' ? [] : armsOf(figures, weapon)),
  ];
  return upright(person(garb, over, pose === 'cover'), pose, 1, {
    body: [CLOTH, 0.66],
    cut: [CLOTH, 0.14],
    ramps: { [SKIN]: rampOf(skin), [HAIR]: rampOf(hair), [CLOTH]: rampOf(cloth) },
  });
}

/** The builds a combatant is drawn from, by where they came from. */
export function buildsOf(figures: ChromeFigures, c: Combatant, group: string | undefined) {
  if (c.kind === 'spirit') return figures.spirits;
  const look = c.look;
  if (look?.from === 'creature') return figures.creatures[look.id];
  if (look?.from === 'machine') return figures.machines[look.id];
  if (look?.from === 'sentry') return figures.sentries[look.id];
  if (look) return figures.npcs[look.id] ?? figures.npcGroups[group ?? ''];
  if (c.kind !== 'drone' && c.kind !== 'machine') return undefined;
  const mode = c.droneMove?.mode;
  return figures.drones[mode === 'fly' || mode === 'swim' ? mode : 'ground'];
}

const inkOf = ([name, level]: FootBuild['ink']): Ink => [MAT[name], level];

const leads = (c: Combatant) => c.boss === true || c.role?.leads === true;

function builtPerson(c: Combatant, build: PersonBuild, arms: Inked[], pose: Pose): FootFigure {
  const over = [
    ...(leads(c) ? LEADER : []),
    ...headOf(build, inkOf(build.trim)),
    ...(pose === 'fallen' ? [] : arms),
  ];
  const [mat, level] = inkOf(build.ink);
  const size = (build.size ?? 1) * (leads(c) ? LEADER_SIZE : 1);
  const figure = upright(person(build.garb, over, pose === 'cover'), pose, size, {
    body: [mat, level],
    cut: [mat, 0.14],
    ramps: {},
  });
  return build.head === 'mohawk' ? { ...figure, top: figure.top - MOHAWK } : figure;
}

const ANYONE: FootBuild = {
  shape: 'person',
  garb: 'cloak',
  head: 'bare',
  ink: ['rust', 0.6],
  trim: ['iron', 0.3],
};

/**
 * Anyone but an operator: a person, beast, or machine. Numbered foes take their stat block's builds
 * in turn. `group` is an SRD stat block's (data/cwn-srd/npcs.json).
 */
export function figureFor(
  figures: ChromeFigures,
  c: Combatant,
  group: string | undefined,
): FootFigure {
  const builds = buildsOf(figures, c, group) ?? [ANYONE];
  const turn = Math.max(0, Number(nameParts(c.name).no) - 1);
  const build = builds[turn % builds.length] as FootBuild;
  const pose = poseOf(c);
  if (build.shape === 'person') return builtPerson(c, build, armsOf(figures, shownWeapon(c)), pose);
  const { body, lights, top } = shapeOf(build.shape);
  const ink = inkOf(build.ink);
  const trim = inkOf(build.trim);
  return {
    parts: [...body, ...lights.map((p) => ({ ...p, ink: p.ink ?? trim }))],
    body: ink,
    cut: [ink[0], 0.14],
    ramps: {},
    size: (build.size ?? 1) * (leads(c) ? LEADER_SIZE : 1),
    top,
    pose: pose === 'cover' ? 'standing' : pose,
    upright: ['zombie', 'troll', 'robot', 'spirit'].includes(build.shape),
  };
}
