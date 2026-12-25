import { releaseMount, releaseProblem } from '../../game/world/mounts.ts';
import type { World } from '../../game/world/types.ts';
import { animalGroups } from '../../render/mounts-view.ts';
import { data } from '../builder/data.ts';
import { ConfirmButton } from '../confirm.tsx';
import { MountCards } from './MountCards.tsx';

/** The party's mounts and pack beasts, and who rides them (docs/rules-adaptation.md, Mounts). */
export function MountsPanel(props: { world: World; onChange: () => void }) {
  const w = props.world;
  if (animalGroups(w, data).length === 0) return null;
  return (
    <MountCards
      world={w}
      label="Mounts"
      heading={<h2>Mounts</h2>}
      empty=""
      parting={(a, run) => (
        <ConfirmButton
          label={`Set loose ${a.name}`}
          confirm={`Set ${a.name} loose for good`}
          // Refused at once, with the reason, when it would be anyway.
          ask={releaseProblem(w, a.id) === null}
          onConfirm={() => run(() => releaseMount(w, data, a.id))}
        >
          Set loose
        </ConfirmButton>
      )}
      onChange={props.onChange}
    />
  );
}
