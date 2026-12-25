import type { FileChange, GitStatus } from './types';
import { filesOf, type TreeFiles } from './graph';
import { readBlob } from './objects';
import { formatFileDiff } from './diff';
import { ignoreMatcher } from './ignore';
import { readConflicts, readHead, readIndex, readMarker, readRebaseState, type RepoContext } from './store';
import { resolveRevision } from './revision';
import { unionPaths } from './transitions';
import { listWorkFiles, readWork, workBlobSha } from './worktree';

export function statusOf(ctx: RepoContext): GitStatus {
  const head = readHead(ctx.fs, ctx.gitDir);
  const headFiles = filesOf(ctx.fs, ctx.gitDir, head.sha);
  const index = readIndex(ctx.fs, ctx.gitDir);

  const staged: FileChange[] = [];
  for (const path of unionPaths(headFiles, index)) {
    const before = headFiles[path];
    const after = index[path];
    if (before === undefined && after !== undefined) staged.push({ path, kind: 'new' });
    else if (before !== undefined && after === undefined) staged.push({ path, kind: 'deleted' });
    else if (before !== after) staged.push({ path, kind: 'modified' });
  }

  const unstaged: FileChange[] = [];
  for (const path of Object.keys(index).sort()) {
    const work = workBlobSha(ctx.fs, ctx.root, path);
    if (work === undefined) unstaged.push({ path, kind: 'deleted' });
    else if (work !== index[path]) unstaged.push({ path, kind: 'modified' });
  }

  const ignored = ignoreMatcher(ctx.fs, ctx.root);
  const untracked = listWorkFiles(ctx.fs, ctx.root).filter((path) => index[path] === undefined && !ignored(path));

  return {
    branch: head.branch,
    headSha: head.sha,
    staged,
    unstaged,
    untracked,
    conflicts: readConflicts(ctx.fs, ctx.gitDir),
    merging: readMarker(ctx.fs, ctx.gitDir, 'MERGE_HEAD') !== null,
    rebasing: readRebaseState(ctx.fs, ctx.gitDir) !== null,
  };
}

export function diffOf(ctx: RepoContext, options: { staged?: boolean; rev?: string }): string {
  const index = readIndex(ctx.fs, ctx.gitDir);
  const base: TreeFiles =
    options.rev !== undefined
      ? filesOf(ctx.fs, ctx.gitDir, resolveRevision(ctx.fs, ctx.gitDir, options.rev))
      : options.staged
        ? filesOf(ctx.fs, ctx.gitDir, readHead(ctx.fs, ctx.gitDir).sha)
        : index;

  let out = '';
  for (const path of unionPaths(base, index)) {
    const before = base[path] === undefined ? null : readBlob(ctx.fs, ctx.gitDir, base[path]);
    const after = options.staged
      ? index[path] === undefined
        ? null
        : readBlob(ctx.fs, ctx.gitDir, index[path])
      : readWork(ctx.fs, ctx.root, path) ?? null;
    out += formatFileDiff(path, before, after);
  }
  return out;
}
