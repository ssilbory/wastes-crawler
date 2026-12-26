import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { Operator } from '../../data/schemas/cwn/index.ts';
import type { Battle } from '../../game/cwn/combat/types.ts';
import { battleOnFoot } from '../../game/cwn/combat/waves.ts';
import type { Rng } from '../../rules/rng.ts';
import { FootFight } from './foot/FootFight.tsx';
import { RoadFight } from './RoadFight.tsx';

/**
 * A Chrome Wastes fight on screen: seen from the side when everyone is on foot, else on the road.
 * Which is settled as it begins. `children` shows once the fight is decided.
 */
export function BattleView(props: {
  title: string;
  underground?: boolean;
  battle: Battle;
  /** The crew, for their faces and clothes. */
  operators: readonly Operator[];
  rng: Rng;
  children?: ComponentChildren;
}) {
  const [foot] = useState(() => battleOnFoot(props.battle));
  const { operators, underground = false, ...rest } = props;
  return foot ? (
    <FootFight {...rest} operators={operators} underground={underground} />
  ) : (
    <RoadFight {...rest} underground={underground} />
  );
}
