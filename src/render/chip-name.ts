// A fighter's name cut to the room there is for it in a crowded Chrome Wastes fight. The number at
// its end stays, as it is all that tells one of a gang from the next, and whose drone it is goes
// first. Pure.

/** "Jin Park's Roach" as "Jin Park's " and "Roach"; "Gang Member 12" as "Gang Member" and "12". */
export function nameParts(name: string): { owner: string; stem: string; no: string } {
  const owner = /^.+['’]s /.exec(name)?.[0] ?? '';
  const rest = name.slice(owner.length);
  const no = /(?<=\s)\d+$/.exec(rest)?.[0] ?? '';
  return { owner, stem: rest.slice(0, rest.length - no.length).trimEnd(), no };
}

/** A name in at most `max` characters, such as "Legenda… 12". */
export function shorten(name: string, max: number): string {
  if (name.length <= max) return name;
  const { stem, no } = nameParts(name);
  const end = no && ` ${no}`;
  if (stem.length + end.length <= max) return stem + end;
  return `${stem.slice(0, Math.max(1, max - 1 - end.length)).trimEnd()}…${end}`;
}

/**
 * A name for a plate with room for `max` letters: whole, else its last word, which says what they
 * are, such as "Zombie 3" for Cannibal Zombie 3, else that cut short.
 */
export function plateName(name: string, max: number): string {
  if (name.length <= max) return name;
  const { stem, no } = nameParts(name);
  const word = stem.split(/\s+/).at(-1) as string;
  return shorten(`${word.slice(0, 1).toUpperCase()}${word.slice(1)}${no && ` ${no}`}`, max);
}

/** The longest name for a plate that fits, as `fits` measures it. */
export function fitName(name: string, fits: (name: string) => boolean): string {
  let short = name;
  for (let max = name.length; max > 3 && !fits(short); max--) short = plateName(name, max);
  return short;
}

/** A few letters for the smallest chip: "GM12" for Gang Member 12, "Mara" for Mara Vale. */
export function token(name: string): string {
  const { stem, no } = nameParts(name);
  const words = stem.split(/\s+/);
  const initials = no !== '' && words.length > 1;
  return (initials ? words.map((w) => w.slice(0, 1)).join('') : stem.slice(0, 4).trim()) + no;
}

/** A monster's name and its place, all that tells matching foes apart: "Thug" and "[1-3]". */
export function placeParts(label: string): { stem: string; place: string } {
  const place = /(?<= )\[\d+-\d+\]$/.exec(label)?.[0] ?? '';
  return { stem: label.slice(0, label.length - place.length).trimEnd(), place };
}

/** The name on a fighter's smallest card: two letters beside a place, such as "TM", or four. */
export function fighterToken(label: string): string {
  const { stem, place } = placeParts(label);
  if (!place) return stem.slice(0, 4).trim();
  const words = stem.split(/\s+/).filter((w) => /^\p{Lu}/u.test(w));
  return (words.length > 1 ? words.map((w) => w.slice(0, 1)).join('') : stem).slice(0, 2);
}
