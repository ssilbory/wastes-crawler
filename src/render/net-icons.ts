// Pixel silhouettes for the network board. Each path shares the same 24 by 24 grid.
import type { NetNode } from '../game/cwn/net/graph.ts';

type Icon = [color: string, path: string][];
const ice = '#c5f9ff';
const teal = '#4bdacb';
const blue = '#42859f';
const ink = '#081829';
const gold = '#ffcf74';
const pink = '#ff718b';

export const NET_ICONS: Record<NetNode['kind'], Icon> = {
  server: [
    [blue, 'M3 6h18v15H3z'],
    [ice, 'M3 5h2V3h14v2h2v2H3zM3 11h18v1H3zM3 16h18v1H3z'],
    [ink, 'M4 7h16v3H4zM4 12h16v3H4zM4 17h16v3H4z'],
    [teal, 'M6 8h6v1H6zM6 13h6v1H6zM6 18h6v1H6zM7 4h10v1H7z'],
    [gold, 'M16 8h2v1h-2zM16 13h2v1h-2zM16 18h2v1h-2z'],
  ],
  camera: [
    [blue, 'M3 6h14v8h-4v3h-2v3H3v-2h6v-4H3zM1 16h3v6H1z'],
    [ice, 'M2 5h16V4h3v4H6v4H3V9H2z'],
    [teal, 'M13 9h7v5h-2v2h-5zM5 8h7v2H5z'],
    [ink, 'M15 10h4v4h-4zM6 11h5v1H6z'],
    [pink, 'M17 11h2v2h-2z'],
  ],
  door: [
    [blue, 'M3 3h15v17h3v2H1v-2h2z'],
    [ice, 'M3 3h15v2H5v15H3z'],
    [ink, 'M6 6h10v14H6z'],
    [teal, 'M7 6h7v1h2v1h2v14h-3v-1h-3v-1H7z'],
    [blue, 'M8 8h4v1h3v10h-3v-1H8z'],
    [gold, 'M13 13h2v2h-2zM19 8h3v4h-3z'],
  ],
  safe: [
    [blue, 'M2 4h20v16h-2v2h-3v-2H7v2H4v-2H2z'],
    [ice, 'M2 3h19v2H4v14H2zM5 7h2v3H5zM5 14h2v3H5z'],
    [ink, 'M7 6h13v12H7z'],
    [teal, 'M11 8h5v2h2v4h-2v2h-5v-2H9v-4h2z'],
    [blue, 'M12 10h3v1h1v2h-1v1h-3v-1h-1v-2h1z'],
    [gold, 'M13 9h1v4h-1z'],
  ],
  sentry: [
    [blue, 'M5 6h12v3h4v6h-5v2h-2v2h5v2H4v-2h6v-2H6v-2H3V9h2z'],
    [ice, 'M5 6h3V4h7v2h2v2H5zM3 9h3v5H3zM18 10h4v3h-4z'],
    [ink, 'M7 9h10v5H7zM9 17h6v1H9z'],
    [pink, 'M9 10h6v2H9zM11 3h2v1h-2z'],
  ],
  core: [
    [blue, 'M2 4h6V2h8v2h6v16h-6v2H8v-2H2z'],
    [ink, 'M4 6h16v12H4z'],
    [pink, 'M10 5h4v2h2v2h2v6h-2v2h-2v2h-4v-2H8v-2H6V9h2V7h2z'],
    [ice, 'M11 8h2v2h2v4h-2v2h-2v-2H9v-4h2zM2 9h2v6H2zM20 9h2v6h-2z'],
  ],
};
