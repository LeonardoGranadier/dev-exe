import { assertPushAllowed, canSee, currentAccount, readRepo, recordPush, repoFromDir } from '../../../github/hub';
import { cloneRepository } from '../../git/bare';
import { GitError } from '../../git/errors';
import type { GitRepository } from '../../git/GitRepository';
import { hubRepoDir } from '../../git/hosts';
import { readRef } from '../../git/store';
import type { MergeResult, PickResult, RebaseResult } from '../../git/types';
import type { CommandContext, CommandResult } from '../../types';
import {
  conflictLines,
  gitOk,
  gitResult,
  gitUsage,
  operandPath,
  repoAt,
  shortSha,
  subjectOf,
} from './git-util';

const STASH_REF = /^(?:stash@\{(\d+)\}|(\d+))$/;

export function mergeOutput(repo: GitRepository, result: MergeResult, oldSha: string | null): CommandResult {
  switch (result.kind) {
    case 'up-to-date':
      return gitOk('Já está atualizado.');
    case 'fast-forward': {
      const newSha = repo.status().headSha;
      const range = oldSha !== null && newSha !== null ? `Atualizando ${shortSha(oldSha)}..${shortSha(newSha)}\n` : '';
      return gitOk(`${range}Fast-forward`);
    }
    case 'merge-commit':
      return gitOk("Merge realizado pela estratégia 'ort'.");
    case 'conflict':
      return gitResult(
        [...conflictLines(result.conflicts), 'Falha na fusão automática; corrija os conflitos e depois faça commit do resultado.'].join(
          '\n',
        ),
        '',
        1,
      );
  }
}

function rebaseOutput(repo: GitRepository, result: RebaseResult): CommandResult {
  switch (result.kind) {
    case 'up-to-date':
      return gitOk('A branch atual já está atualizada.');
    case 'rebased':
      return gitOk(`Rebase concluído e refs/heads/${repo.currentBranch() ?? 'HEAD'} atualizado.`);
    case 'conflict':
      return gitResult(
        [
          ...conflictLines(result.conflicts),
          'Não foi possível aplicar o commit: resolva os conflitos, use "git add" e depois "git rebase --continue" (ou "git rebase --abort").',
        ].join('\n'),
        '',
        1,
      );
  }
}

function pickOutput(repo: GitRepository, result: PickResult, label: string): CommandResult {
  if (result.kind === 'conflict') {
    return gitResult(
      [...conflictLines(result.conflicts), `Corrija os conflitos e faça commit (git commit) para concluir o ${label}.`].join('\n'),
      '',
      1,
    );
  }
  if (result.sha === undefined) return gitOk('Nenhuma alteração para aplicar; o commit ficou vazio.');
  const head = repo.log({ limit: 1 })[0];
  const branch = repo.currentBranch() ?? 'HEAD desacoplada';
  return gitOk(`[${branch} ${shortSha(result.sha)}] ${subjectOf(head.message)}`);
}

function singleOperand(operands: string[], usage: string): string | CommandResult {
  if (operands.length === 0) return gitUsage(usage);
  if (operands.length > 1) return gitUsage(`error: argumentos demais: ${operands.slice(1).join(' ')}`);
  return operands[0];
}

export function mergeCommand(args: string[], { fs, session }: CommandContext): CommandResult {
  let noFastForward = false;
  let abort = false;
  const operands: string[] = [];
  for (const arg of args) {
    if (arg === '--no-ff') noFastForward = true;
    else if (arg === '--abort') abort = true;
    else if (arg.startsWith('-')) return gitUsage(`error: opção desconhecida: ${arg}`);
    else operands.push(arg);
  }
  const repo = repoAt(fs, session);
  if (abort) {
    repo.mergeAbort();
    return gitOk();
  }
  const rev = singleOperand(operands, 'error: falta a branch para merge (uso: git merge <branch>)');
  if (typeof rev !== 'string') return rev;
  const oldSha = repo.status().headSha;
  return mergeOutput(repo, repo.merge(rev, { noFastForward }), oldSha);
}

