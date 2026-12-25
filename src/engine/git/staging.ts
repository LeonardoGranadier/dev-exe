import { GitError } from './errors';
import { filesOf, type TreeFiles } from './graph';
import { ignoreMatcher } from './ignore';
import { readBlob, writeObject } from './objects';
import { readConflicts, readHead, readIndex, writeConflicts, writeIndex, type RepoContext } from './store';
import { unionPaths } from './transitions';
import { isUnder, listWorkFiles, readWork, relativeTo, writeWork } from './worktree';
import { resolveRevision } from './revision';

function pathspecError(input: string): GitError {
  return new GitError(`error: pathspec '${input}' did not match any file(s) known to git`);
}

function ignoredError(paths: string[]): GitError {
  return new GitError(
    `Os seguintes caminhos são ignorados por um dos seus arquivos .gitignore:\n${paths.join('\n')}`,
  );
}

export function addPaths(ctx: RepoContext, inputs: string[]): void {
  const index: TreeFiles = { ...readIndex(ctx.fs, ctx.gitDir) };
  const headFiles = filesOf(ctx.fs, ctx.gitDir, readHead(ctx.fs, ctx.gitDir).sha);
  const ignored = ignoreMatcher(ctx.fs, ctx.root);
  const isTracked = (path: string): boolean => index[path] !== undefined || headFiles[path] !== undefined;
  const resolved = new Set<string>();
  for (const input of inputs) {
    const rel = relativeTo(ctx.root, input);
    const inScope = listWorkFiles(ctx.fs, ctx.root).filter((path) => isUnder(path, rel));
    const present = inScope.filter((path) => isTracked(path) || !ignored(path));
    const ignoredHere = inScope.filter((path) => !isTracked(path) && ignored(path));
    const tracked = unionPaths(index, headFiles).filter((path) => isUnder(path, rel));
    if (present.length === 0 && tracked.length === 0) {
      if (ignoredHere.length > 0 && rel !== '') throw ignoredError(ignoredHere);
      if (ignoredHere.length === 0) throw pathspecError(input);
    }
    const presentSet = new Set(present);
    for (const path of present) {
      const content = readWork(ctx.fs, ctx.root, path);
      if (content === undefined) continue;
      index[path] = writeObject(ctx.fs, ctx.gitDir, { type: 'blob', content });
      resolved.add(path);
    }
    for (const path of tracked) {
      if (!presentSet.has(path)) delete index[path];
    }
  }
  writeConflicts(ctx.fs, ctx.gitDir, readConflicts(ctx.fs, ctx.gitDir).filter((path) => !resolved.has(path)));
  writeIndex(ctx.fs, ctx.gitDir, index);
}

export function unstagePaths(ctx: RepoContext, inputs: string[]): void {
  const index: TreeFiles = { ...readIndex(ctx.fs, ctx.gitDir) };
  const headFiles = filesOf(ctx.fs, ctx.gitDir, readHead(ctx.fs, ctx.gitDir).sha);
  for (const input of inputs) {
    const rel = relativeTo(ctx.root, input);
    const candidates = unionPaths(index, headFiles).filter((path) => isUnder(path, rel));
    if (candidates.length === 0) throw pathspecError(input);
    for (const path of candidates) {
      const committed = headFiles[path];
      if (committed === undefined) delete index[path];
      else index[path] = committed;
    }
  }
  writeIndex(ctx.fs, ctx.gitDir, index);
}

export function restorePaths(ctx: RepoContext, inputs: string[], rev?: string): void {
  const index: TreeFiles = { ...readIndex(ctx.fs, ctx.gitDir) };
  const source: TreeFiles =
    rev === undefined ? index : filesOf(ctx.fs, ctx.gitDir, resolveRevision(ctx.fs, ctx.gitDir, rev));
  for (const input of inputs) {
    const rel = relativeTo(ctx.root, input);
    const candidates = Object.keys(source).filter((path) => isUnder(path, rel));
    if (candidates.length === 0) throw pathspecError(input);
    for (const path of candidates) {
      const sha = source[path];
      writeWork(ctx.fs, ctx.root, path, readBlob(ctx.fs, ctx.gitDir, sha));
      if (rev !== undefined) index[path] = sha;
    }
  }
  if (rev !== undefined) writeIndex(ctx.fs, ctx.gitDir, index);
}
