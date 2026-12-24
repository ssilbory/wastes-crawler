// What goes into each people's or lineage's portrait: its head, the hair, coats and markings its
// members draw from, and where an injury sits on it.
import type { Face } from '../../../data/schemas/index.ts';
import { HERD, PACK, PREDATOR } from './beastmen.ts';
import { DEER, GOAT } from './deer-goat.ts';
import { ELF, GNOME } from './elf-gnome.ts';
import { GOBLIN, ORC } from './goblin-orc.ts';
import {
  CENTAUR_HEAD,
  ELF_HEAD,
  GNOME_HEAD,
  GOBLIN_HEAD,
  HERD_HEAD,
  ORC_HEAD,
  PACK_HEAD,
  PREDATOR_HEAD,
  type Layer,
} from './heads.ts';
import { BISON, LION } from './lion-bison.ts';
import * as inks from './inks.ts';

export interface FaceArt {
  head: Layer;
  /** Rows the whole head sits lower than drawn, to leave horns in the frame. */
  drop: number;
  styles: Layer[];
  skins: readonly inks.Shades[];
  hairs: readonly inks.Shades[];
  eyes: readonly number[];
  /** Markings, one of which may be none. */
  marks: Layer[];
  shut: Layer;
  /** Sunken eyes and cheeks. */
  drawn: Layer;
  /** The top left of the scratches on the cheek. */
  cheek: readonly [number, number];
  /** The bandage's left end, top and width. */
  brow: readonly [number, number, number];
}

const layer = (x: number, y: number, ...rows: string[]): Layer => ({ x, y, rows });
const NONE = layer(0, 0);
const FRECKLES = layer(10, 15, '2.......2.', '.2....2..2');

const centaur = (styles: Layer[], hairs: readonly inks.Shades[], ...marks: Layer[]): FaceArt => ({
  head: CENTAUR_HEAD,
  drop: 2,
  styles,
  skins: inks.TAN,
  hairs,
  eyes: inks.IRIS,
  marks: [NONE, FRECKLES, ...marks],
  shut: layer(10, 12, '3333....3332', 'kkkk....kkkk'),
  drawn: layer(9, 14, '.112....2111.', '.........12..', '..2.......1..', '..12.....11..'),
  cheek: [9, 14],
  brow: [8, 6, 16],
});

