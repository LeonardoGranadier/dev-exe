import { GitError } from './errors';
import { ancestorsOf, filesOf, firstParentChain, isAncestor, mergeBase, type TreeFiles } from './graph';
import { readCommit } from './objects';
import { authorOf, assertNoStagedChanges, firstLine, moveHead, writeCommit } from './commit';
import { mergeFiles } from './merge3';
import { resolveRevision } from './revision';
import {
  appendReflog,
  attachHead,
  detachHead,
  readConflicts,
  readHead,
  readIndex,
  readMarker,
  readRebaseState,
  removeMarker,
  writeConflicts,
  writeIndex,
  writeMarker,
  writeRebaseState,
  writeRef,
  type RepoContext,
} from './store';
import { applyTransition, assertCanTransition, changedPaths, writeTreePaths } from './transitions';
import type { MergeResult, PickResult, RebaseResult, RebaseState } from './types';

const PICK_MARKERS = ['MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD'];

function assertNoOperation(ctx: RepoContext): void {
  if (readRebaseState(ctx.fs, ctx.gitDir) !== null) {
    throw new GitError('fatal: rebase em andamento: use rebase --continue ou rebase --abort');
  }
  for (const marker of PICK_MARKERS) {
    if (readMarker(ctx.fs, ctx.gitDir, marker) !== null) {
      throw new GitError('fatal: há uma operação em andamento: resolva os conflitos e faça commit primeiro');
    }
  }
}

export function mergeInto(
  ctx: RepoContext,
  rev: string,
  reflogAction: 'merge' | 'pull',
  noFastForward: boolean,
): MergeResult {
  assertNoOperation(ctx);
  const head = readHead(ctx.fs, ctx.gitDir);
  const theirsSha = resolveRevision(ctx.fs, ctx.gitDir, rev);
  const index = readIndex(ctx.fs, ctx.gitDir);
  const headFiles = filesOf(ctx.fs, ctx.gitDir, head.sha);
  const theirsFiles = filesOf(ctx.fs, ctx.gitDir, theirsSha);

  if (head.sha !== null && isAncestor(ctx.fs, ctx.gitDir, theirsSha, head.sha)) {
    return { kind: 'up-to-date', conflicts: [] };
  }
  assertNoStagedChanges(index, headFiles, 'merge');
  const fastForward = head.sha === null || isAncestor(ctx.fs, ctx.gitDir, head.sha, theirsSha);
  if (fastForward && !noFastForward) {
    assertCanTransition(ctx, index, headFiles, theirsFiles, 'merge');
    writeIndex(ctx.fs, ctx.gitDir, applyTransition(ctx, index, headFiles, theirsFiles));
    moveHead(ctx, theirsSha, reflogAction, `${rev}: Fast-forward`);
    return { kind: 'fast-forward', conflicts: [] };
  }

  const baseSha = head.sha === null ? null : mergeBase(ctx.fs, ctx.gitDir, head.sha, theirsSha);
  const outcome = mergeFiles(
    ctx.fs,
    ctx.gitDir,
    filesOf(ctx.fs, ctx.gitDir, baseSha),
    headFiles,
    theirsFiles,
    rev,
  );
  assertCanTransition(ctx, index, headFiles, outcome.files, 'merge');
  const next = applyTransition(ctx, index, headFiles, outcome.files);
  writeIndex(ctx.fs, ctx.gitDir, next);

  if (outcome.conflicts.length > 0) {
    writeMarker(ctx.fs, ctx.gitDir, 'MERGE_HEAD', theirsSha);
    writeConflicts(ctx.fs, ctx.gitDir, outcome.conflicts);
    return { kind: 'conflict', conflicts: outcome.conflicts };
  }
  const parents = head.sha === null ? [theirsSha] : [head.sha, theirsSha];
  const sha = writeCommit(ctx, next, parents, `Merge branch '${rev}'`, authorOf(ctx), ctx.now());
  moveHead(ctx, sha, reflogAction, `${rev}: Merge made by the 'ort' strategy.`);
  return { kind: 'merge-commit', conflicts: [] };
}

export function mergeAbort(ctx: RepoContext): void {
  if (readMarker(ctx.fs, ctx.gitDir, 'MERGE_HEAD') === null) {
    throw new GitError('fatal: There is no merge to abort (MERGE_HEAD missing).');
  }
  const headFiles = filesOf(ctx.fs, ctx.gitDir, readHead(ctx.fs, ctx.gitDir).sha);
  const index = readIndex(ctx.fs, ctx.gitDir);
  writeTreePaths(ctx, changedPaths(index, headFiles), headFiles);
  writeIndex(ctx.fs, ctx.gitDir, { ...headFiles });
  removeMarker(ctx.fs, ctx.gitDir, 'MERGE_HEAD');
  writeConflicts(ctx.fs, ctx.gitDir, []);
}

