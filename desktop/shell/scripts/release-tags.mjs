// After `changeset version`: tags each desktop app (and the all-in-one shell) at its version and opens its GitHub Release.
// Usage: node desktop/shell/scripts/release-tags.mjs  (needs git push rights and GH_TOKEN for `gh`)
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { apps, desktopDir, rootDir } from './lib.mjs';

const git = (...args) => execFileSync('git', args, { cwd: rootDir, encoding: 'utf8' }).trim();

/** Body of the `## <version>` section of a changesets CHANGELOG.md. */
export function changelogSection(changelog, version) {
  const lines = changelog.split('\n');
  const start = lines.findIndex((l) => l.trim() === `## ${version}`);
  if (start < 0) return '';
  const end = lines.findIndex((l, k) => k > start && l.startsWith('## '));
  return lines.slice(start + 1, end < 0 ? undefined : end).join('\n').trim();
}

for (const dir of [...apps.map((a) => a.dir), desktopDir]) {
  const { name, version } = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  const tag = `${name}@${version}`;
  if (git('tag', '--list', tag)) continue;
  const log = join(dir, 'CHANGELOG.md');
  const notes = (existsSync(log) && changelogSection(readFileSync(log, 'utf8'), version)) || `${name} ${version}`;
  git('tag', tag);
  git('push', 'origin', `refs/tags/${tag}`);
  execFileSync('gh', ['release', 'create', tag, '--title', tag, '--notes', notes, '--verify-tag'], { cwd: rootDir, stdio: 'inherit' });
  console.log(`Publié : ${tag}`);
}
