// vendor/cwn-srd/: 5.3.0 Animals, 5.4.0 Corp Guards and Law Enforcement, 5.5.0 Gangers and
// Criminals, 5.6.0 Hackers and Pilots.
import type { Npc, NpcWeapon } from '../../../src/data/schemas/cwn/index.ts';
import { slug } from '../markdown.ts';
import { parseDice } from '../parse-values.ts';
import { parseShock, parseTrauma, squash, type CwnText } from './text.ts';

const GROUPS: [string, Npc['group']][] = [
  ['5.3.0', 'animals'],
  ['5.4.0', 'security'],
  ['5.5.0', 'gangers'],
  ['5.6.0', 'hackers'],
];

const STATS = new RegExp(
  [
    String.raw`^HD: (\d+) \((\d+) HP(?:\+(\d+))?\) Atk: (?:\+?(-?\d+)r\/)?\+?(-?\d+)m(?: x ?(\d+))?`,
    String.raw`AC: (\d+)r\/(\d+)m Dmg: (\S+)`,
    String.raw`TT: (\d+)\+ Shock: (None|\d+\/(?:\d+|-|Any))( non-leth)?`,
    String.raw`Skill: \+?(-?\d+) Move: (\d+)m`,
    String.raw`Save: (\d+)\+ ML: (\d+)$`,
  ].join(' '),
);

/** The inside of a weapon's parentheses, such as "1d8, Trauma 1d6/x3, 8 mag". */
export function parseNpcWeapon(name: string, inner: string): NpcWeapon {
  const [first, ...rest] = inner.split(',').map((p) => p.trim());
  const dice = /^(\d+d\d+(?:[+-]\d+)?)(?: dmg)?$/.exec(first ?? '')?.[1];
  if (!dice) throw new Error(`not an NPC weapon: "${name} (${inner})"`);
  const w: NpcWeapon = {
    name,
    damage: parseDice(dice),
    trauma: null,
    shock: null,
    magazine: null,
    burst: false,
    nonLethal: false,
  };
  for (const part of rest) {
    const trauma = /^(?:Trauma|Tr\.?) (\S+)\/(x\d+)$/.exec(part);
    const mag = /^(\d+) mag$/.exec(part);
    if (trauma?.[1] && trauma[2]) w.trauma = parseTrauma(trauma[1], trauma[2]);
    else if (part.startsWith('Shock ')) w.shock = parseShock(part.slice('Shock '.length));
    else if (mag?.[1]) w.magazine = Number(mag[1]);
    else if (part === 'burst') w.burst = true;
    else if (part === 'non-lethal') w.nonLethal = true;
    else throw new Error(`unknown NPC weapon note "${part}" in "${name}"`);
  }
  return w;
}

/** A trait line: a name, perhaps with a "(Location)", then a colon. */
const TRAIT = /^([^:()]+(?:\([^)]*\))?[^:()]*):\s*(.*)$/;
const WEAPON = /([^,()][^()]*?) \(([^)]*)\)/g;

function npc(section: string, group: Npc['group'], name: string, lines: string[]): Npc {
  const m = STATS.exec(squash(lines.slice(0, 5).join(' ')));
  if (!m) throw new Error(`${section}: bad stat block for ${name}`);
  const n = (i: number): number => Number(m[i]);
  const shock = parseShock(m[11] as string);
  const out: Npc = {
    id: slug(name),
    name,
    source: { section },
    group,
    hitDice: n(1),
    hp: n(2),
    soak: m[3] ? n(3) : 0,
    rangedAttack: m[4] ? n(4) : null,
    meleeAttack: n(5),
    attacks: m[6] ? n(6) : 1,
    rangedAc: n(7),
    meleeAc: n(8),
    damage: m[9] === 'Wpn' ? null : parseDice(m[9] as string),
    traumaTarget: n(10),
    shock,
    shockNonLethal: Boolean(m[12]),
    skill: n(13),
    move: n(14),
    save: n(15),
    morale: n(16),
    armor: null,
    weapons: [],
    traits: [],
  };
  for (const raw of lines.slice(5)) {
    const line = squash(raw);
    const trait = TRAIT.exec(line);
    if (trait?.[1]) out.traits.push({ name: trait[1].trim(), text: (trait[2] ?? '').trim() });
    else if (line.includes('(')) {
      for (const w of line.matchAll(WEAPON)) {
        out.weapons.push(parseNpcWeapon((w[1] as string).trim(), w[2] as string));
      }
    } else if (out.armor === null) out.armor = line;
    else throw new Error(`${section}: unread line in ${name}: "${line}"`);
  }
  return out;
}

export function extractNpcs(text: CwnText): Npc[] {
  const out: Npc[] = [];
  for (const [section, group] of GROUPS) {
    const lines = text.section(section).filter((l) => !/^\d+\.\d+\.\d+ /.test(l));
    lines.forEach((line, i) => {
      if (!lines[i + 1]?.startsWith('HD:')) return;
      const end = lines.findIndex((l, j) => j > i && l.trim() === '');
      out.push(npc(section, group, line.trim(), lines.slice(i + 1, end < 0 ? undefined : end)));
    });
  }
  return out;
}
