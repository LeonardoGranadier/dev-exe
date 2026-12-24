import type { VirtualFS } from '../fs/VirtualFS';
import { dirname } from '../fs/path';
import { parseConfig, serializeConfig, type ConfigMap } from './config';
import { GitError } from './errors';
import type { IndexFile, RebaseState, ReflogEntry, StashRecord } from './types';

export interface RepoContext {
  fs: VirtualFS;
  root: string;
  gitDir: string;
  now: () => number;
}

export interface HeadState {
  ref: string | null;
  branch: string | null;
  sha: string | null;
}

const BRANCH_REF = 'refs/heads/';
const SYMBOLIC_PREFIX = 'ref: ';

export function childPath(base: string, name: string): string {
  return base === '/' ? `/${name}` : `${base}/${name}`;
}

export function readText(fs: VirtualFS, path: string): string | undefined {
  return fs.isFile(path) ? fs.readFile(path) : undefined;
}

export function writeText(fs: VirtualFS, path: string, text: string): void {
  fs.mkdir(dirname(path), { recursive: true });
  fs.writeFile(path, text);
}

export function readHead(fs: VirtualFS, gitDir: string): HeadState {
  const raw = (readText(fs, childPath(gitDir, 'HEAD')) ?? '').trim();
  if (raw.startsWith(SYMBOLIC_PREFIX)) {
    const ref = raw.slice(SYMBOLIC_PREFIX.length).trim();
    const branch = ref.startsWith(BRANCH_REF) ? ref.slice(BRANCH_REF.length) : null;
    return { ref, branch, sha: readRef(fs, gitDir, ref) };
  }
  return { ref: null, branch: null, sha: raw === '' ? null : raw };
}

export function attachHead(fs: VirtualFS, gitDir: string, branch: string): void {
  writeText(fs, childPath(gitDir, 'HEAD'), `${SYMBOLIC_PREFIX}${BRANCH_REF}${branch}\n`);
}

export function detachHead(fs: VirtualFS, gitDir: string, sha: string): void {
  writeText(fs, childPath(gitDir, 'HEAD'), `${sha}\n`);
}

export function readRef(fs: VirtualFS, gitDir: string, ref: string): string | null {
  const text = readText(fs, childPath(gitDir, ref))?.trim();
  return text ? text : null;
}

export function writeRef(fs: VirtualFS, gitDir: string, ref: string, sha: string): void {
  writeText(fs, childPath(gitDir, ref), `${sha}\n`);
}

export function deleteRef(fs: VirtualFS, gitDir: string, ref: string): void {
  const path = childPath(gitDir, ref);
  if (fs.isFile(path)) fs.remove(path);
}

export function listRefs(fs: VirtualFS, gitDir: string, prefix: string): Array<{ name: string; sha: string }> {
  const base = childPath(gitDir, prefix);
  if (!fs.isDir(base)) return [];
  return fs
    .listFiles(base)
    .map((file) => ({ name: file.slice(base.length + 1), sha: fs.readFile(file).trim() }))
    .filter((ref) => ref.sha !== '');
}

export function appendReflog(fs: VirtualFS, gitDir: string, sha: string, action: string, message: string): void {
  const line = `${sha}\t${action}\t${message.replace(/[\r\n]+/g, ' ')}\n`;
  const path = childPath(gitDir, 'logs/HEAD');
  fs.mkdir(dirname(path), { recursive: true });
  fs.appendFile(path, line);
}

export function readReflog(fs: VirtualFS, gitDir: string): ReflogEntry[] {
  const lines = (readText(fs, childPath(gitDir, 'logs/HEAD')) ?? '').split('\n').filter((line) => line !== '');
  return lines
    .reverse()
    .map((line, index) => {
      const [sha = '', action = '', ...rest] = line.split('\t');
      return { index, sha, action, message: rest.join('\t') };
    });
}

export function readIndex(fs: VirtualFS, gitDir: string): IndexFile {
  const text = readText(fs, childPath(gitDir, 'index'));
  if (text === undefined) return {};
  return parseStringRecord(JSON.parse(text), 'index');
}

export function writeIndex(fs: VirtualFS, gitDir: string, index: IndexFile): void {
  writeText(fs, childPath(gitDir, 'index'), JSON.stringify(sortRecord(index), null, 2) + '\n');
}

export function readConfig(fs: VirtualFS, gitDir: string): ConfigMap {
  return parseConfig(readText(fs, childPath(gitDir, 'config')) ?? '');
}

