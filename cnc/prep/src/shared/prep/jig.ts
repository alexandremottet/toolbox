import { gaugeFit } from '@toolbox/cnc-stock';
import type { ExistingGauge, JigSpec, PrepProject } from '../data';
import { derive, gaugeFor } from './derive';

/** The grid jig a project prints (or reuses): null in free mode or without a stock. */
export function jigOf(project: PrepProject): JigSpec | null {
  if (project.stockMode !== 'grid') return null;
  const e = project.gauge.existing;
  if (e) {
    const { source: _s, projectId: _i, projectName: _n, ...spec } = e;
    return spec;
  }
  const stock = derive(project).stock;
  if (!stock) return null;
  const g = project.gauge;
  // A support raises the printed pieces and deepens their counterbores by the same amount.
  const t = gaugeFor(project, stock)?.pieces.find((p) => p.name !== 'Support' && p.thickness)?.thickness ?? g.thickness;
  const fit = gaugeFit(stock, { pitchX: project.params.pitch, pitchY: project.params.pitch, corner: g.corner, counterboreDiameter: g.counterboreDiameter });
  return {
    style: g.style,
    corner: g.corner,
    pitch: project.params.pitch,
    thickness: t,
    holeDiameter: g.holeDiameter,
    counterboreDiameter: g.counterboreDiameter,
    counterboreDepth: g.counterboreDepth + t - g.thickness,
    cornerRelief: g.cornerRelief,
    ...fit,
  };
}

/** Snapshot of another project's jig, to reuse it. */
export function existingFrom(source: PrepProject): ExistingGauge | null {
  const spec = jigOf(source);
  return spec ? { ...spec, source: 'project', projectId: source.id, projectName: source.name } : null;
}
