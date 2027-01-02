import type { MissionGiver, RaiserKind } from '../../data/schemas/index.ts';
import { isInstitutionId } from '../../game/world/institution-projects.ts';
import { shrineHere } from '../../game/world/prayer.ts';
import { RAISING_MARK } from '../../game/world/raised.ts';
import {
  cureFrail,
  cureSickness,
  healerHeal,
  innListed,
  raiseDead,
  raiseListed,
  raiserHere,
  stayAtInn,
  type TownResult,
} from '../../game/world/services.ts';
import { besieged } from '../../game/world/siege-state.ts';
import { allyHosts, waitForSiege } from '../../game/world/siege-wait.ts';
import { priceHere, townHere } from '../../game/world/town-prices.ts';
import type { World } from '../../game/world/types.ts';
import { patientRows, type Cure } from '../../render/people-rows.ts';
import { subTabs } from '../../render/town-tabs.ts';
import { crowns } from '../../render/town-view.ts';
import { data } from '../builder/data.ts';
import { lines, ListDetail } from '../ListDetail.tsx';
import { PerformForm, PrayerForm } from './SkillServices.tsx';
import { TabPanels, TownPages, TownPanel } from './TabPanels.tsx';
import type { Act } from './TownScreen.tsx';

/** Where each kind of raiser works (Phase 14d adds the Blood Priest temple). */
const RAISER_PLACE = { crypt: 'Crypt', mortuary: 'Mortuary', temple: 'Temple' } as const;

const CURES: Record<Cure, (w: World, id: string) => TownResult> = {
  heal: (w, id) => healerHeal(w, data, id),
  frail: (w, id) => cureFrail(w, data, id),
  poison: (w, id) => cureSickness(w, data, id, 'poison'),
  disease: (w, id) => cureSickness(w, data, id, 'disease'),
};

/** The inn, healer, and raisers; a held settlement (Phase 23b) keeps only its inn. */
export function ServicesTab(props: { world: World; act: Act; held?: boolean }) {
  const { world: w, act } = props;
  const raiser = raiserHere(w, data);
  const shrine = shrineHere(w, data);
  const open = !props.held;
  return (
    <TabPanels
      id="services"
      label="At the inn and the healer's"
      tabs={subTabs({
        inn: 'Inn',
        healer: open && 'Healer',
        raiser: open && raiser !== undefined && RAISER_PLACE[raiser.raises ?? 'mortuary'],
        shrine:
          open &&
          shrine !== raiser &&
          shrine !== undefined &&
          RAISER_PLACE[shrine.raises ?? 'temple'],
      })}
      panel={(key) =>
        ({
          inn: () => <Inn world={w} act={act} />,
          healer: () => (
            <TownPanel label="Healer">
              <ListDetail
                label="The party"
                items={patientRows(w, data)}
                text={(i) => lines([i.text])}
                actions={(i) =>
                  i.cures.map(({ cure, label, price }) => (
                    <button
                      key={cure}
                      type="button"
                      onClick={() => act(() => CURES[cure](w, i.key))}
                    >
                      {label} ({crowns(price)})
                    </button>
                  ))
                }
              />
            </TownPanel>
          ),
          raiser: () =>
            raiser && <Raiser world={w} act={act} raiser={raiser} shrine={shrine === raiser} />,
          shrine: () =>
            shrine && (
              <TownPages label={RAISER_PLACE[shrine.raises ?? 'temple']}>
                <PrayerForm world={w} act={act} />
              </TownPages>
            ),
        })[key]()
      }
    />
  );
}

function Inn(props: { world: World; act: Act }) {
  const { world: w, act } = props;
  // Waiting for a siege as the ally's guests (Phase 23c).
  const waitable = allyHosts(w, data) && !besieged(w, townHere(w, data).id);
  return (
    <TownPages
      label="Inn"
      foot={
        <button type="button" onClick={() => act(() => stayAtInn(w, data))}>
          Stay the night ({crowns(priceHere(w, data, innListed(w, data)))})
        </button>
      }
    >
      <p class="hint">
        A night's rest heals, clears strain and Broken, and restocks the rations. The party wakes
        the next morning.
      </p>
      {waitable && (
        <>
          <p class="hint">
            The Free Settlements put the party up free while it waits for a siege, its crafters
            working, until a siege or other news of them comes, or a month turns.
          </p>
          <div class="button-lines">
            <button type="button" onClick={() => act(() => waitForSiege(w, data))}>
              Wait for a siege (free)
            </button>
          </div>
        </>
      )}
      <PerformForm world={w} act={act} />
    </TownPages>
  );
}

function Raiser(props: { world: World; act: Act; raiser: MissionGiver; shrine: boolean }) {
  const { world: w, act, raiser } = props;
  const kind = raiser.raises as RaiserKind;
  const dead = w.members.filter((m) => m.dead);
  return (
    <TownPages label={RAISER_PLACE[kind]}>
      <p class="hint">{raiser.text}</p>
      <p class="hint">{RAISING_MARK[kind]}</p>
      {props.shrine && <PrayerForm world={w} act={act} />}
      {dead.length === 0 && <p class="hint">No one in the party is dead.</p>}
      <div class="button-lines">
        {dead.map((m) => (
          <button key={m.id} type="button" onClick={() => act(() => raiseDead(w, data, m.id))}>
            Raise {m.character.name} (
            {crowns(priceHere(w, data, raiseListed(data, m, kind, isInstitutionId(raiser.id))))})
          </button>
        ))}
      </div>
    </TownPages>
  );
}
