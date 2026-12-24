import type { VirtualFS } from '../fs/VirtualFS';
import { dirname, isInside, normalizePath } from '../fs/path';
import { GitError } from './errors';
import { hashObject } from './objects';
import { childPath } from './store';

export function relativeTo(root: string, input: string): string {
  const abs = normalizePath(input);
  const base = normalizePath(root);
  if (!isInside(abs, base)) {
    throw new GitError(`fatal: ${input}: '${input}' is outside repository at '${base}'`);
  }
  if (abs === base) return '';
  return abs.slice(base === '/' ? 1 : base.length + 1);
}

export function absoluteOf(root: string, rel: string): string {
  const base = normalizePath(root);
  return rel === '' ? base : childPath(base, rel);
}

export function isUnder(rel: string, dir: string): boolean {
  return dir === '' || rel === dir || rel.startsWith(`${dir}/`);
}

export function listWorkFiles(fs: VirtualFS, root: string): string[] {
  const base = normalizePath(root);
  const prefix = base === '/' ? 1 : base.length + 1;
  return fs
    .listFiles(base)
    .map((abs) => abs.slice(prefix))
    .filter((rel) => rel !== '.git' && !rel.startsWith('.git/'));
}

export function readWork(fs: VirtualFS, root: string, rel: string): string | undefined {
  const abs = absoluteOf(root, rel);
  return fs.isFile(abs) ? fs.readFile(abs) : undefined;
}

export function writeWork(fs: VirtualFS, root: string, rel: string, content: string): void {
  const abs = absoluteOf(root, rel);
  fs.mkdir(dirname(abs), { recursive: true });
  fs.writeFile(abs, content);
}

export function removeWork(fs: VirtualFS, root: string, rel: string): void {
  const abs = absoluteOf(root, rel);
  if (fs.isFile(abs)) fs.remove(abs);
}

export function workBlobSha(fs: VirtualFS, root: string, rel: string): string | undefined {
  const content = readWork(fs, root, rel);
  return content === undefined ? undefined : hashObject({ type: 'blob', content });
}
