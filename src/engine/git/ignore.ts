import type { VirtualFS } from '../fs/VirtualFS';
import { childPath } from './store';

interface IgnoreRule {
  negated: boolean;
  dirOnly: boolean;
  anchored: boolean;
  pattern: RegExp;
}

const REGEX_SPECIALS = /[.+^${}()|[\]\\]/g;

function globToRegex(glob: string): string {
  let source = '';
  for (let index = 0; index < glob.length; index++) {
    const char = glob[index];
    if (char === '*' && glob[index + 1] === '*') {
      if (glob[index + 2] === '/') {
        source += '(?:.*/)?';
        index += 2;
      } else {
        source += '.*';
        index += 1;
      }
    } else if (char === '*') {
      source += '[^/]*';
    } else if (char === '?') {
      source += '[^/]';
    } else {
      source += char.replace(REGEX_SPECIALS, '\\$&');
    }
  }
  return source;
}

export function parseIgnoreRules(text: string): IgnoreRule[] {
  const rules: IgnoreRule[] = [];
  for (const raw of text.split(/\r?\n/)) {
    let line = raw.replace(/\s+$/, '');
    if (line === '' || line.startsWith('#')) continue;
    let negated = false;
    if (line.startsWith('!')) {
      negated = true;
      line = line.slice(1);
    } else if (line.startsWith('\\')) {
      line = line.slice(1);
    }
    const dirOnly = line.endsWith('/');
    if (dirOnly) line = line.slice(0, -1);
    const anchored = line.includes('/');
    if (line.startsWith('/')) line = line.slice(1);
    if (line === '') continue;
    rules.push({ negated, dirOnly, anchored, pattern: new RegExp(`^${globToRegex(line)}$`) });
  }
  return rules;
}

function ignoredAt(rules: IgnoreRule[], candidate: string, base: string, isDir: boolean): boolean {
  let ignored = false;
  for (const rule of rules) {
    if (rule.dirOnly && !isDir) continue;
    if (rule.pattern.test(rule.anchored ? candidate : base)) ignored = !rule.negated;
  }
  return ignored;
}

export function ignoreMatcher(fs: VirtualFS, root: string): (rel: string) => boolean {
  const file = childPath(root, '.gitignore');
  const rules = fs.isFile(file) ? parseIgnoreRules(fs.readFile(file)) : [];
  if (rules.length === 0) return () => false;
  return (rel) => {
    const parts = rel.split('/');
    for (let depth = 1; depth <= parts.length; depth++) {
      const candidate = parts.slice(0, depth).join('/');
      if (ignoredAt(rules, candidate, parts[depth - 1], depth < parts.length)) return true;
    }
    return false;
  };
}
