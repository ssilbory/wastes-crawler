// Referential checks for the authored Chrome Wastes content against data/cwn-srd.
import { captiveProblems } from './captives-check.ts';
import { fleetProblems } from './fleet-check.ts';
import { groupProblems } from './groups-check.ts';
import { guardProblems } from './guards-check.ts';
import { refitProblems } from './refit-check.ts';
import type {
  CwnData,
  CyberRules,
  DroneRules,
  MagicRules,
  VehicleRules,
  WastesContent,
} from './schemas/cwn/index.ts';

/** Problems with data/content/chrome/cyber-rules.json: unknown or repeated ids, needless pointers. */
export function cyberRulesProblems(cwn: CwnData, rules: CyberRules): string[] {
  const systems = new Set(cwn.cyberware.map((c) => c.id));
  const syndromes = new Set(cwn['chrome-syndromes'].map((s) => s.id));
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const s of rules.systems) {
    if (seen.has(s.id)) problems.push(`systems: ${s.id} is listed twice`);
    seen.add(s.id);
    for (const ref of [s.id, ...(s.halvedBy ?? []), ...(s.requires?.anyOf ?? [])]) {
      if (!systems.has(ref)) problems.push(`systems/${s.id}: unknown cyber ${ref}`);
    }
  }
  for (const l of rules.listedElsewhere) {
    const system = cwn.cyberware.find((c) => c.id === l.system);
    if (!system) problems.push(`listedElsewhere: unknown cyber ${l.system}`);
    else if (system.type === l.under)
      problems.push(`listedElsewhere/${l.system}: already listed under ${l.under}`);
  }
  for (const s of rules.syndromes) {
    if (!syndromes.has(s.id)) problems.push(`syndromes: unknown syndrome ${s.id}`);
  }
  return problems;
}

/** Problems with data/content/chrome/drone-rules.json: unknown or repeated fittings. */
export function droneRulesProblems(cwn: CwnData, rules: DroneRules): string[] {
  const fittings = new Set(cwn['drone-fittings'].map((f) => f.id));
  const seen = new Set<string>();
  const problems: string[] = [];
  for (const f of rules.fittings) {
    if (!fittings.has(f.id)) problems.push(`fittings: unknown fitting ${f.id}`);
    if (seen.has(f.id)) problems.push(`fittings: ${f.id} is listed twice`);
    seen.add(f.id);
  }
  return problems;
}

/** Problems with data/content/chrome/vehicle-rules.json: unknown fittings, guns, or vehicles. */
export function vehicleRulesProblems(cwn: CwnData, rules: VehicleRules): string[] {
  const srdFittings = new Set(cwn['vehicle-fittings'].map((f) => f.id));
  const fittings = new Set([...srdFittings, ...rules.houseFittings.map((f) => f.id)]);
  const vehicles = new Set(cwn.vehicles.map((v) => v.id));
  const weapons = new Set(cwn.weapons.map((w) => w.id));
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const f of rules.fittings) {
    if (!fittings.has(f.id)) problems.push(`fittings: unknown fitting ${f.id}`);
    if (seen.has(f.id)) problems.push(`fittings: ${f.id} is listed twice`);
    seen.add(f.id);
  }
  for (const f of rules.houseFittings)
    if (srdFittings.has(f.id)) problems.push(`houseFittings: ${f.id} is already in the SRD`);
  const mods = new Set([...cwn['vehicle-mods'], ...rules.houseMods].map((m) => m.id));
  for (const m of rules.houseMods)
    if (cwn['vehicle-mods'].some((x) => x.id === m.id))
      problems.push(`houseMods: ${m.id} is already in the SRD`);
  for (const r of rules.mods) {
    if (!mods.has(r.id)) problems.push(`mods: unknown mod ${r.id}`);
    if (r.requires && !mods.has(r.requires)) problems.push(`mods: unknown mod ${r.requires}`);
  }
  for (const o of rules.mounts.only) {
    if (!weapons.has(o.weapon)) problems.push(`mounts: unknown weapon ${o.weapon}`);
    for (const v of o.vehicles) if (!vehicles.has(v)) problems.push(`mounts: unknown vehicle ${v}`);
  }
  if (!vehicles.has(rules.rig.model)) problems.push(`rig: unknown vehicle ${rules.rig.model}`);
  for (const f of rules.rig.fittings)
    if (!fittings.has(f)) problems.push(`rig: unknown fitting ${f}`);
  for (const w of rules.rig.weapons) if (!weapons.has(w)) problems.push(`rig: unknown weapon ${w}`);
  for (const m of rules.rig.mods) if (!mods.has(m)) problems.push(`rig: unknown mod ${m}`);
  // The models a crew may build its rig on (Sam's call, 9c).
  for (const m of rules.rigBudget.models)
    if (!vehicles.has(m)) problems.push(`rigBudget: unknown vehicle ${m}`);
  if (!rules.rigBudget.models.includes(rules.rig.model))
    problems.push(`rigBudget: the stock rig's ${rules.rig.model} isn't a model`);
  return [...problems, ...refitProblems(cwn, rules)];
}

