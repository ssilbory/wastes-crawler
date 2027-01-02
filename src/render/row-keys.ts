// Keys for rows of goods with nothing of their own to tell two alike apart. Pure.

/**
 * A key for each row by what it is, never by its place, which changes as the rows before it go.
 * Rows alike are numbered out of how many there are, so when one goes no other is taken for it.
 */
export function rowKeys(what: readonly string[]): string[] {
  const alike = (rows: readonly string[], w: string) => rows.filter((x) => x === w).length;
  return what.map((w, i) => {
    const all = alike(what, w);
    return all === 1 ? w : `${w} #${alike(what.slice(0, i + 1), w)} of ${all}`;
  });
}
