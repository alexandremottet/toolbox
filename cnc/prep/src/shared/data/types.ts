import type { Template } from '@toolbox/cnc-core';
import type { Contour, Rect } from '@toolbox/cnc-stock';

export interface PartInfo {
  /** Human text, e.g. "mm (×1)". */
  units: string;
  ignored: Record<string, number>;
  openChains: number;
}

export interface PrepPart {
  id: string;
  name: string;
  kind: 'dxf' | 'rect' | 'step';
  /** Closed contours in the part frame (bbox min corner at the origin). */
  contours: Contour[];
  quantity: number;
  info?: PartInfo;
  /** DXF coordinates of the part frame origin (bbox min corner); unknown for parts imported before. */
  origin?: { x: number; y: number };
  /** Plate thickness read from a STEP file, mm. */
  thickness?: number;
}

export interface PrepInstance {
  id: string;
  partId: string;
  x: number;
  y: number;
  rotation: number;
  /** Left outside the stock on purpose (fill target): no rule applies to it. */
  parked?: boolean;
}

export interface StockParams {
  pitch: number;
  headDiameter: number;
  screwMargin: number;
  edgeMargin: number;
  partGap: number;
  minTotal: number;
  minPerQuadrant: number;
  thickness: number;
  /** Bed travel X, Y: largest stock the machine takes. */
  maxW: number;
  maxH: number;
  clampMargin: number;
  /** No-grid mode: where the stock corner goes. */
  refX: number;
  refY: number;
  /** Forced Ø of the area a screw takes; null = auto (head Ø + 2 × screw margin). */
  screwFootprint: number | null;
  /** Cutter Ø: band of this width around every part, clearances count from it; 0 = none. */
  toolDiameter: number;
  /** Manual edits never make two rectangle instances overlap (DXF parts: warnings only). */
  blockOverlap: boolean;
  /** "Fill this stock" mode: given stock size, optional fixed position on the grid. */
  fillW: number;
  fillH: number;
  fillX: number | null;
  fillY: number | null;
  /** Fill mode: quantities are targets; copies that do not fit are parked outside the stock. */
  fillTarget: boolean;
}

export type Corner = 'bl' | 'br' | 'tl' | 'tr';

export interface GaugeParams {
  style: 'L' | 'twoStops';
  corner: Corner;
  thickness: number;
  holeDiameter: number;
  counterboreDiameter: number;
  counterboreDepth: number;
  /** Relief circle Ø on the stock corner (badly finished corners), 0 = none. */
  cornerRelief: number;
  /** Support plate under the stock with reliefs under the parts' through holes (grid mode). */
  support: boolean;
  supportThickness: number;
  /** Relief around each through hole, mm. */
  reliefMargin: number;
  /** Support outline = stock rect inset by this, mm. */
  supportInset: number;
  /** Jig already printed to reuse (the stock is laid out to fit it); null = make a new jig from the stock. */
  existing: ExistingGauge | null;
}

/** A printed jig, everything needed to place it again. */
export interface JigSpec {
  style: 'L' | 'twoStops';
  corner: Corner;
  /** Grid pitch it was made for, mm. */
  pitch: number;
  thickness: number;
  holeDiameter: number;
  counterboreDiameter: number;
  counterboreDepth: number;
  cornerRelief: number;
  /** Stock reference corner from the jig corner hole, towards the stock, mm. */
  offsetX: number;
  offsetY: number;
  /** Stock edge length its arms cover, mm. */
  armX: number;
  armY: number;
}

/** Copied when chosen, so the jig stays as printed even if the source project changes. */
export interface ExistingGauge extends JigSpec {
  source: 'project' | 'manual';
  /** Source project (source 'project'). */
  projectId: string | null;
  projectName: string;
}

export interface PointingParams {
  /** Drill depth from the stock top, mm. */
  depth: number;
  drillDiameter: number;
  /** Where the bit goes after the last hole, from the work zero, mm; null = that axis stays. */
  endX: number | null;
  endY: number | null;
  /** Reference hole index as the CNC app counts it (holeX / holeY). */
  refI: number;
  refJ: number;
  templateId: string | null;
  /** Screws the stored program was built from. */
  sourceKey: string;
  /** When the stored program was generated, 0 = unknown. */
  generatedAt: number;
}

/** How the stock is held: full screw rules, a few screws + clamps, or no screw (gauge + clamps). */
export interface Fixing {
  kind: 'full' | 'few' | 'none';
  /** Screw minimum of the 'few' kind. */
  minTotal: number;
  /** Proposition it came from, '' when none. */
  variantId: string;
  label: string;
}

/** Stock (and drilling) factored with another project. */
export interface SharedWith {
  projectId: string;
  /** Same screw set and pointing program as the other project. */
  sameDrilling: boolean;
}

export interface PrepProject {
  id: string;
  name: string;
  notes: string;
  createdAt: number;
  updatedAt: number;
  parts: PrepPart[];
  instances: PrepInstance[];
  stockMode: 'grid' | 'free';
  /** Layout step: quantities → minimum stock, given stock → most parts, or manual (nothing computed). */
  layoutMode: 'quantity' | 'fill' | 'manual';
  stockRect: Rect | null;
  /** Grid holes switched off by hand, "i,j". */
  disabledScrews: string[];
  /** Manual mode: grid holes the user put a screw in, "i,j". */
  manualScrews: string[];
  fixing: Fixing;
  params: StockParams;
  gauge: GaugeParams;
  pointing: PointingParams;
  templates: Template[];
  sharedWith?: SharedWith;
}

export interface PrepData {
  version: 1;
  projects: PrepProject[];
}