/**
 * Problems with data/content/chrome/wastes.json: ragged or unknown map rows, sites and exits off
 * the map or on impassable land, exits to nowhere, and foes or machines that don't exist.
 */
export function wastesProblems(cwn: CwnData, w: WastesContent): string[] {
  const problems: string[] = [];
  const glyphs = new Map(w.terrains.map((t) => [t.glyph, t]));
  const maps = new Map(w.maps.map((m) => [m.id, m]));
  const passable = (mapId: string, col: number, row: number): boolean | null => {
    const m = maps.get(mapId);
    const g = m?.terrain[row]?.[col];
    return g === undefined ? null : (glyphs.get(g)?.passable ?? false);
  };
  for (const m of w.maps) {
    const width = (m.terrain[0] as string).length;
    m.terrain.forEach((row, r) => {
      if (row.length !== width)
        problems.push(`${m.id}: terrain row ${r} is ${row.length} wide, not ${width}`);
      for (const g of row)
        if (!glyphs.has(g)) problems.push(`${m.id}: unknown terrain ${g} in row ${r}`);
      const over = m.overlay[r];
      if (over?.length !== width || /[^=.!]/.test(over))
        problems.push(`${m.id}: overlay row ${r} doesn't match`);
    });
    if (m.overlay.length !== m.terrain.length)
      problems.push(`${m.id}: overlay and terrain differ in height`);
    for (const p of [...m.sites, ...m.exits]) {
      if (passable(m.id, p.col, p.row) !== true)
        problems.push(`${m.id}: ${p.name} is off the map or on impassable land`);
    }
    for (const e of m.exits) {
      if (passable(e.to.map, e.to.col, e.to.row) !== true)
        problems.push(`${m.id}: ${e.name} leads nowhere`);
    }
    for (const e of m.encounters) {
      for (const f of [e, ...(e.followers ?? [])])
        if (!foeKnown(cwn, w, f)) problems.push(`${m.id}: unknown ${f.kind} ${f.id}`);
      if (e.ride && e.kind === 'machine') problems.push(`${m.id}: only people ride (${e.id})`);
      if (e.ride && !cwn.vehicles.some((v) => v.id === e.ride?.model))
        problems.push(`${m.id}: unknown vehicle ${e.ride.model}`);
      for (const wid of e.ride?.weapons ?? [])
        if (!cwn.weapons.some((x) => x.id === wid)) problems.push(`${m.id}: unknown weapon ${wid}`);
    }
  }
  for (const x of w.machines) {
    if (!cwn.drones.some((d) => d.id === x.drone))
      problems.push(`machines/${x.id}: unknown drone ${x.drone}`);
    for (const id of x.weapons)
      if (!cwn.weapons.some((wp) => wp.id === id))
        problems.push(`machines/${x.id}: unknown weapon ${id}`);
    for (const id of x.fittings)
      if (!cwn['drone-fittings'].some((f) => f.id === id))
        problems.push(`machines/${x.id}: unknown fitting ${id}`);
  }
  if (passable(w.start.map, w.start.col, w.start.row) !== true)
    problems.push('start: not on passable land');
  const m = w.magicStart;
  if (m && passable(m.map, m.col, m.row) !== true)
    problems.push('magicStart: not on passable land');
  return [
    ...problems,
    ...creatureProblems(cwn, w),
    ...captiveProblems(cwn, w),
    ...guardProblems(cwn, w),
    ...groupProblems(cwn, w),
    ...fleetProblems(cwn, w),
  ];
}

/** Problems with data/content/chrome/magic-rules.json: unknown or repeated spells, unknown powers. */
export function magicRulesProblems(cwn: CwnData, rules: MagicRules): string[] {
  const spells = new Set(cwn.spells.map((s) => s.id));
  const seen = new Set<string>();
  const problems: string[] = [];
  for (const s of rules.spells) {
    if (!spells.has(s.id)) problems.push(`spells: unknown spell ${s.id}`);
    if (seen.has(s.id)) problems.push(`spells: ${s.id} is listed twice`);
    seen.add(s.id);
  }
  const powers = new Set(cwn['spirit-powers'].map((p) => p.id));
  const played = new Set(rules.spiritPowers.map((p) => p.id));
  for (const p of rules.spiritPowers) {
    if (!powers.has(p.id)) problems.push(`spiritPowers: unknown power ${p.id}`);
    if (p.needs !== null && !played.has(p.needs))
      problems.push(`spiritPowers/${p.id}: needs ${p.needs}, which isn't played`);
  }
  return [
    ...problems,
    ...artProblems(cwn, rules),
    ...treasureProblems(cwn, rules),
    ...raceProblems(cwn, rules),
    ...houseProblems(cwn),
  ];
}

