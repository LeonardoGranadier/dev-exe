import { useGameStore } from '../../store/gameStore';
import { EditorArea } from '../workspace/EditorArea';
import { Explorer } from '../workspace/Explorer';

export function EditorApp() {
  const openFile = useGameStore((s) => s.openFile);
  return (
    <div className="flex h-full min-h-0 w-full bg-[#0d1117] text-[#e6edf3]">
      <aside className="flex w-56 shrink-0 flex-col overflow-hidden border-r border-[#30363d]">
        <Explorer onOpen={openFile} />
      </aside>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <EditorArea />
      </div>
    </div>
  );
}
