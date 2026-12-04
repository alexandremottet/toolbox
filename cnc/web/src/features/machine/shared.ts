import type { Template } from '@toolbox/cnc-core';
import type { NcFile } from '../../shared/nc';

export interface JobChoice {
  key: string;
  /** Option group (project name or Bibliothèque). */
  group: string;
  label: string;
  template?: Template;
  /** Imported G-code file, run as is. */
  nc?: NcFile;
  /** Project whose machine options apply; none for the library, the pointings and .nc files. */
  projectId?: string;
}

export const fmt = (n: number) => n.toFixed(3);
