export const HOME = '/home/dev';
export const PROJECT_DIR = '/home/dev/loja';

export function normalizePath(path: string): string {
  const parts: string[] = [];
  for (const segment of path.split('/')) {
    if (segment === '' || segment === '.') continue;
    if (segment === '..') parts.pop();
    else parts.push(segment);
  }
  return '/' + parts.join('/');
}

export function resolvePath(cwd: string, input: string): string {
  let expanded = input;
  if (input === '~' || input.startsWith('~/')) expanded = HOME + input.slice(1);
  return normalizePath(expanded.startsWith('/') ? expanded : `${cwd}/${expanded}`);
}

export function splitPath(path: string): string[] {
  return normalizePath(path).split('/').filter(Boolean);
}

export function dirname(path: string): string {
  const normalized = normalizePath(path);
  const index = normalized.lastIndexOf('/');
  return index <= 0 ? '/' : normalized.slice(0, index);
}

export function basename(path: string): string {
  const normalized = normalizePath(path);
  return normalized.slice(normalized.lastIndexOf('/') + 1);
}

export function joinPath(base: string, ...segments: string[]): string {
  return normalizePath([base, ...segments].join('/'));
}

export function isInside(path: string, root: string): boolean {
  const p = normalizePath(path);
  const r = normalizePath(root);
  return r === '/' || p === r || p.startsWith(r + '/');
}
