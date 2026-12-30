import { type Bay, GOLD, ICE, INK, SILVER, STEEL } from './garage.ts';

const dark = 0x25273b;
const rust = 0x8d3533;
const red = 0xd34d2b;
const orange = 0xff8742;

function wheel(b: Bay, x: number, r: number) {
  const y = 88 - r;
  b.disc(x, y - 2, r + 2, INK);
  b.disc(x, y, r, 0x181725);
  b.disc(x, y, r - 3, INK);
  b.disc(x, y, r - 4, STEEL);
  b.disc(x, y, r - 5, SILVER);
  b.disc(x, y, r - 6, dark);
  for (const side of [-1, 1]) {
    b.rect(x + side * 3, y, 1, 1, SILVER);
    b.rect(x, y + side * 3, 1, 1, SILVER);
  }
  b.disc(x, y, 2, 0xb8713e);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    b.rect(
      x + Math.round(Math.cos(a) * (r - 1)),
      y + Math.round(Math.sin(a) * (r - 1)),
      1,
      1,
      STEEL,
    );
  }
  b.rect(x - 1, y - 1, 2, 1, GOLD);
}

// Sloped windshield, driver's window and a reflection of the ceiling lamps.
function cab(b: Bay, x: number, y: number, w: number, h: number, slope: number) {
  for (let i = 0; i < h; i++) {
    const length = w + Math.floor((i * slope) / h);
    b.rect(x, y + i, length, 1, INK);
    if (i > 1 && i < h - 1) {
      b.rect(x + 2, y + i, length - 5, 1, i < h / 2 ? 0x459ca6 : 0x1b586b);
      b.rect(x + w - i - 3, y + i, 3, 1, 0x83dad4);
      b.rect(x + length - 7, y + i, 2, 1, INK);
    }
  }
  b.rect(x + 2, y + 1, w - 5, 1, ICE);
}

function truck(b: Bay) {
  b.panel(41, 67, 160, 11, dark);
  b.panel(38, 29, 95, 40, 0x47536b);
  b.rect(40, 31, 91, 5, 0x65748a);
  b.rect(40, 37, 91, 2, 0xd1ba8f);
  b.rect(40, 39, 91, 3, rust);
  for (let x = 44; x < 130; x += 10) {
    b.rect(x, 43, 2, 20, 0x303b51);
    b.rect(x + 2, 43, 1, 19, 0x65758b);
    b.rect(x, 33, 3, 1, SILVER);
  }
  b.panel(43, 44, 26, 22, 0x354058);
  for (let y = 47; y <= 61; y += 3) b.rect(46, y, 19, 1, INK);
  b.panel(120, 43, 9, 24, dark);
  for (let y = 46; y < 66; y += 4) b.rect(121, y, 7, 1, SILVER);
  b.panel(134, 28, 5, 41, STEEL);
  b.rect(133, 27, 7, 3, dark);
  b.panel(140, 39, 35, 32, red, orange);
  for (let i = 0; i < 18; i++) b.rect(174, 40 + i, 1 + Math.floor(i * 0.7), 1, red);
  b.panel(173, 56, 28, 15, rust, orange);
  b.rect(174, 57, 24, 5, red);
  b.rect(141, 58, 57, 2, 0xffdc8d);
  b.panel(138, 36, 39, 5, red, orange);
  for (let x = 142; x < 175; x += 8) b.rect(x, 37, 3, 1, GOLD);
  cab(b, 144, 42, 27, 14, 13);
  b.panel(144, 61, 25, 10, rust, orange);
  b.rect(148, 62, 6, 2, INK);
  for (let x = 157; x < 166; x += 3) b.line(x, 64, -2, 3, orange);
  b.rect(174, 50, 3, 8, INK);
  b.rect(175, 50, 3, 6, SILVER);
  b.panel(140, 72, 27, 4, STEEL);
  b.panel(36, 66, 97, 7, rust, orange);
  for (let x = 40; x < 132; x += 12) b.rect(x, 68, 6, 2, 0xf5cd86);
  wheel(b, 57, 11);
  wheel(b, 86, 11);
  wheel(b, 184, 11);
}

function car(b: Bay) {
  b.panel(61, 61, 120, 15, 0x137074, 0x8fe3cf);
  b.rect(63, 69, 115, 5, 0x1b434e);
  for (let i = 0; i < 15; i++) {
    const left = 96 - Math.floor(i * 1.3);
    b.rect(left, 46 + i, 132 + i - left, 1, 0x1e9190);
  }
  b.rect(96, 46, 36, 2, ICE);
  cab(b, 110, 48, 20, 13, 15);
  for (let i = 0; i < 12; i++) b.rect(97 - i, 49 + i, 11 + i, 1, i < 5 ? 0x387f93 : 0x1b485c);
  b.line(96, 49, -10, 10, ICE);
  b.rect(59, 58, 22, 4, 0x19777a);
  b.rect(59, 58, 22, 1, ICE);
  b.rect(144, 60, 29, 1, 0x66c7bf);
  b.line(173, 60, 7, 3, SILVER);
  b.rect(67, 67, 108, 2, GOLD);
  b.rect(64, 59, 9, 1, 0x56bbb3);
  for (let x = 95; x < 105; x += 3) b.line(x, 63, -2, 2, INK);
  for (let x = 126; x < 136; x += 3) b.line(x, 66, -3, 5, 0xffde8b);
  b.rect(144, 61, 13, 1, ICE);
  b.rect(65, 71, 7, 1, 0x80a2a6);
  b.rect(108, 61, 1, 13, dark);
  b.rect(111, 63, 6, 2, INK);
  b.rect(139, 61, 2, 13, dark);
  b.panel(137, 57, 6, 5, STEEL);
  b.panel(61, 74, 119, 5, dark);
  wheel(b, 82, 9);
  wheel(b, 160, 9);
}

