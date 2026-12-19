import { noise } from './texel.ts';

export const BAY_WIDTH = 240;
export const BAY_HEIGHT = 108;
export const INK = 0x0b0e1a;
export const STEEL = 0x56617a;
export const SILVER = 0x9baabc;
export const ICE = 0xbafff5;
export const GOLD = 0xffb859;

export class Bay {
  pixels = new Uint8ClampedArray(BAY_WIDTH * BAY_HEIGHT * 4);

  rect(x: number, y: number, w: number, h: number, rgb: number) {
    for (let j = y; j < y + h; j++) {
      let i = (j * BAY_WIDTH + x) * 4;
      for (let k = 0; k < w; k++) {
        this.pixels[i++] = rgb >> 16;
        this.pixels[i++] = (rgb >> 8) & 255;
        this.pixels[i++] = rgb & 255;
        this.pixels[i++] = 255;
      }
    }
  }

  line(x: number, y: number, dx: number, dy: number, rgb: number) {
    const n = Math.max(Math.abs(dx), Math.abs(dy));
    for (let i = 0; i <= n; i++)
      this.rect(x + Math.round((dx * i) / n), y + Math.round((dy * i) / n), 1, 1, rgb);
  }

  disc(x: number, y: number, r: number, rgb: number) {
    for (let j = -r; j <= r; j++) {
      const half = Math.floor(Math.sqrt((r + 0.4) ** 2 - j * j));
      this.rect(x - half, y + j, 2 * half + 1, 1, rgb);
    }
  }

  panel(x: number, y: number, w: number, h: number, body: number, rim = SILVER) {
    this.rect(x, y, w, h, INK);
    this.rect(x + 1, y + 1, w - 2, h - 2, body);
    this.rect(x + 1, y + 1, w - 2, 1, rim);
    this.rect(x + 1, y + 2, 1, h - 3, rim);
  }

  glow(x: number, y: number, r: number, red: number, green: number, blue: number) {
    for (let j = -r; j <= r; j++) {
      for (let k = -r; k <= r; k++) {
        const light = Math.max(0, 1 - (k * k + j * j) / (r * r)) ** 3;
        const i = ((y + j) * BAY_WIDTH + x + k) * 4;
        this.pixels[i] = (this.pixels[i] as number) + light * red;
        this.pixels[i + 1] = (this.pixels[i + 1] as number) + light * green;
        this.pixels[i + 2] = (this.pixels[i + 2] as number) + light * blue;
      }
    }
  }
}

// The shutter picks up shafts of light from the hanging tubes.
export function workshop() {
  const b = new Bay();
  b.rect(0, 0, BAY_WIDTH, BAY_HEIGHT, 0x161726);
  for (let y = 5; y < 78; y++) {
    for (let x = 26; x < 214; x++) {
      const distance = Math.abs(((x - 26) % 94) - 47);
      const lit = distance < 19 + y / 3 && y > 10;
      const shade = (y % 6 === 0 ? 0 : y % 6 === 1 ? 13 : 7) + Math.floor(noise(7, x, y) * 4);
      b.rect(x, y, 1, 1, (lit ? 0x263645 : 0x161d2c) + 0x010101 * shade);
    }
  }
  for (const x of [24, 210]) {
    b.panel(x, 0, 6, 79, 0x343044, STEEL);
    for (let y = 20; y < 78; y += 8) {
      b.rect(x + 1, y, 4, 7, 0x261e26);
      for (let i = 0; i < 3; i++) b.line(x + 1, y + i, 3, 3, 0xb46c38);
    }
    b.rect(x + 2, 12, 2, 6, GOLD);
  }
  for (let x = 0; x < BAY_WIDTH; x++) {
    const sag = Math.round(13 * Math.abs(Math.sin((x * Math.PI) / 120)));
    b.rect(x, 2 + sag, 1, 2, INK);
    b.rect(x, 1 + Math.round(sag * 0.68), 1, 1, INK);
  }
  for (const x of [73, 167]) {
    b.rect(x - 17, 0, 1, 8, INK);
    b.rect(x + 16, 0, 1, 8, INK);
    b.panel(x - 22, 6, 44, 6, 0x405568);
    b.rect(x - 20, 10, 40, 3, 0x528689);
    b.rect(x - 19, 10, 38, 2, ICE);
    b.rect(x - 15, 10, 29, 1, 0xffffff);
    for (let i = -16; i <= 16; i += 8) b.glow(x + i, 11, 11, 11, 49, 50);
  }
  for (const x of [4, 220]) {
    b.panel(x, 49, 16, 29, 0x672d36, 0xa04b40);
    for (let y = 53; y < 74; y += 5) {
      b.rect(x + 1, y, 14, 1, 0x351e2a);
      b.rect(x + 5, y - 1, 6, 1, 0xbd7960);
    }
    b.rect(x - 3, 46, 22, 3, STEEL);
    b.panel(x + 1, 37, 6, 9, 0x654733);
    b.rect(x + 3, 35, 3, 2, SILVER);
  }
  b.panel(219, 18, 18, 13, 0x48334b, STEEL);
  b.rect(222, 21, 5, 6, 0x62aab0);
  b.rect(223, 22, 3, 4, 0x203249);
  b.rect(229, 21, 4, 6, 0x62aab0);
  b.rect(229, 22, 3, 1, 0x203249);
  b.rect(229, 25, 3, 1, 0x203249);
  b.panel(5, 15, 13, 11, 0x2f3242, STEEL);
  for (let x = 7; x < 18; x += 4) {
    b.rect(x, 19, 2, 3, 0xd45339);
    b.rect(x, 23, 2, 1, GOLD);
  }
  b.glow(11, 21, 10, 60, 14, 6);
  for (let y = 78; y < BAY_HEIGHT; y++) {
    b.rect(0, y, BAY_WIDTH, 1, 0x3a3340 - Math.floor((y - 78) / 2) * 0x010101);
    for (let x = 0; x < BAY_WIDTH; x++) {
      const n = noise(13, x, y);
      if (n < 0.15) b.rect(x, y, 1, 1, 0x272330);
      if (y < 98 && (x + y) % 16 < 8 && y >= 94 && n > 0.1) b.rect(x, y, 1, 1, 0xb37943);
    }
  }
  for (let x = 36; x < 224; x += 56) b.line(x, 78, Math.round((x - 120) / 5), 29, 0x1b1c2b);
  for (const x of [73, 167]) {
    for (let y = 81; y < 106; y += 2) {
      b.rect(
        x - 19 + Math.floor(noise(5, x, y) * 24),
        y,
        Math.floor(noise(4, x, y) * 18),
        1,
        0x48505c,
      );
    }
  }
  return b;
}
