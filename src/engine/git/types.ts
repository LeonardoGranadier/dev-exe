export type ChangeKind = 'new' | 'modified' | 'deleted';

export interface FileChange {
  path: string;
  kind: ChangeKind;
}

export interface GitStatus {
  branch: string | null;
  headSha: string | null;
  staged: FileChange[];
  unstaged: FileChange[];
  untracked: string[];
  conflicts: string[];
  merging: boolean;
  rebasing: boolean;
}

export interface CommitInfo {
  sha: string;
  parents: string[];
  message: string;
  author: string;
  timestamp: number;
}

export interface BranchInfo {
  name: string;
  sha: string;
  current: boolean;
}

export interface RemoteBranchInfo {
  name: string;
  sha: string;
}

export interface RemoteInfo {
  name: string;
  url: string;
}

export interface ReflogEntry {
  index: number;
  sha: string;
  action: string;
  message: string;
}

export interface StashEntry {
  index: number;
  message: string;
  sha: string;
}

export type MergeKind = 'up-to-date' | 'fast-forward' | 'merge-commit' | 'conflict';

export interface MergeResult {
  kind: MergeKind;
  conflicts: string[];
}

export type PickKind = 'applied' | 'conflict';

export interface PickResult {
  kind: PickKind;
  sha?: string;
  conflicts: string[];
}

export type RebaseKind = 'up-to-date' | 'rebased' | 'conflict';

export interface RebaseResult {
  kind: RebaseKind;
  conflicts: string[];
}

export interface FetchUpdate {
  ref: string;
  from: string | null;
  to: string;
}

export interface FetchResult {
  updated: FetchUpdate[];
}

export type ResetMode = 'soft' | 'mixed' | 'hard';

export type ObjectType = 'blob' | 'tree' | 'commit';

export interface BlobObject {
  type: 'blob';
  content: string;
}

export interface TreeObject {
  type: 'tree';
  files: Record<string, string>;
}

export interface CommitObject {
  type: 'commit';
  tree: string;
  parents: string[];
  message: string;
  author: string;
  timestamp: number;
}

export type GitObject = BlobObject | TreeObject | CommitObject;

export interface IndexFile {
  [path: string]: string;
}

export interface StashRecord {
  message: string;
  sha: string;
  head: string | null;
  timestamp: number;
  index: IndexFile;
}

export interface RebaseState {
  branch: string;
  origHead: string;
  onto: string;
  todo: string[];
  current: string | null;
}
