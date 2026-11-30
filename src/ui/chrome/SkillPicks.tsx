import type { Asks } from '../../game/cwn/skill-picks.ts';
import { Select } from '../builder/Field.tsx';
import { skillName } from './data.ts';

/** A skill select for each open pick whose key starts with one of `prefixes`. */
export function SkillPicks(props: {
  asks: Asks;
  prefixes: readonly string[];
  picks: Readonly<Record<string, string>>;
  label: (key: string) => string;
  onPick: (key: string, skill: string | null) => void;
}) {
  const keys = Object.keys(props.asks).filter((k) => props.prefixes.some((p) => k.startsWith(p)));
  return (
    <>
      {keys.map((key) => (
        <Select
          key={key}
          label={props.label(key)}
          value={props.picks[key] ?? ''}
          options={(props.asks[key] ?? []).map((s) => ({ value: s, label: skillName(s) }))}
          onChange={(v) => props.onPick(key, v === '' ? null : v)}
        />
      ))}
    </>
  );
}
