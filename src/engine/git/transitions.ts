import { GitError } from './errors';
import type { TreeFiles } from './graph';
import { readBlob } from './objects';
import type { RepoContext } from './store';
import { readWork, removeWork, workBlobSha, writeWork } from './worktree';

export function unionPaths(...trees: TreeFiles[]): string[] {
  const paths = new Set<string>();
  for (const tree of trees) for (const rel of Object.keys(tree)) paths.add(rel);
  return [...paths].sort();
}

export function changedPaths(from: TreeFiles, to: TreeFiles): string[] {
  return unionPaths(from, to).filter((rel) => from[rel] !== to[rel]);
}

export function hasLocalChange(ctx: RepoContext, rel: string, head: TreeFiles, index: TreeFiles): boolean {
  return index[rel] !== head[rel] || workBlobSha(ctx.fs, ctx.root, rel) !== index[rel];
}

function formatList(paths: string[]): string {
  return paths.map((rel) => `\t${rel}`).join('\n');
}

export function assertCanTransition(
  ctx: RepoContext,
  index: TreeFiles,
  head: TreeFiles,
  target: TreeFiles,
  action: string,
): void {
  const changed = changedPaths(head, target);
  const dirty = changed.filter((rel) => hasLocalChange(ctx, rel, head, index));
  if (dirty.length > 0) {
    throw new GitError(
      `error: Your local changes would be overwritten by ${action}:\n${formatList(dirty)}\nAborting`,
    );
  }
  const untracked = changed.filter(
    (rel) => target[rel] !== undefined && index[rel] === undefined && readWork(ctx.fs, ctx.root, rel) !== undefined,
  );
  if (untracked.length > 0) {
    throw new GitError(
      `error: The following untracked working tree files would be overwritten by ${action}:\n${formatList(untracked)}\nAborting`,
    );
  }
}

export function writeTreePaths(ctx: RepoContext, paths: string[], tree: TreeFiles): void {
  for (const rel of paths) {
    const sha = tree[rel];
    if (sha === undefined) {
      removeWork(ctx.fs, ctx.root, rel);
    } else {
      writeWork(ctx.fs, ctx.root, rel, readBlob(ctx.fs, ctx.gitDir, sha));
    }
  }
}

export function applyTransition(ctx: RepoContext, index: TreeFiles, head: TreeFiles, target: TreeFiles): TreeFiles {
  const paths = changedPaths(head, target);
  writeTreePaths(ctx, paths, target);
  const next: TreeFiles = { ...index };
  for (const rel of paths) {
    const sha = target[rel];
    if (sha === undefined) delete next[rel];
    else next[rel] = sha;
  }
  return next;
}
