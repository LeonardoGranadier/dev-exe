import { useShallow } from 'zustand/react/shallow';
import { ACHIEVEMENTS } from '../../game/achievements';
import { useGameStore } from '../../store/gameStore';

const SECRET_IDS = new Set(['cafe-secreto', 'fantasma-sudo']);

export function AchievementsPanel() {
  const unlocked = useGameStore(useShallow((s) => s.unlockedAchievements));
  const unlockedSet = new Set(unlocked);
  const count = ACHIEVEMENTS.filter((a) => unlockedSet.has(a.id)).length;
  const percent = Math.round((count / Math.max(1, ACHIEVEMENTS.length)) * 100);

  return (
    <div className="space-y-3">
      <div>
        <p className="text-sm text-zinc-300">
          <span className="font-semibold text-sky-300">{count}</span>/{ACHIEVEMENTS.length} desbloqueadas
        </p>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-zinc-800">
          <div className="h-full rounded-full bg-sky-500" style={{ width: `${percent}%` }} />
        </div>
      </div>
      <ul className="space-y-2">
        {ACHIEVEMENTS.map((a) => {
          const isUnlocked = unlockedSet.has(a.id);
          const hidden = !isUnlocked && SECRET_IDS.has(a.id);
          return (
            <li
              key={a.id}
              className={`flex items-start gap-2.5 rounded-lg border p-2.5 ${
                isUnlocked ? 'border-sky-500/40 bg-sky-500/5' : 'border-zinc-800 bg-zinc-900/40'
              }`}
            >
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                  isUnlocked ? 'bg-sky-500/20 text-sky-300' : 'bg-zinc-800 text-zinc-600'
                }`}
                aria-hidden="true"
              >
                {isUnlocked ? (
                  <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M4.5 10.5l3.5 3.5 7.5-8" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                    <rect x="5" y="11" width="14" height="10" rx="2" />
                    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                  </svg>
                )}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <p className={`text-sm font-medium ${isUnlocked ? 'text-zinc-100' : 'text-zinc-500'}`}>
                    {hidden ? 'Conquista secreta' : a.title}
                  </p>
                  <span className={`shrink-0 font-mono text-[11px] ${isUnlocked ? 'text-amber-300' : 'text-zinc-600'}`}>+{a.xp} XP</span>
                </div>
                <p className={`text-xs ${isUnlocked ? 'text-zinc-400' : 'text-zinc-600'}`}>
                  {hidden ? 'Continue explorando para descobrir.' : a.description}
                </p>
              </div>
              <span className="sr-only">{isUnlocked ? 'desbloqueada' : 'bloqueada'}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