export const FACES: Record<Face, FaceArt> = {
  goblin: {
    head: GOBLIN_HEAD,
    drop: 1,
    styles: GOBLIN,
    skins: inks.GOBLIN,
    hairs: inks.HAIR,
    eyes: inks.GLOW,
    marks: [
      NONE,
      layer(12, 7, '2.2..2.2', '..2..2..'),
      layer(13, 14, '222111', '.2221.'),
      layer(4, 13, 'HG', 'G.', 'HG'),
    ],
    shut: layer(8, 11, '.3333.....2222.', 'k4444k3..k3333k', '2kkkk4...1kkkk1'),
    drawn: layer(9, 14, '112......211', '............', '.2........1.', '.12......11.'),
    cheek: [9, 14],
    brow: [7, 6, 18],
  },
  orc: {
    head: ORC_HEAD,
    drop: 1,
    styles: ORC,
    skins: inks.ORC,
    hairs: inks.HAIR,
    eyes: inks.IRIS,
    marks: [
      NONE,
      layer(8, 14, 'PP...........PP', '.PP.........PP.'),
      layer(14, 5, 'P..P', '.PP.', 'P..P', '.PP.'),
      layer(15, 17, 'HG'),
    ],
    shut: layer(9, 12, '233332..122222', '.kkkk....kkkk.'),
    drawn: layer(9, 14, '1112....2111', '............', '1..........1', '12........11'),
    cheek: [8, 14],
    brow: [7, 5, 18],
  },
  elf: {
    head: ELF_HEAD,
    drop: 1,
    styles: ELF,
    skins: inks.ELF,
    hairs: inks.HAIR,
    eyes: inks.IRIS,
    marks: [
      NONE,
      layer(11, 15, '2.......2', '.2.....2.'),
      layer(11, 14, 'P.......P', 'P.......P', '.P.....P.'),
      layer(15, 7, 'PP', 'PP'),
    ],
    shut: layer(10, 12, '3333...3222', 'kkkk...kkkk'),
    drawn: layer(10, 14, '112....2111', '...........', '.2......11.', '.12....11..'),
    cheek: [10, 14],
    brow: [9, 6, 14],
  },
  gnome: {
    head: GNOME_HEAD,
    drop: 1,
    styles: GNOME,
    skins: inks.RUDDY,
    hairs: inks.HAIR,
    eyes: inks.IRIS,
    marks: [
      NONE,
      layer(9, 14, '2.2......2.2', '.2........2.'),
      layer(9, 9, 'aaaa......aaaa', '.bbb......bbb.'),
      layer(5, 15, 'HG', 'GH'),
    ],
    shut: layer(11, 11, '.33....33.', '3333..3332', 'kkkk..kkkk'),
    drawn: layer(9, 13, '..112....211..', '..............', '11..........11', '.12........11.'),
    cheek: [8, 13],
    brow: [7, 7, 18],
  },
  deer: centaur(DEER, inks.HIDE, layer(10, 8, '5..5....5', '...........5')),
  goat: centaur(GOAT, inks.HIDE, layer(15, 7, '55', '54', '54', '54', '54')),
  lion: { ...centaur(LION, inks.MANE, layer(10, 18, '1.1....1.1')), drop: 1 },
  bison: { ...centaur(BISON, inks.HIDE, layer(9, 14, 'PP........PP')), drop: 1 },
  herd: {
    head: HERD_HEAD,
    drop: 2,
    styles: HERD,
    skins: inks.COAT,
    hairs: inks.HIDE,
    eyes: inks.GLOW,
    marks: [
      NONE,
      layer(14, 8, '.55.', '.55.', '.55.', '5555', '5555', '5555', '.55.'),
      layer(
        9,
        8,
        '1222......2211',
        '.............',
        '.............',
        '.............',
        '.12.......11.',
      ),
      layer(14, 21, 'HkkG', 'H..G', '.HG.'),
    ],
    shut: layer(9, 10, '2333......3332', 'k333......333k', '.kkk......kkk.'),
    drawn: layer(9, 12, '.111......111.', '..12......21..', '..............', '..12......21..'),
    cheek: [10, 14],
    brow: [8, 5, 16],
  },
  pack: {
    head: PACK_HEAD,
    drop: 1,
    styles: PACK,
    skins: inks.COAT,
    hairs: inks.HIDE,
    eyes: inks.GLOW,
    marks: [
      NONE,
      layer(10, 9, '.55....55.', '.5......5.'),
      layer(14, 8, '1221', '1221', '.11.', '.21.', '.21.', '.21.'),
      layer(7, 14, '11..........11', '112........211', '.112......111.'),
    ],
    shut: layer(10, 12, '2333....3332', 'k333....333k', '.kkk....kkk.'),
    drawn: layer(9, 15, '.111......111.', '..12......21..'),
    cheek: [7, 15],
    brow: [7, 7, 18],
  },
  predator: {
    head: PREDATOR_HEAD,
    drop: 1,
    styles: PREDATOR,
    skins: inks.COAT,
    hairs: inks.HIDE,
    eyes: inks.GLOW,
    marks: [
      NONE,
      layer(8, 6, '...11.11.11...', '....1.11.1....', '......11......', '......11......'),
      layer(9, 6, '.1...1..1..1.', '1..1..1...1..', '...........1.'),
      layer(7, 14, '111..........111', '................', '.11..........11.'),
    ],
    shut: layer(9, 11, '2333......3332', 'k333......333k', '.k33......33k.', '..kk......kk..'),
    drawn: layer(8, 14, '.112........211.', '..12........21..'),
    cheek: [7, 15],
    brow: [7, 6, 18],
  },
};
