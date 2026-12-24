// The party's portraits (docs/presentation-plan.md, F7a). The people or lineage and the character's
// id settle the face; worn gear, wounds and Frailty are laid over it.
import type { Character, Face, Garb } from '../../../data/schemas/index.ts';
import type { GameData } from '../../../game/character/context.ts';
import { findItem } from '../../../game/character/items.ts';
import { findLineage, findPeople } from '../../../game/character/people.ts';
import { hpLevel, type HpLevel } from '../../hp-level.ts';
import { bust, BUST } from '../bust.ts';
import { noise, seedOf } from '../texel.ts';
import { FACES } from './faces.ts';
import { GARB } from './garb.ts';
import type { Layer } from './heads.ts';
import { CLOTH, PAINT, WALL, type Shades } from './inks.ts';

export { BUST };

/** How a character stands now, wherever that is kept: the world, or a fight under way. */
export interface Condition {
  hp: number;
  maxHp: number;
  frail: boolean;
  dead: boolean;
}

export interface CharacterLook {
  id: string;
  face: Face;
  garb: Garb;
  health: HpLevel;
  down: boolean;
  frail: boolean;
  dead: boolean;
}

/** Worn armor hides the clothes under it. Barding is on the other half of a centaur. */
function garbOf(data: GameData, c: Pick<Character, 'inventory'>): Garb {
  const worn = c.inventory.filter((e) => e.location === 'worn' && !e.barding).map((e) => e.id);
  const looks = data.content.equipmentRules.garb;
  const armor = worn.find((id) => findItem(data, id)?.kind === 'armor');
  return looks[armor ?? worn.find((id) => id in looks) ?? ''] ?? 'tunic';
}

/** Only what can change the portrait. A people this version doesn't know borrows the gnomes' head. */
export function characterLook(
  data: GameData,
  c: Pick<Character, 'id' | 'people' | 'lineage' | 'inventory'>,
  now: Condition,
): CharacterLook {
  const people = findPeople(data, c.people);
  const lineage = people && c.lineage ? findLineage(people, c.lineage) : undefined;
  return {
    id: c.id,
    face: lineage?.face ?? people?.face ?? 'gnome',
    garb: garbOf(data, c),
    health: hpLevel((now.hp / now.maxHp) * 100),
    down: now.hp <= 0 || now.dead,
    frail: now.frail,
    dead: now.dead,
  };
}

const INK = {
  k: 0x120d12,
  W: 0xfff3d0,
  R: 0x96222a,
  F: 0xe2523f,
  x: 0x4b3a34,
  y: 0x94806a,
  z: 0xe4d7b2,
  g: 0x272b38,
  h: 0x525c6c,
  i: 0x8d99a3,
  j: 0xdfe3d8,
  l: 0x2b1a17,
  m: 0x5a3524,
  n: 0x8f5b35,
  o: 0xc78f52,
  t: 0x4f4338,
  u: 0x8f7f66,
  v: 0xc6b691,
  w: 0xf0e4c0,
  G: 0x8a5a1e,
  H: 0xe8b64a,
};

const channels = (c: number) => [c >> 16, (c >> 8) & 255, c & 255] as const;
const grey = (c: number) => {
  const [r, g, b] = channels(c);
  return 0.3 * r + 0.59 * g + 0.11 * b;
};

/** Skin drained of its color: paler when Frail, ashen when dead. */
function drain(skin: Shades, share: number, lift: number): Shades {
  return skin.map((c, i) => {
    const pale = Math.min(255, grey(c) + lift * i);
    const [r, g, b] = channels(c).map((v) => Math.round(v + (pale - v) * share)) as [
      number,
      number,
      number,
    ];
    return (r << 16) | (g << 8) | b;
  });
}

const SCRATCHES = ['..F..F', '.RF.RF', 'RF.RF', 'R..R'];
const bandage = (width: number) => [
  '.' + 'k'.repeat(width - 2),
  'kww' + 'w'.repeat(width - 8) + 'vvvuk',
  'kwvvFRv' + 'v'.repeat(width - 11) + 'uutk',
  '.' + 'k'.repeat(width - 2),
];

/** The layers in one 32px frame: the same face at every size. */
export function characterPixels(look: CharacterLook): Uint8ClampedArray<ArrayBuffer> {
  const seed = seedOf(look.id);
  const pick = <T>(choices: readonly T[], channel: number) =>
    choices[Math.floor(noise(seed, channel) * choices.length)] as T;
  const art = FACES[look.face];
  const { pixels, ramp, stamp } = bust({ ...INK });
  const skin = pick(art.skins, 1);
  ramp('12345', look.dead ? drain(skin, 0.85, 0) : look.frail ? drain(skin, 0.6, 12) : skin);
  ramp('abcd', pick(art.hairs, 2));
  ramp('pqrs', pick(CLOTH, 3));
  const eyes = pick(art.eyes, 4);
  ramp('eYP', [eyes, eyes, pick(PAINT, 5)]);
  ramp('DE', pick(WALL, 6));

  // Light falls across the wall from the upper left, broken up at its edge.
  for (let y = 0; y < BUST; y++)
    stamp(0, y, [
      Array.from({ length: BUST }, (_, x) =>
        x + y < 22 || (x + y < 30 && (x + y) % 2 === 0 && y % 2 === 0) ? 'E' : 'D',
      ).join(''),
    ]);
  const lay = (l: Layer, drop: number) => stamp(l.x, l.y + drop, l.rows);
  lay(GARB[look.garb], 0);
  lay(art.head, art.drop);
  lay(pick(art.marks, 7), art.drop);
  if (look.frail) lay(art.drawn, art.drop);
  if (look.down) lay(art.shut, art.drop);
  if (look.health !== 'fine') stamp(art.cheek[0], art.cheek[1] + art.drop, SCRATCHES);
  lay(pick(art.styles, 8), art.drop);
  if (look.health === 'low') stamp(art.brow[0], art.brow[1] + art.drop, bandage(art.brow[2]));
  return pixels;
}
