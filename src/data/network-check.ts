// Problems with data/content/chrome/networks.json: networks for crawl sites that don't exist (or
// twice), and servers, Demons, and watchdogs the SRD doesn't have.
import type { CrawlContent, CwnData, NetworkContent } from './schemas/cwn/index.ts';

export function networkProblems(cwn: CwnData, c: CrawlContent, n: NetworkContent): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const net of n.networks) {
    const at = `networks/${net.site}`;
    if (!c.sites.some((s) => s.id === net.site)) problems.push(`${at}: unknown crawl site`);
    if (seen.has(net.site)) problems.push(`${at}: listed twice`);
    seen.add(net.site);
    const server = cwn.servers.find((s) => s.id === net.server);
    if (!server) problems.push(`${at}: unknown server ${net.server}`);
    for (const d of net.demons)
      if (!cwn.demons.some((x) => x.id === d.demon))
        problems.push(`${at}: unknown demon ${d.demon}`);
    if (server && net.demons.length > server.demons)
      problems.push(`${at}: ${server.name} runs ${server.demons} Demons at most`);
    if (net.watchdog && !cwn.watchdogs.some((x) => x.id === net.watchdog?.watchdog))
      problems.push(`${at}: unknown watchdog ${net.watchdog.watchdog}`);
    for (const d of net.demons) {
      const demon = cwn.demons.find((x) => x.id === d.demon);
      if (demon && d.lines.length > demon.lines)
        problems.push(`${at}: ${demon.name} follows ${demon.lines} command lines at most`);
    }
  }
  return problems;
}
