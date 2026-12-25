import { useState, type FormEvent } from 'react';
import type { FsNode } from '../../engine/fs/VirtualFS';
import { dirname, HOME, joinPath } from '../../engine/fs/path';
import { useDesktopStore } from '../../desktop/desktopStore';
import { desktopArea } from '../desktop/desktopArea';
import { useGameStore } from '../../store/gameStore';
import { displayPath, lookupNode } from '../workspace/fsUtils';
import { ToolbarButton } from './ToolbarButton';

interface Entry {
  name: string;
  path: string;
  isDir: boolean;
  size: number;
}

const HIDDEN = new Set(['.git']);

function listEntries(node: FsNode, dir: string): Entry[] {
  if (node.kind !== 'dir') return [];
  return Object.keys(node.entries)
    .filter((name) => !HIDDEN.has(name))
    .map((name) => {
      const child = node.entries[name];
      return {
        name,
        path: joinPath(dir, name),
        isDir: child.kind === 'dir',
        size: child.kind === 'file' ? child.content.length : 0,
      };
    })
    .sort((a, b) => (a.isDir === b.isDir ? a.name.localeCompare(b.name) : a.isDir ? -1 : 1));
}

export function FilesApp() {
  const fs = useGameStore((s) => s.worlds[s.mode].fs);
  const createFolder = useGameStore((s) => s.createFolder);
  const trashPath = useGameStore((s) => s.trashPath);
  const openFile = useGameStore((s) => s.openFile);
  const openApp = useDesktopStore((s) => s.open);
  const [requested, setRequested] = useState(HOME);
  const [selected, setSelected] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [folderName, setFolderName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const cwd = lookupNode(fs, requested)?.kind === 'dir' ? requested : HOME;
  const entries = listEntries(lookupNode(fs, cwd) ?? { kind: 'dir', entries: {} }, cwd);
  const selectedEntry = entries.find((e) => e.path === selected) ?? null;

  const navigate = (path: string) => {
    setRequested(path);
    setSelected(null);
    setError(null);
  };

  const openSelected = () => {
    if (!selectedEntry) return;
    if (selectedEntry.isDir) {
      navigate(selectedEntry.path);
      return;
    }
    openFile(selectedEntry.path);
    openApp('editor', desktopArea());
  };

  const submitFolder = (event: FormEvent) => {
    event.preventDefault();
    const message = createFolder(cwd, folderName.trim());
    if (message) {
      setError(message);
      return;
    }
    setCreating(false);
    setFolderName('');
    setError(null);
  };

  const sendToTrash = () => {
    if (!selectedEntry) return;
    trashPath(selectedEntry.path);
    setSelected(null);
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-zinc-950 text-zinc-200">
      <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-zinc-800 px-3 py-2">
        <button
          type="button"
          aria-label="Subir uma pasta"
          disabled={cwd === '/'}
          onClick={() => navigate(dirname(cwd))}
          className="rounded border border-zinc-700 px-2 py-1 text-xs hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Subir
        </button>
        <code className="min-w-0 flex-1 truncate rounded bg-zinc-900 px-2 py-1 font-mono text-xs text-zinc-300">
          {displayPath(cwd)}
        </code>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-zinc-800 px-3 py-2">
        <ToolbarButton disabled={!selectedEntry} onClick={openSelected}>
          {selectedEntry?.isDir === false ? 'Abrir no editor' : 'Abrir'}
        </ToolbarButton>
        <ToolbarButton disabled={!selectedEntry} onClick={sendToTrash}>
          Enviar para a lixeira
        </ToolbarButton>
        <ToolbarButton
          disabled={creating}
          onClick={() => {
            setCreating(true);
            setError(null);
          }}
        >
          Nova pasta
        </ToolbarButton>
      </div>

      {creating && (
        <form onSubmit={submitFolder} className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-zinc-800 px-3 py-2">
          <input
            autoFocus
            aria-label="Nome da nova pasta"
            value={folderName}
            onChange={(e) => setFolderName(e.target.value)}
            placeholder="nome-da-pasta"
            className="min-w-0 flex-1 rounded border border-zinc-700 bg-zinc-900 px-2 py-1 font-mono text-xs text-zinc-100 outline-none focus:border-sky-500"
          />
          <button type="submit" className="rounded bg-sky-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-sky-500">
            Criar
          </button>
          <button
            type="button"
            onClick={() => {
              setCreating(false);
              setFolderName('');
              setError(null);
            }}
            className="rounded border border-zinc-700 px-2.5 py-1 text-xs hover:bg-zinc-800"
          >
            Cancelar
          </button>
          {error && (
            <p role="alert" className="w-full text-xs text-rose-400">
              {error}
            </p>
          )}
        </form>
      )}

      {entries.length === 0 ? (
        <p className="p-4 text-sm text-zinc-500">Esta pasta está vazia.</p>
      ) : (
        <ul role="listbox" aria-label="Itens da pasta" className="min-h-0 flex-1 overflow-y-auto p-1">
          {entries.map((entry) => {
            const active = entry.path === selected;
            return (
              <li key={entry.path} role="option" aria-selected={active}>
                <button
                  type="button"
                  title={entry.path}
                  onClick={() => setSelected(entry.path)}
                  onDoubleClick={() => {
                    setSelected(entry.path);
                    if (entry.isDir) navigate(entry.path);
                    else {
                      openFile(entry.path);
                      openApp('editor', desktopArea());
                    }
                  }}
                  className={`flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[13px] ${
                    active ? 'bg-sky-600/25 text-zinc-100' : 'text-zinc-300 hover:bg-zinc-900'
                  }`}
                >
                  <span className="w-4 shrink-0 text-center text-xs text-sky-400" aria-hidden="true">
                    {entry.isDir ? '▸' : ''}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{entry.name}</span>
                  <span className="shrink-0 text-[11px] text-zinc-500">{entry.isDir ? 'Pasta' : `${entry.size} B`}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
