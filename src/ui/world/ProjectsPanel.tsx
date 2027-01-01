import { useState } from 'preact/hooks';
import { foundInstitution } from '../../game/world/institutions.ts';
import { buyRenown, spendRenown } from '../../game/world/major-projects.ts';
import type { TownResult } from '../../game/world/services.ts';
import type { World } from '../../game/world/types.ts';
import { projectsView } from '../../render/project-view.ts';
import { projectRows, type ProjectRow } from '../../render/window-rows.ts';
import { data } from '../builder/data.ts';
import { ListDetail } from '../ListDetail.tsx';
import { PanelList } from './PanelPages.tsx';
import { ProjectText } from './ProjectText.tsx';

/**
 * Major projects on the party's map (docs/rules-adaptation.md, Major projects): the Renown to
 * spend, each project's progress, opposition, and tied adventures, and the institutions to found
 * here. Renown and bought points go in from any settlement on the project's map.
 */
export function ProjectsPanel(props: { world: World; onChange: () => void }) {
  const w = props.world;
  const [message, setMessage] = useState<string | null>(null);
  const [show, setShow] = useState<{ key: string; open: true } | null>(null);
  const view = projectsView(w, data);
  const rows = projectRows(view, data);
  // The Sealed Vale lists no projects of its own: its first is an institution founded in Lastward.
  if (rows.length === 0) return null;
  const act = (r: TownResult) => {
    setMessage(r.ok ? null : r.reason);
    props.onChange();
  };
  const found = (service: NonNullable<ProjectRow['found']>['service']) => {
    const before = new Set(view.projects.map((p) => p.id));
    const r = foundInstitution(w, data, service);
    const made = projectsView(w, data).projects.find((p) => !before.has(p.id));
    if (made) setShow({ key: made.id, open: true });
    act(r);
  };
  const actions = ({ name, project: p, found: f }: ProjectRow) => {
    if (f)
      return (
        <button type="button" onClick={() => found(f.service)}>
          {name}
        </button>
      );
    if (!p || p.done || p.blocked || p.needed <= 0) return null;
    return (
      <div class="actions" role="group" aria-label={`Work on ${p.name}`}>
        <button
          type="button"
          disabled={view.renown === 0}
          onClick={() => act(spendRenown(w, data, p.id, p.needed))}
        >
          Put in Renown ({Math.min(view.renown, p.needed)})
        </button>
        {p.pointPrice !== null && (
          <button
            type="button"
            disabled={w.purse < p.pointPrice}
            onClick={() => act(buyRenown(w, data, p.id, 1))}
          >
            Buy 1 Renown ({p.pointPrice} crowns)
          </button>
        )}
      </div>
    );
  };
  return (
    <PanelList
      label="Projects"
      head={<span class="panel-list-note">Renown: {view.renown}</span>}
      message={message}
    >
      <ListDetail
        label="Projects"
        items={rows}
        show={show}
        row={(r) => (r.project?.done ? <span class="gone">{r.line}</span> : r.line)}
        text={({ project: p, found: f }) =>
          p ? <ProjectText world={w} project={p} ally={view.ally} act={act} /> : <p>{f?.opens}</p>
        }
        actions={actions}
      />
    </PanelList>
  );
}
