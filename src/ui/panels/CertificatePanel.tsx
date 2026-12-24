import { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { CAMPAIGN_MISSIONS } from '../../game/missions';
import { careerFromXp } from '../../game/progression';
import { campaignFinished, useGameStore } from '../../store/gameStore';

const PRINT_CSS = `
@media print {
  body * { visibility: hidden !important; }
  .dev-exe-certificate, .dev-exe-certificate * { visibility: visible !important; }
  .dev-exe-certificate { position: fixed; inset: 0; margin: auto; width: 90%; height: fit-content; }
}
`;

export function CertificatePanel() {
  const completed = useGameStore(useShallow((s) => s.completedMissions));
  const xp = useGameStore((s) => s.xp);
  const storedName = useGameStore((s) => s.certificateName);
  const setCertificateName = useGameStore((s) => s.setCertificateName);
  // Local draft so typing spaces is not undone by the store trimming the value.
  const [draft, setDraft] = useState(storedName);

  const finished = campaignFinished({ completedMissions: completed });
  const doneCount = CAMPAIGN_MISSIONS.filter((m) => completed.includes(m.id)).length;
  const total = CAMPAIGN_MISSIONS.length;

  if (!finished) {
    const percent = Math.round((doneCount / Math.max(1, total)) * 100);
    return (
      <div className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-4 text-sm text-zinc-300">
        <p className="font-semibold text-zinc-100">Certificado bloqueado</p>
        <p className="mt-1">Termine a campanha para liberar o certificado.</p>
        <p className="mt-3 text-xs text-zinc-400">
          <span className="font-semibold text-sky-300">{doneCount}</span>/{total} missões da campanha concluídas
        </p>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-zinc-800">
          <div className="h-full rounded-full bg-sky-500" style={{ width: `${percent}%` }} />
        </div>
      </div>
    );
  }

  const name = draft.trim() || storedName;
  const date = new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });
  const career = careerFromXp(xp);

  return (
    <div className="space-y-3">
      <style>{PRINT_CSS}</style>
      <label className="block text-xs text-zinc-400">
        Nome no certificado
        <input
          type="text"
          value={draft}
          maxLength={80}
          placeholder="Seu nome"
          onChange={(e) => {
            setDraft(e.target.value);
            setCertificateName(e.target.value);
          }}
          className="mt-1 w-full rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-sky-500 focus:outline-none"
        />
      </label>

      <div className="dev-exe-certificate rounded-xl bg-linear-to-br from-amber-300 via-sky-400 to-violet-400 p-1">
        <div className="rounded-lg border-2 border-double border-amber-300/60 bg-zinc-950 px-4 py-6 text-center print:bg-white">
          <p className="text-[10px] uppercase tracking-[0.3em] text-amber-300 print:text-amber-700">Certificado de conclusão</p>
          <p className="mt-2 font-mono text-sm font-bold text-zinc-100 print:text-black">DEV.EXE — Do Júnior ao Tech Lead</p>
          <p className="mt-4 text-xs text-zinc-400 print:text-zinc-700">Certificamos que</p>
          <p className="mt-1 text-xl font-semibold break-words text-sky-300 print:text-sky-800">{name || 'Seu nome'}</p>
          <p className="mt-2 text-xs text-zinc-400 print:text-zinc-700">
            concluiu todas as {total} missões da campanha, praticando terminal Linux, Git, GitHub e programação, alcançando o cargo de{' '}
            <span className="font-semibold text-zinc-200 print:text-black">{career.title}</span>.
          </p>
          <div className="mt-5 flex justify-between gap-2 border-t border-zinc-800 pt-3 text-[11px] text-zinc-400 print:text-zinc-700">
            <span>{date}</span>
            <span className="font-mono text-amber-300 print:text-amber-700">{xp} XP</span>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => window.print()}
        className="w-full rounded-md bg-sky-600 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-sky-500"
      >
        Imprimir certificado
      </button>
    </div>
  );
}
