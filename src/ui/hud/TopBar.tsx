import { useRef } from 'react';
import { useGameStore } from '../../store/gameStore';
import { careerFromXp } from '../../game/progression';

function LogoMark() {
  return (
    <svg viewBox="0 0 32 32" className="h-7 w-7 shrink-0" aria-hidden="true">
      <rect x="1" y="1" width="30" height="30" rx="7" className="fill-zinc-900 stroke-sky-500" strokeWidth="2" />
      <path d="M8 11l5 5-5 5" className="stroke-sky-400" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M16 21h8" className="stroke-emerald-400" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

function SoundIcon({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 9h4l5-4v14l-5-4H4z" />
      {on ? (
        <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />
      ) : (
        <path d="M17 9l5 6M22 9l-5 6" />
      )}
    </svg>
  );
}

export function TopBar() {
  const xp = useGameStore((s) => s.xp);
  const mode = useGameStore((s) => s.mode);
  const soundOn = useGameStore((s) => s.soundOn);
  const setMode = useGameStore((s) => s.setMode);
  const toggleSound = useGameStore((s) => s.toggleSound);
  const resetAll = useGameStore((s) => s.resetAll);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const career = careerFromXp(xp);
  const percent = Math.round(career.progress * 100);

  const confirmReset = () => {
    resetAll();
    dialogRef.current?.close();
  };

  return (
    <header className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1.5 border-b border-zinc-800 bg-zinc-950 px-2 py-2 text-zinc-200 sm:h-14 sm:flex-nowrap sm:gap-4 sm:px-4 sm:py-0">
      <div className="flex items-center gap-2">
        <LogoMark />
        <span className="font-mono text-sm font-bold tracking-wider text-zinc-50 sm:text-base">DEV.EXE</span>
      </div>

      <div className="order-last flex min-w-0 basis-full items-center gap-2 sm:order-none sm:flex-1 sm:basis-auto sm:gap-3">
        <div className="min-w-0 flex-1 sm:max-w-xs">
          <div className="flex items-baseline justify-between gap-2 text-xs">
            <span className="truncate font-semibold text-zinc-100" title={career.title}>
              <span className="text-sky-400">Nv {career.level}</span>
              <span> · {career.title}</span>
            </span>
            <span className="hidden shrink-0 text-zinc-500 sm:inline">
              {career.nextTitle ? `${career.nextTitle} em ${career.nextAt} XP` : 'Nível máximo'}
            </span>
          </div>
          <div
            className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800"
            role="progressbar"
            aria-label={career.nextTitle ? `Progresso até ${career.nextTitle}` : 'Nível máximo'}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
          >
            <div className="h-full rounded-full bg-sky-500 transition-[width] duration-500" style={{ width: `${percent}%` }} />
          </div>
        </div>
        <span className="shrink-0 rounded-md bg-zinc-900 px-2 py-0.5 font-mono text-xs text-amber-300" aria-label={`${xp} pontos de experiência`}>
          {xp} XP
        </span>
      </div>

      <div className="ml-auto flex shrink-0 items-center gap-1 sm:ml-0 sm:gap-2">
        <div className="flex rounded-md border border-zinc-800 p-0.5 text-xs" role="group" aria-label="Modo de jogo">
          {(
            [
              ['campaign', 'Campanha'],
              ['sandbox', 'Sandbox'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setMode(value)}
              aria-pressed={mode === value}
              className={`rounded px-1.5 py-1 transition-colors sm:px-2.5 ${
                mode === value ? 'bg-sky-600 text-white' : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={toggleSound}
          aria-pressed={soundOn}
          aria-label={soundOn ? 'Desativar som' : 'Ativar som'}
          title={soundOn ? 'Som ligado' : 'Som desligado'}
          className={`rounded-md border border-zinc-800 p-1.5 transition-colors hover:bg-zinc-800 ${soundOn ? 'text-sky-400' : 'text-zinc-500'}`}
        >
          <SoundIcon on={soundOn} />
        </button>
        <button
          type="button"
          onClick={() => dialogRef.current?.showModal()}
          className="rounded-md border border-zinc-800 px-2 py-1 text-xs text-zinc-300 transition-colors hover:border-red-500/60 hover:text-red-300"
        >
          Reiniciar
        </button>
      </div>

      <dialog
        ref={dialogRef}
        className="m-auto w-[min(92vw,380px)] rounded-lg border border-zinc-700 bg-zinc-900 p-5 text-zinc-200 backdrop:bg-black/70"
        aria-labelledby="reset-title"
      >
        <h2 id="reset-title" className="text-base font-semibold text-zinc-50">
          Reiniciar o jogo?
        </h2>
        <p className="mt-2 text-sm text-zinc-400">
          Todo o progresso, XP, conquistas e arquivos serão apagados. Essa ação não pode ser desfeita.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            className="rounded-md border border-zinc-700 px-3 py-1.5 text-sm hover:bg-zinc-800"
          >
            Cancelar
          </button>
          <button type="button" onClick={confirmReset} className="rounded-md bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-500">
            Reiniciar tudo
          </button>
        </div>
      </dialog>
    </header>
  );
}
