import { useMachine } from '../../shared/machine';
import { Connection } from './Connection';
import { Dro } from './Dro';
import { Controls, ControlOptions } from './Controls';
import { GridOrigin } from './GridOrigin';
import { Job } from './Job';
import { Console } from './Console';
import type { JobChoice } from './shared';

export type { JobChoice } from './shared';

export function MachinePanel({ jobs, initialJobKey }: { jobs: JobChoice[]; initialJobKey?: string }) {
  const m = useMachine();
  if (!m.enabled) {
    return (
      <p className="panel p-3 text-sm text-c-muted">
        Le pilotage de la machine n’est pas disponible dans le navigateur seul : ce navigateur ne gère pas l’USB (Web Serial). Utilisez
        Chrome ou Edge sur un ordinateur, ou l’application de bureau. iPhone et Safari ne peuvent pas piloter en USB : ouvrez plutôt cette
        page depuis le téléphone via « Accès téléphone » de l’application de bureau. Vous pouvez toujours exporter le G-code (.nc) depuis
        l’éditeur.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <Connection />
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="flex flex-col gap-3">
          <Dro />
          <Controls />
          <ControlOptions />
        </div>
        <div className="flex flex-col gap-3">
          <Job jobs={jobs} initialKey={initialJobKey} />
          <GridOrigin />
          <Console />
        </div>
      </div>
    </div>
  );
}
