import { allTemplates, templateGroup } from '@toolbox/cnc-core';
import { launcherUrl } from '@toolbox/platform';
import { ModeIcon, useTheme } from '@toolbox/theme/react';
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { TemplateEditor } from '../features/editor';
import { KeyboardShortcuts } from '../features/keyboard';
import { LibraryPage } from '../features/library';
import { NcFilesPage } from '../features/ncfiles';
import { ConnIndicator, JobGuard, MachinePanel, StatusBar, type JobChoice } from '../features/machine';
import { SimPanel } from '../features/machine/SimPanel';
import { PersonalizePage } from '../features/personalize';
import { FollowMachine } from '../features/follow';
import { MonitorPage } from '../features/monitor';
import { PhoneAccess } from '../features/phone';
import { PointingsPage } from '../features/pointings';
import { ProjectsPage } from '../features/projects';
import { SettingsPage } from '../features/settings';
import { DataProvider, useData } from '../shared/data';
import { createLink, LinkProvider, type Link } from '../shared/link';
import { MachineProvider } from '../shared/machine';
import { NcIncludesProvider, NcProvider, useNc } from '../shared/nc';
import { ToastProvider } from '../shared/ui/Toast';
import { accentVars } from '../shared/ui/color';

const LAUNCHER = launcherUrl();
type Tab = 'projects' | 'library' | 'pointings' | 'ncfiles' | 'machine' | 'settings' | 'personalize' | 'phone';
interface Editing {
  scope: string;
  templateId: string;
}

function useNarrow(): boolean {
  const query = '(max-width: 767px)';
  const [narrow, setNarrow] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setNarrow(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return narrow;
}

function Shell({ link }: { link: Link }) {
  const { data } = useData();
  const { files } = useNc();
  const hl = data.prefs.highlight;
  const narrow = useNarrow();
  const { mode, cycleMode } = useTheme();
  const [tab, setTab] = useState<Tab>(narrow && link.machine ? 'machine' : 'projects');
  const [projectId, setProjectId] = useState<string>();
  const [editing, setEditing] = useState<Editing | null>(null);
  const [lastJob, setLastJob] = useState<string>();

  const jobs = useMemo<JobChoice[]>(
    () =>
      allTemplates(data).map((f): JobChoice => {
        const group = templateGroup(f);
        const scope = f.project ? f.project.id : f.pointing ? 'pointings' : 'library';
        return { key: `${scope}/${f.template.id}`, group, label: `${group} — ${f.template.name}`, template: f.template, projectId: f.project?.id };
      }).concat(files.filter((f) => !f.noCode).map((f) => ({ key: `nc/${f.id}`, group: 'Fichiers .nc', label: f.name, nc: f }))),
    [data, files],
  );

  const tabs: { id: Tab; label: string }[] = [
    { id: 'projects', label: 'Projets' },
    { id: 'library', label: 'Bibliothèque' },
    { id: 'pointings', label: 'Pointages' },
    { id: 'ncfiles', label: 'Fichiers .nc' },
    { id: 'machine', label: narrow ? 'Pendant' : 'Machine' },
    { id: 'settings', label: 'Réglages' },
    { id: 'personalize', label: 'Personnalisation' },
    ...(link.server ? [{ id: 'phone' as const, label: 'Accès distant' }] : []),
  ];
  const mi = tabs.findIndex((t) => t.id === 'machine');
  if (narrow && link.machine) [tabs[0], tabs[mi]] = [tabs[mi]!, tabs[0]!];

  const open = (scope: string, templateId: string) => {
    setEditing({ scope, templateId });
    setLastJob(`${scope}/${templateId}`);
  };

  const bar = link.machine ? <StatusBar /> : null;
  return (
    <div
      className="no-print flex h-screen flex-col bg-c-bg text-c-fg"
      data-testid="app-root"
      style={accentVars(hl) as CSSProperties}
    >
      <header className="flex h-11 shrink-0 items-center gap-3 border-b border-c-line bg-c-panel px-3">
        <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="h-5 w-5" />
        <h1 className="text-sm font-bold tracking-widest">CNC</h1>
        <nav className="seg min-w-0 overflow-x-auto" aria-label="Sections">
          {tabs.map((t) => (
            <button
              key={t.id}
              aria-current={tab === t.id && !editing}
              onClick={() => {
                setTab(t.id);
                setEditing(null);
              }}
            >
              {t.label}
            </button>
          ))}
        </nav>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {link.machine && <ConnIndicator />}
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
      {link.machine && <JobGuard />}

      <main className={`min-h-0 flex-1 ${editing ? 'overflow-auto lg:overflow-hidden' : 'overflow-auto'}`}>
        {editing ? (
          <TemplateEditor scope={editing.scope} templateId={editing.templateId} onBack={() => setEditing(null)} />
        ) : (
          <div className="mx-auto w-full max-w-6xl p-3">
            {tab === 'projects' ? (
              <ProjectsPage projectId={projectId} onSelect={setProjectId} onOpenTemplate={(p, t) => open(p, t)} />
            ) : tab === 'library' ? (
              <LibraryPage onOpenTemplate={(t) => open('library', t)} />
            ) : tab === 'pointings' ? (
              <PointingsPage onOpenTemplate={(t) => open('pointings', t)} />
            ) : tab === 'ncfiles' ? (
              <NcFilesPage
                onRun={(id) => {
                  setLastJob(`nc/${id}`);
                  setTab('machine');
                }}
                onGrouped={(t) => open('library', t)}
              />
            ) : tab === 'machine' ? (
              <MachinePanel jobs={jobs} initialJobKey={lastJob} />
            ) : tab === 'settings' ? (
              <SettingsPage />
            ) : tab === 'personalize' ? (
              <PersonalizePage />
            ) : (
              <div className="flex flex-col gap-3">
                <FollowMachine />
                <PhoneAccess />
              </div>
            )}
          </div>
        )}
      </main>
      {bar}
      <KeyboardShortcuts />
      {import.meta.env.DEV && link.sim && <SimPanel control={link.sim} />}
    </div>
  );
}

export function App({ link }: { link?: Link }) {
  const [l] = useState(() => link ?? createLink());
  if (l.role === 'monitor') {
    return (
      <LinkProvider link={l}>
        <MonitorPage />
      </LinkProvider>
    );
  }
  return (
    <ToastProvider>
      <LinkProvider link={l}>
        <DataProvider>
          <NcProvider>
            <NcIncludesProvider>
              <MachineProvider>
                <Shell link={l} />
              </MachineProvider>
            </NcIncludesProvider>
          </NcProvider>
        </DataProvider>
      </LinkProvider>
    </ToastProvider>
  );
}
