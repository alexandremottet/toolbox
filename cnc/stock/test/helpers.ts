import { type Contour, type Instance, type Part, distToSegment, partFromContours, placedContours, pointInContour } from '../src';

/** L with arms `arm` wide, legs `size` long. */
export const lPart = (size: number, arm: number, id = `L${size}`): Part =>
  partFromContours(
    [
      [
        { x: 0, y: 0 },
        { x: size, y: 0 },
        { x: size, y: arm },
        { x: arm, y: arm },
        { x: arm, y: size },
        { x: 0, y: size },
      ],
    ],
    id,
  );

function contourDist(a: Contour, b: Contour): number {
  let d = Infinity;
  for (const p of a) for (let i = 0; i < b.length; i++) d = Math.min(d, distToSegment(p, b[i]!, b[(i + 1) % b.length]!));
  for (const p of b) for (let i = 0; i < a.length; i++) d = Math.min(d, distToSegment(p, a[i]!, a[(i + 1) % a.length]!));
  return d;
}

/** Smallest distance between two different instances (0 when one is inside the other). */
export function minGap(instances: Instance[]): number {
  const placed = instances.map(placedContours);
  let best = Infinity;
  for (let i = 0; i < placed.length; i++)
    for (let j = i + 1; j < placed.length; j++)
      for (const a of placed[i]!)
        for (const b of placed[j]!) {
          if (pointInContour(a[0]!, b) || pointInContour(b[0]!, a)) return 0;
          best = Math.min(best, contourDist(a, b));
        }
  return best;
}