export function writeConfig(fs: VirtualFS, gitDir: string, config: ConfigMap): void {
  writeText(fs, childPath(gitDir, 'config'), serializeConfig(config));
}

export function readMarker(fs: VirtualFS, gitDir: string, name: string): string | null {
  const text = readText(fs, childPath(gitDir, name))?.trim();
  return text ? text : null;
}

export function writeMarker(fs: VirtualFS, gitDir: string, name: string, value: string): void {
  writeText(fs, childPath(gitDir, name), `${value}\n`);
}

export function removeMarker(fs: VirtualFS, gitDir: string, name: string): void {
  const path = childPath(gitDir, name);
  if (fs.isFile(path)) fs.remove(path);
}

export function readConflicts(fs: VirtualFS, gitDir: string): string[] {
  const text = readText(fs, childPath(gitDir, 'CONFLICTS'));
  if (text === undefined) return [];
  const data: unknown = JSON.parse(text);
  if (!Array.isArray(data) || !data.every((item) => typeof item === 'string')) {
    throw new GitError('fatal: corrupt CONFLICTS');
  }
  return data;
}

export function writeConflicts(fs: VirtualFS, gitDir: string, paths: string[]): void {
  if (paths.length === 0) removeMarker(fs, gitDir, 'CONFLICTS');
  else writeText(fs, childPath(gitDir, 'CONFLICTS'), JSON.stringify(paths, null, 2) + '\n');
}

export function readRebaseState(fs: VirtualFS, gitDir: string): RebaseState | null {
  const text = readText(fs, childPath(gitDir, 'REBASE_STATE'));
  if (text === undefined) return null;
  const data: unknown = JSON.parse(text);
  const corrupt = new GitError('fatal: corrupt REBASE_STATE');
  if (!isRecord(data)) throw corrupt;
  const { branch, origHead, onto, todo, current } = data;
  if (typeof branch !== 'string' || typeof origHead !== 'string' || typeof onto !== 'string') throw corrupt;
  if (!isStringList(todo)) throw corrupt;
  if (typeof current !== 'string' && current !== null) throw corrupt;
  return { branch, origHead, onto, todo, current };
}

export function writeRebaseState(fs: VirtualFS, gitDir: string, state: RebaseState | null): void {
  if (state === null) removeMarker(fs, gitDir, 'REBASE_STATE');
  else writeText(fs, childPath(gitDir, 'REBASE_STATE'), JSON.stringify(state, null, 2) + '\n');
}

export function readStashes(fs: VirtualFS, gitDir: string): StashRecord[] {
  const text = readText(fs, childPath(gitDir, 'refs/stash'));
  if (text === undefined) return [];
  const data: unknown = JSON.parse(text);
  if (!Array.isArray(data)) throw new GitError('fatal: corrupt refs/stash');
  return data.map(parseStash);
}

export function writeStashes(fs: VirtualFS, gitDir: string, stashes: StashRecord[]): void {
  const path = childPath(gitDir, 'refs/stash');
  if (stashes.length === 0) {
    if (fs.isFile(path)) fs.remove(path);
    return;
  }
  writeText(fs, path, JSON.stringify(stashes, null, 2) + '\n');
}

function parseStash(value: unknown): StashRecord {
  if (
    !isRecord(value) ||
    typeof value.message !== 'string' ||
    typeof value.sha !== 'string' ||
    (typeof value.head !== 'string' && value.head !== null) ||
    typeof value.timestamp !== 'number'
  ) {
    throw new GitError('fatal: corrupt refs/stash');
  }
  return {
    message: value.message,
    sha: value.sha,
    head: value.head,
    timestamp: value.timestamp,
    index: parseStringRecord(value.index, 'refs/stash'),
  };
}

function parseStringRecord(value: unknown, what: string): Record<string, string> {
  if (!isRecord(value)) throw new GitError(`fatal: corrupt ${what}`);
  const out: Record<string, string> = {};
  for (const key of Object.keys(value)) {
    const item = value[key];
    if (typeof item !== 'string') throw new GitError(`fatal: corrupt ${what}`);
    out[key] = item;
  }
  return out;
}

function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function sortRecord(record: Record<string, string>): Record<string, string> {
  const sorted: Record<string, string> = {};
  for (const key of Object.keys(record).sort()) sorted[key] = record[key];
  return sorted;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
