// vendor/cwn-srd/: 3.9.0 Vehicles, 3.9.2 Vehicle Fittings, and 3.9.4 Vehicle Mods.
import type {
  Vehicle,
  VehicleFitting,
  VehicleMod,
  VehicleSize,
} from '../../../src/data/schemas/cwn/index.ts';
import { slug } from '../markdown.ts';
import { namedLines, parseAmount, parseDollars, squash, type CwnText } from './text.ts';

const SIZES: Record<string, VehicleSize> = { S: 'small', M: 'medium', L: 'large' };
const VEHICLE_ROW =
  /^(.+?) (\$[\d,.]+[KM]?@?) (-?\d+) (\d+|\*\*?) (\d+) (\d+) (\d+) (\d+) (\d+) (\d+) ([SML]) (\d+)$/;

/** The table's "Micro Flyer" is described as a "Microlight Flyer". */
const DESCRIBED_AS: Record<string, string> = { 'Micro Flyer': 'Microlight Flyer' };

export function extractVehicles(text: CwnText): Vehicle[] {
  const lines = text.section('3.9.0');
  const descriptions = new Map(namedLines(lines).map((n) => [n.name, n.text]));
  return lines.flatMap((raw) => {
    const m = VEHICLE_ROW.exec(squash(raw));
    if (!m) return [];
    const [, name, dollars, spd, arm, tt, ac, hp, crew, pow, mass, size, hard] =
      m as unknown as string[];
    const { cost, restricted } = parseDollars(dollars as string);
    const description = descriptions.get(DESCRIBED_AS[name as string] ?? (name as string));
    if (!description) throw new Error(`3.9.0: no description for ${name}`);
    return [
      {
        id: slug(name as string),
        name: name as string,
        source: { section: '3.9.0' },
        cost: cost as number,
        restricted,
        speed: Number(spd),
        armor: /^\d+$/.test(arm as string) ? Number(arm) : 0,
        immunity: arm === '**' ? 'tank' : arm === '*' ? 'heavy-only' : 'none',
        traumaTarget: Number(tt),
        ac: Number(ac),
        hp: Number(hp),
        crew: Number(crew),
        power: Number(pow),
        mass: Number(mass),
        size: SIZES[size as string] as VehicleSize,
        hardpoints: Number(hard),
        description,
      },
    ];
  });
}

const FITTING_ROW = /^(.+?) (\$[\d,]+|None|\$5K\/\$10K) (\+?\d+) (\d+|3 or 6) ([SML])$/;

export function extractVehicleFittings(text: CwnText): VehicleFitting[] {
  const lines = text.section('3.9.2');
  const texts = new Map(namedLines(lines).map((n) => [n.name, n.text]));
  const describe = (name: string): string => {
    const found = texts.get(name) ?? texts.get(`${name.split(',')[0] as string}s`);
    if (!found) throw new Error(`3.9.2: no text for ${name}`);
    return found;
  };
  return lines.flatMap((raw): VehicleFitting[] => {
    const m = FITTING_ROW.exec(squash(raw));
    if (!m?.[1] || !m[2] || !m[3] || !m[4] || !m[5]) return [];
    const [name, dollars, power, mass, size] = [m[1], m[2], m[3], m[4], m[5]];
    const base = {
      source: { section: '3.9.2' },
      power: power.startsWith('+') ? -Number(power.slice(1)) : Number(power),
      minSize: SIZES[size] as VehicleSize,
      text: describe(name),
    };
    // Limpet Mount is two fittings: one for a Small parasite, one for a Medium.
    if (dollars === '$5K/$10K') {
      return [
        { ...base, id: 'limpet-mount-small', name: 'Limpet Mount (Small)', cost: 5000, mass: 3 },
        { ...base, id: 'limpet-mount-medium', name: 'Limpet Mount (Medium)', cost: 10000, mass: 6 },
      ];
    }
    const cost = dollars === 'None' ? 0 : parseAmount(dollars.slice(1));
    return [{ ...base, id: slug(name), name, cost, mass: Number(mass) }];
  });
}

const MOD_ROW = /^(.+?) Fix-(\d)\/Drive-(\d) (\d+)% (\d+)$/;

export function extractVehicleMods(text: CwnText): VehicleMod[] {
  const lines = text.section('3.9.4');
  const texts = new Map(namedLines(lines).map((n) => [n.name, n.text]));
  return lines.flatMap((raw): VehicleMod[] => {
    const m = MOD_ROW.exec(squash(raw));
    if (!m) return [];
    const [, name, fix, drive, percent, components] = m as unknown as string[];
    const found = texts.get(name as string);
    if (!found) throw new Error(`3.9.4: no text for ${name}`);
    return [
      {
        id: slug(name as string),
        name: name as string,
        source: { section: '3.9.4' },
        fix: Number(fix),
        drive: Number(drive),
        costPercent: Number(percent),
        components: Number(components),
        text: found,
      },
    ];
  });
}
