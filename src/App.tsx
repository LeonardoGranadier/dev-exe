import { SidePanel } from './ui/panels/SidePanel';
import { TopBar } from './ui/hud/TopBar';
import { Workspace } from './ui/workspace/Workspace';

export default function App() {
  return (
    <div className="flex min-h-full flex-col bg-[#0d1117] text-[#c9d1d9] lg:h-full lg:overflow-hidden">
      <TopBar />
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <main className="flex h-[65svh] min-h-[360px] min-w-0 shrink-0 flex-col lg:h-auto lg:min-h-0 lg:flex-1 lg:shrink">
          <Workspace />
        </main>
        <div className="flex min-h-0 flex-col lg:w-[340px] lg:shrink-0 xl:w-[380px]">
          <SidePanel />
        </div>
      </div>
    </div>
  );
}
