import { useMemo } from 'react';
import { VirtualFS, type FsNode } from '../../engine/fs/VirtualFS';
import { dirname, joinPath } from '../../engine/fs/path';
import { GitRepository } from '../../engine/git/GitRepository';
import type { CommitInfo } from '../../engine/git/types';
import { useGameStore } from '../../store/gameStore';

const ROW = 44;
const LANE = 28;
const PAD_X = 18;
const PAD_Y = 22;
const RADIUS = 7;
const LANE_COLORS = ['#38bdf8', '#34d399', '#f472b6', '#fbbf24', '#a78bfa', '#fb923c', '#2dd4bf', '#f87171'];
const HEAD_COLOR = '#38bdf8';

interface GraphNode {
  commit: CommitInfo;
  lane: number;
  row: number;
}

interface GraphData {
  root: string;
  head: string | null;
  nodes: GraphNode[];
  bySha: Map<string, GraphNode>;
  labels: Map<string, { name: string; current: boolean }[]>;
  laneCount: number;
}

type GraphResult = { kind: 'none' } | { kind: 'error'; message: string } | { kind: 'ok'; data: GraphData };

function findRepoRoot(fs: VirtualFS, cwd: string): string | null {
  let current = cwd;
  for (;;) {
    if (fs.exists(joinPath(current, '.git'))) return current;
    if (current === '/') return null;
    current = dirname(current);
  }
}

// Children must precede parents; among ready commits pick the newest so the order matches git log.
function topoOrder(commits: Map<string, CommitInfo>): CommitInfo[] {
  const childCount = new Map<string, number>();
  for (const sha of commits.keys()) childCount.set(sha, 0);
  for (const c of commits.values()) {
    for (const p of c.parents) if (childCount.has(p)) childCount.set(p, (childCount.get(p) ?? 0) + 1);
  }
  const ready = [...commits.values()].filter((c) => childCount.get(c.sha) === 0);
  const out: CommitInfo[] = [];
  while (ready.length > 0) {
    ready.sort((a, b) => b.timestamp - a.timestamp);
    const next = ready.shift() as CommitInfo;
    out.push(next);
    for (const p of next.parents) {
      if (!childCount.has(p)) continue;
      const left = (childCount.get(p) ?? 0) - 1;
      childCount.set(p, left);
      if (left === 0) {
        const parent = commits.get(p);
        if (parent) ready.push(parent);
      }
    }
  }
  return out;
}

function buildGraph(fsNode: FsNode, cwd: string): GraphResult {
  const fs = new VirtualFS(fsNode);
  const root = findRepoRoot(fs, cwd);
  if (root === null) return { kind: 'none' };
  try {
    const repo = GitRepository.open(fs, root);
    const head = repo.currentBranch();
    const branches = [...repo.branches()].sort((a, b) => Number(b.current) - Number(a.current) || a.name.localeCompare(b.name));
    const commits = new Map<string, CommitInfo>();
    const laneOf = new Map<string, number>();
    let laneCount = 0;

    const walk = (rev: string) => {
      const chain = repo.log({ rev });
      if (chain.length === 0 || laneOf.has(chain[0].sha)) return;
      const lane = laneCount++;
      for (const c of chain) {
        if (laneOf.has(c.sha)) break;
        laneOf.set(c.sha, lane);
        commits.set(c.sha, c);
      }
    };

    for (const b of branches) walk(b.name);
    if (head === null) {
      try {
        walk('HEAD');
      } catch {
        // detached HEAD without commits
      }
    }
    // Merged-in parents may not be on any branch's first-parent chain.
    for (let guard = 0; guard < 200; guard++) {
      const missing = [...commits.values()].flatMap((c) => c.parents).find((p) => !commits.has(p));
      if (!missing) break;
      try {
        walk(missing);
      } catch {
        break;
      }
      if (!commits.has(missing)) break;
    }

    const ordered = topoOrder(commits);
    const nodes = ordered.map((commit, row) => ({ commit, row, lane: laneOf.get(commit.sha) ?? 0 }));
    const bySha = new Map(nodes.map((n) => [n.commit.sha, n]));
    const labels = new Map<string, { name: string; current: boolean }[]>();
    for (const b of branches) {
      const list = labels.get(b.sha) ?? [];
      list.push({ name: b.name, current: b.current });
      labels.set(b.sha, list);
    }
    let headSha: string | null = null;
    try {
      headSha = repo.resolve('HEAD');
    } catch {
      headSha = null;
    }
    return { kind: 'ok', data: { root, head: headSha, nodes, bySha, labels, laneCount: Math.max(1, laneCount) } };
  } catch (error) {
    return { kind: 'error', message: error instanceof Error ? error.message : 'Erro ao ler o repositório.' };
  }
}

function laneX(lane: number): number {
  return PAD_X + lane * LANE;
}

function rowY(row: number): number {
  return PAD_Y + row * ROW;
}

function color(lane: number): string {
  return LANE_COLORS[lane % LANE_COLORS.length];
}

