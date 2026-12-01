// vendor/cwn-srd/: 6.1.3.3 Overcasting, 6.1.3.5 Spell List, 6.2.7 Spirit Manifestations, 6.2.8
// Spirit Powers, 6.3.1 Graced and Arts, 6.3.1.1 Graced Art List.
import type {
  ArtPoints,
  EffortCommit,
  GracedArt,
  Overcast,
  Spell,
  SpiritForm,
  SpiritPower,
} from '../../../src/data/schemas/cwn/index.ts';
import { slug } from '../markdown.ts';
import { parseDice } from '../parse-values.ts';
import { namedLines, parseShock, squash, type CwnText } from './text.ts';

const SPELL_ROW =
  /^(.+?) (None|Scene|Day|Scene\/Day) (Instant|Scene|1 round\/level|Concentration)$/;
const DURATIONS: Record<string, Spell['duration']> = {
  Instant: 'instant',
  Scene: 'scene',
  '1 round/level': 'round-per-level',
  Concentration: 'concentration',
};

export function extractSpells(text: CwnText): Spell[] {
  const lines = text.section('6.1.3.5');
  const texts = new Map(namedLines(lines).map((n) => [n.name, n.text]));
  return lines.flatMap((raw): Spell[] => {
    const m = SPELL_ROW.exec(squash(raw));
    if (!m?.[1] || !m[2] || !m[3]) return [];
    const name = m[1];
    const body = texts.get(name);
    if (!body) throw new Error(`6.1.3.5: no text for ${name}`);
    return [
      {
        id: slug(name),
        name,
        source: { section: '6.1.3.5' },
        effort: m[2].toLowerCase().split('/') as EffortCommit[],
        duration: DURATIONS[m[3]] as Spell['duration'],
        text: body,
      },
    ];
  });
}

const OVERCAST_ROW = /^(\d+)(?:-(\d+)|(-)|(\+)) (.+)$/;

export function extractOvercasting(text: CwnText): Overcast[] {
  return text.section('6.1.3.3').flatMap((raw): Overcast[] => {
    const m = OVERCAST_ROW.exec(squash(raw));
    if (!m?.[1] || !m[5]) return [];
    const n = Number(m[1]);
    if (m[3]) return [{ id: `${n}-or-less`, min: null, max: n, text: m[5] }];
    if (m[4]) return [{ id: `${n}-or-more`, min: n, max: null, text: m[5] }];
    return [{ id: `${n}-${m[2]}`, min: n, max: Number(m[2]), text: m[5] }];
  });
}

const FORM_ROW =
  /^(Spirit Form|Phys\. Form) (I{1,3}) (\d+) (\d+) (\d+)\*? (\d+) (None|\+\d+@) (None|\d+d\d+(?:\+\d+)?) (None|\d+\/\d+) (\d+)m \+(\d+) (\d+)\+ (\d+)$/;

export function extractSpiritForms(text: CwnText): SpiritForm[] {
  return text.section('6.2.7').flatMap((raw): SpiritForm[] => {
    const m = FORM_ROW.exec(squash(raw));
    if (!m) return [];
    const [, form, tier, hd, hp, ac, tt, atk, dmg, shock, move, skill, save, lvl] =
      m as unknown as string[];
    const kind = form === 'Spirit Form' ? 'spirit' : 'physical';
    const name = `${kind === 'spirit' ? 'Spirit' : 'Physical'} Form ${tier as string}`;
    return [
      {
        id: slug(name),
        name,
        source: { section: '6.2.7' },
        kind,
        tier: (tier as string).length,
        hitDice: Number(hd),
        hp: Number(hp),
        ac: Number(ac),
        traumaTarget: Number(tt),
        attack: atk === 'None' ? null : parseInt((atk as string).slice(1), 10),
        damage: dmg === 'None' ? null : parseDice(dmg as string),
        shock: parseShock(shock as string),
        move: Number(move),
        skill: Number(skill),
        save: Number(save),
        minLevel: Number(lvl),
      },
    ];
  });
}

export function extractSpiritPowers(text: CwnText): SpiritPower[] {
  return namedLines(text.section('6.2.8')).map(({ name, text: t }) => ({
    id: slug(name),
    name,
    source: { section: '6.2.8' },
    text: t,
  }));
}

const ART_LINE = /^(.+?) \((\d+)\): (.+)$/;

export function extractGracedArts(text: CwnText): GracedArt[] {
  return text.section('6.3.1.1').flatMap((raw): GracedArt[] => {
    const m = ART_LINE.exec(raw.trim());
    if (!m?.[1] || !m[2] || !m[3]) return [];
    return [
      {
        id: slug(m[1]),
        name: m[1],
        source: { section: '6.3.1.1' },
        cost: Number(m[2]),
        text: m[3],
      },
    ];
  });
}

export function extractArtPoints(text: CwnText): ArtPoints[] {
  const lines = text.section('6.3.1');
  const end = lines.findIndex((l) => l.startsWith('6.3.1.1'));
  return lines.slice(0, end).flatMap((raw): ArtPoints[] => {
    const m = /^(\d+) (\d+)$/.exec(squash(raw));
    if (!m) return [];
    return [{ id: `level-${m[1]}`, level: Number(m[1]), points: Number(m[2]) }];
  });
}
