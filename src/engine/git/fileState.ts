import type { VirtualFS } from '../fs/VirtualFS';
import { dirname, isInside, joinPath } from '../fs/path';
import { GitRepository } from './GitRepository';
import { relativeTo } from './worktree';

export type FileGitState = 'conflict' | 'modified' | 'untracked' | 'committed';

export function findRepoRoot(fs: VirtualFS, dir: string): string | null {
  let current = dir;
  for (;;) {
    if (fs.exists(joinPath(current, '.git'))) return current;
    if (current === '/') return null;
    current = dirname(current);
  }
}

export function fileGitState(fs: VirtualFS, path: string): FileGitState | null {
  const root = findRepoRoot(fs, dirname(path));
  if (root === null || isInside(path, joinPath(root, '.git'))) return null;
  const rel = relativeTo(root, path);
  const status = GitRepository.open(fs, root).status();
  if (status.conflicts.includes(rel)) return 'conflict';
  if (status.staged.some((change) => change.path === rel) || status.unstaged.some((change) => change.path === rel)) {
    return 'modified';
  }
  if (status.untracked.includes(rel)) return 'untracked';
  return 'committed';
}