export function BranchGraph() {
  const fsNode = useGameStore((s) => s.worlds[s.mode].fs);
  const cwd = useGameStore((s) => s.worlds[s.mode].session.cwd);
  const result = useMemo(() => buildGraph(fsNode, cwd), [fsNode, cwd]);

  if (result.kind === 'none') {
    return (
      <div className="rounded-lg border border-dashed border-zinc-800 p-6 text-center text-sm text-zinc-500">
        Nenhum repositório Git aqui. Use <code className="rounded bg-zinc-900 px-1 text-sky-300">git init</code> no terminal.
      </div>
    );
  }
  if (result.kind === 'error') {
    return <div className="rounded-lg border border-red-500/30 bg-red-500/5 p-4 text-sm text-red-300">{result.message}</div>;
  }

  const { root, head, nodes, bySha, labels, laneCount } = result.data;
  if (nodes.length === 0) {
    return (
      <div className="space-y-2">
        <p className="font-mono text-xs text-zinc-500">{root}</p>
        <div className="rounded-lg border border-dashed border-zinc-800 p-6 text-center text-sm text-zinc-500">
          Repositório sem commits ainda. Faça o primeiro com <code className="rounded bg-zinc-900 px-1 text-sky-300">git commit</code>.
        </div>
      </div>
    );
  }

  const textX = laneX(laneCount - 1) + LANE;
  const width = textX + 260;
  const height = rowY(nodes.length - 1) + PAD_Y;

  return (
    <div className="space-y-2">
      <p className="font-mono text-xs text-zinc-500">
        {root} · {nodes.length} {nodes.length === 1 ? 'commit' : 'commits'}
      </p>
      <div className="overflow-x-auto rounded-lg border border-zinc-800 bg-zinc-900/60">
        <svg width={width} height={height} role="img" aria-label="Grafo de commits e branches" className="block">
          {nodes.map((node) =>
            node.commit.parents.map((p, i) => {
              const parent = bySha.get(p);
              if (!parent) return null;
              const x1 = laneX(node.lane);
              const y1 = rowY(node.row);
              const x2 = laneX(parent.lane);
              const y2 = rowY(parent.row);
              const stroke = color(i === 0 ? node.lane : parent.lane);
              const d =
                x1 === x2
                  ? `M${x1} ${y1} L${x2} ${y2}`
                  : i === 0
                    ? `M${x1} ${y1} L${x1} ${y2 - ROW / 2} Q${x1} ${y2} ${x2} ${y2}`
                    : `M${x1} ${y1} Q${x2} ${y1} ${x2} ${y1 + ROW / 2} L${x2} ${y2}`;
              return <path key={`${node.commit.sha}-${p}`} d={d} stroke={stroke} strokeWidth={2} fill="none" opacity={0.85} />;
            }),
          )}
          {nodes.map((node) => {
            const x = laneX(node.lane);
            const y = rowY(node.row);
            const isHead = node.commit.sha === head;
            const branchLabels = labels.get(node.commit.sha) ?? [];
            const summary = node.commit.message.split('\n')[0];
            let labelX = textX;
            return (
              <g key={node.commit.sha}>
                <title>{`${node.commit.sha.slice(0, 7)} ${summary}\n${node.commit.author}`}</title>
                <circle
                  cx={x}
                  cy={y}
                  r={RADIUS}
                  fill={isHead ? HEAD_COLOR : '#18181b'}
                  stroke={color(node.lane)}
                  strokeWidth={2.5}
                />
                {node.commit.parents.length > 1 && <circle cx={x} cy={y} r={2.5} fill={color(node.lane)} />}
                {branchLabels.map((b) => {
                  const w = b.name.length * 6.6 + 12;
                  const el = (
                    <g key={b.name}>
                      <rect
                        x={labelX}
                        y={y - 17}
                        width={w}
                        height={15}
                        rx={4}
                        fill={b.current ? 'rgba(56,189,248,0.18)' : 'rgba(113,113,122,0.2)'}
                        stroke={b.current ? HEAD_COLOR : '#52525b'}
                        strokeWidth={1}
                      />
                      <text
                        x={labelX + 6}
                        y={y - 6}
                        fontSize={11}
                        fontFamily="ui-monospace, monospace"
                        fill={b.current ? HEAD_COLOR : '#d4d4d8'}
                        fontWeight={b.current ? 700 : 500}
                      >
                        {b.name}
                      </text>
                    </g>
                  );
                  labelX += w + 4;
                  return el;
                })}
                <text
                  x={textX}
                  y={branchLabels.length > 0 ? y + 11 : y + 4}
                  fontSize={11}
                  fontFamily="ui-monospace, monospace"
                  fill="#a1a1aa"
                >
                  <tspan fill="#fbbf24">{node.commit.sha.slice(0, 7)}</tspan>
                  <tspan dx={6} fill="#e4e4e7">
                    {summary.length > 34 ? `${summary.slice(0, 33)}…` : summary}
                  </tspan>
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <p className="text-[11px] text-zinc-500">
        <span className="font-semibold text-sky-400">Azul</span>: branch atual (HEAD). Cada coluna é uma linha de desenvolvimento.
      </p>
    </div>
  );
}
