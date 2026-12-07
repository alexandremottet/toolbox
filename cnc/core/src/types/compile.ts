import type { Id, Vec2 } from './common';

/* ---------- compiler output ---------- */

export interface Move {
  kind: 'rapid' | 'feed';
  /** Block that produced it; undefined for header/footer. */
  nodeId?: Id;
  from: { x: number; y: number; z: number };
  to: { x: number; y: number; z: number };
}

export interface Issue {
  nodeId?: Id;
  message: string;
}

/** Imported .nc file a program may run, by file name. */
export interface NcInclude {
  /** Lines as streamed, without the program end (see includeLines). */
  lines: string[];
  /** Danger issues found when it was imported. */
  dangers: number;
}

export interface CompileResult {
  gcode: string;
  moves: Move[];
  /** Drilled points, for the preview. */
  holes: Vec2[];
  /** Blocks in execution order, from Départ (empty on error). */
  sequence: Id[];
  /** Block of each G-code line (same length as gcode lines), undefined for header/footer. */
  lineNodes: (Id | undefined)[];
  /** Points set by grid/points blocks and drilled by drill blocks. */
  nodePoints: Record<Id, Vec2[]>;
  errors: Issue[];
  warnings: Issue[];
}