/** Magic items name real weapons and armor, and spells the game plays; ids are unique. */
function treasureProblems(cwn: CwnData, rules: MagicRules): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  const spells = new Set(rules.spells.map((s) => s.id));
  for (const i of rules.treasure.items) {
    if (seen.has(i.id)) problems.push(`treasure: ${i.id} is listed twice`);
    seen.add(i.id);
    if (i.kind === 'weapon' && !cwn.weapons.some((x) => x.id === i.base))
      problems.push(`treasure/${i.id}: unknown weapon ${i.base}`);
    if (i.kind === 'armor' && !cwn.armor.some((x) => x.id === i.base))
      problems.push(`treasure/${i.id}: unknown armor ${i.base}`);
    if (i.kind === 'wand' && !spells.has(i.spell))
      problems.push(`treasure/${i.id}: ${i.spell} isn't a played spell`);
  }
  return problems;
}

/** The played Graced arts name real arts, real cyber, and played arts to upgrade; skills exist. */
function artProblems(cwn: CwnData, rules: MagicRules): string[] {
  const arts = new Set(cwn['graced-arts'].map((a) => a.id));
  const cyber = new Set(cwn.cyberware.map((c) => c.id));
  const played = new Set(rules.arts.map((a) => a.id));
  const skills = new Set(cwn.skills.map((s) => s.id));
  const problems: string[] = [];
  for (const a of rules.arts) {
    if (!arts.has(a.id)) problems.push(`arts: unknown art ${a.id}`);
    if (a.as !== undefined && !cyber.has(a.as))
      problems.push(`arts/${a.id}: unknown cyber ${a.as}`);
    if (a.upgradeOf !== undefined && !played.has(a.upgradeOf))
      problems.push(`arts/${a.id}: upgrades ${a.upgradeOf}, which isn't played`);
  }
  for (const s of rules.artSkills)
    if (!skills.has(s)) problems.push(`artSkills: unknown skill ${s}`);
  return problems;
}

/** Races don't share a background's id, and name real skills. */
function raceProblems(cwn: CwnData, rules: MagicRules): string[] {
  const skills = new Set(cwn.skills.map((s) => s.id));
  const problems: string[] = [];
  for (const r of rules.races) {
    if (cwn.backgrounds.some((b) => b.id === r.id))
      problems.push(`races/${r.id}: a background has that id`);
    for (const e of [r.freeSkill, ...r.growth, ...r.learning]) {
      if (e.kind === 'skill' && !skills.has(e.skill))
        problems.push(`races/${r.id}: unknown skill ${e.skill}`);
    }
  }
  return problems;
}

/** Whether an encounter line names a real foe: an SRD NPC, a rogue machine, or a creature. */
export function foeKnown(
  cwn: CwnData,
  w: WastesContent,
  e: { kind: 'npc' | 'machine' | 'creature'; id: string },
): boolean {
  if (e.kind === 'npc') return cwn.npcs.some((n) => n.id === e.id);
  if (e.kind === 'machine') return w.machines.some((m) => m.id === e.id);
  return w.creatures.some((c) => c.id === e.id);
}

/** Creatures carry real weapons and armor; a "Wpn" line needs weapons, a natural one none. */
export function creatureProblems(cwn: CwnData, w: WastesContent): string[] {
  const problems: string[] = [];
  for (const c of w.creatures) {
    for (const id of c.weapons)
      if (!cwn.weapons.some((x) => x.id === id))
        problems.push(`creatures/${c.id}: unknown weapon ${id}`);
    if (c.armor !== null && !cwn.armor.some((a) => a.id === c.armor))
      problems.push(`creatures/${c.id}: unknown armor ${c.armor}`);
    if (c.line.damage === null && c.weapons.length === 0)
      problems.push(`creatures/${c.id}: a Wpn line needs weapons`);
    if (c.line.damage !== null && c.weapons.length > 0)
      problems.push(`creatures/${c.id}: a natural attack carries no weapons`);
    for (const s of c.mage?.spells ?? [])
      if (!cwn.spells.some((x) => x.id === s))
        problems.push(`creatures/${c.id}: unknown spell ${s}`);
    for (const d of c.summoner?.spirits ?? []) {
      if (!cwn['spirit-forms'].some((f) => f.id === d.form))
        problems.push(`creatures/${c.id}: unknown spirit form ${d.form}`);
      for (const p of d.powers)
        if (!cwn['spirit-powers'].some((x) => x.id === p))
          problems.push(`creatures/${c.id}: unknown spirit power ${p}`);
    }
    for (const a of c.arts)
      if (!cwn['graced-arts'].some((x) => x.id === a))
        problems.push(`creatures/${c.id}: unknown art ${a}`);
  }
  return problems;
}

/** House spells, forms, and powers don't take an SRD record's id (8g). */
function houseProblems(cwn: CwnData): string[] {
  const problems: string[] = [];
  for (const [kind, list] of [
    ['spells', cwn.spells],
    ['spirit-forms', cwn['spirit-forms']],
    ['spirit-powers', cwn['spirit-powers']],
  ] as const) {
    const seen = new Set<string>();
    for (const r of list) {
      if (seen.has(r.id)) problems.push(`house/${kind}: ${r.id} is listed twice`);
      seen.add(r.id);
    }
  }
  return problems;
}
