import type { VirtualFS } from '../fs/VirtualFS';
import { GitError } from './errors';
import { hasObject, objectsDir, readCommit } from './objects';
import { readHead, readReflog, readRef } from './store';

const MODIFIER = /([~^])(\d*)/g;
const REFLOG_BASE = /^HEAD@\{(\d+)\}/;

export function resolveRevision(fs: VirtualFS, gitDir: string, rev: string): string {
  const unknown = (): GitError => new GitError(`fatal: ambiguous argument '${rev}': unknown revision`);
  const reflog = REFLOG_BASE.exec(rev);
  const modifiersAt = reflog ? reflog[0].length : rev.search(/[~^]/);
  const baseEnd = modifiersAt === -1 ? rev.length : modifiersAt;
  const suffix = rev.slice(baseEnd);
  if (!/^(?:[~^]\d*)*$/.test(suffix)) throw unknown();

  const start = reflog
    ? readReflog(fs, gitDir)[Number(reflog[1])]?.sha ?? null
    : resolveBase(fs, gitDir, rev.slice(0, baseEnd));
  if (start === null) throw unknown();

  let sha = start;
  for (const match of suffix.matchAll(MODIFIER)) {
    const [, operator, digits] = match;
    const count = digits === '' ? 1 : Number(digits);
    if (operator === '~') {
      for (let step = 0; step < count; step++) sha = parentOf(fs, gitDir, sha, 0, unknown);
    } else if (count > 0) {
      sha = parentOf(fs, gitDir, sha, count - 1, unknown);
    }
  }
  return sha;
}

function resolveBase(fs: VirtualFS, gitDir: string, base: string): string | null {
  if (base === '') return null;
  if (base === 'HEAD') return readHead(fs, gitDir).sha;
  const branch = readRef(fs, gitDir, `refs/heads/${base}`);
  if (branch !== null) return branch;
  if (base.includes('/')) {
    const remote = readRef(fs, gitDir, `refs/remotes/${base}`);
    if (remote !== null) return remote;
  }
  if (/^[0-9a-f]{4,40}$/.test(base)) return resolvePrefix(fs, gitDir, base);
  return null;
}

function resolvePrefix(fs: VirtualFS, gitDir: string, prefix: string): string | null {
  const dir = objectsDir(gitDir);
  if (!fs.isDir(dir)) return null;
  const matches = fs.readdir(dir).filter((name) => name.startsWith(prefix));
  return matches.length === 1 ? matches[0] : null;
}

function parentOf(fs: VirtualFS, gitDir: string, sha: string, index: number, unknown: () => GitError): string {
  if (!hasObject(fs, gitDir, sha)) throw unknown();
  const parent = readCommit(fs, gitDir, sha).parents[index];
  if (parent === undefined) throw unknown();
  return parent;
}
