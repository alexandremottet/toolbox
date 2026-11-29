import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkBoundaries } from '../src/index.ts';

function tree(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'boundaries-'));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}

const rules = { app: ['features', 'shared'], features: ['shared'], shared: ['shared'] };

describe('checkBoundaries', () => {
  it('accepts allowed imports and imports inside one slice', () => {
    const src = tree({
      'app/App.tsx': "import { A } from '../features/a/A';",
      'features/a/A.tsx': "import { x } from './x';\nimport { ui } from '../../shared/ui/Button';",
      'features/a/x.ts': 'export const x = 1;',
      'shared/ui/Button.tsx': "import { y } from '../lib/y';",
    });
    expect(checkBoundaries(src, rules)).toEqual([]);
  });

  it('reports cross-slice, upward and unknown-layer imports', () => {
    const src = tree({
      'features/a/A.tsx': "import { B } from '../b/B';",
      'features/b/B.tsx': "import { App } from '../../app/App';",
      'shared/x.ts': "import('../features/a/A');",
      'misc/z.ts': '',
    });
    expect(checkBoundaries(src, rules).map((v) => v.reason)).toEqual(
      expect.arrayContaining([
        'features/a may not import another features slice (b)',
        'features may not import app',
        'shared may not import features',
        '"misc" is not a known layer',
      ]),
    );
  });
});
