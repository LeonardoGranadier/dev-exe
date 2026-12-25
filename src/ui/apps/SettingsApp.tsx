import { useRef } from 'react';
import { useGameStore } from '../../store/gameStore';

export function SettingsApp() {
  const mode = useGameStore((s) => s.mode);
  const soundOn = useGameStore((s) => s.soundOn);
  const ambientOn = useGameStore((s) => s.ambientOn);
  const temaHacker = useGameStore((s) => s.temaHacker);
  const setMode = useGameStore((s) => s.setMode);
  const toggleSound = useGameStore((s) => s.toggleSound);
  const toggleAmbient = useGameStore((s) => s.toggleAmbient);
  const toggleTemaHacker = useGameStore((s) => s.toggleTemaHacker);
  const resetAll = useGameStore((s) => s.resetAll);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const confirmReset = () => {
    resetAll();
    dialogRef.current?.close();
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-5 overflow-y-auto bg-zinc-950 p-4 text-sm text-zinc-200">
      <section className="space-y-2">
        <h2 className="text-xs font-semibold tracking-wider text-zinc-500 uppercase">Modo de jogo</h2>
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
              className={`flex-1 rounded px-2.5 py-1.5 transition-colors ${
                mode === value ? 'bg-sky-600 text-white' : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="text-xs font-semibold tracking-wider text-zinc-500 uppercase">Sistema</h2>
        <button
          type="button"
          onClick={toggleSound}
          aria-pressed={soundOn}
          className="flex w-full items-center justify-between rounded-md border border-zinc-800 px-3 py-2 hover:bg-zinc-900"
        >
          <span>Sons</span>
          <span className={soundOn ? 'text-sky-400' : 'text-zinc-500'}>{soundOn ? 'Ligados' : 'Desligados'}</span>
        </button>
        <button
          type="button"
          onClick={toggleAmbient}
          aria-pressed={ambientOn}
          className="flex w-full items-center justify-between rounded-md border border-zinc-800 px-3 py-2 hover:bg-zinc-900"
        >
          <span>Música ambiente</span>
          <span className={ambientOn ? 'text-sky-400' : 'text-zinc-500'}>{ambientOn ? 'Ligada' : 'Desligada'}</span>
        </button>
        <button
          type="button"
          onClick={toggleTemaHacker}
          aria-pressed={temaHacker}
          className="flex w-full items-center justify-between rounded-md border border-zinc-800 px-3 py-2 hover:bg-zinc-900"
        >
          <span>Tema hacker</span>
          <span className={temaHacker ? 'text-sky-400' : 'text-zinc-500'}>{temaHacker ? 'Ligado' : 'Desligado'}</span>
        </button>
        {!soundOn && <p className="text-xs text-zinc-500">A música ambiente só toca com os sons ligados.</p>}
      </section>

      <section className="space-y-2">
        <h2 className="text-xs font-semibold tracking-wider text-zinc-500 uppercase">Progresso</h2>
        <button
          type="button"
          onClick={() => dialogRef.current?.showModal()}
          className="w-full rounded-md border border-zinc-800 px-3 py-2 text-left text-zinc-300 hover:border-red-500/60 hover:text-red-300"
        >
          Reiniciar o jogo
        </button>
      </section>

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
    </div>
  );
}
