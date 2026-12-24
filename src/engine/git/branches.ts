import { GitError } from './errors';
import { filesOf, isAncestor } from './graph';
import { moveHead, checkoutBranchRef } from './commit';
import { resolveRevision } from './revision';
import {
  appendReflog,
  attachHead,
  deleteRef,
  listRefs,
  readHead,
  readIndex,
  readMarker,
  readRef,
  removeMarker,
  writeConflicts,
  writeIndex,
  writeRef,
  type RepoContext,
} from './store';
import { applyTransition, assertCanTransition, unionPaths, writeTreePaths } from './transitions';
import type { BranchInfo, RemoteBranchInfo } from './types';

const INVALID_BRANCH = /^[-.\/]|\.\.|[\s~^:?*[\\]|\/$|\.lock$|@\{/;

export function assertBranchName(name: string): void {
  if (name === '' || INVALID_BRANCH.test(name)) throw new GitError(`fatal: '${name}' is not a valid branch name`);
}

export function branchList(ctx: RepoContext): BranchInfo[] {
  const current = readHead(ctx.fs, ctx.gitDir).branch;
  return listRefs(ctx.fs, ctx.gitDir, 'refs/heads').map((ref) => ({
    name: ref.name,
    sha: ref.sha,
    current: ref.name === current,
  }));
}

export function remoteBranchList(ctx: RepoContext, remote: string): RemoteBranchInfo[] {
  return listRefs(ctx.fs, ctx.gitDir, `refs/remotes/${remote}`);
}

export function createBranch(ctx: RepoContext, name: string, startRev: string = 'HEAD'): void {
  assertBranchName(name);
  if (readRef(ctx.fs, ctx.gitDir, `refs/heads/${name}`) !== null) {
    throw new GitError(`fatal: a branch named '${name}' already exists`);
  }
  const sha = resolveRevision(ctx.fs, ctx.gitDir, startRev);
  writeRef(ctx.fs, ctx.gitDir, `refs/heads/${name}`, sha);
}

export function deleteBranch(ctx: RepoContext, name: string, force: boolean): void {
  const sha = readRef(ctx.fs, ctx.gitDir, `refs/heads/${name}`);
  if (sha === null) throw new GitError(`error: branch '${name}' not found.`);
  const head = readHead(ctx.fs, ctx.gitDir);
  if (head.branch === name) throw new GitError(`error: Cannot delete branch '${name}' checked out at '${ctx.root}'`);
  const merged = head.sha !== null && isAncestor(ctx.fs, ctx.gitDir, sha, head.sha);
  if (!force && !merged) {
    throw new GitError(
      `error: The branch '${name}' is not fully merged.\nIf you are sure you want to delete it, run 'git branch -D ${name}'.`,
    );
  }
  deleteRef(ctx.fs, ctx.gitDir, `refs/heads/${name}`);
}

export function renameBranch(ctx: RepoContext, oldName: string, newName: string): void {
  assertBranchName(newName);
  const sha = readRef(ctx.fs, ctx.gitDir, `refs/heads/${oldName}`);
  if (sha === null) throw new GitError(`error: refname refs/heads/${oldName} not found\nfatal: Branch rename failed`);
  if (readRef(ctx.fs, ctx.gitDir, `refs/heads/${newName}`) !== null) {
    throw new GitError(`fatal: a branch named '${newName}' already exists`);
  }
  writeRef(ctx.fs, ctx.gitDir, `refs/heads/${newName}`, sha);
  deleteRef(ctx.fs, ctx.gitDir, `refs/heads/${oldName}`);
  if (readHead(ctx.fs, ctx.gitDir).branch === oldName) attachHead(ctx.fs, ctx.gitDir, newName);
}

export function switchTo(ctx: RepoContext, target: string, create: boolean): void {
  if (create) createBranch(ctx, target);
  const head = readHead(ctx.fs, ctx.gitDir);
  const branchSha = readRef(ctx.fs, ctx.gitDir, `refs/heads/${target}`);
  const targetBranch = branchSha === null ? null : target;
  const targetSha = branchSha ?? resolveRevision(ctx.fs, ctx.gitDir, target);
  if (head.branch === targetBranch && (targetBranch !== null || head.sha === targetSha)) return;

  const index = readIndex(ctx.fs, ctx.gitDir);
  const from = filesOf(ctx.fs, ctx.gitDir, head.sha);
  const to = filesOf(ctx.fs, ctx.gitDir, targetSha);
  assertCanTransition(ctx, index, from, to, 'checkout');
  writeIndex(ctx.fs, ctx.gitDir, applyTransition(ctx, index, from, to));
  checkoutBranchRef(ctx, targetBranch, targetSha);
  const fromName = head.branch ?? head.sha?.slice(0, 7) ?? '';
  appendReflog(ctx.fs, ctx.gitDir, targetSha, 'checkout', `moving from ${fromName} to ${target}`);
}

export function resetHead(ctx: RepoContext, rev: string, mode: 'soft' | 'mixed' | 'hard'): void {
  const targetSha = resolveRevision(ctx.fs, ctx.gitDir, rev);
  const targetFiles = filesOf(ctx.fs, ctx.gitDir, targetSha);
  if (mode !== 'soft') {
    const index = readIndex(ctx.fs, ctx.gitDir);
    if (mode === 'hard') writeTreePaths(ctx, unionPaths(index, targetFiles), targetFiles);
    writeIndex(ctx.fs, ctx.gitDir, { ...targetFiles });
    for (const marker of ['MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD']) {
      if (readMarker(ctx.fs, ctx.gitDir, marker) !== null) removeMarker(ctx.fs, ctx.gitDir, marker);
    }
    writeConflicts(ctx.fs, ctx.gitDir, []);
  }
  moveHead(ctx, targetSha, 'reset', `moving to ${rev}`);
}
