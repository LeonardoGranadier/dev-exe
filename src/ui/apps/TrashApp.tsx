import { useState } from 'react';
import type { TrashItem } from '../../store/gameStore';
import { useGameStore } from '../../store/gameStore';
import { dirname } from '../../engine/fs/path';
import { displayPath } from '../workspace/fsUtils';
import { ToolbarButton } from './ToolbarButton';

const NO_TRASH: TrashItem[] = [];

export function TrashApp() {
  const trash = useGameStore((s) => s.worlds[s.mode].trash ?? NO_TRASH);
  const restoreTrashItem = useGameStore((s) => s.restoreTrashItem);
  const purgeTrashItem = useGameStore((s) => s.purgeTrashItem);
  const emptyTrash = useGameStore((s) => s.emptyTrash);
  const [selected, setSelected] = useState<string | null>(null);
  const items = [...trash].sort((a, b) => b.deletedAt - a.deletedAt);

  return (
    <div className="flex h-full min-h-0 flex-col bg-zinc-950 text-zinc-200">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-zinc-800 px-3 py-2">
        <span className="text-xs text-zinc-400">
          {items.length === 0 ? 'Vazia' : items.length === 1 ? '1 item' : `${items.length} itens`}
        </span>
        <div className="flex gap-1.5">
          <ToolbarButton
            disabled={!selected}
            onClick={() => {
              if (selected) restoreTrashItem(selected);
              setSelected(null);
            }}
          >
            Restaurar
          </ToolbarButton>
          <ToolbarButton
            disabled={!selected}
            onClick={() => {
              if (selected) purgeTrashItem(selected);
              setSelected(null);
            }}
          >
            Excluir
          </ToolbarButton>
          <ToolbarButton
            disabled={items.length === 0}
            onClick={() => {
              emptyTrash();
              setSelected(null);
            }}
          >
            Esvaziar lixeira
          </ToolbarButton>
        </div>
      </div>

      {items.length === 0 ? (
        <p className="p-4 text-sm text-zinc-500">A lixeira está vazia.</p>
      ) : (
        <ul role="listbox" aria-label="Itens na lixeira" className="min-h-0 flex-1 overflow-y-auto p-1">
          {items.map((item) => {
            const active = item.id === selected;
            return (
              <li key={item.id} role="option" aria-selected={active}>
                <button
                  type="button"
                  onClick={() => setSelected(item.id)}
                  onDoubleClick={() => restoreTrashItem(item.id)}
                  title={item.originalPath}
                  className={`flex w-full items-center justify-between gap-3 rounded px-2 py-1.5 text-left text-[13px] ${
                    active ? 'bg-sky-600/25 text-zinc-100' : 'text-zinc-300 hover:bg-zinc-900'
                  }`}
                >
                  <span className="min-w-0">
                    <span className="block truncate">{item.name}</span>
                    <span className="block truncate font-mono text-[11px] text-zinc-500">
                      {displayPath(dirname(item.originalPath))}
                    </span>
                  </span>
                  <span className="shrink-0 text-[11px] text-zinc-500">
                    {new Date(item.deletedAt).toLocaleString('pt-BR')}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
