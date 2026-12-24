import { ErrorNotice } from './ErrorNotice';
import { useState } from 'react';
import type { VirtualFS } from '../../engine/fs/VirtualFS';
import { DEFAULT_BRANCH, branchNames, readRepo, type Account, type PullRequest } from '../../github/hub';
import { commentOnPull, mergePull, openPull, pullReadiness, reviewPull, setPullOpen } from '../../github/pulls';
import {
  buttonClass,
  formatDate,
  inputClass,
  primaryButtonClass,
  sectionTitleClass,
  shortSha,
  useHubAction,
} from './useHub';

const STATE_LABEL: Record<PullRequest['state'], string> = {
  open: 'aberto',
  closed: 'fechado',
  merged: 'mesclado',
};

const VERDICT_LABEL: Record<'approved' | 'changes_requested' | 'commented', string> = {
  approved: 'aprovou',
  changes_requested: 'pediu mudanças',
  commented: 'comentou',
};

export function PullsPanel({
  fs,
  viewer,
  owner,
  name,
  isOwner,
}: {
  fs: VirtualFS;
  viewer: Account;
  owner: string;
  name: string;
  isOwner: boolean;
}) {
  const [selected, setSelected] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const repo = readRepo(fs, owner, name);
  if (repo === null) return null;
  if (creating) {
    return <NewPull fs={fs} owner={owner} name={name} onClose={() => setCreating(false)} />;
  }
  if (selected !== null) {
    return (
      <PullDetail
        fs={fs}
        viewer={viewer}
        owner={owner}
        name={name}
        number={selected}
        isOwner={isOwner}
        onBack={() => setSelected(null)}
      />
    );
  }
  const pulls = [...repo.pulls].sort((a, b) => b.number - a.number);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h3 className={sectionTitleClass}>Pull requests</h3>
        {isOwner && (
          <button type="button" className={primaryButtonClass} onClick={() => setCreating(true)}>
            Novo pull request
          </button>
        )}
      </div>
      {pulls.length === 0 ? (
        <p className="text-sm text-zinc-500">Nenhum pull request ainda.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-zinc-800 rounded-md border border-zinc-800">
          {pulls.map((pr) => (
            <li key={pr.number}>
              <button
                type="button"
                className="flex w-full flex-col gap-0.5 px-3 py-2 text-left hover:bg-zinc-900"
                onClick={() => setSelected(pr.number)}
              >
                <span className="text-sm text-zinc-100">
                  #{pr.number} {pr.title}
                </span>
                <span className="text-xs text-zinc-500">
                  {STATE_LABEL[pr.state]} · {pr.head} → {pr.base} · por {pr.author}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function NewPull({
  fs,
  owner,
  name,
  onClose,
}: {
  fs: VirtualFS;
  owner: string;
  name: string;
  onClose: () => void;
}) {
  const { run, error } = useHubAction();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [head, setHead] = useState('');
  const [base, setBase] = useState(DEFAULT_BRANCH);
  const branches = branchNames(fs, owner, name);
  return (
    <form
      className="flex max-w-xl flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const opened = run((draft) => {
          openPull(draft, owner, name, { title, body, head, base });
        });
        if (opened) onClose();
      }}
    >
      <h3 className={sectionTitleClass}>Novo pull request</h3>
      <ErrorNotice message={error} />
      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1 text-xs text-zinc-500">
          Branch com as mudanças
          <select className={inputClass} value={head} onChange={(event) => setHead(event.target.value)}>
            <option value="">escolha uma branch</option>
            {branches.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-zinc-500">
          Branch de destino
          <select className={inputClass} value={base} onChange={(event) => setBase(event.target.value)}>
            {branches.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
      </div>
      <input
        aria-label="Título do pull request"
        className={inputClass}
        placeholder="título"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
      />
      <textarea
        aria-label="Descrição do pull request"
        className={inputClass}
        placeholder="descrição (opcional)"
        rows={4}
        value={body}
        onChange={(event) => setBody(event.target.value)}
      />
      <div className="flex gap-2">
        <button type="submit" className={primaryButtonClass} disabled={head === '' || base === ''}>
          Abrir pull request
        </button>
        <button type="button" className={buttonClass} onClick={onClose}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

function PullDetail({
  fs,
  viewer,
  owner,
  name,
  number,
  isOwner,
  onBack,
}: {
  fs: VirtualFS;
  viewer: Account;
  owner: string;
  name: string;
  number: number;
  isOwner: boolean;
  onBack: () => void;
}) {
  const { run, error } = useHubAction();
  const [text, setText] = useState('');
  const repo = readRepo(fs, owner, name);
  const pr = repo?.pulls.find((item) => item.number === number);
  if (pr === undefined) return null;
  const open = pr.state === 'open';
  const readiness = open ? pullReadiness(fs, owner, name, pr) : null;
  const blocked = readiness !== null && (readiness.conflicts.length > 0 || readiness.changesRequested.length > 0);
  const canReview = open && viewer.username !== pr.author;
  const submitText = (action: (draft: VirtualFS) => void) => {
    if (run(action)) setText('');
  };
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <button type="button" className={`${buttonClass} self-start`} onClick={onBack}>
          Voltar à lista
        </button>
        <h3 className="text-base font-semibold text-zinc-100">
          #{pr.number} {pr.title}
        </h3>
        <p className="text-xs text-zinc-500">
          {STATE_LABEL[pr.state]} · {pr.head} → {pr.base} · aberto por {pr.author} em {formatDate(pr.createdAt)}
        </p>
      </div>
      <ErrorNotice message={error} />
      {pr.body !== '' && <p className="text-sm whitespace-pre-wrap text-zinc-300">{pr.body}</p>}
      {readiness !== null && (
        <div className="flex flex-col gap-1 rounded-md border border-zinc-800 bg-zinc-900 p-3 text-xs text-zinc-300">
          {readiness.upToDate && <p>A branch de destino já contém todas as mudanças desta branch.</p>}
          {readiness.conflicts.length > 0 && (
            <>
              <p className="text-red-300">Conflitos: {readiness.conflicts.join(', ')}</p>
              <p className="text-zinc-500">
                Resolva no terminal, na branch {pr.head}: git fetch, git merge origin/{pr.base}, edite os arquivos em
                conflito, depois git add, git commit e git push.
              </p>
            </>
          )}
          {readiness.changesRequested.length > 0 && (
            <p className="text-amber-300">Mudanças pedidas por: {readiness.changesRequested.join(', ')}</p>
          )}
          {!blocked && !readiness.upToDate && <p className="text-emerald-300">Pronto para mesclar.</p>}
        </div>
      )}
      {pr.mergedSha !== null && <p className="text-xs text-zinc-400">Mesclado em {shortSha(pr.mergedSha)}.</p>}
      {isOwner && open && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={primaryButtonClass}
            disabled={blocked}
            onClick={() => {
              run((draft) => {
                mergePull(draft, owner, name, number);
              });
            }}
          >
            Mesclar
          </button>
          <button
            type="button"
            className={buttonClass}
            onClick={() => {
              run((draft) => {
                setPullOpen(draft, owner, name, number, false);
              });
            }}
          >
            Fechar
          </button>
        </div>
      )}
      {isOwner && pr.state === 'closed' && (
        <div>
          <button
            type="button"
            className={buttonClass}
            onClick={() => {
              run((draft) => {
                setPullOpen(draft, owner, name, number, true);
              });
            }}
          >
            Reabrir
          </button>
        </div>
      )}
      <section className="flex flex-col gap-2">
        <h4 className={sectionTitleClass}>Revisões</h4>
        {pr.reviews.length === 0 ? (
          <p className="text-sm text-zinc-500">Nenhuma revisão ainda.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {pr.reviews.map((review) => (
              <li key={`${review.author}-${review.at}`} className="rounded-md border border-zinc-800 p-3">
                <p className="text-xs text-zinc-500">
                  {review.author} {VERDICT_LABEL[review.verdict]} · {formatDate(review.at)}
                </p>
                {review.body !== '' && <p className="mt-1 text-sm whitespace-pre-wrap text-zinc-200">{review.body}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="flex flex-col gap-2">
        <h4 className={sectionTitleClass}>Comentários</h4>
        {pr.comments.length === 0 ? (
          <p className="text-sm text-zinc-500">Nenhum comentário ainda.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {pr.comments.map((comment) => (
              <li key={`${comment.author}-${comment.at}`} className="rounded-md border border-zinc-800 p-3">
                <p className="text-xs text-zinc-500">
                  {comment.author} · {formatDate(comment.at)}
                </p>
                <p className="mt-1 text-sm whitespace-pre-wrap text-zinc-200">{comment.body}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
      <form
        className="flex flex-col gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          submitText((draft) => {
            commentOnPull(draft, owner, name, number, text);
          });
        }}
      >
        <textarea
          aria-label="Texto da revisão ou comentário"
          className={inputClass}
          placeholder="escreva uma revisão ou um comentário"
          rows={3}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <div className="flex flex-wrap gap-2">
          {canReview && (
            <>
              <button
                type="button"
                className={buttonClass}
                onClick={() => {
                  submitText((draft) => {
                    reviewPull(draft, owner, name, number, 'approved', text);
                  });
                }}
              >
                Aprovar
              </button>
              <button
                type="button"
                className={buttonClass}
                onClick={() => {
                  submitText((draft) => {
                    reviewPull(draft, owner, name, number, 'changes_requested', text);
                  });
                }}
              >
                Pedir mudanças
              </button>
            </>
          )}
          <button type="submit" className={buttonClass}>
            Comentar
          </button>
        </div>
      </form>
    </div>
  );
}
