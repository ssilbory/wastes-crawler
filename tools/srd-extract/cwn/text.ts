import { readFileSync } from 'node:fs';
import { z } from 'zod';
import type { Dice } from '../../../src/data/schemas/index.ts';
import { parseDice } from '../parse-values.ts';

/** A numbered heading such as "2.4.6 Damage, Trauma, and Shock" or "2.4.6.3 Trauma". */
const HEADING = /^(\d+\.\d+\.\d+(?:\.\d+)?)\s+\S/;

/**
 * A fix to the CWN SRD text, applied in memory (vendor/ stays untouched): the exact text, its
 * replacement, and the page of the official PDF with the right text (null until checked).
 */
export const CwnErratumSchema = z.strictObject({
  find: z.string().min(1),
  replace: z.string(),
  pdfPage: z.int().positive().nullable(),
  note: z.string().min(1),
});
export type CwnErratum = z.infer<typeof CwnErratumSchema>;

/** Applies errata to the text; each must match exactly once. */
export function applyCwnErrata(text: string, errata: readonly CwnErratum[]): string {
  let out = text.replace(/\r\n/g, '\n');
  for (const e of errata) {
    const count = out.split(e.find).length - 1;
    if (count !== 1) throw new Error(`CWN erratum matches ${count} times, expected 1: "${e.find}"`);
    out = out.replace(e.find, () => e.replace);
  }
  return out;
}

/** The CWN SRD's plain-text release, read by numbered section. */
export class CwnText {
  readonly lines: string[];

  constructor(text: string) {
    this.lines = text.replace(/\r\n/g, '\n').split('\n');
  }

  static read(path: string, errata: readonly CwnErratum[] = []): CwnText {
    return new CwnText(applyCwnErrata(readFileSync(path, 'utf8'), errata));
  }

  /** The lines under a heading, through its subsections, up to the next heading outside it. */
  section(num: string): string[] {
    const start = this.lines.findIndex((l) => HEADING.exec(l)?.[1] === num);
    if (start < 0) throw new Error(`no section ${num}`);
    const prefix = num.replace(/(\.0)+$/, '') + '.';
    const out: string[] = [];
    for (const line of this.lines.slice(start + 1)) {
      const h = HEADING.exec(line)?.[1];
      if (h !== undefined && !h.startsWith(prefix)) break;
      out.push(line);
    }
    return out;
  }
}

/** A table row with its tabs and runs of spaces collapsed to single spaces. */
export function squash(line: string): string {
  return line.replace(/[\t ]+/g, ' ').trim();
}

/** "Name: text" lines, in order. Lines that don't open with a short name are skipped. */
export function namedLines(lines: string[]): { name: string; text: string }[] {
  const out: { name: string; text: string }[] = [];
  for (const line of lines) {
    const m = /^([A-Z][\w’'/ -]{1,40}):\s+(.+)$/.exec(line.trim());
    if (m?.[1] && m[2]) out.push({ name: m[1].trim(), text: m[2].trim() });
  }
  return out;
}

/** "10/80", "1,000/2,000", "1K/2K" to meters. */
export function parseRange(text: string): { normal: number; max: number } | null {
  if (text === '-') return null;
  const [normal, max] = text.split('/').map(parseAmount);
  if (normal === undefined || max === undefined) throw new Error(`not a range: "${text}"`);
  return { normal, max };
}

/** "1,000", "10K", "7.5K", "6M", or "500" to a number. */
export function parseAmount(text: string): number {
  const m = /^([\d,]+(?:\.\d+)?)([KM]?)$/.exec(text.trim());
  if (!m?.[1]) throw new Error(`not an amount: "${text}"`);
  return Number(m[1].replace(/,/g, '')) * (m[2] === 'M' ? 1_000_000 : m[2] === 'K' ? 1000 : 1);
}

/** "$1,000@" or "$10K@" to a dollar cost and whether it needs a Contact; "N/A" and "-" are null. */
export function parseDollars(text: string): { cost: number | null; restricted: boolean } {
  if (text === 'N/A' || text === '-') return { cost: null, restricted: false };
  const m = /^\$([\d,.]+[KM]?)(@?)$/.exec(text);
  if (!m?.[1]) throw new Error(`not a dollar cost: "${text}"`);
  return { cost: parseAmount(m[1]), restricted: m[2] === '@' };
}

/** A Trauma Die such as "1d10+1" and a rating such as "x3"; "-" for either is null. */
export function parseTrauma(die: string, rating: string): { die: Dice; rating: number } | null {
  if (die === '-' || rating === '-') return null;
  const m = /^x(\d+)$/.exec(rating);
  if (!m?.[1]) throw new Error(`not a trauma rating: "${rating}"`);
  return { die: parseDice(die), rating: Number(m[1]) };
}

/** "2/AC 13", "1/15", "4/-", "8/Any" to Shock; "None" and "-" are null. */
export function parseShock(text: string): { damage: number; maxAc: number | null } | null {
  if (text === 'None' || text === '-') return null;
  const m = /^(\d+)\/(?:AC )?(\d+|-|Any)$/.exec(text);
  if (!m?.[1] || !m[2]) throw new Error(`not a Shock rating: "${text}"`);
  return { damage: Number(m[1]), maxAc: /^\d+$/.test(m[2]) ? Number(m[2]) : null };
}
