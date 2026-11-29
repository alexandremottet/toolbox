import { launcherUrl } from '@toolbox/platform';
import { ModeIcon, useTheme } from '@toolbox/theme/react';
import { useState } from 'react';
import { ComparePage } from '../features/compare';
import { ProjectsPage } from '../features/projects';
import { DataProvider, createPrepStore, useData, type PrepStore } from '../shared/data';
import { ToastProvider } from '../shared/ui';
import { JobView } from './JobView';

const LAUNCHER = launcherUrl();

function Shell() {
  const { data } = useData();
  const { mode, cycleMode } = useTheme();
  const [projectId, setProjectId] = useState<string>();
  const [pair, setPair] = useState<[string, string] | null>(null);
  const project = data.projects.find((p) => p.id === projectId);
  const pa = pair && data.projects.find((p) => p.id === pair[0]);
  const pb = pair && data.projects.find((p) => p.id === pair[1]);
  const comparing = !project && pa && pb ? ([pa, pb] as const) : null;

  return (
    <div className="flex h-screen flex-col bg-c-bg text-c-fg" data-testid="app-root">
      <header className="flex h-11 shrink-0 items-center gap-3 border-b border-c-line bg-c-panel px-3">
        <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="h-5 w-5" />
        <h1 className="text-sm font-bold tracking-widest">Prépa CNC</h1>
        <nav className="seg min-w-0 overflow-x-auto" aria-label="Sections">
          <button
            aria-current={!project && !comparing}
            onClick={() => {
              setProjectId(undefined);
              setPair(null);
            }}
          >
            Projets
          </button>
          {project && <button aria-current>Prépa</button>}
          {comparing && <button aria-current>Comparer</button>}
        </nav>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <button className="tbtn px-2" onClick={cycleMode} aria-label={`Mode : ${mode}`} title={`Mode : ${mode}`}>
            <ModeIcon mode={mode} />
          </button>
          {LAUNCHER && (
            <a className="tbtn px-2" href={LAUNCHER} title="Retour à Toolbox" aria-label="Retour à Toolbox">
              ←
            </a>
          )}
        </div>
      </header>
      <main className="min-h-0 flex-1 overflow-auto">
        {project ? (
          <JobView key={project.id} project={project} onBack={() => setProjectId(undefined)} />
        ) : comparing ? (
          <ComparePage a={comparing[0]} b={comparing[1]} onBack={() => setPair(null)} />
        ) : (
          <div className="mx-auto w-full max-w-4xl p-3">
            <ProjectsPage onOpen={setProjectId} onCompare={(a, b) => setPair([a, b])} />
          </div>
        )}
      </main>
    </div>
  );
}

export function App({ store }: { store?: PrepStore }) {
  const [s] = useState(() => store ?? createPrepStore());
  return (
    <ToastProvider>
      <DataProvider store={s}>
        <Shell />
      </DataProvider>
    </ToastProvider>
  );
}
