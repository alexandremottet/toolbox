import { newId } from '@toolbox/cnc-core';
import { DEFAULT_POINTING_DEPTH } from '@toolbox/cnc-stock';
import type { Fixing, GaugeParams, PointingParams, PrepData, PrepProject, StockParams } from './types';

export const defaultStockParams = (): StockParams => ({
  pitch: 50,
  headDiameter: 10,
  screwMargin: 6,
  edgeMargin: 5,
  partGap: 5,
  minTotal: 4,
  minPerQuadrant: 1,
  thickness: 20,
  maxW: 800,
  maxH: 600,
  clampMargin: 20,
  refX: 0,
  refY: 0,
  screwFootprint: null,
  toolDiameter: 6,
  blockOverlap: true,
  fillW: 550,
  fillH: 230,
  fillX: null,
  fillY: null,
  fillTarget: false,
});

export const defaultGaugeParams = (): GaugeParams => ({
  style: 'L',
  corner: 'bl',
  thickness: 12,
  holeDiameter: 6.1,
  counterboreDiameter: 11,
  counterboreDepth: 6.5,
  cornerRelief: 6,
  support: true,
  supportThickness: 10,
  reliefMargin: 1,
  supportInset: 0.5,
  existing: null,
});

export const defaultPointingParams = (): PointingParams => ({ depth: DEFAULT_POINTING_DEPTH, drillDiameter: 6.5, endX: null, endY: null, refI: 1, refJ: 1, templateId: null, sourceKey: '', generatedAt: 0 });

export const defaultFixing = (): Fixing => ({ kind: 'full', minTotal: 1, variantId: '', label: '' });

export const defaultPrepData = (): PrepData => ({ version: 1, projects: [] });

export function newPrepProject(name: string): PrepProject {
  const now = Date.now();
  return {
    id: newId(),
    name,
    notes: '',
    createdAt: now,
    updatedAt: now,
    parts: [],
    instances: [],
    stockMode: 'grid',
    layoutMode: 'quantity',
    stockRect: null,
    disabledScrews: [],
    manualScrews: [],
    fixing: defaultFixing(),
    params: defaultStockParams(),
    gauge: defaultGaugeParams(),
    pointing: defaultPointingParams(),
    templates: [],
  };
}
