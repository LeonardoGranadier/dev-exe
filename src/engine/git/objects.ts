import { sha1 } from 'js-sha1';
import type { VirtualFS } from '../fs/VirtualFS';
import { GitError } from './errors';
import type { CommitObject, GitObject, TreeObject } from './types';

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`).join(',')}}`;
}

export function hashObject(object: GitObject): string {
  return sha1(canonicalJson(object));
}

export function objectsDir(gitDir: string): string {
  return `${gitDir}/objects`;
}

export function writeObject(fs: VirtualFS, gitDir: string, object: GitObject): string {
  const sha = hashObject(object);
  const path = `${objectsDir(gitDir)}/${sha}`;
  if (!fs.isFile(path)) fs.writeFile(path, canonicalJson(object));
  return sha;
}

export function hasObject(fs: VirtualFS, gitDir: string, sha: string): boolean {
  return fs.isFile(`${objectsDir(gitDir)}/${sha}`);
}

export function readObject(fs: VirtualFS, gitDir: string, sha: string): GitObject {
  const path = `${objectsDir(gitDir)}/${sha}`;
  if (!fs.isFile(path)) throw new GitError(`fatal: bad object ${sha}`);
  return parseObject(fs.readFile(path), sha);
}

export function readCommit(fs: VirtualFS, gitDir: string, sha: string): CommitObject {
  const object = readObject(fs, gitDir, sha);
  if (object.type !== 'commit') throw new GitError(`fatal: ${sha} is not a commit`);
  return object;
}

export function readTree(fs: VirtualFS, gitDir: string, sha: string): TreeObject {
  const object = readObject(fs, gitDir, sha);
  if (object.type !== 'tree') throw new GitError(`fatal: ${sha} is not a tree`);
  return object;
}

export function readBlob(fs: VirtualFS, gitDir: string, sha: string): string {
  const object = readObject(fs, gitDir, sha);
  if (object.type !== 'blob') throw new GitError(`fatal: ${sha} is not a blob`);
  return object.content;
}

function parseObject(json: string, sha: string): GitObject {
  const data: unknown = JSON.parse(json);
  if (!isRecord(data)) throw new GitError(`fatal: corrupt object ${sha}`);
  if (data.type === 'blob' && typeof data.content === 'string') {
    return { type: 'blob', content: data.content };
  }
  if (data.type === 'tree' && isStringRecord(data.files)) {
    return { type: 'tree', files: data.files };
  }
  if (
    data.type === 'commit' &&
    typeof data.tree === 'string' &&
    isStringArray(data.parents) &&
    typeof data.message === 'string' &&
    typeof data.author === 'string' &&
    typeof data.timestamp === 'number'
  ) {
    return {
      type: 'commit',
      tree: data.tree,
      parents: data.parents,
      message: data.message,
      author: data.author,
      timestamp: data.timestamp,
    };
  }
  throw new GitError(`fatal: corrupt object ${sha}`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isStringRecord(value: unknown): value is Record<string, string> {
  return isRecord(value) && Object.values(value).every((item) => typeof item === 'string');
}
