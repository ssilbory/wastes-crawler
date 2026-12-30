import { useMemo } from 'preact/hooks';
import type { WastesSite, WastesWorld } from '../../data/schemas/cwn/index.ts';
import { buyRoadMap, roadMapOffer, roadMapPrice } from '../../game/cwn/wastes/road-maps.ts';
import { rigHex } from '../../game/cwn/wastes/party.ts';
import { busy } from '../../game/cwn/wastes/sites.ts';
import type { Payment } from '../../game/cwn/wastes/travel.ts';
import { rigDesign, type WastesContext } from '../../game/cwn/wastes/world.ts';
import { rigCar } from '../../render/chase-view.ts';
import { payText } from '../../render/goods-view.ts';
import { servicesOf } from '../../render/wastes-info.ts';
import { hexKey } from '../../rules/hex.ts';
import type { Rng } from '../../rules/rng.ts';
import { Pages } from '../Pages.tsx';
import { cueDone } from '../sound.ts';
import { FuelBarter } from './FuelBarter.tsx';
import { FuelPurchase } from './FuelPurchase.tsx';
import { BackInRig } from './RigPopup.tsx';
import { WastesTownScene } from './WastesTownScene.tsx';
import './town-heading.css';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

/** What is filled in for fuel here. */
export interface FuelForms {
  pay: Payment;
  units: string;
  barter: string;
}
export const EMPTY_FUEL_FORMS: FuelForms = { pay: 'bullets', units: '1', barter: '1' };

/** The town itself: its view and services, fuel, and a road map. */
export function TownServices(props: {
  ctx: WastesContext;
  world: WastesWorld;
  here: WastesSite;
  play: Play;
  /** Kept by the screen, since this moves between its side and a tab as the window turns. */
  fuel: FuelForms;
  onFuel: (fuel: FuelForms) => void;
  onLeave: () => void;
}) {
  const { ctx, world, here, play, fuel, onFuel } = props;
  const mapPrice = roadMapPrice(ctx, world);
  const explored = Object.values(world.explored).reduce((n, hexes) => n + hexes.length, 0);
  // The world mutates in place: key on what roadMapOffer reads (explored hexes only grow).
  const roadMap = useMemo(
    () => (mapPrice === null ? null : roadMapOffer(ctx, world)),
    [
      ctx,
      mapPrice === null,
      busy(world),
      world.map,
      world.position.col,
      world.position.row,
      world.ladder.beaten.length,
      explored,
    ],
  );
  const design = rigDesign(ctx, world);
  const mapPayments: Payment[] = here.services.credits
    ? ['bullets', 'scrap', 'credits']
    : ['bullets', 'scrap'];
  return (
    <section class="panel wastes-panel" aria-label={here.name}>
      <Pages label={`About ${here.name}`}>
        <h2 class="wastes-town-heading">
          <WastesTownScene
            site={here}
            map={world.map}
            art={hexKey(rigHex(world)) === hexKey(world.position) ? rigCar(ctx, design).art : null}
            ram={design.fittings.includes('ram-plate')}
          />
          <span>{here.name}</span>
        </h2>
        <p class="hint">{servicesOf(here).join(' · ') || 'Nothing for sale here.'}</p>
        {here.services.workshop && (
          <p class="hint">
            Buy a vehicle, or change your vehicles’ mods, fittings, and guns, on the Garage tab of
            Crew and rig while you’re here.
          </p>
        )}
        <div class="actions" role="group" aria-label="The rig">
          {world.away ? (
            <BackInRig ctx={ctx} world={world} play={play} />
          ) : (
            <button type="button" aria-haspopup="dialog" onClick={props.onLeave}>
              Leave the rig
            </button>
          )}
        </div>
        {here.services.fuel && (
          <FuelPurchase
            ctx={ctx}
            world={world}
            credits={here.services.credits}
            payment={fuel.pay}
            onPayment={(pay) => onFuel({ ...fuel, pay })}
            units={fuel.units}
            onUnits={(units) => onFuel({ ...fuel, units })}
            play={play}
          />
        )}
        <FuelBarter
          ctx={ctx}
          world={world}
          units={fuel.barter}
          onUnits={(barter) => onFuel({ ...fuel, barter })}
          play={play}
        />
        {roadMap && mapPrice !== null && (
          <div role="group" aria-label="Road map">
            <h3>Road map to {roadMap.destination.name}</h3>
            <div class="actions">
              {mapPayments.map((payment) => (
                <button
                  type="button"
                  key={payment}
                  onClick={() =>
                    play((w) =>
                      cueDone(buyRoadMap(ctx, w, roadMap.destination.id, payment), 'coin'),
                    )
                  }
                >
                  Buy for {payText(ctx, mapPrice, payment)}
                </button>
              ))}
            </div>
          </div>
        )}
      </Pages>
    </section>
  );
}
