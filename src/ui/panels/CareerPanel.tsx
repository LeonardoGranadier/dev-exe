import { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { EQUIPMENT, formatMoney, payLevelFor, purchaseBlocker, salaryFor, type Equipment } from '../../game/career';
import { INTERVIEW_PASS_SCORE, INTERVIEW_QUESTIONS, type InterviewState } from '../../game/interview';
import { CAREER_LEVELS, careerFromXp } from '../../game/progression';
import { projectBlocker, SIDE_PROJECTS, type ActiveProject, type SideProject } from '../../game/projects';
import { useGameStore } from '../../store/gameStore';

export function CareerPanel() {
  const { xp, money, reputation, ownedEquipment, jobLevel, jobOffer, interview, sideProject, sideProjectsDone } =
    useGameStore(
      useShallow((s) => ({
        xp: s.xp,
        money: s.money,
        reputation: s.reputation,
        ownedEquipment: s.ownedEquipment,
        jobLevel: s.jobLevel,
        jobOffer: s.jobOffer,
        interview: s.interview,
        sideProject: s.sideProject,
        sideProjectsDone: s.sideProjectsDone,
      })),
    );
  const buyEquipment = useGameStore((s) => s.buyEquipment);
  const startInterview = useGameStore((s) => s.startInterview);
  const answerInterview = useGameStore((s) => s.answerInterview);
  const closeInterview = useGameStore((s) => s.closeInterview);
  const declineJobOffer = useGameStore((s) => s.declineJobOffer);
  const startSideProject = useGameStore((s) => s.startSideProject);
  const [error, setError] = useState<string | null>(null);
  const [projectError, setProjectError] = useState<string | null>(null);
  const career = careerFromXp(xp);
  const payLevel = payLevelFor(career.level, jobLevel);
  const owned = new Set(ownedEquipment);
  const offerTitle = jobOffer !== null ? CAREER_LEVELS[jobOffer - 1].title : null;

  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm text-zinc-300">
          <span className="font-semibold text-sky-300">{career.title}</span>
          {career.nextTitle !== null && career.nextAt !== null
            ? ` · faltam ${career.nextAt - xp} XP para ${career.nextTitle}`
            : ' · cargo máximo'}
        </p>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-zinc-800">
          <div className="h-full rounded-full bg-sky-500" style={{ width: `${Math.round(career.progress * 100)}%` }} />
        </div>
      </div>

      <dl className="grid grid-cols-3 gap-2">
        <Stat label="Saldo" value={formatMoney(money)} />
        <Stat label="Salário por dia" value={formatMoney(salaryFor(payLevel))} />
        <Stat label="Reputação" value={String(reputation)} />
      </dl>

      {interview !== null && (
        <InterviewCard interview={interview} onAnswer={answerInterview} onClose={closeInterview} />
      )}

      {interview === null && jobOffer !== null && offerTitle !== null && (
        <section aria-label="Oferta de emprego" className="space-y-2 rounded-lg border border-sky-500/40 bg-sky-500/5 p-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-sky-300">Oferta de emprego</h3>
          <p className="text-sm text-zinc-200">
            {offerTitle} · {formatMoney(salaryFor(jobOffer))} por dia
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setError(startInterview())}
              className="rounded border border-sky-500/50 px-2 py-1 text-[11px] text-sky-200 transition-colors hover:bg-sky-500/10"
            >
              Fazer entrevista
            </button>
            <button
              type="button"
              onClick={declineJobOffer}
              className="rounded border border-zinc-700 px-2 py-1 text-[11px] text-zinc-400 transition-colors hover:bg-zinc-800"
            >
              Recusar
            </button>
          </div>
        </section>
      )}

      <section aria-label="Projetos pessoais" className="space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Projetos pessoais</h3>
        <p className="text-[11px] text-zinc-500">Um por vez. Cada missão da campanha adianta o projeto em andamento.</p>
        <ul className="space-y-2">
          {SIDE_PROJECTS.map((project) => (
            <ProjectRow
              key={project.id}
              project={project}
              active={sideProject}
              done={sideProjectsDone.includes(project.id)}
              blocker={projectBlocker(project, { level: career.level, active: sideProject, done: sideProjectsDone })}
              onStart={() => setProjectError(startSideProject(project.id))}
            />
          ))}
        </ul>
        {projectError !== null && (
          <p role="alert" className="text-xs text-rose-300">
            {projectError}
          </p>
        )}
      </section>

      <section aria-label="Loja de equipamentos" className="space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Loja de equipamentos</h3>
        <ul className="space-y-2">
          {EQUIPMENT.map((item) => (
            <EquipmentRow
              key={item.id}
              item={item}
              installed={owned.has(item.id)}
              blocker={purchaseBlocker(item, { owned: ownedEquipment, money, level: career.level })}
              onBuy={() => setError(buyEquipment(item.id))}
            />
          ))}
        </ul>
        {error !== null && (
          <p role="alert" className="text-xs text-rose-300">
            {error}
          </p>
        )}
      </section>
    </div>
  );
}

