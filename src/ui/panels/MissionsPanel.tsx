import { useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import type { Mission } from '../../engine/types';
import { CAMPAIGN_MISSIONS, CHAPTERS } from '../../game/missions';
import { activeMissions, evaluateCampaignMission, useGameStore } from '../../store/gameStore';

type Status = 'done' | 'active' | 'locked';

const STATUS_LABEL: Record<Status, string> = {
  done: 'concluída',
  active: 'em andamento',
  locked: 'bloqueada',
};

const STATUS_STYLE: Record<Status, string> = {
  done: 'bg-emerald-500/15 text-emerald-300',
  active: 'bg-sky-500/15 text-sky-300',
  locked: 'bg-zinc-800 text-zinc-500',
};

function CheckIcon({ passed }: { passed: boolean }) {
  return passed ? (
    <svg viewBox="0 0 20 20" className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" fill="currentColor" aria-label="cumprido">
      <path d="M10 1a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm-1.2 12.6L5 9.8l1.4-1.4 2.4 2.4 4.8-4.8L15 7.4z" />
    </svg>
  ) : (
    <svg viewBox="0 0 20 20" className="mt-0.5 h-4 w-4 shrink-0 text-zinc-600" fill="none" stroke="currentColor" strokeWidth="2" aria-label="pendente">
      <circle cx="10" cy="10" r="8" />
    </svg>
  );
}

function LockOpenIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-violet-300" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 7.5-2" />
    </svg>
  );
}

function MissionDetails({ mission, objectives }: { mission: Mission; objectives: Record<string, boolean> }) {
  const used = useGameStore((s) => s.hintsUsed[mission.id] ?? 0);
  const requestHint = useGameStore((s) => s.requestHint);
  const [exhausted, setExhausted] = useState(false);
  const revealed = mission.hints.slice(0, used);

  const askHint = () => {
    if (requestHint(mission.id) === null) setExhausted(true);
  };

  return (
    <div className="mt-2 space-y-2">
      <ul className="space-y-1.5">
        {mission.objectives.map((objective) => (
          <li key={objective.id} className="flex items-start gap-2 text-xs">
            <CheckIcon passed={objectives[objective.id] === true} />
            <span className={objectives[objective.id] ? 'text-zinc-400 line-through decoration-zinc-600' : 'text-zinc-200'}>
              {objective.text}
            </span>
          </li>
        ))}
      </ul>
      {revealed.length > 0 && (
        <ol className="space-y-1 rounded-md border border-amber-500/20 bg-amber-500/5 p-2 text-xs text-amber-100">
          {revealed.map((hint, i) => (
            <li key={i}>
              <span className="font-semibold text-amber-300">Dica {i + 1}:</span> {hint}
            </li>
          ))}
        </ol>
      )}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={askHint}
          disabled={exhausted || used >= mission.hints.length}
          className="rounded-md border border-amber-500/40 px-2 py-1 text-xs text-amber-300 transition-colors hover:bg-amber-500/10 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Dica
        </button>
        {(exhausted || used >= mission.hints.length) && <span className="text-xs text-zinc-500">Sem mais dicas</span>}
      </div>
    </div>
  );
}

