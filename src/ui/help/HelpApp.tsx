import './help.css';
import { useMode } from '../mode.ts';
import { TopicScreen, type Topic } from '../TopicScreen.tsx';
import { CONTROL_TOPICS } from './HelpControls.tsx';
import { GAMEPLAY_TOPICS } from './HelpGameplay.tsx';

const CHROME: readonly [Topic, ...Topic[]] = [
  {
    key: 'first',
    label: 'Your first trip',
    body: (
      <>
        <h2>Your first trip</h2>
        <p>
          Open Overland, choose an empty slot, and tap New game. Use the starter crew, keep the
          stock rig, and tap Roll out. Switch on Magic before recruiting if you want Sera aboard.
        </p>
        <p>
          Tap a destination on the map to see the route. Drive today only spends the driving time
          left today. Check your fuel before setting out and make camp when you need another day.
        </p>
        <p>
          At a ruin, enter the site and use the crawl controls to explore. In a fight, pick the
          active operator’s weapon, then choose an order. On foot, press free cover on your side to
          stand behind it: light cover takes 2 off shots at that operator and heavy cover 4, until
          they move, rush, or are drawn into melee. Return to the entrance and tap Back to the rig
          to leave.
        </p>
        <p>
          People in the settlements offer jobs: take one from its giver on the town page. Open the
          ☰ menu and choose Contracts to see your jobs, their next steps, and where they lead, or
          to abandon one. A boss pays the moment it falls; hand other jobs in to collect. Leads
          tracks your next boss and who has your next job, and Road log shows recent events. On the
          overland map, choose Crew and rig to manage the crew. At a settlement, choose its name for
          local services.
        </p>
      </>
    ),
  },
  {
    key: 'device',
    label: 'Another device',
    body: (
      <>
        <h2>Continue on another device</h2>
        <p>
          From the campaign menu, choose Return to campaign slots and export your campaign. On the
          other device, open Overland, import the file into a slot, and press Continue. The file
          carries your crew, rig, supplies, and campaign progress.
        </p>
      </>
    ),
  },
];

const FANTASY: readonly [Topic, ...Topic[]] = [
  {
    key: 'hard',
    label: 'Too hard?',
    body: (
      <>
        <h2>The game is too hard</h2>
        <p>Yes. It is designed that way, because that's how I play it.</p>
        <p>
          The Wastes are meant to be a very hard hex crawl. No town there raises the dead: a PC who
          dies stays dead unless a Healer uses Revive the Fallen before the party moves on. A Healer
          is recommended.
        </p>
        <p>Some ways to soften it:</p>
        <ul>
          <li>
            Export a character from the Characters page (Export), edit their stats in the file (3 to
            18), and import it again.
          </li>
          <li>
            In the builder, choose Roll 3d6 in order. After your three free rerolls, pressing Reroll
            once more lets you just set the stats you want.
          </li>
          <li>
            Open the Level editor and the Map editor (☰ menu) to look at the dungeons and maps
            you'll meet, or change them.
          </li>
          <li>Take a couple of casters, including a healer.</li>
          <li>
            A class with the Healer partial class in it, such as Necromancer/Healer or Blood
            Priest/Healer, makes survival much easier.
          </li>
          <li>
            Train several people in Heal: Training tab in town, Spend skill points (or Level up),
            Skills, raise Heal.
          </li>
          <li>Give your spellcasters the Die Hard and Armored Magic foci.</li>
          <li>
            Bring a necromancer: Raise Corpse animates the dead, and Query the Skull lets you
            question corpses after a fight. In a dungeon they can also say where the level's boss,
            vault, hoards, or stairs lie, and mark them on the automap.
          </li>
          <li>
            Bring a ranger and bind a beast companion (Bind Companion), or win over a beast with
            someone trained in Animal Ken.
          </li>
          <li>
            Spells can save PCs from death (Prudentially Transient Abnegation of Life, The Long
            Amber Moment, Forgetting the Grave), dig through walls (The Burrower Below, Decree of
            Lithic Dissolution), and more. Read the last line of a spell's description, the one
            starting "In game:", for how it works here: hover over the spell's name, or tap the ⓘ
            beside it on a phone.
          </li>
          <li>
            Frailty sticks until it's removed. Someone with an okay Pray skill can pray in a town
            with a temple (Inn and healer tab) to lift it. Each member can pray once a day, so stay
            a night at the Inn, or go camp for a day, and pray again. The healer's Cure Frailty
            costs 100 crowns.
          </li>
        </ul>
        <h2>But isn't that cheating?</h2>
        <p>It's a game. It should be fun to play. Play however feels fun to you.</p>
      </>
    ),
  },
  ...CONTROL_TOPICS,
  ...GAMEPLAY_TOPICS,
];

/** Help: how to play, the controls, and what to do when the game is too hard. */
export function HelpApp() {
  return useMode() === 'chrome' ? (
    <TopicScreen
      key="chrome"
      class="help"
      title="Chrome Wastes Help"
      label="Help topics"
      topics={CHROME}
    />
  ) : (
    <TopicScreen key="fantasy" class="help" title="Help" label="Help topics" topics={FANTASY} />
  );
}
