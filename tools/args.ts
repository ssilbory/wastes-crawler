// The command line and tables the pnpm measuring tools share.

/** A flag's value, as in `--runs 200`, or the fallback. */
export function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? (process.argv[i + 1] ?? fallback) : fallback;
}

export const flag = (name: string): boolean => process.argv.includes(`--${name}`);

/** Prints one line of a Markdown table. */
export const row = (xs: readonly (string | number)[]): void => console.log(`| ${xs.join(' | ')} |`);
