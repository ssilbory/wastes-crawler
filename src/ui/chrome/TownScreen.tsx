import { useMemo, useState } from 'preact/hooks';
import type { Operator, WastesWorld } from '../../data/schemas/cwn/index.ts';
import { buyRoadMap, roadMapOffer, roadMapPrice } from '../../game/cwn/wastes/road-maps.ts';
import { acceptContract, buyRemoteLink, sellPaydata } from '../../game/cwn/wastes/paydata.ts';
import { busy, priceHere, siteHere } from '../../game/cwn/wastes/sites.ts';
import { refuel, type Payment } from '../../game/cwn/wastes/travel.ts';
import { rigDesign, type WastesContext } from '../../game/cwn/wastes/world.ts';
import { rigCar } from '../../render/chase-view.ts';
import { GateNineScene } from './GateNineScene.tsx';
import { servicesOf } from '../../render/wastes-info.ts';
import type { Rng } from '../../rules/rng.ts';
import { dollars } from './data.ts';
import { DocPanel } from './DocPanel.tsx';
import { RecruitPanel } from './RecruitPanel.tsx';
import { TradePanel } from './TradePanel.tsx';
import { RoadLog } from './RoadLog.tsx';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

/**
 * A town or gate the rig is at (Sam's call, phase 9b): fuel, the trade post, the street doc, and
 * operators from the roster joining the crew.
 */
export function TownScreen(props: {
  ctx: WastesContext;
  world: WastesWorld;
  play: Play;
  message: string | null;
  operators: readonly Operator[];
}) {
  const { ctx, world, play } = props;
  const [pay, setPay] = useState<Payment>('bullets');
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
  const here = siteHere(ctx, world);
  if (!here) return null;
  const design = rigDesign(ctx, world);
  const job = ctx.content.contract;
  const file = world.stash.paydata.findIndex((p) => p.site === job.source);
  const mapPayments: Payment[] = here.services.credits
    ? ['bullets', 'scrap', 'credits']
    : ['bullets', 'scrap'];
  return (
    <section class="wastes-pages" aria-label="Town services" tabIndex={0}>
      <section class="sheet" aria-label={here.name}>
        <h2 class={here.id === 'gate-nine' ? 'gate-nine-heading' : undefined}>
          {here.id === 'gate-nine' && (
            <GateNineScene
              art={rigCar(ctx, design).art}
              ram={design.fittings.includes('ram-plate')}
            />
          )}
          <span>{here.name}</span>
        </h2>
        <p class="hint">{servicesOf(here).join(' · ') || 'Nothing for sale here.'}</p>
        {here.services.workshop && (
          <p class="hint">
            Build and strip the rig's mods on the Crew and rig page while you're here.
          </p>
        )}
        {here.services.fuel && (
          <div class="actions">
            <button type="button" onClick={() => play((w) => refuel(ctx, w, pay))}>
              Fill up
            </button>
            <select
              aria-label="Pay in"
              value={pay}
              onChange={(e) => setPay((e.target as HTMLSelectElement).value as Payment)}
            >
              <option value="bullets">bullets</option>
              <option value="scrap">scrap</option>
              {here.services.credits && <option value="credits">credits</option>}
            </select>
          </div>
        )}
        {roadMap && mapPrice !== null && (
          <div role="group" aria-label="Road map">
            <h3>Road map to {roadMap.destination.name}</h3>
            <div class="actions">
              {mapPayments.map((payment) => (
                <button
                  type="button"
                  key={payment}
                  onClick={() => play((w) => buyRoadMap(ctx, w, roadMap.destination.id, payment))}
                >
                  Buy for{' '}
                  {payment === 'credits'
                    ? `${dollars(mapPrice)} credits`
                    : `${Math.ceil(mapPrice / ctx.content.currency[payment === 'bullets' ? 'bullet' : 'scrap'])} ${payment}`}
                </button>
              ))}
            </div>
          </div>
        )}
        {props.message && (
          <p class="error" role="alert">
            {props.message}
          </p>
        )}
      </section>
      {here.id === job.issuer && (
        <section class="sheet" aria-label="Contract">
          <h2>{job.name}</h2>
          {world.contract === 'completed' ? (
            <>
              <p>{job.completion}</p>
              <button type="button" onClick={() => play((w) => buyRemoteLink(ctx, w, 'credits'))}>
                Buy a remote link kit (
                {dollars(priceHere(ctx, world, ctx.networks.rules.remoteLinkCost))} credits)
              </button>
              <p class="hint">
                Visit Hacking under Crew and rig for programs or to pay for a kit in scrap.
              </p>
            </>
          ) : (
            <>
              <p>{job.briefing}</p>
              {world.contract === 'available' ? (
                <button onClick={() => play((w) => acceptContract(ctx, w))}>Accept contract</button>
              ) : file >= 0 ? (
                <button onClick={() => play((w) => sellPaydata(ctx, w, file, 'credits'))}>
                  Deliver datafile for{' '}
                  {dollars(
                    (world.stash.paydata[file] as WastesWorld['stash']['paydata'][number]).value,
                  )}
                </button>
              ) : (
                <p>Waiting for the datafile.</p>
              )}
            </>
          )}
        </section>
      )}
      {here.services.trade && <TradePanel ctx={ctx} world={world} play={play} />}
      <DocPanel ctx={ctx} world={world} play={play} />
      <RecruitPanel ctx={ctx} world={world} operators={props.operators} play={play} />
      <RoadLog world={world} lines={6} />
    </section>
  );
}
