// Problems with the captives road encounters hold (docs/rules-adaptation.md, Chrome Wastes:
// Rescues): stat lines and homes that don't exist, homes on another map, and holders who wouldn't
// take a captive.
import type { CwnData, WastesContent, WastesRoadLine } from './schemas/cwn/index.ts';

/** Whether a line's foes are people, or like people: no machine, mindless thing, or beast. */
function keepsCaptives(cwn: CwnData, w: WastesContent, e: WastesRoadLine): boolean {
  if (e.kind === 'npc') return cwn.npcs.some((n) => n.id === e.id && n.group !== 'animals');
  // Trolls, drakes, and other beasts fight with neither weapons nor arts.
  return w.creatures.some(
    (c) =>
      e.kind === 'creature' && c.id === e.id && !c.mindless && c.weapons.length + c.arts.length > 0,
  );
}

export function captiveProblems(cwn: CwnData, w: WastesContent): string[] {
  const problems: string[] = [];
  const lines = w.maps.flatMap((map) => map.encounters.map((e) => ({ map, e })));
  const seen = new Set<string>();
  for (const c of w.captives) {
    const at = `captives/${c.id}`;
    if (seen.has(c.id)) problems.push(`${at}: the id is taken`);
    seen.add(c.id);
    if (!cwn.npcs.some((n) => n.id === c.npc)) problems.push(`${at}: unknown npc ${c.npc}`);
    const held = lines.filter((l) => l.e.captive === c.id);
    if (!held.some((l) => l.e.weight > 0)) problems.push(`${at}: no one holds them`);
    for (const { map } of held)
      if (!map.sites.some((s) => s.id === c.destination && s.kind !== 'crawl'))
        problems.push(`${at}: ${c.destination} is no settlement on ${map.id}`);
  }
  for (const { map, e } of lines.filter((l) => l.e.captive !== undefined)) {
    if (!seen.has(e.captive as string)) problems.push(`${map.id}: unknown captive ${e.captive}`);
    if (!keepsCaptives(cwn, w, e)) problems.push(`${map.id}: ${e.id} never holds captives`);
  }
  return problems;
}
