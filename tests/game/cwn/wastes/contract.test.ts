import { it, expect } from 'vitest';
import { createRng } from '../../../../src/rules/rng.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import {
  acceptContract,
  buyRemoteLink,
  sellPaydata,
} from '../../../../src/game/cwn/wastes/paydata.ts';
import { parseWastesWorld, wastesWorldText } from '../../../../src/game/cwn/wastes/save.ts';
import {
  contractObjective,
  revealContractSource,
} from '../../../../src/game/cwn/wastes/contract.ts';
import { wastesCells } from '../../../../src/render/wastes-view.ts';
import { wastesHexInfo } from '../../../../src/render/wastes-info.ts';
import { priceHere } from '../../../../src/game/cwn/wastes/sites.ts';
import { ctx, operator } from './helpers.ts';

it('accepts at Gate Nine and pays once for a recovered transit file', () => {
  const op = operator('runner');
  const w = newWastesWorld(ctx, [op], createRng('contract'));
  w.over = true;
  expect(acceptContract(ctx, w)).toBe('the game is over');
  w.over = false;
  const gate = w.position;
  w.position = { col: 14, row: 12 };
  expect(acceptContract(ctx, w)).toContain('settlement');
  w.position = gate;
  expect(acceptContract(ctx, w)).toBeNull();
  expect(acceptContract(ctx, w)).toContain('already');
  w.stash.paydata = ['saint-agnes', 'transit-hub'].map((site) => ({
    site,
    holder: op.id,
    value: 500,
  }));
  expect(sellPaydata(ctx, w, 0, 'credits')).toBeNull();
  expect(w.contract).toBe('active');
  expect(buyRemoteLink(ctx, w, 'scrap')).toContain('no codesmith');
  expect(sellPaydata(ctx, w, 0, 'credits')).toBeNull();
  expect(w.crew[0]?.cash).toBe(op.cash + 1000);
  const restored = parseWastesWorld(wastesWorldText(w));
  if (!restored) throw new Error('failed to reload contract');
  expect(restored.contract).toBe('completed');
  const price = priceHere(ctx, restored, ctx.networks.rules.remoteLinkCost);
  const buyer = restored.crew[0];
  if (!buyer) throw new Error('missing crew after reload');
  buyer.cash = price;
  const kits = restored.stash.remoteLinks;
  expect(buyRemoteLink(ctx, restored, 'credits')).toBeNull();
  expect(restored.crew[0]?.cash).toBe(0);
  expect(restored.stash.remoteLinks).toBe(kits + 1);
  restored.position = { col: 14, row: 12 };
  expect(wastesHexInfo(ctx, restored, gate).lines).toContain('Codesmith');
  const fresh = newWastesWorld(ctx, [op], createRng('another crew'));
  expect(wastesHexInfo(ctx, fresh, gate).lines).not.toContain('Codesmith');
  expect(sellPaydata(ctx, w, 0, 'credits')).toBe('no such paydata');
  expect(acceptContract(ctx, w)).toContain('already');
});

it('marks only the objective hex, switches it for delivery and restores missing chart data', () => {
  const w = newWastesWorld(ctx, [operator('runner')], createRng('contract markers'));
  const targets = () => wastesCells(w, ctx.content, [], null, 18).filter((cell) => cell.quest);
  const explored = structuredClone(w.explored);
  revealContractSource(ctx.content, w);
  expect(w.explored).toEqual(explored);
  expect(targets()).toEqual([]);
  expect(acceptContract(ctx, w)).toBeNull();
  expect(w.explored[w.map]).toEqual([...(explored[w.map] ?? []), '12,7']);
  expect(targets().map((c) => [c.key, c.site, c.questName])).toEqual([
    ['12,7', 'Old Transit Hub', 'Transit records'],
  ]);
  expect(wastesHexInfo(ctx, w, { col: 12, row: 7 }).title).toBe('Old Transit Hub');
  w.explored = {};
  revealContractSource(ctx.content, w);
  revealContractSource(ctx.content, w);
  expect(w.explored[w.map]).toEqual(['12,7']);
  w.stash.paydata.push({ site: 'transit-hub', holder: 'runner', value: 500 });
  w.explored[w.map] = ['12,7', '2,12'];
  expect(targets().map((c) => c.site)).toEqual(['Gate Nine']);
  expect(targets().map((c) => c.key)).toEqual(['2,12']);
  const unrelated = {
    ...ctx.content,
    maps: ctx.content.maps.map((map) => ({ ...map, sites: [] })),
  };
  expect(contractObjective(unrelated, w)?.place).toBeNull();
  revealContractSource(unrelated, w);
  expect(w.explored[w.map]).toEqual(['12,7', '2,12']);
  w.map = 'dead-suburbs';
  expect(targets()).toEqual([]);
  w.contract = 'completed';
  expect(contractObjective(ctx.content, w)).toBeNull();
});
