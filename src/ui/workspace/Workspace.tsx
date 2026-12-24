import { useState } from 'react';
import { useGameStore } from '../../store/gameStore';
import { EditorArea } from './EditorArea';
import { Explorer } from './Explorer';
import { Terminal } from './Terminal';

type MobilePane = 'editor' | 'terminal';

export function Workspace() {
  const [explorerOpen, setExplorerOpen] = useState(false);
  const [mobilePane, setMobilePane] = useState<MobilePane>('terminal');
  const openFile = useGameStore((s) => s.openFile);

  const openFromExplorer = (path: string) => {
    openFile(path);
    setExplorerOpen(false);
    setMobilePane('editor');
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-hidden border border-[#30363d] bg-[#0d1117] text-[#e6edf3] md:flex-row md:rounded-md">
      <div className="flex h-10 shrink-0 items-center gap-1 border-b border-[#30363d] bg-[#161b22] px-2 md:hidden">
        <button
          type="button"
          onClick={() => setExplorerOpen((v) => !v)}
          aria-expanded={explorerOpen}
          aria-controls="workspace-explorer"
          className={`rounded px-2.5 py-1 text-xs font-medium ${
            explorerOpen ? 'bg-[#2f81f7]/20 text-[#e6edf3]' : 'text-[#8b949e] hover:text-[#e6edf3]'
          }`}
        >
          Arquivos
        </button>
        <div role="tablist" aria-label="Painel" className="ml-auto flex gap-1">
          {(['editor', 'terminal'] as const).map((pane) => (
            <button
              key={pane}
              type="button"
              role="tab"
              aria-selected={mobilePane === pane}
              onClick={() => {
                setMobilePane(pane);
                setExplorerOpen(false);
              }}
              className={`rounded px-3 py-1 text-xs font-medium ${
                mobilePane === pane
                  ? 'bg-[#2f81f7] text-white'
                  : 'text-[#8b949e] hover:bg-[#21262d] hover:text-[#e6edf3]'
              }`}
            >
              {pane === 'editor' ? 'Editor' : 'Terminal'}
            </button>
          ))}
        </div>
      </div>

      <aside
        id="workspace-explorer"
        className={`${explorerOpen ? 'block' : 'hidden'} max-h-[45%] min-h-0 shrink-0 overflow-hidden border-b border-[#30363d] md:block md:max-h-none md:w-60 md:border-r md:border-b-0`}
      >
        <Explorer onOpen={openFromExplorer} />
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div
          className={`${mobilePane === 'editor' ? 'flex' : 'hidden'} min-h-0 flex-1 flex-col md:flex md:flex-[55_1_0%]`}
        >
          <EditorArea />
        </div>
        <div
          className={`${mobilePane === 'terminal' ? 'flex' : 'hidden'} min-h-0 flex-1 flex-col md:flex md:flex-[45_1_0%] md:border-t md:border-[#30363d]`}
        >
          <Terminal />
        </div>
      </div>
    </div>
  );
}

