/** Render counts per component name; only recorded under Vitest, a no-op in the app. */
export const renderCounts = new Map<string, number>();

export function countRender(name: string) {
  if (import.meta.env.MODE === 'test') renderCounts.set(name, (renderCounts.get(name) ?? 0) + 1);
}