function InterviewCard({
  interview,
  onAnswer,
  onClose,
}: {
  interview: InterviewState;
  onAnswer: (option: number) => void;
  onClose: () => void;
}) {
  const title = CAREER_LEVELS[interview.level - 1].title;
  const total = INTERVIEW_QUESTIONS.length;
  const question = INTERVIEW_QUESTIONS[interview.step];

  return (
    <section aria-label="Entrevista de emprego" className="space-y-2 rounded-lg border border-sky-500/40 bg-sky-500/5 p-2.5">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-sky-300">Entrevista · {title}</h3>
      {interview.passed === null && question !== undefined ? (
        <>
          <p className="text-[11px] text-zinc-500">
            Pergunta {interview.step + 1} de {total}
          </p>
          <p className="text-sm text-zinc-200">{question.prompt}</p>
          <div className="flex flex-col gap-1.5">
            {question.options.map((option, index) => (
              <button
                key={option}
                type="button"
                onClick={() => onAnswer(index)}
                className="rounded border border-zinc-700 px-2 py-1 text-left text-[11px] text-zinc-200 transition-colors hover:bg-zinc-800"
              >
                {option}
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <p className="text-sm text-zinc-200">
            {interview.passed ? 'Aprovado' : 'Reprovado'}: você acertou {interview.correct} de {total}, eram necessárias{' '}
            {INTERVIEW_PASS_SCORE}.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-zinc-700 px-2 py-1 text-[11px] text-zinc-400 transition-colors hover:bg-zinc-800"
          >
            Fechar
          </button>
        </>
      )}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-2">
      <dt className="text-[11px] text-zinc-500">{label}</dt>
      <dd className="mt-0.5 font-mono text-xs text-zinc-100">{value}</dd>
    </div>
  );
}

function ProjectRow({
  project,
  active,
  done,
  blocker,
  onStart,
}: {
  project: SideProject;
  active: ActiveProject | null;
  done: boolean;
  blocker: string | null;
  onStart: () => void;
}) {
  const running = active?.id === project.id;
  const status = done ? 'Concluído' : running ? 'Em andamento' : null;
  const missionsLeft = active?.missionsLeft ?? 0;

  return (
    <li
      className={`flex items-start gap-2.5 rounded-lg border p-2.5 ${
        running || done ? 'border-sky-500/40 bg-sky-500/5' : 'border-zinc-800 bg-zinc-900/40'
      }`}
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <p className={`text-sm font-medium ${running || done ? 'text-zinc-100' : 'text-zinc-300'}`}>{project.title}</p>
          <span className="shrink-0 font-mono text-[11px] text-amber-300">+{project.xp} XP</span>
        </div>
        <p className="text-xs text-zinc-400">{project.description}</p>
        {running && (
          <p className="mt-1 text-[11px] text-zinc-400">
            {missionsLeft === 1 ? 'Falta 1 missão' : `Faltam ${missionsLeft} missões`} para concluir.
          </p>
        )}
        {status === null && blocker !== null && <p className="mt-1 text-[11px] text-zinc-500">{blocker}</p>}
      </div>
      {status !== null ? (
        <span className="shrink-0 rounded px-2 py-1 text-[11px] text-sky-300">{status}</span>
      ) : (
        <button
          type="button"
          disabled={blocker !== null}
          onClick={onStart}
          className="shrink-0 rounded border border-sky-500/50 px-2 py-1 text-[11px] text-sky-200 transition-colors hover:bg-sky-500/10 disabled:cursor-not-allowed disabled:border-zinc-800 disabled:text-zinc-600 disabled:hover:bg-transparent"
        >
          Começar
        </button>
      )}
    </li>
  );
}

function EquipmentRow({
  item,
  installed,
  blocker,
  onBuy,
}: {
  item: Equipment;
  installed: boolean;
  blocker: string | null;
  onBuy: () => void;
}) {
  return (
    <li
      className={`flex items-start gap-2.5 rounded-lg border p-2.5 ${
        installed ? 'border-sky-500/40 bg-sky-500/5' : 'border-zinc-800 bg-zinc-900/40'
      }`}
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <p className={`text-sm font-medium ${installed ? 'text-zinc-100' : 'text-zinc-300'}`}>{item.name}</p>
          <span className="shrink-0 font-mono text-[11px] text-amber-300">{formatMoney(item.price)}</span>
        </div>
        <p className="text-xs text-zinc-400">{item.description}</p>
        {!installed && blocker !== null && <p className="mt-1 text-[11px] text-zinc-500">{blocker}</p>}
      </div>
      {installed ? (
        <span className="shrink-0 rounded px-2 py-1 text-[11px] text-sky-300">Instalado</span>
      ) : (
        <button
          type="button"
          disabled={blocker !== null}
          onClick={onBuy}
          className="shrink-0 rounded border border-sky-500/50 px-2 py-1 text-[11px] text-sky-200 transition-colors hover:bg-sky-500/10 disabled:cursor-not-allowed disabled:border-zinc-800 disabled:text-zinc-600 disabled:hover:bg-transparent"
        >
          Comprar
        </button>
      )}
    </li>
  );
}
