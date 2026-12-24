import { useMemo, useState } from 'react';
import type { FsNode } from '../../engine/fs/VirtualFS';
import { HOME, PROJECT_DIR } from '../../engine/fs/path';
import { useGameStore } from '../../store/gameStore';
import { fileIcon, lookupNode } from './fsUtils';

interface TreeEntry {
  name: string;
  path: string;
  isDir: boolean;
  children: TreeEntry[];
}

const HIDDEN = new Set(['.git']);

function buildTree(node: FsNode, path: string): TreeEntry[] {
  if (node.kind !== 'dir') return [];
  return Object.keys(node.entries)
    .filter((name) => !HIDDEN.has(name))
    .map((name) => {
      const child = node.entries[name];
      const childPath = path === '/' ? `/${name}` : `${path}/${name}`;
      return {
        name,
        path: childPath,
        isDir: child.kind === 'dir',
        children: child.kind === 'dir' ? buildTree(child, childPath) : [],
      };
    })
    .sort((a, b) => (a.isDir === b.isDir ? a.name.localeCompare(b.name) : a.isDir ? -1 : 1));
}

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      viewBox="0 0 16 16"
      className={`h-3 w-3 shrink-0 transition-transform ${open ? 'rotate-90' : ''}`}
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M6 4l4 4-4 4z" />
    </svg>
  );
}

interface RowsProps {
  entries: TreeEntry[];
  depth: number;
  expanded: Set<string>;
  activeFile: string | null;
  onToggle: (path: string) => void;
  onOpen: (path: string) => void;
}

function Rows({ entries, depth, expanded, activeFile, onToggle, onOpen }: RowsProps) {
  return (
    <ul role={depth === 0 ? 'tree' : 'group'}>
      {entries.map((entry) => {
        const open = expanded.has(entry.path);
        const active = entry.path === activeFile;
        const icon = entry.isDir ? null : fileIcon(entry.name);
        return (
          <li key={entry.path} role="treeitem" aria-expanded={entry.isDir ? open : undefined} aria-selected={active}>
            <button
              type="button"
              title={entry.path}
              onClick={() => (entry.isDir ? onToggle(entry.path) : onOpen(entry.path))}
              className={`flex w-full items-center gap-1.5 truncate py-[3px] pr-2 text-left text-[13px] ${
                active
                  ? 'bg-[#2f81f7]/20 text-[#e6edf3] shadow-[inset_2px_0_0_#2f81f7]'
                  : 'text-[#c9d1d9] hover:bg-[#1f242c]'
              }`}
              style={{ paddingLeft: 8 + depth * 12 }}
            >
              {entry.isDir ? (
                <>
                  <span className="text-[#8b949e]">
                    <Chevron open={open} />
                  </span>
                  <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0 text-[#54aeff]" fill="currentColor" aria-hidden="true">
                    <path d="M1.75 2A1.75 1.75 0 0 0 0 3.75v8.5C0 13.216.784 14 1.75 14h12.5A1.75 1.75 0 0 0 16 12.25v-7A1.75 1.75 0 0 0 14.25 3.5H7.5L6.2 2.3A1 1 0 0 0 5.5 2z" />
                  </svg>
                </>
              ) : (
                <span
                  className="ml-[18px] w-5 shrink-0 text-center font-mono text-[10px] font-bold"
                  style={{ color: icon?.color }}
                  aria-hidden="true"
                >
                  {icon?.label}
                </span>
              )}
              <span className="truncate">{entry.name}</span>
            </button>
            {entry.isDir && open && entry.children.length > 0 && (
              <Rows
                entries={entry.children}
                depth={depth + 1}
                expanded={expanded}
                activeFile={activeFile}
                onToggle={onToggle}
                onOpen={onOpen}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function Explorer({ onOpen }: { onOpen?: (path: string) => void } = {}) {
  const fs = useGameStore((s) => s.worlds[s.mode].fs);
  const activeFile = useGameStore((s) => s.activeFile);
  const openFile = useGameStore((s) => s.openFile);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set([PROJECT_DIR]));

  const tree = useMemo(() => {
    const home = lookupNode(fs, HOME);
    return home ? buildTree(home, HOME) : [];
  }, [fs]);

  const [revealed, setRevealed] = useState<string | null>(null);
  if (activeFile !== revealed) {
    setRevealed(activeFile);
    if (activeFile) {
      const next = new Set(expanded);
      let dir = activeFile.slice(0, activeFile.lastIndexOf('/'));
      while (dir.length > HOME.length) {
        next.add(dir);
        dir = dir.slice(0, dir.lastIndexOf('/'));
      }
      if (next.size !== expanded.size) setExpanded(next);
    }
  }

  const toggle = (path: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  return (
    <nav aria-label="Explorador de arquivos" className="flex h-full min-h-0 flex-col bg-[#0d1117]">
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-[#30363d] px-3">
        <span className="text-[11px] font-semibold tracking-wider text-[#8b949e] uppercase">Explorador</span>
        <span className="font-mono text-[11px] text-[#6e7681]">~</span>
      </div>
      <div className="min-h-0 flex-1 overflow-auto py-1">
        {tree.length === 0 ? (
          <p className="px-3 py-2 text-xs text-[#8b949e]">
            Pasta vazia. Crie arquivos com <code className="text-[#c9d1d9]">touch</code> ou{' '}
            <code className="text-[#c9d1d9]">mkdir</code> no terminal.
          </p>
        ) : (
          <Rows
            entries={tree}
            depth={0}
            expanded={expanded}
            activeFile={activeFile}
            onToggle={toggle}
            onOpen={onOpen ?? openFile}
          />
        )}
      </div>
    </nav>
  );
}
