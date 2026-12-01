// vendor/cwn-srd/: 3.1.0 Mission Gear, 3.3.0 Armor, 3.4.2 Firearms, 3.4.3 Melee and Thrown Weapons, 3.4.4 Heavy Weapons.
import type { Attribute } from '../../../src/data/schemas/index.ts';
import type { CwnArmor, CwnGear, CwnWeapon } from '../../../src/data/schemas/cwn/index.ts';
import { slug } from '../markdown.ts';
import { parseAttributes, parseDice } from '../parse-values.ts';
import {
  namedLines,
  parseDollars,
  parseRange,
  parseShock,
  parseTrauma,
  squash,
  type CwnText,
} from './text.ts';

const ARMOR_ROW =
  /^(.+?) ([+-]?\d+) ([+-]?\d+) (\d+) (\d+) ([+-]?\d+) (Subtle|Obvious) (\$[\d,]+@?)(?: ?(H))?(?:, (NS))?$/;

export function extractCwnArmor(text: CwnText): CwnArmor[] {
  const lines = text.section('3.3.0');
  const descriptions = new Map(namedLines(lines).map((n) => [n.name, n.text]));
  let kind: CwnArmor['kind'] = 'armor';
  const out: CwnArmor[] = [];
  for (const raw of lines) {
    const line = squash(raw);
    if (line === 'Suit Armor') kind = 'suit';
    if (line === 'Armor Accessories') kind = 'accessory';
    const m = ARMOR_ROW.exec(line);
    if (!m) continue;
    const [, name, ranged, melee, soak, enc, tt, obv, dollars, heavy, ns] =
      m as unknown as string[];
    const { cost, restricted } = parseDollars(dollars as string);
    if (cost === null) throw new Error(`3.3.0: ${name} has no cost`);
    out.push({
      id: slug(name as string),
      name: name as string,
      source: { section: '3.3.0' },
      kind,
      rangedAc: Number(ranged),
      meleeAc: Number(melee),
      soak: Number(soak),
      encumbrance: Number(enc),
      traumaTargetModifier: Number(tt),
      obvious: obv === 'Obvious',
      cost,
      restricted,
      heavy: heavy === 'H',
      notOnSuits: ns === 'NS',
      description: descriptions.get(name as string) ?? null,
    });
  }
  return out;
}

interface Cells {
  name: string;
  marks: string;
  damage: string;
  range: string;
  dollars: string;
  magazine: string;
  attributes: string;
  encumbrance: string;
  traumaDie: string;
  traumaRating: string;
  shock: string;
}