export function rebaseCommand(args: string[], { fs, session }: CommandContext): CommandResult {
  const repo = repoAt(fs, session);
  if (args.includes('--abort')) {
    repo.rebaseAbort();
    return gitOk();
  }
  if (args.includes('--continue')) return rebaseOutput(repo, repo.rebaseContinue());
  const operands = args.filter((arg) => !arg.startsWith('-'));
  const onto = singleOperand(operands, 'error: falta a base para rebase (uso: git rebase <base>)');
  if (typeof onto !== 'string') return onto;
  return rebaseOutput(repo, repo.rebase(onto));
}

export function cherryPickCommand(args: string[], { fs, session }: CommandContext): CommandResult {
  const rev = singleOperand(args, 'error: falta o commit para cherry-pick');
  if (typeof rev !== 'string') return rev;
  const repo = repoAt(fs, session);
  return pickOutput(repo, repo.cherryPick(rev), 'cherry-pick');
}

export function revertCommand(args: string[], { fs, session }: CommandContext): CommandResult {
  const rev = singleOperand(args, 'error: falta o commit para revert');
  if (typeof rev !== 'string') return rev;
  const repo = repoAt(fs, session);
  return pickOutput(repo, repo.revert(rev), 'revert');
}

function stashPosition(value: string | undefined): number | CommandResult {
  if (value === undefined) return 0;
  const match = STASH_REF.exec(value);
  if (!match) return gitUsage(`error: referência de stash inválida: ${value}`);
  return Number(match[1] ?? match[2]);
}

function pushMessage(args: string[]): { ok: true; message?: string } | CommandResult {
  let message: string | undefined;
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (arg === '-m' || arg === '--message') {
      const value = args[index + 1];
      if (value === undefined) return gitUsage(`error: a opção ${arg} exige um valor`);
      message = value;
      index++;
    } else if (arg.startsWith('--message=')) {
      message = arg.slice('--message='.length);
    } else {
      return gitUsage(`error: opção desconhecida para stash push: ${arg}`);
    }
  }
  return { ok: true, message };
}

export function stashCommand(args: string[], { fs, session }: CommandContext): CommandResult {
  const repo = repoAt(fs, session);
  const first = args[0];
  if (first === undefined || first === 'push' || first.startsWith('-')) {
    const parsed = pushMessage(first === 'push' ? args.slice(1) : args);
    if (!('ok' in parsed)) return parsed;
    try {
      repo.stashPush(parsed.message);
    } catch (error) {
      if (error instanceof GitError && error.message === 'No local changes to save') {
        return gitOk('Nenhuma alteração local para salvar');
      }
      throw error;
    }
    return gitOk(`Diretório de trabalho e índice salvos: ${repo.stashList()[0]?.message ?? ''}`);
  }

  if (first === 'list') {
    return gitOk(repo.stashList().map((entry) => `stash@{${entry.index}}: ${entry.message}`).join('\n'));
  }

  const position = stashPosition(args[1]);
  if (typeof position !== 'number') return position;
  switch (first) {
    case 'pop':
      repo.stashPop(position);
      return gitOk(`Removido stash@{${position}}`);
    case 'apply':
      repo.stashApply(position);
      return gitOk();
    case 'drop': {
      const sha = repo.stashList()[position]?.sha ?? '';
      repo.stashDrop(position);
      return gitOk(`Eliminado stash@{${position}} (era ${shortSha(sha)})`);
    }
    default:
      return gitUsage(`error: subcomando de stash desconhecido: ${first}`);
  }
}

export function cloneCommand(args: string[], { fs, session }: CommandContext): CommandResult {
  const flag = args.find((arg) => arg.startsWith('-'));
  if (flag !== undefined) return gitUsage(`error: opção desconhecida: ${flag}`);
  if (args.length === 0 || args.length > 2) return gitUsage('uso: git clone <repositório> [<diretório>]');
  const [source, dirOperand] = args;
  const hostedDir = hubRepoDir(source);
  const origin = hostedDir === null ? operandPath(session, source) : source.trim();
  const name = origin.replace(/\/+$/, '').split('/').pop()?.replace(/\.git$/, '') ?? '';
  const dirName = dirOperand ?? name;
  if (dirName === '') return gitUsage('uso: git clone <repositório> [<diretório>]');

  if (hostedDir !== null) {
    const parts = repoFromDir(hostedDir);
    const meta = parts === null ? null : readRepo(fs, parts.owner, parts.name);
    if (meta !== null && !canSee(meta, currentAccount(fs)?.username ?? null)) {
      throw new GitError(`fatal: repositório '${source}' não encontrado`);
    }
  }

  cloneRepository(fs, origin, operandPath(session, dirName));
  return gitOk(`Clonando em '${dirName}'...`);
}

