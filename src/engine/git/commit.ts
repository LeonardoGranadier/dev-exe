import { GitError } from './errors';
import type { TreeFiles } from './graph';
import { filesOf } from './graph';
import { ignoreMatcher } from './ignore';
import { writeObject } from './objects';
import {
  appendReflog,
  attachHead,
  detachHead,
  readConfig,
  readConflicts,
  readHead,
  readIndex,
  readMarker,
  readRebaseState,
  removeMarker,
  writeIndex,
  writeRef,
  type RepoContext,
} from './store';
import { changedPaths, unionPaths } from './transitions';
import { listWorkFiles, readWork, workBlobSha } from './worktree';

export const FALLBACK_AUTHOR = 'Dev <dev@devexe.local>';
const FALLBACK_EMAIL = 'dev@devexe.local';

export function firstLine(message: string): string {
  return message.split('\n')[0] ?? '';
}

export function authorOf(ctx: RepoContext): string {
  const config = readConfig(ctx.fs, ctx.gitDir);
  const name = config.get('user.name');
  if (name === undefined) return FALLBACK_AUTHOR;
  return `${name} <${config.get('user.email') ?? FALLBACK_EMAIL}>`;
}

export function writeCommit(
  ctx: RepoContext,
  files: TreeFiles,
  parents: string[],
  message: string,
  author: string,
  timestamp: number,
): string {
  const tree = writeObject(ctx.fs, ctx.gitDir, { type: 'tree', files });
  return writeObject(ctx.fs, ctx.gitDir, { type: 'commit', tree, parents, message, author, timestamp });
}

export function moveHead(ctx: RepoContext, sha: string, action: string, message: string): void {
  const head = readHead(ctx.fs, ctx.gitDir);
  if (head.branch !== null) writeRef(ctx.fs, ctx.gitDir, `refs/heads/${head.branch}`, sha);
  else detachHead(ctx.fs, ctx.gitDir, sha);
  appendReflog(ctx.fs, ctx.gitDir, sha, action, message);
}

export function checkoutBranchRef(ctx: RepoContext, branch: string | null, sha: string): void {
  if (branch !== null) attachHead(ctx.fs, ctx.gitDir, branch);
  else detachHead(ctx.fs, ctx.gitDir, sha);
}

export function isWorkingTreeClean(ctx: RepoContext, index: TreeFiles): boolean {
  const ignored = ignoreMatcher(ctx.fs, ctx.root);
  const untracked = listWorkFiles(ctx.fs, ctx.root).some((rel) => index[rel] === undefined && !ignored(rel));
  if (untracked) return false;
  return Object.keys(index).every((rel) => workBlobSha(ctx.fs, ctx.root, rel) === index[rel]);
}

export function assertNoStagedChanges(index: TreeFiles, headFiles: TreeFiles, action: string): void {
  const staged = changedPaths(headFiles, index);
  if (staged.length > 0) {
    const list = staged.map((rel) => `\t${rel}`).join('\n');
    throw new GitError(`error: Your local changes would be overwritten by ${action}:\n${list}\nAborting`);
  }
}

function stageTracked(ctx: RepoContext, index: TreeFiles): TreeFiles {
  const next: TreeFiles = {};
  for (const rel of unionPaths(index)) {
    const content = readWork(ctx.fs, ctx.root, rel);
    if (content === undefined) continue;
    const sha = writeObject(ctx.fs, ctx.gitDir, { type: 'blob', content });
    next[rel] = sha;
  }
  return next;
}

export function commitIndex(ctx: RepoContext, message: string, options: { all?: boolean } = {}): string {
  if (readRebaseState(ctx.fs, ctx.gitDir) !== null) {
    throw new GitError('fatal: rebase em andamento: resolva os conflitos, faça add e use rebase --continue');
  }
  if (message.trim() === '') throw new GitError('Aborting commit due to empty commit message.');
  const head = readHead(ctx.fs, ctx.gitDir);
  const headFiles = filesOf(ctx.fs, ctx.gitDir, head.sha);
  let index = readIndex(ctx.fs, ctx.gitDir);
  if (options.all) {
    index = stageTracked(ctx, index);
    writeIndex(ctx.fs, ctx.gitDir, index);
  }
  if (readConflicts(ctx.fs, ctx.gitDir).length > 0) {
    throw new GitError('error: Committing is not possible because you have unmerged files.');
  }
  const mergeHead = readMarker(ctx.fs, ctx.gitDir, 'MERGE_HEAD');
  if (mergeHead === null && changedPaths(headFiles, index).length === 0) {
    if (isWorkingTreeClean(ctx, index)) throw new GitError('nothing to commit, working tree clean');
    throw new GitError('no changes added to commit (use "git add" and/or "git commit -a")');
  }
  const parents = [head.sha, mergeHead].filter((sha): sha is string => sha !== null);
  const sha = writeCommit(ctx, index, parents, message, authorOf(ctx), ctx.now());
  const action = mergeHead !== null ? 'commit (merge)' : head.sha === null ? 'commit (initial)' : 'commit';
  moveHead(ctx, sha, action, firstLine(message));
  for (const marker of ['MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD']) removeMarker(ctx.fs, ctx.gitDir, marker);
  return sha;
}
