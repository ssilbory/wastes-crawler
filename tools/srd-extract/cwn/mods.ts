// vendor/cwn-srd/: 3.3.4 Armor Mods, 3.4.5 Weapon Mods, 3.6.6 Cyberware Mods, and 3.8.2 Drone Mods.
import type { CyberMod, DroneMod, GearMod } from '../../../src/data/schemas/cwn/index.ts';
import { slug } from '../markdown.ts';
import { namedLines, parseAmount, squash, type CwnText } from './text.ts';

/** The weapon table's "Extended Mag" is described as "Extended Magazine". */
const DESCRIBED_AS: Record<string, string> = { 'Extended Mag': 'Extended Magazine' };

const GEAR_ROW = /^(.+?) Fix-(\d) \$([\d,]+) (\d+)$/;

function gearMods(text: CwnText, section: string): GearMod[] {
  const lines = text.section(section);
  const texts = new Map(namedLines(lines).map((n) => [n.name, n.text]));
  return lines.flatMap((raw): GearMod[] => {
    const m = GEAR_ROW.exec(squash(raw));
    if (!m?.[1] || !m[2] || !m[3] || !m[4]) return [];
    const name = m[1];
    const found = texts.get(DESCRIBED_AS[name] ?? name);
    if (!found) throw new Error(`${section}: no text for ${name}`);
    return [
      {
        id: slug(name),
        name,
        source: { section },
        fix: Number(m[2]),
        cost: parseAmount(m[3]),
        components: Number(m[4]),
        text: found,
      },
    ];
  });
}

export const extractArmorMods = (text: CwnText): GearMod[] => gearMods(text, '3.3.4');
export const extractWeaponMods = (text: CwnText): GearMod[] => gearMods(text, '3.4.5');

const CYBER_ROW = /^(.+?) (\d)\/(\d) (\d+)% (\d+)$/;

export function extractCyberMods(text: CwnText): CyberMod[] {
  const lines = text.section('3.6.6');
  const texts = new Map(namedLines(lines).map((n) => [n.name, n.text]));
  return lines.flatMap((raw): CyberMod[] => {
    const m = CYBER_ROW.exec(squash(raw));
    if (!m?.[1] || !m[2] || !m[3] || !m[4] || !m[5]) return [];
    const name = m[1];
    const found = texts.get(name);
    if (!found) throw new Error(`3.6.6: no text for ${name}`);
    return [
      {
        id: slug(name),
        name,
        source: { section: '3.6.6' },
        fix: Number(m[2]),
        heal: Number(m[3]),
        costPercent: Number(m[4]),
        components: Number(m[5]),
        text: found,
      },
    ];
  });
}

const DRONE_LINE = /^(.+?) \(Fix-(\d) & Drive-(\d)\): (.+)$/;

/** 3.8.2 lists each mod as a line; its price is the last share of the drone's base cost named. */
export function extractDroneMods(text: CwnText): DroneMod[] {
  return text.section('3.8.2').flatMap((raw): DroneMod[] => {
    const m = DRONE_LINE.exec(raw.trim());
    if (!m?.[1] || !m[2] || !m[3] || !m[4]) return [];
    const shares = [...m[4].matchAll(/(\d+)% of the drone[’']s base cost/g)];
    const last = shares.at(-1)?.[1];
    if (!last) throw new Error(`3.8.2: no cost for ${m[1]}`);
    return [
      {
        id: slug(m[1]),
        name: m[1],
        source: { section: '3.8.2' },
        fix: Number(m[2]),
        drive: Number(m[3]),
        costPercent: Number(last),
        text: m[4],
      },
    ];
  });
}
