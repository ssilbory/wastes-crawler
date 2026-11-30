// vendor/cwn-srd/: 3.7.0 Cyberdecks, 4.3.3 Program Subjects, 4.3.4 Program Verbs, 4.4.1 Demons,
// 4.4.2 Watchdogs, and 4.5.0 Network Servers.
import type {
  Cyberdeck,
  Demon,
  NetworkServer,
  ProgramSubject,
  ProgramVerb,
  SubjectType,
  Watchdog,
} from '../../../src/data/schemas/cwn/index.ts';
import { slug } from '../markdown.ts';
import { namedLines, parseAmount, squash, type CwnText } from './text.ts';

const money = (text: string) => parseAmount(text.replace(/^\$/, ''));
const describer = (where: string, lines: string[]) => {
  const texts = new Map(namedLines(lines).map((n) => [n.name, n.text]));
  return (name: string) => {
    const found = texts.get(name);
    if (!found) throw new Error(`${where}: no text for ${name}`);
    return found;
  };
};

const DECK_ROW = /^(.+?) (\$[\d,]+) (\d+) (\d+) (\d+) (\d+) (\d+)$/;

export function extractCyberdecks(text: CwnText): Cyberdeck[] {
  return text.section('3.7.0').flatMap((raw): Cyberdeck[] => {
    const m = DECK_ROW.exec(squash(raw));
    if (!m) return [];
    const [, name, cost, access, memory, shielding, cpu, enc] = m as unknown as string[];
    return [
      {
        id: slug(name as string),
        name: name as string,
        source: { section: '3.7.0' },
        cost: money(cost as string),
        access: Number(access),
        memory: Number(memory),
        shielding: Number(shielding),
        cpu: Number(cpu),
        encumbrance: Number(enc),
      },
    ];
  });
}

const TYPES: Record<string, SubjectType> = {
  Avatar: 'avatar',
  Data: 'data',
  Device: 'device',
  Cyber: 'cyber',
  Program: 'program',
};
const SUBJECT_ROW = /^(.+?) (\$[\d,]+) (Avatar|Data|Device|Cyber|Program)$/;

export function extractProgramSubjects(text: CwnText): ProgramSubject[] {
  const lines = text.section('4.3.3');
  const describe = describer('4.3.3', lines);
  return lines.flatMap((raw): ProgramSubject[] => {
    const m = SUBJECT_ROW.exec(squash(raw));
    if (!m) return [];
    const [, name, cost, type] = m as unknown as string[];
    return [
      {
        id: slug(name as string),
        name: name as string,
        source: { section: '4.3.3' },
        cost: money(cost as string),
        type: TYPES[type as string] as SubjectType,
        text: describe(name as string),
      },
    ];
  });
}

const VERB_ROW = /^(\w+) (\$[\d,]+) ([A-Za-z/]+) (\d)(\*?) ([+-]\d|N\/A)$/;

export function extractProgramVerbs(text: CwnText): ProgramVerb[] {
  const lines = text.section('4.3.4');
  const describe = describer('4.3.4', lines);
  return lines.flatMap((raw): ProgramVerb[] => {
    const m = VERB_ROW.exec(squash(raw));
    if (!m) return [];
    const [, name, cost, targets, access, star, mod] = m as unknown as string[];
    return [
      {
        id: slug(name as string),
        name: name as string,
        source: { section: '4.3.4' },
        cost: money(cost as string),
        targets: (targets as string).split('/').map((t) => {
          const type = TYPES[t];
          if (!type) throw new Error(`4.3.4: unknown target ${t}`);
          return type;
        }),
        access: Number(access),
        immediate: star === '*',
        checkMod: mod === 'N/A' ? null : Number(mod),
        text: describe(name as string),
      },
    ];
  });
}

const DEMON_ROW = /^(\w+) (\$[\d,]+) (\d+) (\d+) \+(\d+)$/;

export function extractDemons(text: CwnText): Demon[] {
  return text.section('4.4.1').flatMap((raw): Demon[] => {
    const m = DEMON_ROW.exec(squash(raw));
    if (!m) return [];
    const [, name, cost, lines, hp, skill] = m as unknown as string[];
    return [
      {
        id: slug(name as string),
        name: name as string,
        source: { section: '4.4.1' },
        cost: money(cost as string),
        lines: Number(lines),
        hp: Number(hp),
        skill: Number(skill),
      },
    ];
  });
}

const WATCHDOG_ROW = /^(.+?) \((\d+) HD\) Level-(\d) ([+-]\d) (\$[\d,]+|N\/A)$/;

export function extractWatchdogs(text: CwnText): Watchdog[] {
  return text.section('4.4.2').flatMap((raw): Watchdog[] => {
    const m = WATCHDOG_ROW.exec(squash(raw));
    if (!m) return [];
    const [, name, hd, program, int, salary] = m as unknown as string[];
    return [
      {
        id: slug(name as string),
        name: name as string,
        source: { section: '4.4.2' },
        hitDice: Number(hd),
        program: Number(program),
        int: Number(int),
        salary: salary === 'N/A' ? null : money(salary as string),
      },
    ];
  });
}

const SERVER_ROW = /^(\w+) (\$[\d,]+[KM]?) (\d+) (\d+) (\d+)(?: \((\d+)\))?$/;

export function extractServers(text: CwnText): NetworkServer[] {
  return text.section('4.5.0').flatMap((raw): NetworkServer[] => {
    const m = SERVER_ROW.exec(squash(raw));
    if (!m) return [];
    const [, name, cost, nodes, barriers, demons, perNode] = m as unknown as (string | undefined)[];
    return [
      {
        id: slug(name as string),
        name: name as string,
        source: { section: '4.5.0' },
        cost: money(cost as string),
        nodes: Number(nodes),
        barriers: Number(barriers),
        demons: Number(demons),
        demonsPerNode: perNode === undefined ? 0 : Number(perNode),
      },
    ];
  });
}
