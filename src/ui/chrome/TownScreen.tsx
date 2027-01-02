import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { Operator, WastesWorld } from '../../data/schemas/cwn/index.ts';
import { docHere } from '../../game/cwn/wastes/doc.ts';
import { siteHere } from '../../game/cwn/wastes/sites.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { townTabs, type TownTab } from '../../render/campaign-view.ts';
import type { Rng } from '../../rules/rng.ts';
import { CampLeadsPanel } from './CampLeadsPanel.tsx';
import { DocPanel } from './DocPanel.tsx';
import { onPhone, useFightLayout } from '../fight-layout.ts';
import { GuardsPanel } from './GuardsPanel.tsx';
import { JobBoard } from './JobBoard.tsx';
import { RecruitPanel } from './RecruitPanel.tsx';
import { EMPTY_FUEL_FORMS, TownServices } from './TownServices.tsx';
import { TradePanel } from './TradePanel.tsx';
import { WastesPage } from './WastesPage.tsx';
import type { OpenSheet } from './CharacterDialog.tsx';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

/**
 * A town or gate the crew is at (Sam's call, phase 9b): the town, its fuel, and its road map to one
 * side, or in a tab of their own on a phone, and jobs, the trade post, the street doc, guards for
 * hire, leads to raider camps, and operators from the roster in tabs.
 */
export function TownScreen(props: {
  ctx: WastesContext;
  world: WastesWorld;
  play: Play;
  message: string | null;
  operators: readonly Operator[];
  onCharacter: OpenSheet;
  onCreate: (() => void) | null;
  onLeave: () => void;
}) {
  const { ctx, world, play, operators } = props;
  const phone = onPhone(useFightLayout());
  const [tab, setTab] = useState<TownTab>('town');
  const [fuel, setFuel] = useState(EMPTY_FUEL_FORMS);
  const here = siteHere(ctx, world);
  if (!here) return null;
  const doc = docHere(ctx, world);
  const parts = { ctx, world, play };
  const town = (
    <TownServices {...parts} here={here} fuel={fuel} onFuel={setFuel} onLeave={props.onLeave} />
  );
  const panels: Record<TownTab, () => ComponentChildren> = {
    town: () => town,
    jobs: () => <JobBoard {...parts} />,
    trade: () => <TradePanel {...parts} onCharacter={props.onCharacter} />,
    doc: () => doc && <DocPanel {...parts} doc={doc} />,
    guards: () => <GuardsPanel {...parts} />,
    leads: () => <CampLeadsPanel {...parts} />,
    recruit: () => <RecruitPanel {...parts} operators={operators} onCreate={props.onCreate} />,
  };
  const tabs = townTabs(ctx, world, operators.length);
  return (
    <WastesPage
      label="Town services"
      side={!phone && town}
      tabs={phone ? [{ key: 'town', label: 'Town', due: null }, ...tabs] : tabs}
      tab={tab}
      onTab={setTab}
      panel={(key) => panels[key]()}
      world={world}
      message={props.message}
    />
  );
}
