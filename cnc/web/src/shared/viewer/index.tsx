import { Suspense, lazy, type ComponentProps } from 'react';

const Viewer = lazy(() => import('./NcViewer').then((m) => ({ default: m.NcViewer })));

/** 3D view, loaded on first use (three.js stays out of the main bundle). */
export function NcViewer(props: ComponentProps<typeof Viewer>) {
  return (
    <Suspense fallback={<p className="text-sm text-c-muted">Chargement de la vue 3D…</p>}>
      <Viewer {...props} />
    </Suspense>
  );
}

export { SectionsViewer } from './SectionsViewer';
