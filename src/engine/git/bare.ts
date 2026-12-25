import type { VirtualFS } from '../fs/VirtualFS';
import { normalizePath } from '../fs/path';
import { assertBranchName } from './branches';
import { FALLBACK_AUTHOR, writeCommit } from './commit';
import { GitError } from './errors';
import { GitRepository } from './GitRepository';
import { filesOf } from './graph';
import { remoteDirOf } from './hosts';
import { objectsDir, writeObject } from './objects';
import { childPath, readHead, readRef, writeRef, type RepoContext } from './store';

const DEFAULT_BRANCH = 'main';

export interface BareOptions {
  initialBranch?: string;
}

export function createBareRepository(fs: VirtualFS, dir: string, opts: BareOptions = {}): void {
  const root = normalizePath(dir);
  const branch = opts.initialBranch ?? DEFAULT_BRANCH;
  assertBranchName(branch);
  fs.mkdir(objectsDir(root), { recursive: true });
  fs.mkdir(childPath(root, 'refs/heads'), { recursive: true });
  fs.writeFile(childPath(root, 'HEAD'), `ref: refs/heads/${branch}\n`);
}

export function seedRemoteRepository(
  fs: VirtualFS,
  dir: string,
  files: Record<string, string>,
  message: string,
  opts: BareOptions & { now?: () => number } = {},
): string {
  const root = normalizePath(dir);
  const branch = opts.initialBranch ?? DEFAULT_BRANCH;
  createBareRepository(fs, root, { initialBranch: branch });
  const now = opts.now ?? (() => Date.now());
  const ctx: RepoContext = { fs, root, gitDir: root, now };

  const tree: Record<string, string> = {};
  for (const [rel, content] of Object.entries(files)) {
    tree[rel] = writeObject(fs, root, { type: 'blob', content });
  }
  const sha = writeCommit(ctx, tree, [], message, FALLBACK_AUTHOR, now());
  writeRef(fs, root, `refs/heads/${branch}`, sha);
  return sha;
}

export function cloneRepository(fs: VirtualFS, source: string, targetDir: string): void {
  const remote = normalizePath(remoteDirOf(source));
  const target = normalizePath(targetDir);
  if (!fs.isFile(childPath(remote, 'HEAD')) || !fs.isDir(objectsDir(remote))) {
    throw new GitError(`fatal: '${source}' não parece ser um repositório Git`);
  }
  if (fs.isDir(target) && fs.readdir(target).length > 0) {
    throw new GitError(`fatal: o caminho de destino '${targetDir}' já existe e não é um diretório vazio.`);
  }

  const branch = readHead(fs, remote).branch ?? DEFAULT_BRANCH;
  const remoteHasBranch = readRef(fs, remote, `refs/heads/${branch}`) !== null;
  fs.mkdir(target, { recursive: true });
  const repo = GitRepository.init(fs, target, { initialBranch: branch });
  repo.addRemote('origin', source);
  repo.fetch('origin');
  if (!remoteHasBranch) return;

  const startRev = `origin/${branch}`;
  repo.createBranch(branch, startRev);
  const sha = repo.resolve(startRev);
  if (Object.keys(filesOf(fs, childPath(target, '.git'), sha)).length > 0) {
    repo.restorePaths([target], startRev);
  }
  repo.setConfig(`branch.${branch}.remote`, 'origin');
  repo.setConfig(`branch.${branch}.merge`, `refs/heads/${branch}`);
}
