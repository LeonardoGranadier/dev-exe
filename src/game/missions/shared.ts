import type { VirtualFS } from '../../engine/fs/VirtualFS';
import { PROJECT_DIR, dirname, joinPath } from '../../engine/fs/path';
import { GitRepository } from '../../engine/git/GitRepository';

export const SERVER_REMOTE = '/home/dev/servidor/loja.git';
export const REMOTE_NAME = 'origin';

export function projectPath(relative: string): string {
  return joinPath(PROJECT_DIR, relative);
}

export function ensureDir(fs: VirtualFS, path: string): void {
  if (!fs.exists(path)) fs.mkdir(path, { recursive: true });
}

export function ensureFile(fs: VirtualFS, path: string, content: string): void {
  if (fs.exists(path)) return;
  fs.mkdir(dirname(path), { recursive: true });
  fs.writeFile(path, content);
}

export function ensureBareRemote(fs: VirtualFS, path: string): void {
  ensureDir(fs, joinPath(path, 'objects'));
  ensureDir(fs, joinPath(path, 'refs', 'heads'));
  ensureFile(fs, joinPath(path, 'HEAD'), 'ref: refs/heads/main\n');
}

export function fileContains(fs: VirtualFS, path: string, pattern: RegExp): boolean {
  return fs.isFile(path) && pattern.test(fs.readFile(path));
}

export function openProject(fs: VirtualFS): GitRepository | null {
  try {
    const repo = GitRepository.open(fs, PROJECT_DIR);
    return repo.root === PROJECT_DIR ? repo : null;
  } catch {
    return null;
  }
}

const HISTORY_LIMIT = 500;

export function historyMessages(repo: GitRepository, rev: string): string[] {
  const pending = [repo.resolve(rev)];
  const seen = new Set<string>();
  const messages: string[] = [];
  for (let next = pending.pop(); next !== undefined && seen.size < HISTORY_LIMIT; next = pending.pop()) {
    if (seen.has(next)) continue;
    seen.add(next);
    const commit = repo.log({ rev: next, limit: 1 })[0];
    if (commit === undefined) continue;
    messages.push(commit.message);
    pending.push(...commit.parents);
  }
  return messages;
}

export function serverRef(fs: VirtualFS, branch: string): string {
  const path = joinPath(SERVER_REMOTE, 'refs', 'heads', branch);
  return fs.isFile(path) ? fs.readFile(path).trim() : '';
}

