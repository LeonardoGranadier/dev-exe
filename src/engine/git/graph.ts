import type { VirtualFS } from '../fs/VirtualFS';
import { readCommit, readTree } from './objects';

export type TreeFiles = Record<string, string>;

export function ancestorsOf(fs: VirtualFS, gitDir: string, sha: string): Set<string> {
  const seen = new Set<string>();
  const pending = [sha];
  while (pending.length > 0) {
    const current = pending.pop();
    if (current === undefined || seen.has(current)) continue;
    seen.add(current);
    pending.push(...readCommit(fs, gitDir, current).parents);
  }
  return seen;
}

export function isAncestor(fs: VirtualFS, gitDir: string, ancestor: string, descendant: string): boolean {
  return ancestorsOf(fs, gitDir, descendant).has(ancestor);
}

export function mergeBase(fs: VirtualFS, gitDir: string, a: string, b: string): string | null {
  const fromB = ancestorsOf(fs, gitDir, b);
  const common = [...ancestorsOf(fs, gitDir, a)].filter((sha) => fromB.has(sha));
  const cache = new Map<string, Set<string>>();
  const ancestorsCached = (sha: string): Set<string> => {
    const hit = cache.get(sha);
    if (hit) return hit;
    const computed = ancestorsOf(fs, gitDir, sha);
    cache.set(sha, computed);
    return computed;
  };
  const best = common.filter((sha) => !common.some((other) => other !== sha && ancestorsCached(other).has(sha)));
  let chosen: string | null = null;
  let chosenTime = -Infinity;
  for (const sha of best) {
    const time = readCommit(fs, gitDir, sha).timestamp;
    if (time > chosenTime) {
      chosen = sha;
      chosenTime = time;
    }
  }
  return chosen;
}

export function firstParentChain(fs: VirtualFS, gitDir: string, from: string, stop: Set<string>): string[] {
  const chain: string[] = [];
  let current: string | undefined = from;
  while (current !== undefined && !stop.has(current)) {
    chain.push(current);
    current = readCommit(fs, gitDir, current).parents[0];
  }
  return chain;
}

export function filesOf(fs: VirtualFS, gitDir: string, commitSha: string | null): TreeFiles {
  if (commitSha === null) return {};
  const commit = readCommit(fs, gitDir, commitSha);
  return { ...readTree(fs, gitDir, commit.tree).files };
}
