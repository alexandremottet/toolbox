import type { CategoryId } from '@toolbox/comptes-core';
import { useCategories } from './categories';

export function CategoryIcon({ category, size = 28 }: { category: CategoryId; size?: number }) {
  const c = useCategories().get(category);
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-lg"
      style={{ width: size, height: size, background: `${c.color}22` }}
    >
      <c.Icon style={{ color: c.color, width: size * 0.55, height: size * 0.55 }} />
    </span>
  );
}

export function CategoryDot({ category }: { category: CategoryId }) {
  const c = useCategories().get(category);
  return <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: c.color }} />;
}
