import { basename, dirname, normalizePath, splitPath } from './path';

export type FsNode =
  | { kind: 'file'; content: string }
  | { kind: 'dir'; entries: Record<string, FsNode> };

export type FsErrorCode = 'ENOENT' | 'EEXIST' | 'EISDIR' | 'ENOTDIR' | 'ENOTEMPTY' | 'EPERM';

export class FsError extends Error {
  readonly code: FsErrorCode;

  constructor(code: FsErrorCode, message: string) {
    super(message);
    this.name = 'FsError';
    this.code = code;
  }
}

export function emptyDir(): FsNode {
  return { kind: 'dir', entries: {} };
}

function cloneNode(node: FsNode): FsNode {
  if (node.kind === 'file') return { kind: 'file', content: node.content };
  const entries: Record<string, FsNode> = {};
  for (const name of Object.keys(node.entries)) entries[name] = cloneNode(node.entries[name]);
  return { kind: 'dir', entries };
}

export class VirtualFS {
  private root: FsNode;

  constructor(root?: FsNode) {
    this.root = root ? cloneNode(root) : emptyDir();
  }

  snapshot(): FsNode {
    return cloneNode(this.root);
  }

  lookup(path: string): FsNode | undefined {
    let node: FsNode = this.root;
    for (const segment of splitPath(path)) {
      if (node.kind !== 'dir' || !Object.hasOwn(node.entries, segment)) return undefined;
      node = node.entries[segment];
    }
    return node;
  }

  exists(path: string): boolean {
    return this.lookup(path) !== undefined;
  }

  isDir(path: string): boolean {
    return this.lookup(path)?.kind === 'dir';
  }

  isFile(path: string): boolean {
    return this.lookup(path)?.kind === 'file';
  }

  readFile(path: string): string {
    const node = this.lookup(path);
    if (!node) throw new FsError('ENOENT', `${normalizePath(path)}: No such file or directory`);
    if (node.kind === 'dir') throw new FsError('EISDIR', `${normalizePath(path)}: Is a directory`);
    return node.content;
  }

  writeFile(path: string, content: string): void {
    const normalized = normalizePath(path);
    const parent = this.requireDir(dirname(normalized));
    const name = basename(normalized);
    const existing = Object.hasOwn(parent.entries, name) ? parent.entries[name] : undefined;
    if (existing?.kind === 'dir') throw new FsError('EISDIR', `${normalized}: Is a directory`);
    parent.entries[name] = { kind: 'file', content };
  }

  appendFile(path: string, content: string): void {
    const current = this.isFile(path) ? this.readFile(path) : '';
    this.writeFile(path, current + content);
  }

  touch(path: string): void {
    if (!this.exists(path)) this.writeFile(path, '');
  }

  mkdir(path: string, options: { recursive?: boolean } = {}): void {
    const normalized = normalizePath(path);
    if (options.recursive) {
      let node = this.root;
      for (const segment of splitPath(normalized)) {
        if (node.kind !== 'dir') throw new FsError('ENOTDIR', `${normalized}: Not a directory`);
        if (!Object.hasOwn(node.entries, segment)) node.entries[segment] = emptyDir();
        node = node.entries[segment];
      }
      if (node.kind !== 'dir') throw new FsError('EEXIST', `${normalized}: File exists`);
      return;
    }
    if (this.exists(normalized)) throw new FsError('EEXIST', `${normalized}: File exists`);
    const parent = this.requireDir(dirname(normalized));
    parent.entries[basename(normalized)] = emptyDir();
  }

  readdir(path: string): string[] {
    const node = this.lookup(path);
    if (!node) throw new FsError('ENOENT', `${normalizePath(path)}: No such file or directory`);
    if (node.kind !== 'dir') throw new FsError('ENOTDIR', `${normalizePath(path)}: Not a directory`);
    return Object.keys(node.entries).sort();
  }

  remove(path: string, options: { recursive?: boolean } = {}): void {
    const normalized = normalizePath(path);
    if (normalized === '/') throw new FsError('EPERM', `/: Operation not permitted`);
    const node = this.lookup(normalized);
    if (!node) throw new FsError('ENOENT', `${normalized}: No such file or directory`);
    if (node.kind === 'dir' && !options.recursive) {
      throw new FsError('EISDIR', `${normalized}: Is a directory`);
    }
    const parent = this.requireDir(dirname(normalized));
    delete parent.entries[basename(normalized)];
  }

  move(source: string, destination: string): void {
    const from = normalizePath(source);
    const node = this.lookup(from);
    if (!node) throw new FsError('ENOENT', `${from}: No such file or directory`);
    let target = normalizePath(destination);
    if (this.isDir(target)) target = normalizePath(`${target}/${basename(from)}`);
    if (target === from) return;
    const copied = cloneNode(node);
    this.remove(from, { recursive: true });
    const parent = this.requireDir(dirname(target));
    parent.entries[basename(target)] = copied;
  }

  copy(source: string, destination: string): void {
    const from = normalizePath(source);
    const node = this.lookup(from);
    if (!node) throw new FsError('ENOENT', `${from}: No such file or directory`);
    if (node.kind === 'dir') throw new FsError('EISDIR', `${from}: -r not specified; omitting directory`);
    let target = normalizePath(destination);
    if (this.isDir(target)) target = normalizePath(`${target}/${basename(from)}`);
    this.writeFile(target, node.content);
  }

  place(path: string, node: FsNode): void {
    const normalized = normalizePath(path);
    if (this.exists(normalized)) throw new FsError('EEXIST', `${normalized}: File exists`);
    const parent = this.requireDir(dirname(normalized));
    parent.entries[basename(normalized)] = cloneNode(node);
  }

  listFiles(path: string = '/'): string[] {
    const base = normalizePath(path);
    const node = this.lookup(base);
    if (!node) return [];
    const out: string[] = [];
    const visit = (current: FsNode, prefix: string) => {
      if (current.kind === 'file') {
        out.push(prefix);
        return;
      }
      for (const name of Object.keys(current.entries).sort()) {
        visit(current.entries[name], prefix === '/' ? `/${name}` : `${prefix}/${name}`);
      }
    };
    visit(node, base);
    return out.sort();
  }

  private requireDir(path: string): Extract<FsNode, { kind: 'dir' }> {
    const node = this.lookup(path);
    if (!node) throw new FsError('ENOENT', `${normalizePath(path)}: No such file or directory`);
    if (node.kind !== 'dir') throw new FsError('ENOTDIR', `${normalizePath(path)}: Not a directory`);
    return node;
  }
}
