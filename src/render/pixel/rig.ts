import { hpLevel } from '../hp-level.ts';
import { type Bay, GOLD, ICE, INK, SILVER, STEEL, workshop } from './garage.ts';
import { bodies, type Body } from './rig-body.ts';

export interface RigLook {
  model: string;
  fittings: readonly string[];
  mods: readonly string[];
  hp: number;
  maxHp: number;
}

const dark = 0x27273b;

function hardware(b: Bay, body: Body, { fittings, mods }: RigLook) {
  const { rear, nose, roof, sill, glass } = body;
  const has = (id: string) => mods.includes(id) || fittings.includes(id);
  const rack = body === bodies.truck ? 53 : body === bodies.apc ? 60 : 97;
  const door = body === bodies.truck ? 74 : body === bodies.apc ? 81 : 93;
  const windowY = body === bodies.truck || body === bodies.apc ? 45 : 51;
  if (has('living-quarters') || has('extra-seating')) {
    b.panel(door, windowY, 22, 10, 0x1e4858);
    for (let x = door + 2; x < door + 21; x += 7) {
      b.rect(x, windowY + 2, 5, 6, has('extra-seating') ? ICE : GOLD);
      b.rect(x, windowY + 5, 5, 3, has('extra-seating') ? 0x457488 : 0xb65535);
    }
  }
  if (has('tool-rack')) {
    b.panel(door, 57, 21, 9, 0x982e2b, 0xff995c);
    b.rect(door + 1, 61, 19, 1, INK);
    for (const x of [door + 4, door + 15]) b.rect(x, 60, 2, 3, SILVER);
  }
  if (has('medbay')) {
    b.rect(door + 7, 56, 8, 8, 0xffefce);
    b.rect(door + 10, 57, 2, 6, 0xc73239);
    b.rect(door + 8, 59, 6, 2, 0xc73239);
  }
  if (has('supplementary-tanks')) {
    if (body === bodies.gev) b.panel(rack + 6, roof - 1, 5, 9, STEEL);
    b.panel(rack - 1, roof - 3, 32, 4, STEEL);
    b.panel(rack, roof - 10, 30, 9, 0xa4572e, GOLD);
    b.rect(rack + 2, roof - 8, 26, 3, 0xff933c);
    for (const x of [rack + 5, rack + 22]) b.panel(x, roof - 11, 4, 11, dark);
  }
  if (has('drone-hub')) {
    const x = body === bodies.car ? 115 : rack + 32;
    const y = body === bodies.car && has('supplementary-tanks') ? roof - 10 : roof;
    b.panel(x, y - 6, 15, 7, STEEL);
    b.rect(x + 2, y - 3, 11, 1, ICE);
    if (mods.filter((id) => id === 'drone-hub').length > 1) b.panel(x, y - 11, 15, 6, STEEL);
  }
  if (has('advanced-sensors') || has('remote-sensors')) {
    b.rect(rack - 3, roof - 15, 2, body === bodies.gev ? 28 : 19, STEEL);
    b.disc(rack - 3, roof - 15, 2, GOLD);
    if (has('remote-sensors')) b.rect(rack - 6, roof - 18, 8, 2, ICE);
  }
  if (has('armor-plating') || has('augmented-armor')) {
    const plates = fittings.filter((id) => id === 'armor-plating').length;
    for (let i = 0; i <= Math.min(3, plates); i++) {
      const x = 99 + i * 10;
      b.panel(x, 59, 10, 10, has('augmented-armor') ? 0x7c7c6d : STEEL);
      b.rect(x + 3, 62, 2, 2, INK);
      b.rect(x + 6, 66, 2, 1, INK);
    }
  }
  if (has('reinforced-chassis')) b.panel(99, sill, 42, 6, STEEL);
  for (let i = 1; i <= 3; i++) {
    if (has('chassis-' + i)) {
      const x = 94 + i * 12;
      b.panel(x, sill, 12, 5, 0x985238, GOLD);
      b.rect(x + 5, sill + 2, 4, 1, INK);
    }
    if (has('engine-' + i)) {
      const x = nose - 8 - i * 4;
      b.panel(x, 55 - i * 2, 4, 8 + i * 2, dark);
      b.rect(x, 55 - i * 2, 4, 2, GOLD);
    }
  }
  if (has('power-system-upgrade')) b.panel(119, 66, 9, 5, 0x148da3, ICE);
  if (has('personalized-controls')) b.rect(glass - 3, 55, 7, 1, 0xff51a1);
  if (has('reactive-defenses')) b.panel(nose - 9, 65, 8, 5, 0xba5848);
  if (has('integrated-magazines')) b.panel(96, 63, 7, 6, 0x95765d);
  if (has('q-cladding')) b.rect(door, 65, 36, 2, 0xadc2c2);
  if (has('ultralight-components')) {
    for (let x = 108; x < 131; x += 5) b.rect(x, 69, 3, 2, INK);
  }
  if (has('upgraded-speed') || has('afterburners')) {
    b.panel(rear - 8, 66, 12, 7, STEEL);
    b.rect(rear - 9, 67, 2, 5, 0x61dcff);
    if (has('upgraded-speed')) b.rect(rear - 7, 68, 8, 2, GOLD);
  }
  if (has('offroad-package')) {
    b.panel(rear - 5, 45, 6, 21, dark);
    for (let y = 46; y < 65; y += 3) b.rect(rear - 4, y, 4, 1, STEEL);
  }
  b.rect(rear, 62, 4, 5, INK);
  b.rect(rear, 63, 3, 3, 0xff534b);
  b.panel(nose - 5, 61, 7, 5, 0xffed9b, GOLD);
  b.panel(nose - 4, 69, 9, 6, STEEL);
  if (has('ram-plate')) {
    for (let i = 0; i < 15; i++) {
      const x = nose + 2 + Math.floor(i / 2);
      b.rect(x, 64 + i, 6, 1, INK);
      b.rect(x + 1, 64 + i, 4, 1, i % 6 < 3 ? GOLD : STEEL);
      b.rect(x + 5, 64 + i, 1, 1, SILVER);
    }
  }
}

