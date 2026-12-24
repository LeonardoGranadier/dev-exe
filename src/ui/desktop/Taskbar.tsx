import { useEffect, useState, type RefObject } from 'react';
import { APPS, appDef } from '../../desktop/apps';
import { formatClock, formatShortDate, gameDate } from '../../desktop/calendar';
import { useDesktopStore } from '../../desktop/desktopStore';
import { useGameStore } from '../../store/gameStore';
import { careerFromXp } from '../../game/progression';
import { AppTile } from './AppIcon';

interface TaskbarProps {
  areaRef: RefObject<HTMLDivElement | null>;
  startButtonRef: RefObject<HTMLButtonElement | null>;
  startMenuOpen: boolean;
  onToggleStart: () => void;
}

function useNow(intervalMs: number): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

function SoundIcon({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 9h4l5-4v14l-5-4H4z" />
      {on ? <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" /> : <path d="M17 9l5 6M22 9l-5 6" />}
    </svg>
  );
}

function Tray() {
  const xp = useGameStore((s) => s.xp);
  const gameDay = useGameStore((s) => s.gameDay);
  const soundOn = useGameStore((s) => s.soundOn);
  const toggleSound = useGameStore((s) => s.toggleSound);
  const now = useNow(1000);
  const career = careerFromXp(xp);
  const percent = Math.round(career.progress * 100);

  return (
    <div className="flex shrink-0 items-center gap-3 border-l border-white/15 pl-3 text-[11px] text-[#dbe7f3]">
      <div className="hidden w-44 flex-col gap-0.5 md:flex" title={career.title}>
        <div className="flex items-baseline justify-between gap-2">
          <span className="truncate font-semibold">
            Nv {career.level} · {career.title}
          </span>
          <span className="shrink-0 font-mono text-amber-200" aria-label={`${xp} pontos de experiência`}>
            {xp} XP
          </span>
        </div>
        <div
          className="h-1 w-full overflow-hidden rounded-full bg-black/40"
          role="progressbar"
          aria-label={career.nextTitle ? `Progresso até ${career.nextTitle}` : 'Nível máximo'}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
        >
          <div className="h-full rounded-full bg-sky-300 transition-[width] duration-500" style={{ width: `${percent}%` }} />
        </div>
      </div>
      <span className="font-mono text-amber-200 md:hidden" aria-label={`${xp} pontos de experiência`}>
        {xp} XP
      </span>
      <button
        type="button"
        onClick={toggleSound}
        aria-pressed={soundOn}
        aria-label={soundOn ? 'Desativar som' : 'Ativar som'}
        title={soundOn ? 'Som ligado' : 'Som desligado'}
        className={`rounded p-1 hover:bg-white/10 ${soundOn ? 'text-sky-200' : 'text-white/45'}`}
      >
        <SoundIcon on={soundOn} />
      </button>
      <time
        dateTime={now.toISOString()}
        className="flex min-w-[4.5rem] flex-col items-center leading-tight"
        title={formatShortDate(gameDate(gameDay))}
      >
        <span className="font-semibold">{formatClock(now)}</span>
        <span className="hidden text-white/70 sm:block">{formatShortDate(gameDate(gameDay))}</span>
      </time>
    </div>
  );
}

export function Taskbar({ areaRef, startButtonRef, startMenuOpen, onToggleStart }: TaskbarProps) {
  const windows = useDesktopStore((s) => s.windows);
  const activeId = useDesktopStore((s) => s.activeId);
  const taskbar = useDesktopStore((s) => s.taskbar);
  const unread = useGameStore((s) => s.inbox.reduce((n, m) => (m.read ? n : n + 1), 0));

  const openApps = APPS.filter((app) => windows[app.id] !== undefined);

  const areaSize = () => ({
    width: areaRef.current?.clientWidth ?? 0,
    height: areaRef.current?.clientHeight ?? 0,
  });

  return (
    <footer aria-label="Barra de tarefas" className="dx-taskbar flex h-11 shrink-0 items-center gap-2 px-1.5 text-white">
      <button
        ref={startButtonRef}
        type="button"
        onClick={onToggleStart}
        aria-expanded={startMenuOpen}
        aria-label="Iniciar"
        className="dx-start-button flex h-9 shrink-0 items-center gap-1.5 rounded-md px-3 text-xs font-bold text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.6)] hover:brightness-110"
      >
        <span aria-hidden="true" className="h-3.5 w-3.5 rounded-sm bg-white/90 shadow-inner" />
        Iniciar
      </button>

      <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto">
        {openApps.map((app) => {
          const win = windows[app.id]!;
          const pressed = activeId === app.id && !win.minimized;
          const badge = app.id === 'email' ? unread : 0;
          return (
            <button
              key={app.id}
              type="button"
              aria-pressed={pressed}
              aria-label={`${appDef(app.id).label}${win.minimized ? ' (minimizado)' : ''}`}
              onClick={() => taskbar(app.id, areaSize())}
              className="dx-taskbar-item dx-press relative flex h-9 max-w-[11rem] shrink-0 items-center gap-2 rounded-md px-2 text-xs text-white hover:bg-white/15"
            >
              <AppTile appId={app.id} size="sm" />
              <span className="truncate">{app.label}</span>
              {badge > 0 && (
                <span className="rounded-full bg-red-500 px-1.5 text-[10px] leading-4 font-bold" aria-label={`${badge} não lidas`}>
                  {badge > 99 ? '99+' : badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <Tray />
    </footer>
  );
}
