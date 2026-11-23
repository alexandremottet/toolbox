import { memo } from 'react';
import { countRender } from '../../lib/renderCount';

interface Props {
  values: number[];
  color: string;
  className?: string;
}

const W = 100;
const H = 30;

/** Plain SVG trend line: a chart library per table row is far too heavy. */
export const Sparkline = memo(function Sparkline({ values, color, className = 'h-8 w-36' }: Props) {
  countRender('Sparkline');
  const max = Math.max(...values, 0);
  const min = Math.min(...values, 0);
  const span = max - min || 1;
  const step = values.length > 1 ? W / (values.length - 1) : 0;
  const points = values.map((v, i) => `${(i * step).toFixed(1)},${(H - ((v - min) / span) * H).toFixed(1)}`).join(' ');
  return (
    <svg className={className} viewBox={`0 -2 ${W} ${H + 4}`} preserveAspectRatio="none" aria-hidden>
      <polyline points={points} fill="none" stroke={color} strokeWidth={1.5} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
});
