import { ErrorNotice } from './ErrorNotice';
import { useState } from 'react';
import type { VirtualFS } from '../../engine/fs/VirtualFS';
import {
  canSee,
  contributionsOf,
  createAccount,
  createRepository,
  currentAccount,
  followersOf,
  listAccounts,
  listRepositories,
  signIn,
  signOut,
  type Account,
  type RepoMeta,
  type Visibility,
} from '../../github/hub';
import { RepoView } from './RepoView';
import {
  buttonClass,
  inputClass,
  primaryButtonClass,
  sectionTitleClass,
  useHubAction,
  useWorldFs,
  type RepoRef,
} from './useHub';

export function GithubApp() {
  const fs = useWorldFs();
  const me = currentAccount(fs);
  const [openRepo, setOpenRepo] = useState<RepoRef | null>(null);
  if (me === null) return <AccountGate fs={fs} />;
  if (openRepo !== null) {
    return <RepoView fs={fs} viewer={me} owner={openRepo.owner} name={openRepo.name} onBack={() => setOpenRepo(null)} />;
  }
  return <Home fs={fs} viewer={me} onOpen={setOpenRepo} />;
}

function AccountGate({ fs }: { fs: VirtualFS }) {
  const { run, error } = useHubAction();
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const accounts = listAccounts(fs);
  return (
    <div className="flex h-full flex-col gap-6 overflow-auto bg-zinc-950 p-6 text-zinc-100">
      <div>
        <h2 className="text-lg font-semibold">GitHub</h2>
        <p className="mt-1 text-xs text-zinc-500">
          Entre na sua conta para criar repositórios e enviar código com git push.
        </p>
      </div>
      <ErrorNotice message={error} />
      {accounts.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className={sectionTitleClass}>Entrar</h3>
          {accounts.map((account) => (
            <button
              key={account.username}
              type="button"
              className={`${buttonClass} self-start`}
              onClick={() => {
                run((draft) => {
                  signIn(draft, account.username);
                });
              }}
            >
              {account.displayName} <span className="text-zinc-500">@{account.username}</span>
            </button>
          ))}
        </section>
      )}
      <form
        className="flex max-w-sm flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          run((draft) => {
            createAccount(draft, { username, displayName });
          });
        }}
      >
        <h3 className={sectionTitleClass}>Criar conta</h3>
        <input
          aria-label="Nome de usuário"
          className={inputClass}
          placeholder="nome de usuário"
          value={username}
          onChange={(event) => setUsername(event.target.value)}
        />
        <input
          aria-label="Seu nome"
          className={inputClass}
          placeholder="seu nome"
          value={displayName}
          onChange={(event) => setDisplayName(event.target.value)}
        />
        <button type="submit" className={`${primaryButtonClass} self-start`}>
          Criar conta
        </button>
      </form>
    </div>
  );
}

function Home({ fs, viewer, onOpen }: { fs: VirtualFS; viewer: Account; onOpen: (repo: RepoRef) => void }) {
  const { run, error } = useHubAction();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('public');
  const everyRepo = listRepositories(fs);
  const visible = everyRepo.filter((repo) => canSee(repo, viewer.username));
  const mine = visible.filter((repo) => repo.owner === viewer.username);
  const others = visible.filter((repo) => repo.owner !== viewer.username);
  return (
    <div className="flex h-full flex-col gap-6 overflow-auto bg-zinc-950 p-6 text-zinc-100">
      <header className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold">{viewer.displayName}</h2>
          <p className="text-sm text-zinc-400">@{viewer.username}</p>
          {viewer.bio !== '' && <p className="mt-1 text-xs text-zinc-500">{viewer.bio}</p>}
          <p className="mt-2 text-xs text-zinc-500">
            {followersOf(fs, viewer.username).length} seguidores · {viewer.following.length} seguindo ·{' '}
            {contributionsOf(everyRepo, viewer.username)} commits enviados
          </p>
        </div>
        <button
          type="button"
          className={buttonClass}
          onClick={() => {
            run((draft) => {
              signOut(draft);
            });
          }}
        >
          Sair
        </button>
      </header>
      <ErrorNotice message={error} />
      <section className="flex flex-col gap-3">
        <h3 className={sectionTitleClass}>Seus repositórios</h3>
        <RepoList repos={mine} empty="Você ainda não tem repositórios." onOpen={onOpen} />
        <form
          className="flex max-w-md flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const created = run((draft) => {
              createRepository(draft, { name, description, visibility });
            });
            if (created) {
              setName('');
              setDescription('');
            }
          }}
        >
          <input
            aria-label="Nome do repositório"
            className={inputClass}
            placeholder="nome do repositório"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <input
            aria-label="Descrição do repositório"
            className={inputClass}
            placeholder="descrição (opcional)"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
          <select
            aria-label="Visibilidade"
            className={inputClass}
            value={visibility}
            onChange={(event) => setVisibility(event.target.value as Visibility)}
          >
            <option value="public">Público</option>
            <option value="private">Privado</option>
          </select>
          <button type="submit" className={`${primaryButtonClass} self-start`}>
            Criar repositório
          </button>
        </form>
      </section>
      <section className="flex flex-col gap-3">
        <h3 className={sectionTitleClass}>Outros repositórios</h3>
        <RepoList repos={others} empty="Nenhum repositório público de outras contas." onOpen={onOpen} />
      </section>
    </div>
  );
}

function RepoList({ repos, empty, onOpen }: { repos: RepoMeta[]; empty: string; onOpen: (repo: RepoRef) => void }) {
  if (repos.length === 0) return <p className="text-sm text-zinc-500">{empty}</p>;
  return (
    <ul className="flex flex-col divide-y divide-zinc-800 rounded-md border border-zinc-800">
      {repos.map((repo) => (
        <li key={`${repo.owner}/${repo.name}`}>
          <button
            type="button"
            className="flex w-full flex-col gap-0.5 px-3 py-2 text-left hover:bg-zinc-900"
            onClick={() => onOpen({ owner: repo.owner, name: repo.name })}
          >
            <span className="text-sm text-sky-400">
              {repo.owner}/{repo.name}
            </span>
            <span className="text-xs text-zinc-500">
              {repo.description || 'Sem descrição'} · {repo.visibility === 'public' ? 'público' : 'privado'} · ★{' '}
              {repo.stars.length}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
