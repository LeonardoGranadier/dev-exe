import type { FsNode } from '../../engine/fs/VirtualFS';
import { HOME, splitPath } from '../../engine/fs/path';

export function displayPath(path: string): string {
  if (path === HOME) return '~';
  return path.startsWith(`${HOME}/`) ? `~${path.slice(HOME.length)}` : path;
}

export function lookupNode(root: FsNode, path: string): FsNode | undefined {
  let node: FsNode = root;
  for (const segment of splitPath(path)) {
    if (node.kind !== 'dir' || !Object.hasOwn(node.entries, segment)) return undefined;
    node = node.entries[segment];
  }
  return node;
}

export function readContent(root: FsNode, path: string | null): string | undefined {
  if (path === null) return undefined;
  const node = lookupNode(root, path);
  return node?.kind === 'file' ? node.content : undefined;
}

export function extensionOf(path: string): string {
  const name = path.slice(path.lastIndexOf('/') + 1);
  const dot = name.lastIndexOf('.');
  return dot <= 0 ? '' : name.slice(dot + 1).toLowerCase();
}

const LANGUAGES: Record<string, string> = {
  js: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  jsx: 'javascript',
  ts: 'typescript',
  tsx: 'typescript',
  json: 'json',
  md: 'markdown',
  html: 'html',
  css: 'css',
  sh: 'shell',
  yml: 'yaml',
  yaml: 'yaml',
  py: 'python',
};

export function languageFor(path: string): string {
  return LANGUAGES[extensionOf(path)] ?? 'plaintext';
}

export function fileIcon(name: string): { label: string; color: string } {
  if (name === '.gitignore') return { label: 'git', color: '#f14e32' };
  switch (extensionOf(name)) {
    case 'js':
    case 'mjs':
    case 'cjs':
    case 'jsx':
      return { label: 'JS', color: '#e3b341' };
    case 'ts':
    case 'tsx':
      return { label: 'TS', color: '#4493f8' };
    case 'json':
      return { label: '{}', color: '#d29922' };
    case 'md':
      return { label: 'M↓', color: '#8b949e' };
    case 'html':
      return { label: '<>', color: '#f0883e' };
    case 'css':
      return { label: '#', color: '#a371f7' };
    case 'sh':
      return { label: '$', color: '#3fb950' };
    default:
      return { label: '≡', color: '#8b949e' };
  }
}
