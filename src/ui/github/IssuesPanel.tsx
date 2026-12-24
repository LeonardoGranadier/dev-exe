import { ErrorNotice } from './ErrorNotice';
import { useState } from 'react';
import type { VirtualFS } from '../../engine/fs/VirtualFS';
import { readRepo, type Account } from '../../github/hub';
import { commentOnIssue, openIssue, setIssueOpen } from '../../github/issues';
import {
  buttonClass,
  formatDate,
  inputClass,
  primaryButtonClass,
  sectionTitleClass,
  useHubAction,
} from './useHub';

export function IssuesPanel({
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
    return <NewIssue owner={owner} name={name} onClose={() => setCreating(false)} />;
  }
  if (selected !== null) {
    return (
      <IssueDetail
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
  const issues = [...repo.issues].sort((a, b) => b.number - a.number);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h3 className={sectionTitleClass}>Issues</h3>
        <button type="button" className={primaryButtonClass} onClick={() => setCreating(true)}>
          Nova issue
        </button>
      </div>
      {issues.length === 0 ? (
        <p className="text-sm text-zinc-500">Nenhuma issue ainda.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-zinc-800 rounded-md border border-zinc-800">
          {issues.map((issue) => (
            <li key={issue.number}>
              <button
                type="button"
                className="flex w-full flex-col gap-0.5 px-3 py-2 text-left hover:bg-zinc-900"
                onClick={() => setSelected(issue.number)}
              >
                <span className="text-sm text-zinc-100">
                  #{issue.number} {issue.title}
                </span>
                <span className="text-xs text-zinc-500">
                  {issue.state === 'open' ? 'aberta' : 'fechada'} · por {issue.author} · {issue.comments.length}{' '}
                  comentário(s)
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function NewIssue({ owner, name, onClose }: { owner: string; name: string; onClose: () => void }) {
  const { run, error } = useHubAction();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  return (
    <form
      className="flex max-w-xl flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const opened = run((draft) => {
          openIssue(draft, owner, name, { title, body });
        });
        if (opened) onClose();
      }}
    >
      <h3 className={sectionTitleClass}>Nova issue</h3>
      <ErrorNotice message={error} />
      <input
        aria-label="Título da issue"
        className={inputClass}
        placeholder="título"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
      />
      <textarea
        aria-label="Descrição da issue"
        className={inputClass}
        placeholder="descreva o problema ou a ideia"
        rows={5}
        value={body}
        onChange={(event) => setBody(event.target.value)}
      />
      <div className="flex gap-2">
        <button type="submit" className={primaryButtonClass}>
          Abrir issue
        </button>
        <button type="button" className={buttonClass} onClick={onClose}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

function IssueDetail({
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
  const issue = repo?.issues.find((item) => item.number === number);
  if (issue === undefined) return null;
  const canChangeState = isOwner || issue.author === viewer.username;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <button type="button" className={`${buttonClass} self-start`} onClick={onBack}>
          Voltar à lista
        </button>
        <h3 className="text-base font-semibold text-zinc-100">
          #{issue.number} {issue.title}
        </h3>
        <p className="text-xs text-zinc-500">
          {issue.state === 'open' ? 'aberta' : 'fechada'} · por {issue.author} em {formatDate(issue.createdAt)}
        </p>
      </div>
      <ErrorNotice message={error} />
      {issue.body !== '' && <p className="text-sm whitespace-pre-wrap text-zinc-300">{issue.body}</p>}
      {canChangeState && (
        <div>
          <button
            type="button"
            className={buttonClass}
            onClick={() => {
              run((draft) => {
                setIssueOpen(draft, owner, name, number, issue.state !== 'open');
              });
            }}
          >
            {issue.state === 'open' ? 'Fechar issue' : 'Reabrir issue'}
          </button>
        </div>
      )}
      <section className="flex flex-col gap-2">
        <h4 className={sectionTitleClass}>Comentários</h4>
        {issue.comments.length === 0 ? (
          <p className="text-sm text-zinc-500">Nenhum comentário ainda.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {issue.comments.map((comment) => (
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
          const posted = run((draft) => {
            commentOnIssue(draft, owner, name, number, text);
          });
          if (posted) setText('');
        }}
      >
        <textarea
          aria-label="Comentário da issue"
          className={inputClass}
          placeholder="escreva um comentário"
          rows={3}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <div>
          <button type="submit" className={buttonClass}>
            Comentar
          </button>
        </div>
      </form>
    </div>
  );
}
