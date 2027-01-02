import { KeyActionSchema } from '../../data/schemas/index.ts';
import { ACTION_NAMES, keyLabel } from '../../render/settings-view.ts';
import { useSettings } from '../settings-store.ts';
import type { Topic } from '../TopicScreen.tsx';

/** The dungeon keys as the player has them set now. */
function DungeonKeys() {
  const s = useSettings();
  return (
    <table class="keys">
      <tbody>
        {KeyActionSchema.options.map((action) => (
          <tr key={action}>
            <th scope="row">{ACTION_NAMES[action]}</th>
            <td>{s.keys[action].map(keyLabel).join(' or ') || 'none'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The controls, a topic for each part of the game. */
export const CONTROL_TOPICS: readonly Topic[] = [
  {
    key: 'menus',
    label: 'Getting around',
    body: (
      <>
        <h2>Getting around</h2>
        <p>
          The ☰ button in the corner opens every part of the game: Overland (the game itself), the
          Character builder, Arena, the Level and Map editors, Settings, Help, About, and Full
          screen. Characters, Formation, and Inventory buttons sit in the bar of every game screen.
        </p>
        <p>
          On the overland map, in a dungeon, and in a town the ☰ menu lists Characters, Formation,
          and Inventory (a phone's bar leaves them out there) and the party's windows instead:
          Quests, NPCs, Mounts, Potions, Scrolls, the casters' workings, Save, and the rest, each
          shown only while it has something in it; a class's powers (a Healer's, a Necromancer's, a
          Beastmaster's) are listed whenever the party has them. Where the dead lie and someone can
          question or raise them, the game asks which before the party moves on. Close a window with
          its Close button or Escape. Return to Overland start, at the foot of that menu, goes back
          to the start screen, where the menu lists every part of the game again.
        </p>
      </>
    ),
  },
  {
    key: 'map',
    label: 'Overland map',
    body: (
      <>
        <h2>Overland map</h2>
        <ul>
          <li>
            Tap or click a hex to set a destination. With a keyboard, Tab to the map, move with the
            arrow keys, and press Enter.
          </li>
          <li>
            In This quarter, choose Hike or Camp, set who does what, then press Hike for the quarter
            or Camp for the quarter to play it out.
          </li>
          <li>
            The map opens closed in on what the party knows. −, +, and Fit zoom it, Fit showing the
            whole map; so do Ctrl with the mouse wheel and a trackpad pinch. Zoomed in, drag the map
            to move about it.
          </li>
          <li>Visit, Enter, and Take buttons appear in the bar on a town, dungeon, or road.</li>
          <li>
            Keys: H plans a hike and C a camp, Q plays out the quarter, and T visits the town the
            party stands in. Space plays out the quarter when a hex is targeted, hiking toward it or
            camping as planned; with none targeted, it visits the town or enters the dungeon there.
          </li>
        </ul>
      </>
    ),
  },
  {
    key: 'dungeons',
    label: 'Dungeons',
    body: (
      <>
        <h2>Dungeons</h2>
        <p>Use the on-screen buttons, or these keys (change them in Settings):</p>
        <DungeonKeys />
        <p class="hint">
          Search (1 turn) looks for secret doors around you; nothing is found in the dark. Take the
          stairs climbs to the next level, or out, where there are stairs. The map draws itself as
          you explore. Camp only on safe squares.
        </p>
      </>
    ),
  },
  {
    key: 'fights',
    label: 'Fights',
    body: (
      <>
        <h2>Fights</h2>
        <ul>
          <li>
            Each character's orders are in tabs: Fight, and Spells, Arts, and Items for those who
            have them. Attack is always first; it is greyed out, and says why, while the weapon
            picked can strike no one. An order that needs a target shows the odds: pick one, or the
            foe on the field, then confirm it.
          </li>
          <li>
            Keys: the number beside an order or target picks it, Up and Down change weapon, Left and
            Right change tab, Page Up and Page Down turn pages, Backspace goes back, and D takes the
            character's default action.
          </li>
          <li>
            The bigger the fight, the less each fighter's card says; on the smallest, F and R mark
            where the front and rear rows start. Fighters lists everyone in full, with their row and
            slot. On a phone it is behind More, as are Auto-resolve, Defaults for the round, and the
            default action; Log opens the whole log.
          </li>
          <li>
            Each character has a default action (Auto, Attack weakest, Total Defense, Repeat last
            command). Defaults for the round plays a round on them; Auto-resolve plays the fight out
            at the speed set in Settings.
          </li>
        </ul>
      </>
    ),
  },
  {
    key: 'formation',
    label: 'Formation',
    body: (
      <>
        <h2>Formation</h2>
        <p>
          Two rows of four. Only the front row fights in melee. Each rear slot is shielded by the
          slot ahead of it: attacks to and from the rear row have disadvantage, and the rear row has
          advantage on saves. Rearranging outside a fight is free.
        </p>
      </>
    ),
  },
  {
    key: 'saves',
    label: 'Saves',
    body: (
      <>
        <h2>Saves</h2>
        <p>
          The game autosaves into the slot chosen on the start screen. Export save (in the ☰ menu's
          Save window on the map, underground, and in town) downloads the world and your characters;
          Load a save file on the Overland start screen reads one back.
        </p>
      </>
    ),
  },
];