function MissionCard({
  mission,
  status,
  objectives,
  secret,
}: {
  mission: Mission;
  status: Status;
  objectives?: Record<string, boolean>;
  secret?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const collapsed = status === 'done';

  return (
    <li
      className={`rounded-lg border p-2.5 ${
        status === 'active' ? 'border-sky-500/50 bg-sky-500/5' : 'border-zinc-800 bg-zinc-900/60'
      } ${status === 'locked' ? 'opacity-60' : ''}`}
    >
      <div className="flex items-start gap-2">
        {secret && <LockOpenIcon />}
        <div className="min-w-0 flex-1">
          {collapsed ? (
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              className="w-full truncate text-left text-sm font-medium text-zinc-300 hover:text-zinc-100"
            >
              {mission.title}
            </button>
          ) : (
            <p className="text-sm font-medium text-zinc-100">{mission.title}</p>
          )}
        </div>
        <span className="shrink-0 font-mono text-[11px] text-amber-300">+{mission.xp} XP</span>
      </div>
      <span className={`mt-1 inline-block rounded px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide ${STATUS_STYLE[status]}`}>
        {STATUS_LABEL[status]}
      </span>
      {collapsed && open && (
        <ul className="mt-2 space-y-1">
          {mission.objectives.map((o) => (
            <li key={o.id} className="flex items-start gap-2 text-xs text-zinc-500">
              <CheckIcon passed />
              {o.text}
            </li>
          ))}
        </ul>
      )}
      {status === 'active' && objectives && <MissionDetails mission={mission} objectives={objectives} />}
    </li>
  );
}

export function MissionsPanel() {
  const mode = useGameStore((s) => s.mode);
  const campaignWorld = useGameStore((s) => s.worlds.campaign);
  const completed = useGameStore(useShallow((s) => s.completedMissions));
  const unlockedAchievements = useGameStore(useShallow((s) => s.unlockedAchievements));

  const active = useMemo(
    () => activeMissions({ completedMissions: completed, unlockedAchievements }),
    [completed, unlockedAchievements],
  );

  const evaluations = useMemo(() => {
    const state = {
      worlds: { campaign: campaignWorld, sandbox: campaignWorld },
      completedMissions: completed,
      unlockedAchievements,
    };
    const result: Record<string, Record<string, boolean>> = {};
    for (const mission of active) {
      const evaluation = evaluateCampaignMission(state, mission);
      result[mission.id] = Object.fromEntries(evaluation.objectives.map((o) => [o.id, o.passed]));
    }
    return result;
  }, [campaignWorld, completed, unlockedAchievements, active]);

  if (mode === 'sandbox') {
    return (
      <div className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-4 text-sm text-zinc-300">
        <p className="font-semibold text-zinc-100">Modo sandbox</p>
        <p className="mt-1">No modo sandbox não há missões. Experimente livremente o terminal e o editor.</p>
      </div>
    );
  }

  const activeIds = new Set(active.map((m) => m.id));
  const secretMissions = active.filter((m) => m.secret);
  const statusOf = (mission: Mission): Status =>
    completed.includes(mission.id) ? 'done' : activeIds.has(mission.id) ? 'active' : 'locked';

  return (
    <div className="space-y-4">
      {secretMissions.length > 0 && (
        <section>
          <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-violet-300">
            <LockOpenIcon /> Missões secretas
          </h3>
          <ul className="space-y-2">
            {secretMissions.map((mission) => (
              <MissionCard key={mission.id} mission={mission} status="active" objectives={evaluations[mission.id]} secret />
            ))}
          </ul>
        </section>
      )}
      {CHAPTERS.map((chapter) => {
        const missions = CAMPAIGN_MISSIONS.filter((m) => m.chapter === chapter.id);
        if (missions.length === 0) return null;
        const doneCount = missions.filter((m) => completed.includes(m.id)).length;
        return (
          <section key={chapter.id}>
            <header className="mb-2 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-zinc-100">
                  <span className="text-zinc-500">Cap. {chapter.id} · </span>
                  {chapter.title}
                </h3>
                <p className="text-xs text-zinc-500">{chapter.subtitle}</p>
              </div>
              <span
                className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[11px] ${
                  doneCount === missions.length ? 'bg-emerald-500/15 text-emerald-300' : 'bg-zinc-800 text-zinc-400'
                }`}
              >
                {doneCount}/{missions.length}
              </span>
            </header>
            <ul className="space-y-2">
              {missions.map((mission) => (
                <MissionCard key={mission.id} mission={mission} status={statusOf(mission)} objectives={evaluations[mission.id]} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