export function fetchCommand(args: string[], { fs, session }: CommandContext): CommandResult {
  const remote = args.find((arg) => !arg.startsWith('-')) ?? 'origin';
  const result = repoAt(fs, session).fetch(remote);
  const lines = result.updated.map((update) => {
    const branch = update.ref.slice(remote.length + 1);
    return update.from === null
      ? ` * [nova branch]      ${branch} -> ${update.ref}`
      : `   ${shortSha(update.from)}..${shortSha(update.to)}  ${branch} -> ${update.ref}`;
  });
  return gitOk(lines.join('\n'));
}

export function pullCommand(args: string[], { fs, session }: CommandContext): CommandResult {
  const remote = args.find((arg) => !arg.startsWith('-'));
  const repo = repoAt(fs, session);
  const oldSha = repo.status().headSha;
  return mergeOutput(repo, repo.pull(remote), oldSha);
}

export function pushCommand(args: string[], { fs, session }: CommandContext): CommandResult {
  let setUpstream = false;
  let force = false;
  const operands: string[] = [];
  for (const arg of args) {
    if (arg === '-u' || arg === '--set-upstream') setUpstream = true;
    else if (arg === '-f' || arg === '--force') force = true;
    else if (arg.startsWith('-')) return gitUsage(`error: opção desconhecida: ${arg}`);
    else operands.push(arg);
  }
  if (operands.length > 2) return gitUsage('error: argumentos demais para push');

  const repo = repoAt(fs, session);
  const remote = operands[0] ?? 'origin';
  const name = operands[1] ?? repo.currentBranch();
  if (name === null) return gitUsage('fatal: você não está em nenhuma branch');
  const url = repo.remotes().find((entry) => entry.name === remote)?.url ?? remote;
  const hostedDir = hubRepoDir(url);
  const pusher = hostedDir === null ? null : assertPushAllowed(fs, hostedDir);
  const hostedBefore = hostedDir === null ? null : readRef(fs, hostedDir, `refs/heads/${name}`);
  const findSha = (): string | undefined => repo.remoteBranches(remote).find((entry) => entry.name === name)?.sha;
  const before = findSha();

  repo.push(remote, name, { setUpstream, force });
  const after = findSha();
  if (hostedDir !== null && pusher !== null) {
    const hostedAfter = readRef(fs, hostedDir, `refs/heads/${name}`);
    if (hostedAfter !== null) {
      recordPush(fs, hostedDir, { user: pusher, branch: name, before: hostedBefore, after: hostedAfter });
    }
  }

  const lines = [`To ${url}`];
  if (before === undefined) lines.push(` * [nova branch]      ${name} -> ${name}`);
  else if (before === after) lines.push('Tudo atualizado');
  else lines.push(`   ${shortSha(before)}..${shortSha(after ?? before)}  ${name} -> ${name}`);
  if (setUpstream) lines.push(`Ramo '${name}' configurado para rastrear '${remote}/${name}'.`);
  return gitOk(lines.join('\n'));
}

export function remoteCommand(args: string[], { fs, session }: CommandContext): CommandResult {
  const [sub, ...rest] = args;
  const repo = repoAt(fs, session);
  if (sub === undefined) return gitOk(repo.remotes().map((entry) => entry.name).join('\n'));
  if (sub === '-v' || sub === '--verbose') {
    return gitOk(
      repo
        .remotes()
        .flatMap((entry) => [`${entry.name}\t${entry.url} (fetch)`, `${entry.name}\t${entry.url} (push)`])
        .join('\n'),
    );
  }
  if (sub === 'add') {
    if (rest.length !== 2) return gitUsage('uso: git remote add <nome> <url>');
    repo.addRemote(rest[0], rest[1]);
    return gitOk();
  }
  return gitUsage(`error: subcomando de remote desconhecido: ${sub}`);
}
