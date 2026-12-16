import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { Pages } from './Pages.tsx';
import { panelProps, Tabs } from './tabs.tsx';

export interface Topic {
  key: string;
  label: string;
  body: ComponentChildren;
}

/** A screen of reading or settings: one topic at a time, picked from tabs, and cut into pages. */
export function TopicScreen(props: {
  title: string;
  /** Names the tabs. */
  label: string;
  topics: readonly [Topic, ...Topic[]];
  /** The topic to open on. */
  start?: string | undefined;
  /** Beside the page buttons, whatever the topic. */
  foot?: ComponentChildren;
  class?: string;
}) {
  const [picked, setPicked] = useState(props.start);
  const topic = props.topics.find((t) => t.key === picked) ?? props.topics[0];
  return (
    <main class={`screen ${props.class ?? ''}`.trim()}>
      <div class="screen-head">
        <h1>{props.title}</h1>
      </div>
      <div class="screen-stage topics">
        <Tabs
          id="topics"
          label={props.label}
          tabs={props.topics}
          selected={topic.key}
          onSelect={setPicked}
          fallback="select"
        />
        <div class="panel topic" {...panelProps('topics', topic.key)}>
          <Pages key={topic.key} label={topic.label} foot={props.foot}>
            {topic.body}
          </Pages>
        </div>
      </div>
    </main>
  );
}
