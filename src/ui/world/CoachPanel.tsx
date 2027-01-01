import type { World } from '../../game/world/types.ts';
import { regionMap } from '../../game/world/region.ts';
import { data } from '../builder/data.ts';
import { PagedCard } from '../PagedCard.tsx';

/** Aboard a coach, over the map: the party rides on a quarter at a time (docs/rules-adaptation.md). */
export function CoachPopOut(props: { world: World; onRide: () => void; onClose: () => void }) {
  const w = props.world;
  const trip = w.coach;
  if (!trip) return null;
  const to = regionMap(data, w.region).sites.find((s) => s.id === trip.to)?.name ?? trip.to;
  const rolling = data.content.coachRules.travelQuarters.includes(w.quarter);
  return (
    <PagedCard
      class="panel"
      label="Coach"
      heading={`On the coach to ${to}`}
      onClose={props.onClose}
      foot={
        <button type="button" class="create" onClick={props.onRide}>
          Ride on
        </button>
      }
    >
      <p>
        {trip.path.length} road hexes to go.{' '}
        {rolling ? 'The coach is on the road.' : 'Night at a waystation.'}
      </p>
    </PagedCard>
  );
}
