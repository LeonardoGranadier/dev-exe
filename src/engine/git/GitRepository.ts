import type { VirtualFS } from '../fs/VirtualFS';
import { dirname, normalizePath } from '../fs/path';
import * as branches from './branches';
import { GitError } from './errors';
import { firstParentChain } from './graph';
import * as inspect from './inspect';
import * as integrate from './integrate';
import { readCommit } from './objects';
import * as remote from './remote';
import { resolveRevision } from './revision';
import * as staging from './staging';
import * as stash from './stash';
import { commitIndex } from './commit';
import {
  attachHead,
  childPath,
  readConfig,
  readHead,
  readReflog,
  writeConfig,
  writeIndex,
  type RepoContext,
} from './store';
import type {
  BranchInfo,
  CommitInfo,
  FetchResult,
  GitStatus,
  MergeResult,
  PickResult,
  RebaseResult,
  RemoteBranchInfo,
  RemoteInfo,
  ReflogEntry,
  ResetMode,
  StashEntry,
} from './types';

export interface RepositoryOptions {
  now?: () => number;
}

export interface InitOptions extends RepositoryOptions {
  initialBranch?: string;
}

const DEFAULT_BRANCH = 'main';

export class GitRepository {
  private readonly ctx: RepoContext;

  private constructor(ctx: RepoContext) {
    this.ctx = ctx;
  }

  static open(fs: VirtualFS, dir: string, options: RepositoryOptions = {}): GitRepository {
    let current = normalizePath(dir);
    for (;;) {
      const gitDir = childPath(current, '.git');
      if (fs.isDir(gitDir)) {
        return new GitRepository({ fs, root: current, gitDir, now: options.now ?? (() => Date.now()) });
      }
      if (current === '/') break;
      current = dirname(current);
    }
    throw new GitError('fatal: not a git repository (or any of the parent directories): .git');
  }

  static init(fs: VirtualFS, dir: string, options: InitOptions = {}): GitRepository {
    const root = normalizePath(dir);
    const gitDir = childPath(root, '.git');
    if (fs.isDir(gitDir)) return GitRepository.open(fs, root, options);
    const branch = options.initialBranch ?? DEFAULT_BRANCH;
    branches.assertBranchName(branch);
    fs.mkdir(childPath(gitDir, 'objects'), { recursive: true });
    fs.mkdir(childPath(gitDir, 'refs/heads'), { recursive: true });
    attachHead(fs, gitDir, branch);
    writeConfig(fs, gitDir, new Map());
    writeIndex(fs, gitDir, {});
    return new GitRepository({ fs, root, gitDir, now: options.now ?? (() => Date.now()) });
  }

  get root(): string {
    return this.ctx.root;
  }

  status(): GitStatus {
    return inspect.statusOf(this.ctx);
  }

  add(paths: string[]): void {
    staging.addPaths(this.ctx, paths);
  }

  unstage(paths: string[]): void {
    staging.unstagePaths(this.ctx, paths);
  }

  restorePaths(paths: string[], rev?: string): void {
    staging.restorePaths(this.ctx, paths, rev);
  }

  commit(message: string, options: { all?: boolean } = {}): string {
    return commitIndex(this.ctx, message, options);
  }

  log(options: { rev?: string; limit?: number } = {}): CommitInfo[] {
    const start = options.rev === undefined ? readHead(this.ctx.fs, this.ctx.gitDir).sha : this.resolve(options.rev);
    if (start === null) return [];
    const chain = firstParentChain(this.ctx.fs, this.ctx.gitDir, start, new Set());
    const shas = options.limit === undefined ? chain : chain.slice(0, options.limit);
    return shas.map((sha) => {
      const commit = readCommit(this.ctx.fs, this.ctx.gitDir, sha);
      return {
        sha,
        parents: commit.parents,
        message: commit.message,
        author: commit.author,
        timestamp: commit.timestamp,
      };
    });
  }

  resolve(rev: string): string {
    return resolveRevision(this.ctx.fs, this.ctx.gitDir, rev);
  }

  currentBranch(): string | null {
    return readHead(this.ctx.fs, this.ctx.gitDir).branch;
  }

  branches(): BranchInfo[] {
    return branches.branchList(this.ctx);
  }

  remoteBranches(remoteName: string): RemoteBranchInfo[] {
    return branches.remoteBranchList(this.ctx, remoteName);
  }

  createBranch(name: string, startRev?: string): void {
    branches.createBranch(this.ctx, name, startRev);
  }

  deleteBranch(name: string, options: { force?: boolean } = {}): void {
    branches.deleteBranch(this.ctx, name, options.force ?? false);
  }

  renameBranch(oldName: string, newName: string): void {
    branches.renameBranch(this.ctx, oldName, newName);
  }

  switchTo(target: string, options: { create?: boolean } = {}): void {
    branches.switchTo(this.ctx, target, options.create ?? false);
  }

  reset(rev: string, mode: ResetMode): void {
    branches.resetHead(this.ctx, rev, mode);
  }

  merge(rev: string, options: { noFastForward?: boolean } = {}): MergeResult {
    return integrate.mergeInto(this.ctx, rev, 'merge', options.noFastForward ?? false);
  }

  mergeAbort(): void {
    integrate.mergeAbort(this.ctx);
  }

  cherryPick(rev: string): PickResult {
    return integrate.cherryPick(this.ctx, rev);
  }

  revert(rev: string): PickResult {
    return integrate.revertCommit(this.ctx, rev);
  }

  rebase(onto: string): RebaseResult {
    return integrate.startRebase(this.ctx, onto);
  }

  rebaseContinue(): RebaseResult {
    return integrate.rebaseContinue(this.ctx);
  }

  rebaseAbort(): void {
    integrate.rebaseAbort(this.ctx);
  }

  diff(options: { staged?: boolean; rev?: string } = {}): string {
    return inspect.diffOf(this.ctx, options);
  }

  stashPush(message?: string): void {
    stash.stashPush(this.ctx, message);
  }

  stashList(): StashEntry[] {
    return stash.stashList(this.ctx);
  }

  stashApply(position?: number): void {
    stash.stashApply(this.ctx, position);
  }

  stashPop(position?: number): void {
    stash.stashPop(this.ctx, position);
  }

  stashDrop(position?: number): void {
    stash.stashDrop(this.ctx, position);
  }

  remotes(): RemoteInfo[] {
    return remote.remoteList(this.ctx);
  }

  addRemote(name: string, url: string): void {
    remote.addRemote(this.ctx, name, url);
  }

  fetch(remoteName: string = 'origin'): FetchResult {
    return remote.fetchRemote(this.ctx, remoteName);
  }

  push(
    remoteName: string = 'origin',
    branch?: string,
    options: { setUpstream?: boolean; force?: boolean } = {},
  ): void {
    remote.pushRemote(this.ctx, remoteName, branch, options);
  }

  pull(remoteName?: string): MergeResult {
    return remote.pullRemote(this.ctx, remoteName);
  }

  reflog(): ReflogEntry[] {
    return readReflog(this.ctx.fs, this.ctx.gitDir);
  }

  getConfig(key: string): string | undefined {
    return readConfig(this.ctx.fs, this.ctx.gitDir).get(key);
  }

  setConfig(key: string, value: string): void {
    const config = readConfig(this.ctx.fs, this.ctx.gitDir);
    config.set(key, value);
    writeConfig(this.ctx.fs, this.ctx.gitDir, config);
  }
}
