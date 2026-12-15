import type { CwnData, Operator } from '../../data/schemas/cwn/index.ts';
import { hpLevel } from '../hp-level.ts';
import { FACE, HAIR, JACKET, LEATHERS, PLATES } from './operator-art.ts';
import { noise, seedOf } from './texel.ts';

export const BUST = 32;

type Subject = Pick<Operator, 'id' | 'cyber' | 'worn' | 'deck' | 'hp' | 'maxHp'>;

/** Only the details that can change the portrait, including implants visible by sight. */
export function operatorLook(data: CwnData, o: Subject) {
  const armor = data.armor.find((a) => a.id === o.worn);
  const visible = data.cyberware.filter(
    (c) => c.concealment === 'sight' && o.cyber.some((implant) => implant.id === c.id),
  );
  return {
    id: o.id,
    jacket:
      !armor || armor.id === 'ordinary-clothing' ? 'cloth' : armor.obvious ? 'plates' : 'leathers',
    heavy: armor?.heavy ?? false,
    deck: o.deck !== null,
    eyes: visible.some((c) => c.type === 'sensory'),
    temple: visible.some((c) => c.type === 'head' || c.type === 'skin' || c.type === 'none'),
    shoulder: visible.some((c) => c.type === 'limb'),
    collar: visible.some((c) => c.type === 'body'),
    health: hpLevel(Math.round((o.hp / o.maxHp) * 100)),
    down: o.hp === 0,
  } as const;
}

export type OperatorLook = ReturnType<typeof operatorLook>;

const SKIN = [
  [0x562e34, 0x995046, 0xd88462, 0xf5ac78, 0xffda9a],
  [0x35202d, 0x63333a, 0x98523e, 0xc77550, 0xeeaa70],
  [0x562e39, 0xb96d60, 0xe89b78, 0xffc598, 0xffe5bb],
  [0x422436, 0x7b4140, 0xb66545, 0xdf925d, 0xffc684],
];

const DYE = [
  [0x29152b, 0x7e2641, 0xd34745, 0xff9a53],
  [0x231b2d, 0x4c3540, 0x94604e, 0xe89764],
  [0x152036, 0x245567, 0x40a49e, 0x98ffe5],
  [0x392d3b, 0x816266, 0xcfa781, 0xffeaba],
  [0x111423, 0x27233f, 0x504e79, 0x9b9ad2],
  [0x232040, 0x4c366b, 0xb44589, 0xff87a8],
];

const CLOTH = [
  [0x241e35, 0x613455, 0xae526c, 0xff9482],
  [0x121e30, 0x234157, 0x387988, 0x76e7dc],
  [0x271e29, 0x693f36, 0xc06a32, 0xffcb60],
  [0x1e2230, 0x444757, 0x788998, 0xcbdad0],
];

/** Hand-drawn layers in a single 32px frame, with the same face at every zoom. */
export function operatorPixels(look: OperatorLook): Uint8ClampedArray<ArrayBuffer> {
  const seed = seedOf(look.id);
  const pick = <T>(choices: T[], channel: number) =>
    choices[Math.floor(noise(seed, channel) * choices.length)] as T;
  const ink: Record<string, number> = {
    k: 0x090d19,
    W: 0xfff6d5,
    R: 0x9d2731,
    F: 0xff684a,
    m: 0x202c40,
    M: 0x485f75,
    L: 0x8eacbd,
    C: 0x53ffec,
    t: 0x138ba0,
    g: 0x142330,
    G: 0x1c3541,
    h: 0x2d5056,
  };
  function ramp(keys: string, values: number[]) {
    [...keys].forEach((key, i) => (ink[key] = values[i] as number));
  }
  ramp('12345', pick(SKIN, 12));
  ramp('abcd', pick(DYE, 9));
  ramp('pqrs', pick(CLOTH, 5));

  const pixels = new Uint8ClampedArray(BUST * BUST * 4);
  const reverse = noise(seed, 3) < 0.5;
  function stamp(x: number, y: number, rows: string[]) {
    rows.forEach((row, dy) => {
      for (let dx = 0; dx < row.length; dx++) {
        const key = row.charAt(dx);
        if (key === '.') continue;
        const color = ink[key] as number;
        const col = reverse ? BUST - 1 - x - dx : x + dx;
        const i = ((y + dy) * BUST + col) * 4;
        pixels[i] = color >> 16;
        pixels[i + 1] = (color >> 8) & 255;
        pixels[i + 2] = color & 255;
        pixels[i + 3] = 255;
      }
    });
  }

  for (let y = 0; y < BUST; y++) stamp(0, y, [(y % 3 === 0 ? 'g' : 'G').repeat(BUST)]);
  stamp(1, 1, ['hhhh', 'h', 'h', 'h']);
  stamp(27, 1, ['hhhh', '...h', '...h', '...h']);
  stamp(0, 21, JACKET);
  if (look.jacket === 'leathers') stamp(0, 26, LEATHERS);
  if (look.jacket === 'plates') stamp(0, 24, PLATES);
  if (look.heavy)
    stamp(10, 27, ['kLk......kLk', 'kMLk....kLMk', 'kmMLLLLLLMmk', 'kmmMmmmmMmmk', 'kMkmmmmmmkMk']);
  if (look.collar) stamp(8, 23, ['kMk', 'kCmk', '.kCmk', '..kCmk', '...kMk']);
  if (look.shoulder)
    stamp(0, 25, ['..kLLk', '.kLMMmk', 'kLMkkMmk', 'LMkCCkMk', 'MMkttkmk', 'mmMkkMmk', 'kkmmmmkk']);
  if (look.deck)
    stamp(22, 26, ['.kkkkkk.', 'kLMMMMMk', 'kMCtCCmk', 'kmkkkkmk', 'kLmmCCmk', 'kkkkkkkk']);

  stamp(6, 4, FACE);
  if (noise(seed, 1) > 0.5) stamp(9, 20, ['k2333', 'k22333', '.k22233', '..kk2222', '....kkkk']);
  stamp(4, 0, pick(HAIR, 7));
  stamp(
    10,
    11,
    noise(seed, 2) < 0.5 ? ['.aaa.....aaa', 'a...aa..a...a'] : ['aa.........aa', '.aaaa...aaa'],
  );
  stamp(11, 13, ['kkkkk..kkkk', '2WkbW..WkbW', '32223..3222']);
  stamp(
    14,
    18,
    noise(seed, 4) < 0.5
      ? ['..2112', '......1', '.1kkkk1', '..2453']
      : ['..2112', '.......', '1kkkkk', '..232'],
  );
  if (look.temple) stamp(7, 12, ['.Mk', 'kLmk', 'kCmk', 'kMmk', '.kMk', '..kM']);
  if (look.eyes) stamp(11, 13, ['kMMMmk.kMMmk', 'ktWCtk.ktWCk', '.kkkk...kkk']);
  if (look.health !== 'fine') stamp(11, 16, ['..R.F', '.R.R', 'F.R']);
  if (look.health === 'low') stamp(18, 8, ['.WWLLk', 'LWWWLk', 'LWMMLk', 'kkk']);
  if (look.down) stamp(11, 14, ['1kkk1..1kkk1']);
  return pixels;
}
