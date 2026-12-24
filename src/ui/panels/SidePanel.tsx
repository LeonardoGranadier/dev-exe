import { useState } from 'react';
import { useGameStore } from '../../store/gameStore';
import { AchievementsPanel } from './AchievementsPanel';
import { BranchGraph } from './BranchGraph';
import { CertificatePanel } from './CertificatePanel';
import { InboxPanel } from './InboxPanel';
import { MissionsPanel } from './MissionsPanel';

type TabId = 'missions' | 'team' | 'graph' | 'achievements' | 'certificate';

const TABS: { id: TabId; label: string }[] = [
  { id: 'missions', label: 'Missões' },
  { id: 'team', label: 'Equipe' },
  { id: 'graph', label: 'Grafo' },
  { id: 'achievements', label: 'Conquistas' },
  { id: 'certificate', label: 'Certificado' },
];

export function SidePanel() {
  const [active, setActive] = useState<TabId>('missions');
  const unread = useGameStore((s) => s.inbox.reduce((n, m) => (m.read ? n : n + 1), 0));

  return (
    <aside aria-label="Painel lateral" className="flex w-full flex-col border-t border-zinc-800 bg-zinc-950 text-zinc-200 lg:h-full lg:border-t-0 lg:border-l">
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
              className={`relative flex flex-1 items-center justify-center gap-1 whitespace-nowrap px-2 py-2.5 text-xs font-medium transition-colors ${
                selected ? 'text-sky-300' : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {tab.label}
              {tab.id === 'team' && unread > 0 && (
                <span className="rounded-full bg-red-500 px-1.5 text-[10px] leading-4 font-bold text-white" aria-label={`${unread} não lidas`}>
                  {unread > 99 ? '99+' : unread}
                </span>
              )}
              {selected && <span className="absolute inset-x-1 bottom-0 h-0.5 rounded bg-sky-500" />}
            </button>
          );
        })}
      </div>
      <div
        id={`tabpanel-${active}`}
        role="tabpanel"
        aria-labelledby={`tab-${active}`}
        className="min-h-0 flex-1 overflow-y-auto p-3 max-lg:max-h-[70vh]"
      >
        {active === 'missions' && <MissionsPanel />}
        {active === 'team' && <InboxPanel />}
        {active === 'graph' && <BranchGraph />}
        {active === 'achievements' && <AchievementsPanel />}
        {active === 'certificate' && <CertificatePanel />}
      </div>
    </aside>
  );
}
