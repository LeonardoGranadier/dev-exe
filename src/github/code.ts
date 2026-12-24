import type { VirtualFS } from '../engine/fs/VirtualFS';
import { assertBranchName } from '../engine/git/branches';
import { filesOf } from '../engine/git/graph';
import { readBlob, readCommit } from '../engine/git/objects';
import { readRef, writeRef } from '../engine/git/store';
import { HubError, branchTip, repoDirOf, requireSession } from './hub';

export interface CommitInfo {
  sha: string;
  message: string;
  author: string;
  timestamp: number;
}

const HISTORY_LIMIT = 50;

export function filePathsAt(fs: VirtualFS, owner: string, name: string, branch: string): string[] {
  const tip = branchTip(fs, owner, name, branch);
  return Object.keys(filesOf(fs, repoDirOf(owner, name), tip)).sort();
}

export function readFileAt(fs: VirtualFS, owner: string, name: string, branch: string, path: string): string | null {
  const dir = repoDirOf(owner, name);
  const tip = branchTip(fs, owner, name, branch);
  const blob = filesOf(fs, dir, tip)[path];
  return blob === undefined ? null : readBlob(fs, dir, blob);
}

export function commitsAt(fs: VirtualFS, owner: string, name: string, branch: string): CommitInfo[] {
  const dir = repoDirOf(owner, name);
  const commits: CommitInfo[] = [];
  const seen = new Set<string>();
  const pending = [branchTip(fs, owner, name, branch)];
  while (pending.length > 0 && commits.length < HISTORY_LIMIT) {
    const sha = pending.shift();
    if (sha === null || sha === undefined || seen.has(sha)) continue;
    seen.add(sha);
    const commit = readCommit(fs, dir, sha);
    commits.push({ sha, message: commit.message, author: commit.author, timestamp: commit.timestamp });
    pending.push(...commit.parents);
  }
  return commits;
}

export function createBranch(fs: VirtualFS, owner: string, name: string, branch: string, from: string): void {
  const me = requireSession(fs);
  if (me.username !== owner) throw new HubError('só o dono do repositório pode criar branches neste repositório');
  assertBranchName(branch);
  const dir = repoDirOf(owner, name);
  if (readRef(fs, dir, `refs/heads/${branch}`) !== null) throw new HubError(`a branch ${branch} já existe`);
  const sha = branchTip(fs, owner, name, from);
  if (sha === null) throw new HubError(`a branch ${from} não existe`);
  writeRef(fs, dir, `refs/heads/${branch}`, sha);
}
