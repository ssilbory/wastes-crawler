import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import type { VehicleRef } from '../../game/cwn/wastes/chassis.ts';
import type { Payment } from '../../game/cwn/wastes/money.ts';
import { sellPart } from '../../game/cwn/wastes/parts.ts';
import { fitPart, takeOffPart } from '../../game/cwn/wastes/refit.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { dollars } from '../../render/money-text.ts';
import { refitRows, type Change, type RefitRow } from '../../render/refit-rows.ts';
import type { Rng } from '../../rules/rng.ts';
import { ConfirmButton } from '../confirm.tsx';
import { cueDone } from '../sound.ts';
import { WarnButton } from '../WarnButton.tsx';
import { ListDetail, lines } from '../ListDetail.tsx';
import './refit.css';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

/** A vehicle's numbers as they are and as they would be. */
function Changes({ of }: { of: readonly Change[] }) {
  return (
    <dl class="refit-changes" aria-label="Before and after">
      {of.map(({ name, before, after, over }) => (
        <div key={name} class={over ? 'refit-over' : undefined}>
          <dt>{name}</dt>
          <dd>{before === after ? before : `${before} → ${after}`}</dd>
        </div>
      ))}
    </dl>
  );
}

const LABELS = { shelf: 'Buy and fit', parts: 'Fit' } as const;

/**
 * The fittings and mounted guns of the rig or a kept vehicle, changed at a garage (CWN 3.9.2,
 * 3.9.3; Refits), and the crew's spare parts, to fit or sell.
 */
export function RefitPanel(props: {
  ctx: WastesContext;
  world: WastesWorld;
  play: Play;
  pay: Payment;
  target: VehicleRef;
  /** Why nothing can be done here, when it's said over the list already. */
  said: string | null;
}) {
  const { ctx, world, play, pay, target, said } = props;
  const { days } = ctx.rules.vehicles.refit;
  const change = ({ does }: RefitRow) =>
    play((w, rng) =>
      does.kind === 'off'
        ? takeOffPart(ctx, w, does.part, rng, target)
        : cueDone(fitPart(ctx, w, does.part, does.from, pay, rng, target), 'coin'),
    );
  return (
    <ListDetail
      label="Fittings and guns"
      items={refitRows(ctx, world, target)}
      empty="No fittings or guns."
      note={`Each part takes ${days === 1 ? 'a day' : `${days} days`} to put on or take off, with no rent. What comes off is kept with the crew's parts, for any vehicle.`}
      text={(row) => (
        <>
          {row.does.problem && row.does.problem !== said && (
            <p class="hint">Can’t do it now: {row.does.problem}.</p>
          )}
          <Changes of={row.changes} />
          {lines(row.text)}
        </>
      )}
      actions={(row) => {
        const { does } = row;
        const sale = does.kind === 'fit' ? does.sale : null;
        const label =
          does.kind === 'off'
            ? 'Take it off'
            : typeof does.from === 'string'
              ? LABELS[does.from]
              : 'Mount it';
        return (
          <>
            <WarnButton
              key={row.key}
              heading={`${label}: ${row.name}`}
              warning={row.warning}
              ask={false}
              confirm={label}
              disabled={does.problem !== null}
              onConfirm={() => change(row)}
            >
              {label}
            </WarnButton>
            {sale && (
              <ConfirmButton
                key={`sell-${row.key}`}
                class="secondary"
                confirm={`Sell it for ${dollars(sale.price)}`}
                disabled={sale.problem !== null}
                title={sale.problem ?? undefined}
                onConfirm={() => play((w) => cueDone(sellPart(ctx, w, does.part), 'coin'))}
              >
                Sell · {dollars(sale.price)}
              </ConfirmButton>
            )}
          </>
        );
      }}
    />
  );
}
