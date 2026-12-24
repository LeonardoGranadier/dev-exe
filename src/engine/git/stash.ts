import { authorOf, firstLine, writeCommit } from './commit';
import { GitError } from './errors';
import { filesOf, type TreeFiles } from './graph';
import { mergeFiles } from './merge3';
import { readCommit, writeObject } from './objects';
import {
  appendReflog,
  readHead,
  readIndex,
  readStashes,
  writeIndex,
  writeStashes,
  type RepoContext,
} from './store';
import {
  applyTransition,
  assertCanTransition,
  changedPaths,
  hasLocalChange,
  unionPaths,
  writeTreePaths,
} from './transitions';
import type { StashEntry, StashRecord } from './types';
import { readWork } from './worktree';

function stashAt(ctx: RepoContext, position: number): StashRecord {
  const stashes = readStashes(ctx.fs, ctx.gitDir);
  if (stashes.length === 0) throw new GitError('No stash entries found.');
  const record = stashes[position];
  if (record === undefined) throw new GitError(`fatal: stash@{${position}} is not a stash reference`);
  return record;
}

function snapshotWork(ctx: RepoContext, paths: string[]): TreeFiles {
  const files: TreeFiles = {};
  for (const rel of paths) {
    const content = readWork(ctx.fs, ctx.root, rel);
    if (content !== undefined) files[rel] = writeObject(ctx.fs, ctx.gitDir, { type: 'blob', content });
  }
  return files;
}

export function stashPush(ctx: RepoContext, message?: string): void {
  const head = readHead(ctx.fs, ctx.gitDir);
  if (head.sha === null) throw new GitError('fatal: You do not have the initial commit yet');
  const index = readIndex(ctx.fs, ctx.gitDir);
  const headFiles = filesOf(ctx.fs, ctx.gitDir, head.sha);
  const tracked = unionPaths(index, headFiles);
  if (!tracked.some((rel) => hasLocalChange(ctx, rel, headFiles, index))) {
    throw new GitError('No local changes to save');
  }
  const subject = firstLine(readCommit(ctx.fs, ctx.gitDir, head.sha).message);
  const text = message ?? `WIP on ${head.branch ?? 'HEAD'}: ${head.sha.slice(0, 7)} ${subject}`;
  const now = ctx.now();
  const sha = writeCommit(ctx, snapshotWork(ctx, tracked), [head.sha], text, authorOf(ctx), now);
  const record: StashRecord = { message: text, sha, head: head.sha, timestamp: now, index: { ...index } };
  writeStashes(ctx.fs, ctx.gitDir, [record, ...readStashes(ctx.fs, ctx.gitDir)]);
  writeTreePaths(ctx, tracked, headFiles);
  writeIndex(ctx.fs, ctx.gitDir, { ...headFiles });
  appendReflog(ctx.fs, ctx.gitDir, sha, 'stash', text);
}

export function stashList(ctx: RepoContext): StashEntry[] {
  return readStashes(ctx.fs, ctx.gitDir).map((record, index) => ({ index, message: record.message, sha: record.sha }));
}

export function stashApply(ctx: RepoContext, position: number = 0): void {
  const record = stashAt(ctx, position);
  const head = readHead(ctx.fs, ctx.gitDir);
  const index = readIndex(ctx.fs, ctx.gitDir);
  const headFiles = filesOf(ctx.fs, ctx.gitDir, head.sha);
  const outcome = mergeFiles(
    ctx.fs,
    ctx.gitDir,
    filesOf(ctx.fs, ctx.gitDir, record.head),
    headFiles,
    filesOf(ctx.fs, ctx.gitDir, record.sha),
    `stash@{${position}}`,
  );
  if (outcome.conflicts.length > 0) {
    throw new GitError(`error: Conflicts in stash apply:\n${outcome.conflicts.map((rel) => `\t${rel}`).join('\n')}`);
  }
  assertCanTransition(ctx, index, headFiles, outcome.files, 'stash apply');
  const next = applyTransition(ctx, index, headFiles, outcome.files);
  for (const rel of changedPaths(headFiles, outcome.files)) {
    const staged: string | undefined = record.index[rel];
    if (staged === undefined) delete next[rel];
    else next[rel] = staged;
  }
  writeIndex(ctx.fs, ctx.gitDir, next);
}

function dropAt(ctx: RepoContext, position: number): void {
  stashAt(ctx, position);
  writeStashes(
    ctx.fs,
    ctx.gitDir,
    readStashes(ctx.fs, ctx.gitDir).filter((_, index) => index !== position),
  );
}

export function stashPop(ctx: RepoContext, position: number = 0): void {
  stashApply(ctx, position);
  dropAt(ctx, position);
}

export function stashDrop(ctx: RepoContext, position: number = 0): void {
  dropAt(ctx, position);
}
