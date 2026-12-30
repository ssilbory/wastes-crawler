import { describe, expect, it } from 'vitest';
import type { Operator } from '../../src/data/schemas/cwn/index.ts';
import { quote } from '../../src/game/cwn/wastes/doc.ts';
import { garageRows } from '../../src/render/garage-rows.ts';
import { docRows } from '../../src/render/service-rows.ts';
import { dollars } from '../../src/render/money-text.ts';
import { inTown, shop, tech } from '../game/cwn/wastes/mod-helpers.ts';
import { tinyCtx } from '../game/cwn/wastes/helpers.ts';
import { townCtx } from '../game/cwn/wastes/town.ts';

// A shelf of three systems, so the rows are few.
const [tiny, ...others] = townCtx.content.maps;
const ctx = {
  ...townCtx,
  content: {
    ...townCtx.content,
    maps: [
      {
        ...(tiny as NonNullable<typeof tiny>),
        sites: (tiny?.sites ?? []).map((s) =>
          s.services.doc
            ? { ...s, services: { ...s.services, doc: { ...s.services.doc, cyberStock: 3 } } }
            : s,
        ),
      },
      ...others,
    ],
  },
};
const cyber: Operator['cyber'] = [
  { id: 'cranial-jack', complication: null, mods: [{ id: 'low-maintenance', days: 2 }] },
  { id: 'cybereyes', complication: 'itching' },
  { id: 'gone', complication: null },
];

describe('what a doc can do', () => {
  it('lists care, what could come out, and what could go in, with its price', () => {
    const w = inTown([tech('a', 1, { cyber }), tech('b', null)]);
    const [a, b] = w.crew as [Operator, Operator];
    w.cyberCare = { 'a:cranial-jack': { due: 1, malfunction: 'glitch' } };
    w.stash.implants = [{ id: 'gone-too' }, { id: 'cranial-jack' }];
    const rows = docRows(ctx, w, a);
    expect(rows.map((r) => r.does.kind)).toEqual([
      'therapy',
      'remove',
      'remove',
      'remove',
      'mods',
      'carried',
      ...['install', 'install', 'install'],
    ]);
    expect(rows[1]?.line).toBe('In a: Cranial Jack (Low Maintenance lapsed), malfunctioning');
    expect(rows[1]?.text[0]).toBe('Malfunctioning.');
    expect(rows[2]?.text[0]).toBe('Complication: itching.');
    expect(rows[3]).toMatchObject({ line: 'In a: gone', text: [] });
    const { fee } = quote(ctx, w, 'cranial-jack', true);
    expect(rows[5]?.line).toBe(`Carried: Cranial Jack · ${dollars(fee)}`);
    expect(rows[5]?.text[0]).toMatch(/^\$[\d,]+ surgery · difficulty \d+ · \d+ days$/);
    expect(rows[6]?.text[0]).toMatch(/^\$[\d,]+ \+ \$[\d,]+ surgery/);
    expect(docRows(ctx, w, b).map((r) => r.does.kind)).not.toContain('mods');
  });

  it('puts an infection first, then Frailty while there’s a try left', () => {
    const w = inTown([tech('a', 1), tech('b', null)]);
    const [a, b] = w.crew as [Operator, Operator];
    w.infected = ['a'];
    w.frail = [
      { id: 'a', tried: false },
      { id: 'b', tried: true },
    ];
    const kinds = (o: Operator) => docRows(ctx, w, o).map((r) => r.does.kind);
    expect(kinds(a).slice(0, 4)).toEqual(['infection', 'frailty', 'rest', 'therapy']);
    expect(kinds(b).slice(0, 2)).toEqual(['rest', 'therapy']);
  });
});

describe('what a garage can do', () => {
  it('says how each mod on the rig is kept up, then what could be built', () => {
    const w = shop([tech('a', 3, { skills: { drive: 3 } })]);
    w.rig.mods = [
      'augmented-armor',
      'engine-1',
      'chassis-1',
      'extra-seating',
      'gone',
      'upgraded-speed',
    ];
    w.rig.factory = ['engine-1'];
    w.rig.backlog = { 'augmented-armor': 1, 'chassis-1': 3 };
    const rows = garageRows(tinyCtx, w);
    const state = (key: string) => rows.find((r) => r.key === key)?.text[0];
    expect(state('on-augmented-armor-0')).toBe('not kept up for 1 day');
    expect(state('on-engine-1-1')).toBe('factory-fitted, no upkeep');
    expect(state('on-chassis-1-2')).toBe('not kept up for 3 days');
    expect(rows.find((r) => r.key.startsWith('on-gone'))).toMatchObject({ name: 'gone' });
    expect(rows.map((r) => r.text[0])).toContain('kept up');
    const build = rows.filter((r) => r.does.kind === 'build');
    expect(build.length).toBeGreaterThan(5);
    for (const r of build) expect(r.line.split(' · ')).toHaveLength(r.does.problem ? 3 : 2);
    expect(build.some((r) => r.does.problem)).toBe(true);
    const bare = shop([tech('a', 3, { skills: { drive: 3 } })]);
    const free = garageRows(tinyCtx, bare).find((r) => r.does.problem === null);
    expect(free?.line).toMatch(/^Build: .* · \$[\d,]+$/);
    w.crew = [tech('b', null)];
    w.rig.backlog = {};
    expect(garageRows(tinyCtx, w)[2]?.text[0]).toBe('no one to keep it up');
    w.position = { col: 2, row: 1 };
    expect(garageRows(tinyCtx, w).every((r) => r.does.kind === 'strip')).toBe(true);
  });

  it('says a strip in the wild is a night at camp, unless it can’t be done', () => {
    const w = shop([tech('a', 3)]);
    w.rig.mods = ['engine-1', 'engine-2'];
    w.rig.ace = { mod: 'extra-seating', driver: 'a' };
    const notes = () =>
      garageRows(tinyCtx, w).map((r) => r.text.some((t) => t.includes('Foes may come')));
    expect(notes()).not.toContain(true);
    w.position = { col: 2, row: 1 };
    expect(notes()).toEqual([false, true, true]);
  });

  it('says why a mod can’t be stripped off now', () => {
    const w = shop([tech('a', 3)]);
    w.rig.mods = ['engine-1', 'engine-2'];
    const problems = () =>
      garageRows(tinyCtx, w).flatMap((r) => (r.does.kind === 'strip' ? [r.does.problem] : []));
    expect(problems()).toEqual(['remove Engine II first', null]);
    w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    expect(problems()).toEqual(Array(2).fill('deal with the encounter first'));
  });

  it('gives an Ace Driver’s free mod a row to pick one, and one once it’s on', () => {
    const ace = tech('a', 1, { foci: [{ id: 'ace-driver', level: 2 }], skills: { drive: 1 } });
    const w = shop([ace]);
    expect(garageRows(tinyCtx, w).map((r) => r.does.kind)[0]).toBe('ace');
    w.rig.ace = { mod: 'chassis-1', driver: 'a' };
    expect(garageRows(tinyCtx, w)[0]).toMatchObject({
      line: 'On the rig: Chassis I · a’s free mod, no upkeep',
      does: { kind: 'strip-ace', problem: null },
    });
    w.rig.ace = { mod: 'gone', driver: 'someone' };
    expect(garageRows(tinyCtx, w)[0]).toMatchObject({
      name: 'gone',
      text: ['not working: its Ace Driver is gone', ''],
    });
  });
});
