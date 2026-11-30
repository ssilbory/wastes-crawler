import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { z } from 'zod';

type Rec = { id: string } & Record<string, unknown>;

function diff(name: string, before: Rec[], after: Rec[]): string[] {
  const lines: string[] = [];
  const old = new Map(before.map((r) => [r.id, r]));
  const now = new Map(after.map((r) => [r.id, r]));
  for (const [id, rec] of now) {
    const prev = old.get(id);
    if (!prev) lines.push(`  + ${name}/${id}`);
    else {
      const fields = Object.keys({ ...prev, ...rec }).filter(
        (k) => JSON.stringify(prev[k]) !== JSON.stringify(rec[k]),
      );
      if (fields.length > 0) lines.push(`  ~ ${name}/${id}: ${fields.join(', ')}`);
    }
  }
  for (const id of old.keys()) if (!now.has(id)) lines.push(`  - ${name}/${id}`);
  return lines;
}

/** Duplicate ids within each file. */
export function duplicateIdErrors(data: Record<string, readonly { id: string }[]>): string[] {
  const errors: string[] = [];
  for (const [name, records] of Object.entries(data)) {
    const seen = new Set<string>();
    for (const r of records) {
      if (seen.has(r.id)) errors.push(`${name}: duplicate id "${r.id}"`);
      seen.add(r.id);
    }
  }
  return errors;
}

/**
 * Validates each file with its schema and writes it to `dir` (or, with `check`, only reports
 * whether `dir` is stale). Exits the process on invalid data or, when checking, stale data.
 */
export function emit(
  label: string,
  dir: string,
  schemas: Record<string, z.ZodType>,
  raw: Record<string, unknown>,
  problems: string[],
  check: boolean,
): void {
  const data: Record<string, unknown[]> = {};
  for (const name of Object.keys(schemas)) {
    const result = (schemas[name] as z.ZodType).safeParse(raw[name]);
    if (!result.success) {
      for (const issue of result.error.issues) {
        problems.push(`${name}[${issue.path.join('.')}]: ${issue.message}`);
      }
    } else data[name] = result.data as unknown[];
  }
  if (problems.length > 0) {
    console.error(`${label} extraction failed with ${problems.length} problem(s):`);
    for (const p of problems) console.error(`  ${p}`);
    process.exit(1);
  }

  const report: string[] = [];
  let stale = false;
  if (!check) mkdirSync(dir, { recursive: true });
  for (const name of Object.keys(data)) {
    const path = join(dir, `${name}.json`);
    const text = `${JSON.stringify(data[name], null, 2)}\n`;
    const previous = existsSync(path) ? readFileSync(path, 'utf8') : undefined;
    if (previous === text) continue;
    stale = true;
    report.push(
      ...diff(name, previous ? (JSON.parse(previous) as Rec[]) : [], data[name] as Rec[]),
    );
    if (!check) writeFileSync(path, text);
  }

  const counts = Object.keys(data)
    .map((n) => `${n} ${(data[n] as unknown[]).length}`)
    .join(', ');
  if (!stale) {
    console.log(`${label} is up to date (${counts}).`);
  } else if (check) {
    console.error(`${label} is stale; run pnpm srd:extract. Differences:`);
    for (const line of report) console.error(line);
    process.exit(1);
  } else {
    console.log(`Wrote ${label} (${counts}). Changes:`);
    for (const line of report) console.log(line);
  }
}
