import { ErrorNotice } from './ErrorNotice';
import { useState } from 'react';
import type { VirtualFS } from '../../engine/fs/VirtualFS';
import { basename } from '../../engine/fs/path';
import { hubUrl } from '../../engine/git/hosts';
import { commitsAt, createBranch, filePathsAt, readFileAt } from '../../github/code';
import { DEFAULT_BRANCH, branchNames } from '../../github/hub';
import { useCopyToEditor } from '../workspace/copyToEditor';
import {
  buttonClass,
  formatDate,
  inputClass,
  sectionTitleClass,
  shortSha,
  useHubAction,
} from './useHub';

export function CodePanel({
  fs,
  owner,
  name,
  isOwner,
}: {
  fs: VirtualFS;
  owner: string;
  name: string;
  isOwner: boolean;
}) {
  const { run, error } = useHubAction();
  const copyToEditor = useCopyToEditor();
  const [chosen, setChosen] = useState(DEFAULT_BRANCH);
  const [path, setPath] = useState<string | null>(null);
  const [newBranch, setNewBranch] = useState('');
  const branches = branchNames(fs, owner, name);
  if (branches.length === 0) {
    return (
      <div className="flex flex-col gap-3 text-sm text-zinc-300">
        <p>Este repositório ainda está vazio. No terminal, dentro da pasta do projeto, envie o código:</p>
        <pre className="rounded-md border border-zinc-800 bg-zinc-900 p-3 font-mono text-xs text-zinc-200">
          {`git remote add origin ${hubUrl(owner, name)}\ngit push -u origin ${DEFAULT_BRANCH}`}
        </pre>
      </div>
    );
  }
  const branch = branches.includes(chosen) ? chosen : branches[0];
  if (path !== null) {
    const content = readFileAt(fs, owner, name, branch, path);
    return (
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <button type="button" className={buttonClass} onClick={() => setPath(null)}>
            Voltar
          </button>
          <span className="font-mono text-xs text-zinc-400">
            {branch}/{path}
          </span>
          {content !== null && (
            <button type="button" className={`${buttonClass} ml-auto`} onClick={() => copyToEditor(basename(path), content)}>
              Copiar para o editor
            </button>
          )}
        </div>
        <pre className="overflow-auto rounded-md border border-zinc-800 bg-zinc-900 p-3 font-mono text-xs text-zinc-200">
          {content ?? 'Arquivo não encontrado nesta branch.'}
        </pre>
      </div>
    );
  }
  const files = filePathsAt(fs, owner, name, branch);
  const commits = commitsAt(fs, owner, name, branch);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs text-zinc-500">
          Branch
          <select
            className={inputClass}
            value={branch}
            onChange={(event) => {
              setChosen(event.target.value);
              setPath(null);
            }}
          >
            {branches.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
        {isOwner && (
          <form
            className="flex items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              const created = run((draft) => {
                createBranch(draft, owner, name, newBranch, branch);
              });
              if (created) setNewBranch('');
            }}
          >
            <input
              aria-label="Nome da nova branch"
              className={`${inputClass} w-40`}
              placeholder="nova-branch"
              value={newBranch}
              onChange={(event) => setNewBranch(event.target.value)}
            />
            <button type="submit" className={buttonClass}>
              Criar a partir de {branch}
            </button>
          </form>
        )}
      </div>
      <ErrorNotice message={error} />
      <section className="flex flex-col gap-2">
        <h3 className={sectionTitleClass}>Arquivos</h3>
        {files.length === 0 ? (
          <p className="text-sm text-zinc-500">Esta branch não tem arquivos.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-zinc-800 rounded-md border border-zinc-800">
            {files.map((file) => (
              <li key={file}>
                <button
                  type="button"
                  className="w-full px-3 py-1.5 text-left font-mono text-xs text-zinc-200 hover:bg-zinc-900"
                  onClick={() => setPath(file)}
                >
                  {file}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="flex flex-col gap-2">
        <h3 className={sectionTitleClass}>Commits</h3>
        <ul className="flex flex-col divide-y divide-zinc-800 rounded-md border border-zinc-800">
          {commits.map((commit) => (
            <li key={commit.sha} className="flex flex-col gap-0.5 px-3 py-2">
              <span className="text-sm text-zinc-100">{commit.message}</span>
              <span className="text-xs text-zinc-500">
                {shortSha(commit.sha)} · {commit.author} · {formatDate(commit.timestamp)}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
