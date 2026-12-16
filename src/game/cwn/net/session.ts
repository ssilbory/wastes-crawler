// Jacking in and out of a crawl site's network (vendor/cwn-srd/ 4.1.2, 4.2.4, 4.2.6), with Sam's
// calls in docs/rules-adaptation.md (Chrome Wastes: Networks, Remote links): a hacker jacked in by
// cable or wireless stays put when the crew walks on, and rejoins when it comes back or leaves the
// site; one jacked in through a dropped remote link walks on with it, -2 a level away, and the link
// must be picked up again before the crew leaves.
import type { NetSession, Operator, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { remotePenalty } from '../../../rules/cwn/cyberspace.ts';
import { linkPenalty, WIRELESS_PENALTY } from '../../../rules/cwn/hacking.ts';
import { cellKey } from '../../../rules/grid.ts';
import { deckOf, linkOf } from '../hacking.ts';
import { pack, party } from '../wastes/party.ts';
import { addLog, type WastesContext } from '../wastes/world.ts';
import { here, inSight, liveAt, lockKey, type Crawl } from '../crawl/levels.ts';
import { networkOf, nodesOf, SERVER, type NetNode } from './graph.ts';

const sameCell = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  a.x === b.x && a.y === b.y;

/** The node a cable from where the crew stands reaches: a terminal, a device here, the door ahead. */
function cableNode(ctx: WastesContext, w: WastesWorld): NetNode | null {
  const h = here(ctx, w);
  const nodes = nodesOf(ctx, h, h.crawl.level);
  if (liveAt(h, h.crawl.at).some((f) => f.kind === 'terminal'))
    return nodes.find((n) => n.key === SERVER) as NetNode;
  const device = nodes.find(
    (n) =>
      (n.kind === 'camera' || n.kind === 'sentry' || n.kind === 'safe') &&
      n.at &&
      sameCell(n.at, h.crawl.at),
  );
  if (device) return device;
  const door = `door:${lockKey(h.crawl.level, h.crawl.at, h.crawl.facing)}`;
  return nodes.find((n) => n.key === door) ?? null;
}

/** The devices a wireless link reaches: in a straight, open line, within range (4.1.2). */
export function wirelessNodes(ctx: WastesContext, w: WastesWorld): NetNode[] {
  const h = here(ctx, w);
  const sight = new Set(inSight(h, h.crawl.at, ctx.networks.rules.wirelessRange).map(cellKey));
  return nodesOf(ctx, h, h.crawl.level).filter(
    (n) => n.kind !== 'server' && n.at && sight.has(cellKey(n.at)),
  );
}

/**
 * Jacks an operator into the network: by cable where the crew stands, wireless to a device in
 * range (-2, no moving nodes), or by cable through a dropped remote link.
 */
export function jackIn(
  ctx: WastesContext,
  w: WastesWorld,
  operatorId: string,
  opts: { wireless: string | null; remote: boolean },
): string | null {
  const crawl = w.crawl;
  if (!crawl) return 'the crew isn’t in a site';
  if (crawl.fight) return 'deal with the foes first';
  if (w.net) return 'someone is already jacked in';
  const net = networkOf(ctx, crawl.site);
  if (!net) return 'this site has no network';
  const o = party(w).find((x) => x.id === operatorId);
  if (!o || crawl.hacker?.id === operatorId) return 'they aren’t with the crew';
  const deck = deckOf(ctx.data, o);
  if (!deck) return `${o.name} has no deck in use`;
  if (!linkOf(o)) return `${o.name} has no Cranial Jack or VR crown`;
  const node = opts.wireless
    ? (wirelessNodes(ctx, w).find((n) => n.key === opts.wireless) ?? null)
    : cableNode(ctx, w);
  if (!node)
    return opts.wireless ? 'that device is out of reach' : 'there’s nothing to jack into here';
  if (opts.remote && (opts.wireless || pack(w).remoteLinks < 1))
    return 'a remote link needs a cable and a kit';
  if (opts.remote) {
    pack(w).remoteLinks -= 1;
    crawl.link = { level: crawl.level, at: { ...crawl.at } };
  }
  w.net = {
    site: crawl.site,
    level: crawl.level,
    hacker: o.id,
    node: node.key,
    via: opts.wireless ? 'wireless' : opts.remote ? 'remote' : 'cable',
    jack: { level: crawl.level, at: { ...crawl.at } },
    round: 1,
    main: false,
    move: false,
    free: false,
    shield: deck.shielding,
    running: [],
    outUntil: null,
    log: [],
  };
  addLog(w, `${o.name} jacks into the network at the ${node.name.toLowerCase()}.`);
  return null;
}

/** Jacks out; running programs end (4.1.2). A dropped remote link stays where it is. */
export function jackOut(w: WastesWorld): string | null {
  if (!w.net) return 'no one is jacked in';
  const o = w.crew.find((x) => x.id === w.net?.hacker) as Operator;
  w.net = null;
  addLog(w, `${o.name} jacks out.`);
  return null;
}

/** The hacker's penalties: a VR crown, a wireless link, levels away from a remote link. */
export function hackerPenalty(w: WastesWorld, s: NetSession, o: Operator): number {
  const link = linkOf(o) ?? 'cranial-jack';
  const away = s.via === 'remote' ? (w.crawl as Crawl).level - s.jack.level : 0;
  return (
    linkPenalty(link, false) + (s.via === 'wireless' ? WIRELESS_PENALTY : 0) + remotePenalty(away)
  );
}

/** Why the crew can't step away: a hacker jacked in by cable or wireless with no one else to go. */
export function tiedToJack(w: WastesWorld): string | null {
  const s = w.net;
  const here = party(w);
  if (!s || s.via === 'remote' || w.crawl?.hacker || here.some((o) => o.id !== s.hacker))
    return null;
  return `${(here[0] as Operator).name} is jacked in: jack out first`;
}

/** Before the crew steps away: a hacker jacked in by cable or wireless stays behind. */
export function leaveHackerBehind(w: WastesWorld): void {
  const crawl = w.crawl;
  if (!crawl || !w.net || w.net.via === 'remote' || crawl.hacker) return;
  crawl.hacker = { id: w.net.hacker, level: crawl.level, at: { ...crawl.at } };
  addLog(
    w,
    `${(w.crew.find((o) => o.id === w.net?.hacker) as Operator).name} stays behind, jacked in.`,
  );
}

/** After the crew steps: walking back to a hacker left behind brings them along again. */
export function rejoinHacker(w: WastesWorld): void {
  const crawl = w.crawl as Crawl;
  const left = crawl.hacker;
  if (!left || left.level !== crawl.level || !sameCell(left.at, crawl.at)) return;
  crawl.hacker = null;
  addLog(w, `The crew is back with ${(w.crew.find((o) => o.id === left.id) as Operator).name}.`);
}

/** Picks the dropped remote link back up; whoever was hacking through it is cut off. */
export function pickUpLink(w: WastesWorld): string | null {
  const crawl = w.crawl;
  const link = crawl?.link;
  if (!crawl || !link || link.level !== crawl.level || !sameCell(link.at, crawl.at))
    return 'there’s no remote link here';
  if (w.net?.via === 'remote') jackOut(w);
  crawl.link = null;
  pack(w).remoteLinks += 1;
  addLog(w, 'The crew picks the remote link back up.');
  return null;
}

/** Leaving the site: the hacker comes along, jacked out; a remote link left behind is lost. */
export function leaveNetwork(w: WastesWorld): void {
  if (w.net) jackOut(w);
  const crawl = w.crawl as Crawl;
  if (crawl.link) addLog(w, 'The remote link is left behind, and lost.');
  crawl.link = null;
  crawl.hacker = null;
}
