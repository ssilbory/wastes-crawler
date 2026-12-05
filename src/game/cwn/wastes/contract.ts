// Sam's contract map ruling in docs/rules-adaptation.md, Gate Nine. The job uses the Copy File
// action in vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt, 4.2.6.
import type { WastesContent, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { hexKey } from '../../../rules/hex.ts';

function contractPlace(content: WastesContent, end: 'source' | 'issuer') {
  for (const map of content.maps) {
    const site = map.sites.find((s) =>
      end === 'source' ? s.crawl === content.contract.source : s.id === content.contract.issuer,
    );
    if (site) return { map, site };
  }
  return null;
}

/** Acceptance gives the crew the recovery site's hex, including in saves made before it was marked. */
export function revealContractSource(content: WastesContent, w: WastesWorld) {
  if (w.contract === 'available') return;
  const place = contractPlace(content, 'source');
  if (!place) return;
  const known = (w.explored[place.map.id] ??= []);
  const key = hexKey(place.site);
  if (!known.includes(key)) known.push(key);
}

/** The journal and map point at the same step, even if the crew sold its file elsewhere. */
export function contractObjective(content: WastesContent, w: WastesWorld) {
  if (w.contract !== 'active') return null;
  const deliver = w.stash.paydata.some((p) => p.site === content.contract.source);
  return {
    deliver,
    place: contractPlace(content, deliver ? 'issuer' : 'source'),
    text: deliver ? content.contract.delivery : content.contract.briefing,
  };
}
