// vendor/cwn-srd/: 3.6.1 Installing Cyberware, 3.6.1.1 Implant Complications, 3.6.7 Cyberware
// Systems, and 3.6.8.3 Chrome Syndromes.
import type {
  ChromeSyndrome,
  Complication,
  Cyberware,
  InstallTier,
} from '../../../src/data/schemas/cwn/index.ts';
import { slug } from '../markdown.ts';
import { namedLines, parseAmount, squash, type CwnText } from './text.ts';

const SYSTEM_ROW =
  /^(.+?) \$([\d,]+[KM]?) (Body|Head|Skin|Limb|Sensory|Nerve|None) (Medical|Touch|Sight|Obvious) (\d*\.?\d+)$/;

export function extractCyberware(text: CwnText): Cyberware[] {
  const lines = text.section('3.6.7');
  const descriptions = new Map(namedLines(lines).map((n) => [n.name, n.text]));
  let section = '3.6.7';
  const out: Cyberware[] = [];
  for (const raw of lines) {
    const heading = /^(3\.6\.7\.\d) /.exec(raw)?.[1];
    if (heading) section = heading;
    const m = SYSTEM_ROW.exec(squash(raw));
    if (!m?.[1] || !m[2] || !m[3] || !m[4] || !m[5]) continue;
    const name = m[1];
    const key = name.replace(/ \(pair\)$/, '');
    const description = descriptions.get(key);
    if (!description) throw new Error(`${section}: no description for ${name}`);
    out.push({
      id: slug(key),
      name,
      source: { section },
      cost: parseAmount(m[2]),
      type: m[3].toLowerCase() as Cyberware['type'],
      concealment: m[4] === 'Obvious' ? 'sight' : (m[4].toLowerCase() as Cyberware['concealment']),
      strain: Number(m[5]),
      description,
    });
  }
  return out;
}

const UNITS: Record<string, InstallTier['recovery']['unit']> = {
  Hour: 'hour',
  Day: 'day',
  Days: 'day',
  Week: 'week',
  Weeks: 'week',
  Month: 'month',
};

export function extractInstallTiers(text: CwnText): InstallTier[] {
  const out: InstallTier[] = [];
  for (const raw of text.section('3.6.1')) {
    const m = /^(\d*\.?\d+)(?: — (\d*\.?\d+)| or More)? \$([\d,]+) (\d+) (\w+) (\d+)$/.exec(
      squash(raw),
    );
    if (!m?.[1] || !m[3] || !m[4] || !m[5] || !m[6]) continue;
    const open = raw.includes('or More');
    const unit = UNITS[m[5]];
    if (!unit) throw new Error(`3.6.1: unknown recovery unit ${m[5]}`);
    out.push({
      id: `tier-${out.length + 1}`,
      minStrain: Number(m[1]),
      maxStrain: open ? null : Number(m[2] ?? m[1]),
      cost: parseAmount(m[3]),
      recovery: { amount: Number(m[4]), unit },
      difficulty: Number(m[6]),
    });
  }
  return out;
}

export function extractComplications(text: CwnText): Complication[] {
  const out: Complication[] = [];
  for (const raw of text.section('3.6.1.1')) {
    const m = /^(\d+) ([A-Z][\w ]+): (.+)$/.exec(squash(raw));
    if (!m?.[1] || !m[2] || !m[3]) continue;
    out.push({
      id: slug(m[2]),
      name: m[2],
      source: { section: '3.6.1.1' },
      roll: Number(m[1]),
      text: m[3],
    });
  }
  return out;
}

export function extractChromeSyndromes(text: CwnText): ChromeSyndrome[] {
  const lines = text.section('3.6.8.3');
  const descriptions = new Map(namedLines(lines).map((n) => [n.name, n.text]));
  const out: ChromeSyndrome[] = [];
  for (const raw of lines) {
    const m = /^(\w+), (unable to [\w ]+?) \+(\d+)$/.exec(squash(raw));
    if (!m?.[1] || !m[2] || !m[3]) continue;
    const full = descriptions.get(m[1]);
    const split = full?.split(' Effect: ');
    if (!split?.[0] || !split[1]) throw new Error(`3.6.8.3: no text and effect for ${m[1]}`);
    out.push({
      id: slug(m[1]),
      name: m[1],
      source: { section: '3.6.8.3' },
      summary: m[2],
      maxBonus: Number(m[3]),
      text: split[0],
      effect: split[1],
    });
  }
  return out;
}
