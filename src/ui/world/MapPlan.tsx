import { typeOf } from '../../game/world/npcs.ts';
import type { QuarterPlan, World } from '../../game/world/types.ts';
import { openQuests } from '../../render/window-rows.ts';
import { data } from '../builder/data.ts';
import { CoachPopOut } from './CoachPanel.tsx';
import type { useMapView } from './map-view.ts';
import { QuarterPopOut } from './QuarterPanel.tsx';

/** The popup behind Plan: the quarter's plan, or the coach the party is on. */
export function MapPlan(props: {
  world: World;
  plan: QuarterPlan;
  destination: ReturnType<typeof useMapView>['destination'];
  routeLength: number;
  travelled: string | null;
  onPlan: (plan: QuarterPlan) => void;
  onHike: () => void;
  onCamp: () => void;
  onPass: () => void;
  onTravel: () => void;
  onRide: () => void;
  onNearestTown: () => void;
  onClose: () => void;
}) {
  const { world: w, destination: to, onClose } = props;
  /** The map plays the move back, so it must be in view. */
  const closing = (go: () => void) => () => {
    onClose();
    go();
  };
  if (w.coach) return <CoachPopOut world={w} onRide={closing(props.onRide)} onClose={onClose} />;
  return (
    <QuarterPopOut
      world={w}
      members={w.members.filter((m) => !m.dead && m.character.hp.current > 0)}
      guides={w.npcs
        .filter((n) => n.hp > 0 && typeOf(data, n)?.role === 'guide')
        .map((n) => ({ id: n.id, name: n.name }))}
      plan={props.plan}
      canHike={w.destination !== null}
      destination={
        to ? { label: to.dungeon ?? to.lair ?? to.label, hexes: props.routeLength } : null
      }
      noQuests={openQuests(w).length === 0}
      onPlan={props.onPlan}
      onHike={props.onHike}
      onCamp={props.onCamp}
      onPass={closing(props.onPass)}
      onTravel={closing(props.onTravel)}
      onNearestTown={props.onNearestTown}
      travelled={props.travelled}
      spacePlays={w.destination !== null}
      onClose={onClose}
    />
  );
}
