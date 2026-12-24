import { ErrorNotice } from './ErrorNotice';
import { useState } from 'react';
import type { VirtualFS } from '../../engine/fs/VirtualFS';
import { hubUrl } from '../../engine/git/hosts';
import { canSee, readRepo, toggleFollow, toggleStar, type Account } from '../../github/hub';
import { CodePanel } from './CodePanel';
import { IssuesPanel } from './IssuesPanel';
import { PullsPanel } from './PullsPanel';
import { buttonClass, useHubAction } from './useHub';

type Tab = 'code' | 'pulls' | 'issues';

export function RepoView({
  fs,
  viewer,
  owner,
  name,
  onBack,
}: {
  fs: VirtualFS;
  viewer: Account;
  owner: string;
  name: string;
  onBack: () => void;
}) {
  const [tab, setTab] = useState<Tab>('code');
  const { run, error } = useHubAction();
  const repo = readRepo(fs, owner, name);
  if (repo === null || !canSee(repo, viewer.username)) {
    return (
      <div className="flex h-full flex-col gap-3 bg-zinc-950 p-6 text-sm text-zinc-300">
        <button type="button" className={`${buttonClass} self-start`} onClick={onBack}>
          Voltar
        </button>
        <p>Repositório não encontrado.</p>
      </div>
    );
  }
  const isOwner = repo.owner === viewer.username;
  const starred = repo.stars.includes(viewer.username);
  const following = viewer.following.includes(owner);
  const openPulls = repo.pulls.filter((pr) => pr.state === 'open').length;
  const openIssues = repo.issues.filter((issue) => issue.state === 'open').length;
  const tabs: { id: Tab; label: string }[] = [
    { id: 'code', label: 'Código' },
    { id: 'pulls', label: `Pull requests (${openPulls})` },
    { id: 'issues', label: `Issues (${openIssues})` },
  ];
  return (
    <div className="flex h-full flex-col bg-zinc-950 text-zinc-100">
      <header className="flex flex-col gap-2 border-b border-zinc-800 px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <button type="button" className={buttonClass} onClick={onBack}>
              Voltar
            </button>
            <h2 className="truncate text-base font-semibold">
              <span className="text-zinc-400">{owner}/</span>
              {name}
            </h2>
            <span className="rounded border border-zinc-700 px-1.5 text-[10px] tracking-wider text-zinc-400 uppercase">
              {repo.visibility === 'public' ? 'público' : 'privado'}
            </span>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              className={buttonClass}
              onClick={() => {
                run((draft) => {
                  toggleStar(draft, owner, name);
                });
              }}
            >
              {starred ? '★ Favoritado' : '☆ Favoritar'} · {repo.stars.length}
            </button>
            {!isOwner && (
              <button
                type="button"
                className={buttonClass}
                onClick={() => {
                  run((draft) => {
                    toggleFollow(draft, owner);
                  });
                }}
              >
                {following ? 'Deixar de seguir' : `Seguir ${owner}`}
              </button>
            )}
          </div>
        </div>
        {repo.description !== '' && <p className="text-sm text-zinc-400">{repo.description}</p>}
        <p className="font-mono text-xs text-zinc-500">{hubUrl(owner, name)}</p>
        <ErrorNotice message={error} />
      </header>
      <nav className="flex gap-1 border-b border-zinc-800 px-3" aria-label="Seções do repositório">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-current={tab === item.id ? 'page' : undefined}
            className={`-mb-px border-b-2 px-3 py-2 text-xs ${
              tab === item.id ? 'border-sky-500 text-zinc-100' : 'border-transparent text-zinc-500 hover:text-zinc-300'
            }`}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </nav>
      <div className="min-h-0 flex-1 overflow-auto p-5">
        {tab === 'code' && <CodePanel fs={fs} owner={owner} name={name} isOwner={isOwner} />}
        {tab === 'pulls' && <PullsPanel fs={fs} viewer={viewer} owner={owner} name={name} isOwner={isOwner} />}
        {tab === 'issues' && <IssuesPanel fs={fs} viewer={viewer} owner={owner} name={name} isOwner={isOwner} />}
      </div>
    </div>
  );
}