const FIREARM_ROW =
  /^(.+?) ?(¶?) (\d+d\d+(?:\+\d+)?[*#]*) ([\d,K]+\/[\d,K]+) (\$[\d,K]+@?) (\d+§?) (Str\/Dex|Str|Dex) (\d+) (\S+) (\S+)$/;
const MELEE_ROW =
  /^(.+?) (\d+d\d+\^?|Spec\.|-) (\d+\/\d+|-) (\$[\d,]+@?|N\/A|-) (\d+\/AC \d+|None|-) (Str\/Dex|Str|Dex) (\d+\*?|-) (\S+) (\S+)$/;
const HEAVY_ROW =
  /^(.+?) ?(¶?) (\d+d\d+[#!^]*|Gren\.) ([\d,]+K?\/[\d,]+K?|-) (\$[\d,]+K?@?) (\d+|-) (Dex|Wis|-) (\d+|N\/A) (\S+) (\S+)$/;

function weapon(category: CwnWeapon['category'], section: string, c: Cells): CwnWeapon {
  const dice = /^\d+d\d+(?:\+\d+)?/.exec(c.damage)?.[0];
  const flags = dice ? c.damage.slice(dice.length) : '';
  const { cost, restricted } = parseDollars(c.dollars);
  const attributes: Attribute[] = c.attributes === '-' ? [] : parseAttributes(c.attributes);
  return {
    id: slug(c.name),
    name: c.name,
    source: { section },
    category,
    damage: dice ? parseDice(dice) : null,
    nonLethal: flags.includes('^'),
    burst: category === 'firearm' && flags.includes('*'),
    suppress: flags.includes('#'),
    restRequired: c.marks.includes('¶'),
    vsMachines: flags.includes('!'),
    range: parseRange(c.range),
    cost,
    restricted,
    magazine: /^\d+/.test(c.magazine) ? parseInt(c.magazine, 10) : null,
    quickReload: c.magazine.includes('§'),
    attributes,
    encumbrance:
      c.encumbrance === '-' || c.encumbrance === 'N/A' ? null : parseInt(c.encumbrance, 10),
    twoHanded: c.encumbrance.endsWith('*'),
    trauma: parseTrauma(c.traumaDie, c.traumaRating),
    shock: parseShock(c.shock),
  };
}

function rows(text: CwnText, section: string, pattern: RegExp): string[][] {
  const out: string[][] = [];
  for (const raw of text.section(section)) {
    const m = pattern.exec(squash(raw));
    if (m) out.push(m.slice(1));
  }
  if (out.length === 0) throw new Error(`${section}: no table rows`);
  return out;
}

export function extractCwnWeapons(text: CwnText): CwnWeapon[] {
  const firearms = rows(text, '3.4.2', FIREARM_ROW).map((m) => {
    const [name, marks, damage, range, dollars, magazine, attributes, encumbrance, td, tr] = m as [
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
    ];
    return weapon('firearm', '3.4.2', {
      name: name.replace(/¶$/, ''),
      marks: marks + (name.endsWith('¶') ? '¶' : ''),
      damage,
      range,
      dollars,
      magazine,
      attributes,
      encumbrance,
      traumaDie: td,
      traumaRating: tr,
      shock: '-',
    });
  });
  const melee = rows(text, '3.4.3', MELEE_ROW).map((m) => {
    const [name, damage, range, dollars, shock, attributes, encumbrance, td, tr] = m as [
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
    ];
    return weapon('melee', '3.4.3', {
      name,
      marks: '',
      damage,
      range,
      dollars,
      magazine: '-',
      attributes,
      encumbrance,
      traumaDie: td,
      traumaRating: tr,
      shock: shock.replace('/AC ', '/'),
    });
  });
  const heavy = rows(text, '3.4.4', HEAVY_ROW).map((m) => {
    const [name, marks, damage, range, dollars, magazine, attributes, encumbrance, td, tr] = m as [
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
    ];
    return weapon('heavy', '3.4.4', {
      name,
      marks,
      damage,
      range,
      dollars,
      magazine,
      attributes,
      encumbrance,
      traumaDie: td,
      traumaRating: tr,
      shock: '-',
    });
  });
  const vehicle = rows(text, '3.9.3.1', HEAVY_ROW).map((m) => {
    const [name, marks, damage, range, dollars, magazine, attributes, encumbrance, td, tr] = m as [
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
    ];
    return weapon('vehicle', '3.9.3.1', {
      name,
      marks,
      damage,
      range,
      dollars,
      magazine,
      attributes,
      encumbrance,
      traumaDie: td,
      traumaRating: tr,
      shock: '-',
    });
  });
  return [...firearms, ...melee, ...heavy, ...vehicle];
}

const GEAR_ROW = /^(.+?) \$([\d,]+K?) (\d+~?|\*|-)$/;

export function extractCwnGear(text: CwnText): CwnGear[] {
  const lines = text.section('3.1.0');
  const descriptions = new Map(namedLines(lines).map((n) => [n.name.toLowerCase(), n.text]));
  const describe = (name: string): string | null => {
    const keys = [name, name.split(',')[0], name.split(' ')[0]].map((k) =>
      (k as string).toLowerCase(),
    );
    return keys.map((k) => descriptions.get(k)).find((d) => d !== undefined) ?? null;
  };
  return lines.flatMap((raw) => {
    const m = GEAR_ROW.exec(squash(raw));
    if (!m?.[1] || !m[2] || !m[3]) return [];
    const [name, cost, enc] = [m[1], m[2], m[3]];
    return [
      {
        id: slug(name),
        name,
        source: { section: '3.1.0' },
        cost: parseDollars(`$${cost}`).cost as number,
        encumbrance: /^\d/.test(enc) ? parseInt(enc, 10) : null,
        freeWhenWorn: enc.endsWith('~'),
        description: describe(name),
      },
    ];
  });
}
