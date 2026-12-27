// The ground a fight on foot is fought on (Sam's calls, docs/rules-adaptation.md, Chrome Wastes:
// Cover spots): one of its place's, with each side's cover.
import type { FightGrounds, GroundPlace } from '../../../data/schemas/cwn/index.ts';
import { createRng, type Rng } from '../../../rules/rng.ts';
import type { ChromeRules } from '../evaluate.ts';
import { settlePlans } from './foe-plans.ts';
import { giveRoles } from './roles.ts';
import type { Ground, Spot } from './spots.ts';
import type { Battle, Side } from './types.ts';
import { battleOnFoot } from './waves.ts';

function spotsOf(
  { pieces }: FightGrounds,
  side: Side,
  list: FightGrounds['grounds'][number][Side],
): Spot[] {
  return list.map(({ band, piece }, i) => ({
    id: `${side}-${i + 1}`,
    side,
    band,
    art: piece,
    ...pieces[piece],
  }));
}

/** Whether the foes get no cover: one of them, or of a wave to come, or their rung is listed. */
function inTheOpen(b: Battle, { openFoes }: FightGrounds, rung: string | null): boolean {
  if (rung !== null && openFoes.rungs.includes(rung)) return true;
  const ids = { npc: openFoes.npcs, creature: openFoes.creatures, machine: [], sentry: [] };
  return [...b.combatants, ...(b.waves ?? []).flatMap((w) => w.combatants)].some(
    ({ side, look }) => side === 'enemy' && look && (ids[look.from] as string[]).includes(look.id),
  );
}

/**
 * Lays the ground of a fight with no vehicle in it now or to come, once. Which one it gets is read
 * from where the fight's RNG stands, without a draw from it, so the same fight has the same ground.
 * A map set in no place, which none of the game's own is, has none. `rung` is the boss fought for.
 * On it the foes have their roles, and plans if the crew acts first.
 */
export function layGround(
  b: Battle,
  rng: Rng,
  { grounds: content, roles }: Pick<ChromeRules, 'grounds' | 'roles'>,
  place: GroundPlace | undefined,
  rung: string | null = null,
): Battle {
  if (!place || b.ground || !battleOnFoot(b)) return b;
  const grounds = content.grounds.filter((g) => g.place === place);
  const at = createRng(`ground-${rng.state().join('-')}`).int(0, grounds.length - 1);
  const { party, enemy } = grounds[at] as FightGrounds['grounds'][number];
  const theirs = inTheOpen(b, content, rung) ? [] : enemy;
  const spots = [...spotsOf(content, 'party', party), ...spotsOf(content, 'enemy', theirs)];
  b.ground = { place, spots } satisfies Ground;
  giveRoles(b, roles, rung);
  if (b.turn === 'party') settlePlans(b);
  return b;
}
