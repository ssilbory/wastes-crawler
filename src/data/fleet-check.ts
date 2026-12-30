// Problems with the vehicles garages sell (data/content/chrome/wastes.json, `fleet`): unknown or
// repeated models, and restricted ones, which aren't sold openly
// (vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt 3.9.0).
import type { CwnData, WastesContent } from './schemas/cwn/index.ts';

export function fleetProblems(cwn: CwnData, { fleet }: Pick<WastesContent, 'fleet'>): string[] {
  const { models } = fleet;
  return [...new Set(models)].flatMap((id) => {
    const model = cwn.vehicles.find((v) => v.id === id);
    return [
      ...(models.filter((m) => m === id).length > 1 ? [`fleet: ${id} is listed twice`] : []),
      ...(model ? [] : [`fleet: unknown vehicle ${id}`]),
      ...(model?.restricted ? [`fleet: ${id} isn't sold openly`] : []),
    ];
  });
}
