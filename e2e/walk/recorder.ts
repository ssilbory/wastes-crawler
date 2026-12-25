import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Locator, Page } from '@playwright/test';
import { WORLD_KEY } from '../barrow.ts';
import { audit } from './audit.ts';

const OUT = process.env.WALK_OUT as string;

interface Checkpoint {
  name: string;
  /** Where the campaign stands, so that two builds' walks can be compared as text. */
  state: string;
  problems: string[];
}

/** Names, captures and checks each checkpoint of one walk, into a folder of its own. */
export class Recorder {
  private readonly points: Checkpoint[] = [];
  private readonly skipped: string[] = [];
  private stage = '';
  readonly dir: string;

  constructor(
    readonly page: Page,
    id: string,
  ) {
    this.dir = join(OUT, id);
    mkdirSync(this.dir, { recursive: true });
  }

  /** Runs one part of the trip. A step an older build lacks is noted, and the walk goes on. */
  async part(stage: string, steps: () => Promise<void>): Promise<void> {
    this.stage = stage;
    try {
      await steps();
    } catch (e) {
      const why = String(e).split('\n').slice(0, 3).join(' ').slice(0, 300);
      this.skipped.push(`${stage}, after ${this.points.at(-1)?.name ?? 'the start'}: ${why}`);
      await this.page.screenshot({ path: join(this.dir, `${stage}-stopped.png`) });
    }
  }

  /** A named checkpoint: the capture, then what a player couldn't read or reach on it. */
  async at(name: string): Promise<void> {
    const file = `${this.stage}-${name}`;
    const found = await audit(this.page);
    await this.page.screenshot({
      path: join(this.dir, `${file}.png`),
      animations: 'disabled',
      caret: 'hide',
    });
    this.points.push({ name: file, state: await this.state(), problems: found });
  }

  /** A phone turned over and back, with whatever is open left open. */
  async turned(name: string): Promise<void> {
    const size = this.page.viewportSize();
    if (!size || Math.max(size.width, size.height) > 760) return;
    const open = this.page.getByRole('dialog');
    const before = await open.count();
    await this.page.setViewportSize({ width: size.height, height: size.width });
    try {
      await this.at(`${name}-turned`);
      if ((await open.count()) !== before) this.note('turning the phone closed what was open');
    } finally {
      await this.page.setViewportSize(size);
    }
  }

  /** Clears the notices away, as a player would to reach what they cover. */
  async dismiss(): Promise<void> {
    const close = this.page.locator('.toast-close');
    while (await close.count()) await close.first().click();
  }

  /** Adds a problem of the walk's own to the last checkpoint. */
  note(problem: string): void {
    this.points.at(-1)?.problems.push(problem);
  }

  /** Opens something by keyboard, looks, closes it, and checks that focus is back where it was. */
  async returns(
    opener: Locator,
    name: string,
    close: () => Promise<void>,
    look?: () => Promise<void>,
  ): Promise<void> {
    await opener.focus();
    await this.page.keyboard.press('Enter');
    await this.page.waitForFunction(() => !!document.querySelector('[role="dialog"]'));
    await this.at(name);
    await look?.();
    await close();
    if (await opener.evaluate((el) => el === document.activeElement)) return;
    const now = await this.page.evaluate(() => {
      const el = document.activeElement;
      return `${el?.tagName} "${(el?.getAttribute('aria-label') ?? el?.textContent ?? '').slice(0, 40)}"`;
    });
    this.note(`focus did not go back to its opener after closing, but to ${now}`);
  }

  private state(): Promise<string> {
    return this.page.evaluate((key) => {
      const s = JSON.parse(localStorage.getItem(key) ?? 'null');
      if (!s) return 'no save';
      const at = s.dungeon ? `${s.dungeon.level} ${s.dungeon.at.x},${s.dungeon.at.y}` : 'overland';
      const hp = s.members.map((m: { character: { hp: { current: number } } }) => m.character.hp);
      return [
        `day ${s.day}/${s.quarter} at ${s.position.col},${s.position.row} ${at}`,
        `purse ${s.purse}`,
        `hp ${hp.map((h: { current: number }) => h.current).join(' ')}`,
        `rng ${s.rng}`,
        `log ${s.log.length}`,
      ].join('; ');
    }, WORLD_KEY);
  }

  /** Writes the walk up, and gives the parts that were cut short. */
  finish(): string[] {
    const { points, skipped } = this;
    writeFileSync(join(this.dir, 'walk.json'), JSON.stringify({ points, skipped }, null, 2));
    const lines = points.flatMap((p) => p.problems.map((x) => `${p.name}: ${x}`));
    const count = `${points.length} checkpoints, ${lines.length} problems`;
    writeFileSync(join(this.dir, 'problems.txt'), [...skipped, ...lines, count, ''].join('\n'));
    console.log(`${this.dir}: ${count}, ${skipped.length} parts cut short`);
    return skipped;
  }
}
