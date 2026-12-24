import type { Site } from '../../data/schemas/overland-content.ts';
import { Forge, SaltPans } from './TradeStreets.tsx';
import { Caravan, Workshops, Lanterns, Ferry, Bakery, Vale } from './InlandStreets.tsx';
import {
  WellHouse,
  Cistern,
  Carts,
  SaltRoad,
  GlassPool,
  Grove,
  SandShip,
  RuinedGate,
  AshWell,
  SignalTower,
  Sunscar,
} from './WellVillages.tsx';

type Scene = Exclude<Site['panorama'], undefined | 'gatehouse' | 'cairns'>;

const streets = {
  forge: Forge,
  'salt-pans': SaltPans,
  caravan: Caravan,
  workshops: Workshops,
  lanterns: Lanterns,
  ferry: Ferry,
  bakery: Bakery,
  vale: Vale,
  'well-house': WellHouse,
  cistern: Cistern,
  carts: Carts,
  'salt-road': SaltRoad,
  'glass-pool': GlassPool,
  grove: Grove,
  'sand-ship': SandShip,
  'ruined-gate': RuinedGate,
  'ash-well': AshWell,
  'signal-tower': SignalTower,
  sunscar: Sunscar,
};

export function RegionalScene({ scene }: { scene: Scene }) {
  const Street = streets[scene];
  return (
    <svg
      class="town-panorama regional"
      viewBox="0 0 320 72"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      shape-rendering="crispEdges"
    >
      <Street />
    </svg>
  );
}
