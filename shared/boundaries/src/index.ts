import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

/**
 * Layer of a file, from its path relative to src: `features/brands/x.tsx` is layer `features`, slice `brands`.
 * `allow` lists the layers a layer may import; the same slice is always allowed, other slices of the same
 * layer only when the layer is listed in its own `allow`.
 */
export interface LayerRules {
  [layer: string]: readonly string[];
}

export interface Violation {
  file: string;
  import: string;
  reason: string;
}

const IMPORT = /(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g;

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : /\.(ts|tsx)$/.test(e.name) ? [join(dir, e.name)] : [],
  );
}

function locate(srcDir: string, file: string): { layer: string; slice: string } {
  const parts = relative(srcDir, file).split(sep);
  return { layer: parts[0]!, slice: parts.length > 2 ? parts[1]! : '' };
}

/** Relative imports in `srcDir` that cross layers against `rules`. Files in unknown layers are reported too. */
export function checkBoundaries(srcDir: string, rules: LayerRules): Violation[] {
  const root = resolve(srcDir);
  const violations: Violation[] = [];
  for (const file of walk(root)) {
    const from = locate(root, file);
    const rel = relative(root, file);
    if (!(from.layer in rules)) {
      violations.push({ file: rel, import: '', reason: `"${from.layer}" is not a known layer` });
      continue;
    }
    for (const [, spec] of readFileSync(file, 'utf8').matchAll(IMPORT)) {
      const target = resolve(dirname(file), spec!);
      if (!target.startsWith(root + sep)) continue;
      const to = locate(root, target);
      if (to.layer === from.layer && to.slice === from.slice) continue;
      const allowed = rules[from.layer]!.includes(to.layer);
      if (!allowed)
        violations.push({
          file: rel,
          import: spec!,
          reason:
            to.layer === from.layer
              ? `${from.layer}/${from.slice} may not import another ${to.layer} slice (${to.slice})`
              : `${from.layer} may not import ${to.layer}`,
        });
    }
  }
  return violations;
}