function applyCommitChange(ctx: RepoContext, rev: string, mode: 'pick' | 'revert'): PickResult {
  assertNoOperation(ctx);
  const sha = resolveRevision(ctx.fs, ctx.gitDir, rev);
  const commit = readCommit(ctx.fs, ctx.gitDir, sha);
  const head = readHead(ctx.fs, ctx.gitDir);
  const index = readIndex(ctx.fs, ctx.gitDir);
  const headFiles = filesOf(ctx.fs, ctx.gitDir, head.sha);
  const action = mode === 'pick' ? 'cherry-pick' : 'revert';
  assertNoStagedChanges(index, headFiles, action);

  const commitFiles = filesOf(ctx.fs, ctx.gitDir, sha);
  const parentFiles = filesOf(ctx.fs, ctx.gitDir, commit.parents[0] ?? null);
  const [base, theirs] = mode === 'pick' ? [parentFiles, commitFiles] : [commitFiles, parentFiles];
  const outcome = mergeFiles(ctx.fs, ctx.gitDir, base, headFiles, theirs, sha.slice(0, 7));
  assertCanTransition(ctx, index, headFiles, outcome.files, action);
  writeIndex(ctx.fs, ctx.gitDir, applyTransition(ctx, index, headFiles, outcome.files));

  if (outcome.conflicts.length > 0) {
    writeMarker(ctx.fs, ctx.gitDir, mode === 'pick' ? 'CHERRY_PICK_HEAD' : 'REVERT_HEAD', sha);
    writeConflicts(ctx.fs, ctx.gitDir, outcome.conflicts);
    return { kind: 'conflict', conflicts: outcome.conflicts };
  }
  if (changedPaths(headFiles, outcome.files).length === 0) return { kind: 'applied', conflicts: [] };

  const message = mode === 'pick' ? commit.message : `Revert "${firstLine(commit.message)}"`;
  const parents = head.sha === null ? [] : [head.sha];
  const created = writeCommit(ctx, outcome.files, parents, message, authorOf(ctx), ctx.now());
  moveHead(ctx, created, action, firstLine(message));
  return { kind: 'applied', sha: created, conflicts: [] };
}

export function cherryPick(ctx: RepoContext, rev: string): PickResult {
  return applyCommitChange(ctx, rev, 'pick');
}

export function revertCommit(ctx: RepoContext, rev: string): PickResult {
  return applyCommitChange(ctx, rev, 'revert');
}

export function startRebase(ctx: RepoContext, onto: string): RebaseResult {
  assertNoOperation(ctx);
  const head = readHead(ctx.fs, ctx.gitDir);
  if (head.branch === null || head.sha === null) {
    throw new GitError('fatal: It is not possible to rebase when HEAD is detached');
  }
  const ontoSha = resolveRevision(ctx.fs, ctx.gitDir, onto);
  if (isAncestor(ctx.fs, ctx.gitDir, ontoSha, head.sha)) return { kind: 'up-to-date', conflicts: [] };

  const index = readIndex(ctx.fs, ctx.gitDir);
  const headFiles = filesOf(ctx.fs, ctx.gitDir, head.sha);
  const ontoFiles = filesOf(ctx.fs, ctx.gitDir, ontoSha);
  if (isAncestor(ctx.fs, ctx.gitDir, head.sha, ontoSha)) {
    assertCanTransition(ctx, index, headFiles, ontoFiles, 'rebase');
    writeIndex(ctx.fs, ctx.gitDir, applyTransition(ctx, index, headFiles, ontoFiles));
    writeRef(ctx.fs, ctx.gitDir, `refs/heads/${head.branch}`, ontoSha);
    appendReflog(ctx.fs, ctx.gitDir, ontoSha, 'rebase', `(finish): refs/heads/${head.branch} onto ${ontoSha}`);
    return { kind: 'rebased', conflicts: [] };
  }

  assertNoStagedChanges(index, headFiles, 'rebase');
  assertCanTransition(ctx, index, headFiles, ontoFiles, 'rebase');
  const todo = firstParentChain(ctx.fs, ctx.gitDir, head.sha, ancestorsOf(ctx.fs, ctx.gitDir, ontoSha)).reverse();
  writeIndex(ctx.fs, ctx.gitDir, applyTransition(ctx, index, headFiles, ontoFiles));
  detachHead(ctx.fs, ctx.gitDir, ontoSha);
  appendReflog(ctx.fs, ctx.gitDir, ontoSha, 'rebase', `(start): checkout ${onto}`);
  return runRebase(ctx, { branch: head.branch, origHead: head.sha, onto: ontoSha, todo, current: null });
}

