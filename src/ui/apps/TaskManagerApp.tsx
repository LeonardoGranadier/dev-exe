import { useState } from 'react';
import { AchievementsPanel } from '../panels/AchievementsPanel';
import { BranchGraph } from '../panels/BranchGraph';
import { CareerPanel } from '../panels/CareerPanel';
import { CertificatePanel } from '../panels/CertificatePanel';
import { MissionsPanel } from '../panels/MissionsPanel';

type TabId = 'missions' | 'graph' | 'achievements' | 'career' | 'certificate';

const TABS: { id: TabId; label: string }[] = [
  { id: 'missions', label: 'Missões' },
  { id: 'graph', label: 'Grafo' },
  { id: 'achievements', label: 'Conquistas' },
  { id: 'career', label: 'Carreira' },
  { id: 'certificate', label: 'Certificado' },
];

export function TaskManagerApp() {
  const [active, setActive] = useState<TabId>('missions');

  return (
    <div className="flex h-full min-h-0 flex-col bg-zinc-950 text-zinc-200">
      <div role="tablist" aria-label="Painéis" className="flex shrink-0 overflow-x-auto border-b border-zinc-800">
        {TABS.map((tab) => {
          const selected = tab.id === active;
          return (
            <button
              key={tab.id}
              id={`tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`tabpanel-${tab.id}`}
              onClick={() => setActive(tab.id)}
              className={`relative flex flex-1 items-center justify-center whitespace-nowrap px-2 py-2.5 text-xs font-medium transition-colors ${
                selected ? 'text-sky-300' : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {tab.label}
              {selected && <span className="absolute inset-x-1 bottom-0 h-0.5 rounded bg-sky-500" />}
            </button>
          );
        })}
      </div>
      <div
        id={`tabpanel-${active}`}
        role="tabpanel"
        aria-labelledby={`tab-${active}`}
        className="min-h-0 flex-1 overflow-y-auto p-3"
      >
        {active === 'missions' && <MissionsPanel />}
        {active === 'graph' && <BranchGraph />}
        {active === 'achievements' && <AchievementsPanel />}
        {active === 'career' && <CareerPanel />}
        {active === 'certificate' && <CertificatePanel />}
      </div>
    </div>
  );
}
