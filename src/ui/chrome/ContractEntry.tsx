import { contractObjective } from '../../game/cwn/wastes/contract.ts';
import { hexKey } from '../../rules/hex.ts';
import type { WastesContent, WastesWorld } from '../../data/schemas/cwn/index.ts';

/** The accepted job and its current objective, shared by Contracts and the map's leads. */
export function ContractEntry(props: { content: WastesContent; world: WastesWorld }) {
  const { content, world } = props;
  const job = content.contract;
  if (world.contract === 'available') return <p>No contracts accepted.</p>;
  const objective = contractObjective(content, world);
  const place = objective?.place;
  return (
    <>
      <h3>{job.name}</h3>
      <p>{!objective ? 'Completed' : objective.deliver ? 'Ready to deliver' : 'In progress'}</p>
      <p>{objective?.text ?? job.completion}</p>
      {place && (
        <p>
          {place.site.name} · {place.map.name} ({hexKey(place.site)})
        </p>
      )}
    </>
  );
}