function runRebase(ctx: RepoContext, initial: RebaseState): RebaseResult {
  let state = initial;
  writeRebaseState(ctx.fs, ctx.gitDir, state);
  while (state.todo.length > 0) {
    const pick = state.todo[0];
    const commit = readCommit(ctx.fs, ctx.gitDir, pick);
    const head = readHead(ctx.fs, ctx.gitDir);
    const headSha = head.sha ?? state.onto;
    const headFiles = filesOf(ctx.fs, ctx.gitDir, headSha);
    const index = readIndex(ctx.fs, ctx.gitDir);
    const outcome = mergeFiles(
      ctx.fs,
      ctx.gitDir,
      filesOf(ctx.fs, ctx.gitDir, commit.parents[0] ?? null),
      headFiles,
      filesOf(ctx.fs, ctx.gitDir, pick),
      pick.slice(0, 7),
    );
    assertCanTransition(ctx, index, headFiles, outcome.files, 'rebase');
    writeIndex(ctx.fs, ctx.gitDir, applyTransition(ctx, index, headFiles, outcome.files));

    if (outcome.conflicts.length > 0) {
      writeConflicts(ctx.fs, ctx.gitDir, outcome.conflicts);
      state = { ...state, current: pick };
      writeRebaseState(ctx.fs, ctx.gitDir, state);
      return { kind: 'conflict', conflicts: outcome.conflicts };
    }
    if (changedPaths(headFiles, outcome.files).length > 0) {
      const created = writeCommit(ctx, outcome.files, [headSha], commit.message, commit.author, ctx.now());
      moveHead(ctx, created, 'rebase', `(pick): ${firstLine(commit.message)}`);
    }
    state = { ...state, todo: state.todo.slice(1), current: null };
    writeRebaseState(ctx.fs, ctx.gitDir, state);
  }
  return finishRebase(ctx, state);
}

function finishRebase(ctx: RepoContext, state: RebaseState): RebaseResult {
  const headSha = readHead(ctx.fs, ctx.gitDir).sha ?? state.onto;
  writeRef(ctx.fs, ctx.gitDir, `refs/heads/${state.branch}`, headSha);
  attachHead(ctx.fs, ctx.gitDir, state.branch);
  appendReflog(ctx.fs, ctx.gitDir, headSha, 'rebase', `(finish): refs/heads/${state.branch} onto ${state.onto}`);
  writeConflicts(ctx.fs, ctx.gitDir, []);
  writeRebaseState(ctx.fs, ctx.gitDir, null);
  return { kind: 'rebased', conflicts: [] };
}

export function rebaseContinue(ctx: RepoContext): RebaseResult {
  const state = readRebaseState(ctx.fs, ctx.gitDir);
  if (state === null) throw new GitError('fatal: no rebase in progress');
  if (readConflicts(ctx.fs, ctx.gitDir).length > 0) {
    throw new GitError('error: resolva todos os conflitos, faça add nos arquivos e rode rebase --continue de novo');
  }
  let next = state;
  if (state.current !== null) {
    const pick = readCommit(ctx.fs, ctx.gitDir, state.current);
    const head = readHead(ctx.fs, ctx.gitDir);
    const headSha = head.sha ?? state.onto;
    const headFiles = filesOf(ctx.fs, ctx.gitDir, headSha);
    const index = readIndex(ctx.fs, ctx.gitDir);
    if (changedPaths(headFiles, index).length > 0) {
      const created = writeCommit(ctx, index, [headSha], pick.message, pick.author, ctx.now());
      moveHead(ctx, created, 'rebase', `(pick): ${firstLine(pick.message)}`);
    }
    next = { ...state, todo: state.todo.slice(1), current: null };
    writeRebaseState(ctx.fs, ctx.gitDir, next);
  }
  return runRebase(ctx, next);
}

export function rebaseAbort(ctx: RepoContext): void {
  const state = readRebaseState(ctx.fs, ctx.gitDir);
  if (state === null) throw new GitError('fatal: no rebase in progress');
  const index = readIndex(ctx.fs, ctx.gitDir);
  const origFiles: TreeFiles = filesOf(ctx.fs, ctx.gitDir, state.origHead);
  writeTreePaths(ctx, changedPaths(index, origFiles), origFiles);
  writeIndex(ctx.fs, ctx.gitDir, { ...origFiles });
  writeRef(ctx.fs, ctx.gitDir, `refs/heads/${state.branch}`, state.origHead);
  attachHead(ctx.fs, ctx.gitDir, state.branch);
  writeConflicts(ctx.fs, ctx.gitDir, []);
  writeRebaseState(ctx.fs, ctx.gitDir, null);
  appendReflog(ctx.fs, ctx.gitDir, state.origHead, 'rebase', `(abort): returning to refs/heads/${state.branch}`);
}
