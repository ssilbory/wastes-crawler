import type { Operator, WastesWorld } from '../../data/schemas/cwn/index.ts';
import { equip } from '../../game/cwn/wastes/inventory.ts';
import { elsewhere } from '../../game/cwn/wastes/party.ts';
import { busy } from '../../game/cwn/wastes/sites.ts';
import { gearRows } from '../../render/sheet-rows.ts';
import type { Act } from './CharacterDialog.tsx';
import { dollars, wastesCtx as ctx } from './data.ts';
import { InventoryTile, itemIcon } from './InventoryTile.tsx';
import { ListDetail, lines } from '../ListDetail.tsx';

/** What an operator wears, has plugged in, and carries. */
export function SheetGear(props: { operator: Operator; world: WastesWorld; act: Act }) {
  const { operator: o, world, act } = props;
  const rows = gearRows(ctx, world, o);
  const on = (kind: 'armor' | 'deck') => rows.some((r) => r.active && r.item.kind === kind);
  return (
    <section class="wastes-panel" aria-label="Inventory">
      <p class="sheet-head">
        {dollars(o.cash)}
        {!on('armor') && ' · No armor worn'}
        {!on('deck') && rows.some((r) => r.item.kind === 'deck') && ' · No active deck'}
      </p>
      <ListDetail
        label="Gear"
        items={rows}
        row={(r) => (
          <span class="gear-name">
            <InventoryTile icon={itemIcon(r.item)} />
            <span>{r.line}</span>
          </span>
        )}
        empty="Empty pack."
        note={
          busy(world)
            ? 'Change equipment at the rig between encounters.'
            : elsewhere(world, o.id)
              ? `${elsewhere(world, o.id)}: nothing can change hands until you meet.`
              : 'Buy and sell gear at a trade post.'
        }
        text={(r) => lines(r.text)}
        actions={({ name, equip: e }) =>
          e && (
            <button
              type="button"
              aria-label={`${e.label} ${name}`}
              onClick={() =>
                act((w) => equip(ctx, w, o.id, e.kind, e.id, e.serial), `${e.label}: ${name}.`)
              }
            >
              {e.label}
            </button>
          )
        }
      />
    </section>
  );
}
