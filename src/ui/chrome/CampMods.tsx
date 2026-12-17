import type { ComponentChildren } from 'preact';
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { atCamp, NO_WORKPLACE, rentHere } from '../../game/cwn/wastes/gear-build.ts';
import { crewGear } from '../../game/cwn/wastes/modded-gear.ts';
import { cancelProject, openProjects } from '../../game/cwn/wastes/mod-projects.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { projectText } from '../../render/camp-view.ts';
import { Pages } from '../Pages.tsx';
import { ModBench, type Play } from './ModBench.tsx';

/**
 * Weapon and armor mods at camp (rules: Gear mods, Camp): those under way, calling one off, and
 * starting another, which the mod job then works on.
 */
export function CampMods(props: {
  ctx: WastesContext;
  world: WastesWorld;
  play: Play;
  foot: ComponentChildren;
}) {
  const { ctx, world, play } = props;
  const open = openProjects(ctx, world);
  const gear = crewGear(ctx, world).filter((g) => atCamp(g.target.kind));
  return (
    <Pages label="Weapon and armor mods" foot={props.foot}>
      <p class="hint">
        {world.stash.components} special components.{' '}
        {rentHere(ctx, world, 'weapon') === null
          ? `No mod work now: ${NO_WORKPLACE.weapon}.`
          : 'Start a mod here, then give a tech the job of working on it. A second operator with Fix-0 on the same mod halves the nights. No work gets done on a night foes come.'}
      </p>
      {open.length > 0 && (
        <ul class="camp-projects">
          {open.map((p) => (
            <li key={p.project.serial}>
              {projectText(p)}{' '}
              <button
                type="button"
                aria-label={`Call off ${p.mod.name}`}
                onClick={() => play((w) => cancelProject(ctx, w, p.project.serial))}
              >
                Call it off
              </button>
            </li>
          ))}
        </ul>
      )}
      <ModBench ctx={ctx} world={world} play={play} gear={gear} />
    </Pages>
  );
}