function damage(b: Bay, body: Body, { hp, maxHp }: RigLook) {
  if (hp >= maxHp) return;
  const { glass, nose } = body;
  const health = hpLevel((100 * hp) / maxHp);
  for (let i = 0; i < 3; i++) {
    b.line(131 + i * 4, 60, -7, 6, INK);
    b.line(131 + i * 4, 61, -5, 5, SILVER);
  }
  if (health === 'fine') return;
  const y = body === bodies.car ? 54 : 49;
  b.line(glass - 5, y - 4, 10, 8, ICE);
  b.line(glass + 3, y - 3, -7, 7, ICE);
  b.line(glass + 1, y, 7, -1, ICE);
  b.disc(nose - 12, 64, 4, dark);
  b.rect(nose - 14, 63, 5, 2, INK);
  b.line(nose - 10, 66, -4, 2, SILVER);
  if (health === 'low') {
    for (let i = 0; i < 6; i++) {
      const x = nose - 8 + Math.round(Math.sin(i * 2) * 3) - i;
      b.disc(x, 55 - i * 6, i + 3, 0x292435);
      b.disc(x - 1, 54 - i * 6, i + 2, 0x595465);
      b.disc(x - 2, 52 - i * 6, i + 1, 0x827e8b);
    }
    if (hp === 0) {
      b.rect(body.rear, 63, 3, 3, 0x59232b);
      b.panel(nose - 5, 61, 7, 5, dark, STEEL);
      b.line(nose - 4, 62, 4, 2, INK);
      b.rect(95, 80, 38, 1, INK);
      b.line(111, 78, 8, 8, STEEL);
      b.line(119, 86, 10, -7, STEEL);
    }
  }
}

export function rigPixels(look: RigLook): Uint8ClampedArray<ArrayBuffer> {
  const b = workshop();
  const body = Object.hasOwn(bodies, look.model)
    ? bodies[look.model as keyof typeof bodies]
    : bodies.truck;
  b.rect(body.rear - 2, 85, body.nose - body.rear + 5, 5, 0x1e1b2c);
  b.rect(body.rear + 6, 87, body.nose - body.rear - 10, 4, INK);
  body.draw(b);
  hardware(b, body, look);
  damage(b, body, look);
  if (look.hp > 0) {
    b.glow(body.nose, 63, 11, 96, 69, 20);
    b.glow(body.rear, 64, 8, 86, 5, 3);
  }
  return b.pixels;
}