function carrier(b: Bay) {
  b.panel(39, 66, 164, 11, dark);
  b.panel(65, 33, 29, 7, 0x616552);
  b.panel(134, 34, 18, 7, 0x616552);
  for (let i = 0; i < 32; i++) {
    const start = 48 - Math.floor(i * 0.4);
    const end = 154 + Math.min(49, Math.floor(i * 2.4));
    b.rect(start, 38 + i, end - start, 1, i < 2 ? 0xd1ca98 : i < 14 ? 0x86885b : 0x535a48);
  }
  for (let x = 53; x < 144; x += 24) {
    b.panel(x, 43, 20, 8, dark, 0xb2ac76);
    b.rect(x + 3, 45, 14, 2, 0x7cbeaf);
    b.panel(x - 4, 53, 24, 13, 0x666d4d, 0x9b9c64);
    b.rect(x, 56, 2, 2, 0x333c36);
    b.rect(x + 13, 62, 2, 2, 0x333c36);
  }
  cab(b, 151, 45, 15, 10, 19);
  for (let x = 155; x < 170; x += 4) b.line(x, 57, -3, 4, 0xb2ac76);
  for (let x = 46; x < 145; x += 8) b.rect(x, 40, 2, 1, 0x495042);
  b.rect(105, 68, 30, 2, 0xe8af5e);
  b.panel(40, 67, 162, 6, 0x393d33, 0x969561);
  for (const x of [57, 90, 149, 182]) wheel(b, x, 11);
}

function hover(b: Bay) {
  b.panel(45, 69, 153, 14, 0x252139, 0x8d7799);
  for (let x = 48; x < 194; x += 9) b.panel(x, 72, 9, 11, 0x302636, 0x564059);
  b.rect(52, 83, 137, 2, 0x32808d);
  b.rect(61, 84, 119, 1, ICE);
  for (let i = 0; i < 21; i++) {
    const left = 116 - i * 2;
    b.rect(left, 39 + i, 145 + i * 2 - left, 1, i < 2 ? 0xf0bcad : 0x91618b);
  }
  cab(b, 121, 42, 23, 14, 25);
  for (let i = 0; i < 14; i++) b.rect(57 - i, 57 + i, 124 + i * 2, 1, i < 5 ? 0xb35176 : 0x643956);
  b.rect(49, 66, 143, 2, 0xffb47c);
  b.panel(68, 44, 28, 16, 0x663c62, 0xeb9999);
  for (let x = 80; x < 94; x += 3) b.rect(x, 48, 2, 8, dark);
  for (let x = 77; x < 159; x += 7) b.rect(x, 62, 3, 1, 0xff9c90);
  for (let x = 101; x < 114; x += 4) b.line(x, 52, 3, -5, 0xe48c9e);
  b.rect(154, 58, 19, 1, 0xffb47c);
  b.rect(113, 58, 1, 11, 0x482a4b);
  b.rect(116, 59, 6, 2, dark);
  b.rect(147, 58, 1, 11, 0x482a4b);
  b.disc(63, 50, 16, INK);
  b.disc(63, 50, 14, STEEL);
  b.disc(63, 50, 12, dark);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    b.line(63, 50, Math.round(Math.cos(a) * 11), Math.round(Math.sin(a) * 11), 0x57acae);
  }
  b.disc(63, 50, 5, INK);
  b.disc(63, 50, 3, ICE);
}

function motorcycle(b: Bay) {
  b.line(107, 78, 17, -15, STEEL);
  b.line(108, 78, 17, -15, dark);
  b.line(150, 78, -9, -27, SILVER);
  b.line(151, 78, -9, -27, STEEL);
  b.panel(114, 60, 28, 6, dark);
  b.panel(119, 64, 15, 10, 0x47536b);
  for (let x = 121; x < 133; x += 3) b.rect(x, 66, 1, 6, SILVER);
  b.line(118, 74, 20, 0, STEEL);
  b.panel(124, 51, 17, 9, red, orange);
  b.rect(126, 53, 12, 2, 0xffdc8d);
  b.panel(103, 54, 22, 5, INK);
  b.rect(104, 54, 20, 1, 0x65748a);
  b.panel(97, 57, 8, 4, rust, orange);
  b.rect(138, 47, 9, 2, STEEL);
  b.rect(145, 45, 2, 4, INK);
  wheel(b, 107, 9);
  wheel(b, 150, 9);
}

export const bodies = {
  truck: { draw: truck, rear: 39, nose: 200, roof: 29, glass: 160, sill: 72 },
  car: { draw: car, rear: 61, nose: 180, roof: 46, glass: 121, sill: 74 },
  apc: { draw: carrier, rear: 39, nose: 202, roof: 38, glass: 162, sill: 71 },
  gev: { draw: hover, rear: 47, nose: 193, roof: 39, glass: 134, sill: 69 },
  motorcycle: { draw: motorcycle, rear: 97, nose: 156, roof: 45, glass: 140, sill: 74 },
};
export type Body = (typeof bodies)[keyof typeof bodies];
