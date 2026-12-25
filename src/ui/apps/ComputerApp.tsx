import { useMemo } from 'react';
import { VirtualFS } from '../../engine/fs/VirtualFS';
import { HOME } from '../../engine/fs/path';
import { useDesktopStore } from '../../desktop/desktopStore';
import { desktopArea } from '../desktop/desktopArea';
import { useGameStore } from '../../store/gameStore';

const NO_TRASH: never[] = [];

export function ComputerApp() {
  const fs = useGameStore((s) => s.worlds[s.mode].fs);
  const trashCount = useGameStore((s) => (s.worlds[s.mode].trash ?? NO_TRASH).length);
  const open = useDesktopStore((s) => s.open);
  const homeFiles = useMemo(() => new VirtualFS(fs).listFiles(HOME).length, [fs]);

  return (
    <div className="flex h-full min-h-0 flex-col bg-zinc-950 p-4 text-zinc-200">
      <h2 className="text-sm font-semibold text-zinc-100">Meu Computador</h2>
      <p className="mt-0.5 text-xs text-zinc-500">Unidades e locais deste computador</p>

      <ul className="mt-4 flex flex-col gap-2">
        <li className="flex items-center justify-between gap-3 rounded border border-zinc-800 bg-zinc-900 px-3 py-2.5">
          <div className="min-w-0">
            <p className="text-sm text-zinc-100">Pasta pessoal</p>
            <p className="truncate font-mono text-xs text-zinc-500">{HOME} · {homeFiles} arquivos</p>
          </div>
          <button
            type="button"
            aria-label="Abrir pasta pessoal"
            onClick={() => open('files', desktopArea())}
            className="shrink-0 rounded bg-sky-600 px-3 py-1 text-xs font-medium text-white hover:bg-sky-500"
          >
            Abrir
          </button>
        </li>
        <li className="flex items-center justify-between gap-3 rounded border border-zinc-800 bg-zinc-900 px-3 py-2.5">
          <div className="min-w-0">
            <p className="text-sm text-zinc-100">Lixeira</p>
            <p className="text-xs text-zinc-500">{trashCount === 1 ? '1 item' : `${trashCount} itens`}</p>
          </div>
          <button
            type="button"
            aria-label="Abrir lixeira"
            onClick={() => open('trash', desktopArea())}
            className="shrink-0 rounded bg-sky-600 px-3 py-1 text-xs font-medium text-white hover:bg-sky-500"
          >
            Abrir
          </button>
        </li>
      </ul>
    </div>
  );
}
