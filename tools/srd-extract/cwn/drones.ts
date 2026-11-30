// vendor/cwn-srd/: 3.8.1 Common Drones and 3.8.3 Drone Fittings.
import type { Drone, DroneFitting } from '../../../src/data/schemas/cwn/index.ts';
import { slug } from '../markdown.ts';
import { namedLines, parseDollars, squash, type CwnText } from './text.ts';

const DRONE_ROW =
  /^(\w+) (\$[\d,]+) (\d+) (\d+) (\d+) (\d+) (\d+)m (ground|fly|swim) (\d+) (\d+|-)$/;

export function extractDrones(text: CwnText): Drone[] {
  return text.section('3.8.1').flatMap((raw) => {
    const m = DRONE_ROW.exec(squash(raw));
    if (!m) return [];
    const [, name, cost, ac, tt, hp, fit, meters, mode, hard, enc] = m as unknown as string[];
    return [
      {
        id: slug(name as string),
        name: name as string,
        source: { section: '3.8.1' },
        cost: parseDollars(cost as string).cost as number,
        ac: Number(ac),
        traumaTarget: Number(tt),
        hp: Number(hp),
        fittings: Number(fit),
        move: { meters: Number(meters), mode: mode as Drone['move']['mode'] },
        hardpoints: Number(hard),
        encumbrance: enc === '-' ? null : Number(enc),
      },
    ];
  });
}

export function extractDroneFittings(text: CwnText): DroneFitting[] {
  const lines = text.section('3.8.3');
  const texts = new Map(namedLines(lines).map((n) => [n.name, n.text]));
  return lines.flatMap((raw) => {
    const m = /^(.+?) (\d+)%$/.exec(squash(raw));
    if (!m?.[1] || !m[2]) return [];
    const description = texts.get(m[1]);
    if (!description) throw new Error(`3.8.3: no text for ${m[1]}`);
    return [
      {
        id: slug(m[1]),
        name: m[1],
        source: { section: '3.8.3' },
        costPercent: Number(m[2]),
        text: description,
      },
    ];
  });
}
