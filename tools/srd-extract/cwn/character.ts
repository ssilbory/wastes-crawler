// vendor/cwn-srd/: 1.2.3 The Skill List, 1.3.3 Background List, 1.5.2 and 1.5.3 Edges, 1.6.1
// Focus List, 1.6.2 Focus Gear Budgets.
import type {
  BackgroundEntry,
  BonusSkill,
  CwnBackground,
  CwnFocus,
  CwnSkill,
  Edge,
  GearBudget,
} from '../../../src/data/schemas/cwn/index.ts';
import { slug } from '../markdown.ts';
import { namedLines, parseAmount, squash, type CwnText } from './text.ts';

const MAGIC_SKILLS_START = 'Two further skills exist';

export function extractCwnSkills(text: CwnText): CwnSkill[] {
  const lines = text.section('1.2.3');
  const split = lines.findIndex((l) => l.startsWith(MAGIC_SKILLS_START));
  if (split < 0) throw new Error('1.2.3: no magic skills paragraph');
  const read = (part: string[], magic: boolean): CwnSkill[] =>
    namedLines(part).map(({ name, text: t }) => ({
      id: slug(name),
      name,
      source: { section: '1.2.3' },
      text: t,
      magic,
    }));
  return [...read(lines.slice(0, split), false), ...read(lines.slice(split + 1), true)];
}

/**
 * The skills named in "Gain Fix and Heal as bonus skills", "Gain Punch or Stab as a bonus skill",
 * "Gain any combat skill as a bonus skill", "Gain a non-combat skill as a bonus", or Educated's
 * "pick a bonus skill of your choice".
 */
export function parseBonusSkills(text: string): BonusSkill[] {
  if (/pick a bonus skill of your choice/.test(text)) return [{ kind: 'any-skill' }];
  const m = /Gain (.+?) as (?:a )?bonus/.exec(text);
  if (!m?.[1]) return [];
  const what = m[1];
  if (/^(?:any|a) combat skill$/.test(what)) return [{ kind: 'any-combat' }];
  if (what === 'any skill') return [{ kind: 'any-skill' }];
  if (what === 'a non-combat skill') return [{ kind: 'non-combat' }];
  if (what.includes(' or ')) return [{ kind: 'choice', skills: what.split(' or ').map(slug) }];
  return what.split(' and ').map((s) => ({ kind: 'skill', skill: slug(s) }));
}

/**
 * The magic Edges' text points to their sections, which name the bonus skill: 6.1.0 "Taking the
 * Spellcaster Edge grants Cast as a bonus skill", 6.2.0 "Taking the Summoner Edge grants Summon as
 * a bonus skill". The Graced (6.3.0) get none.
 */
export function magicEdgeSkills(text: CwnText, name: string): BonusSkill[] {
  const re = new RegExp(`Taking the ${name} Edge grants (\\w+) as a bonus skill`);
  const skill = text.lines.map((l) => re.exec(l)?.[1]).find((s) => s !== undefined);
  return skill ? [{ kind: 'skill', skill: slug(skill) }] : [];
}

export function extractEdges(text: CwnText): Edge[] {
  const read = (section: string, magic: boolean): Edge[] =>
    namedLines(text.section(section)).map(({ name, text: t }) => {
      const grants = /You gain both levels of the (.+?) Focus/.exec(t)?.[1];
      return {
        id: slug(name),
        name,
        source: { section },
        text: t,
        magic,
        repeatable: /may choose this Edge more than once/.test(t),
        bonusSkills: magic ? magicEdgeSkills(text, name) : parseBonusSkills(t),
        grantsFocus: grants ? { id: slug(grants), level: 2 } : null,
      };
    });
  return [...read('1.5.2', false), ...read('1.5.3', true)];
}

/** A focus name: a short line with no closing punctuation. */
function isName(line: string): boolean {
  return line.length > 0 && line.length <= 30 && !/[.:]$/.test(line) && !line.startsWith('Level');
}

export function extractCwnFoci(text: CwnText): CwnFocus[] {
  const lines = text.section('1.6.1').map((l) => l.trim());
  const foci: CwnFocus[] = [];
  lines.forEach((line, i) => {
    if (!line.startsWith('Level 1:')) return;
    let start = i - 1;
    while (start >= 0 && !isName(lines[start] as string)) start -= 1;
    const name = lines[start];
    if (start < 0 || name === undefined) throw new Error(`1.6.1: no name before line ${i}`);
    const next = lines[i + 1] ?? '';
    const level1 = line.slice('Level 1:'.length).trim();
    foci.push({
      id: slug(name),
      name,
      source: { section: '1.6.1' },
      description: lines.slice(start + 1, i).join(' '),
      level1,
      level2: next.startsWith('Level 2:') ? next.slice('Level 2:'.length).trim() : null,
      bonusSkills: parseBonusSkills(level1),
    });
  });
  return foci;
}

/** "+1 Any Stat", "+2 Physical", "Any Combat", "Any Skill", or a skill name. */
export function parseBackgroundEntry(cell: string): BackgroundEntry {
  const stat = /^\+(\d) (Any Stat|Physical|Mental)$/.exec(cell);
  if (stat?.[1] && stat[2]) {
    const pool = stat[2] === 'Any Stat' ? 'any' : stat[2] === 'Physical' ? 'physical' : 'mental';
    return { kind: 'attribute', amount: Number(stat[1]), pool };
  }
  if (cell === 'Any Combat') return { kind: 'any-combat' };
  if (cell === 'Any Skill') return { kind: 'any-skill' };
  return { kind: 'skill', skill: slug(cell) };
}

export function extractCwnBackgrounds(
  text: CwnText,
  skillNames: readonly string[],
): CwnBackground[] {
  const lines = text.section('1.3.3').map(squash).filter(Boolean);
  const out: CwnBackground[] = [];
  lines.forEach((line, i) => {
    if (lines[i + 1] !== 'd6 Growth d8 Learning') return;
    const free = [...skillNames, 'Any Combat'].find((s) => line.endsWith(` ${s}`));
    if (!free) throw new Error(`1.3.3: no free skill in "${line}"`);
    const name = line.slice(0, -free.length - 1);
    const growth: BackgroundEntry[] = [];
    const learning: BackgroundEntry[] = [];
    for (const row of lines.slice(i + 2, i + 10)) {
      const both = /^(\d) (.+?) \1 (.+)$/.exec(row);
      const one = /^([78]) (.+)$/.exec(row);
      if (both?.[2] && both[3]) {
        growth.push(parseBackgroundEntry(both[2]));
        learning.push(parseBackgroundEntry(both[3]));
      } else if (one?.[2]) learning.push(parseBackgroundEntry(one[2]));
      else throw new Error(`1.3.3: bad row "${row}" in ${name}`);
    }
    out.push({
      id: slug(name),
      name,
      source: { section: '1.3.3' },
      freeSkill: parseBackgroundEntry(free) as BonusSkill,
      growth,
      learning,
    });
  });
  return out;
}

export function extractGearBudgets(text: CwnText): GearBudget[] {
  const out: GearBudget[] = [];
  for (const raw of text.section('1.6.2')) {
    const m = /^(\d+) \$([\d,]+) \$([\d,]+)$/.exec(squash(raw));
    if (m?.[1] && m[2] && m[3]) {
      out.push({
        id: `level-${m[1]}`,
        level: Number(m[1]),
        vehicle: parseAmount(m[2]),
        drone: parseAmount(m[3]),
      });
    }
  }
  return out;
}
