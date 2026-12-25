import type { VirtualFS } from '../../fs/VirtualFS';
import { formatFileDiff } from '../../git/diff';
import { GitRepository } from '../../git/GitRepository';
import { filesOf } from '../../git/graph';
import { readBlob } from '../../git/objects';
import { childPath } from '../../git/store';
import type { ChangeKind, CommitInfo, ResetMode } from '../../git/types';
import type { CommandContext, CommandHandler, CommandResult } from '../../types';
import { ghCommand } from './gh';
import {
  cherryPickCommand,
  cloneCommand,
  fetchCommand,
  mergeCommand,
  pullCommand,
  pushCommand,
  rebaseCommand,
  remoteCommand,
  revertCommand,
  stashCommand,
} from './git-flow';
import {
  decorationsOf,
  diffStats,
  formatDate,
  gitOk,
  gitResult,
  gitUsage,
  operandPath,
  refLabel,
  repoAt,
  runGuarded,
  shortSha,
  subjectOf,
  summaryLine,
} from './git-util';

export { readPullRequests, type PullRequest } from './gh';

const KIND_LABEL: Record<ChangeKind, string> = {
  new: 'novo arquivo',
  modified: 'modificado',
  deleted: 'excluído',
};

const BRANCH_FLAGS = new Set(['-d', '-D', '--delete', '-m', '--move', '-a', '--all']);

type Action = (args: string[], ctx: CommandContext) => CommandResult;

function guarded(action: Action): CommandHandler {
  return (args, ctx) => runGuarded(() => action(args, ctx));
}

function isRevision(repo: GitRepository, value: string): boolean {
  try {
    repo.resolve(value);
    return true;
  } catch {
    return false;
  }
}

function commitPatch(fs: VirtualFS, gitDir: string, parent: string | null, sha: string): string {
  const before = filesOf(fs, gitDir, parent);
  const after = filesOf(fs, gitDir, sha);
  const paths = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort();
  const chunks: string[] = [];
  for (const path of paths) {
    const oldSha: string | undefined = before[path];
    const newSha: string | undefined = after[path];
    if (oldSha === newSha) continue;
    const oldText = oldSha === undefined ? null : readBlob(fs, gitDir, oldSha);
    const newText = newSha === undefined ? null : readBlob(fs, gitDir, newSha);
    chunks.push(formatFileDiff(path, oldText, newText));
  }
  return chunks.join('\n');
}

function commitPatchOf(repo: GitRepository, fs: VirtualFS, sha: string): string {
  const info = repo.log({ rev: sha, limit: 1 })[0];
  const gitDir = childPath(repo.root, '.git');
  return commitPatch(fs, gitDir, info?.parents[0] ?? null, sha);
}

type Decorations = Map<string, string[]>;

function logBlock(commit: CommitInfo, decorations: Decorations, oneline: boolean): string[] {
  if (oneline) {
    return [`${shortSha(commit.sha)}${refLabel(decorations, commit.sha)} ${subjectOf(commit.message)}`];
  }
  return [
    `commit ${commit.sha}${refLabel(decorations, commit.sha)}`,
    `Autor: ${commit.author}`,
    `Data:   ${formatDate(commit.timestamp)}`,
    '',
    ...commit.message.split('\n').map((line) => `    ${line}`),
  ];
}

function renderLog(commits: CommitInfo[], decorations: Decorations, oneline: boolean, graph: boolean): string {
  if (!graph) {
    return commits.map((commit) => logBlock(commit, decorations, oneline).join('\n')).join(oneline ? '\n' : '\n\n');
  }
  return commits
    .map((commit) =>
      logBlock(commit, decorations, oneline)
        .map((line, index) => {
          if (line === '') return '|';
          return `${index === 0 ? '* ' : '| '}${line}`;
        })
        .join('\n'),
    )
    .join('\n|\n');
}

const initCommand: Action = (args, { fs, session }) => {
  let branch: string | undefined;
  const operands: string[] = [];
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (arg === '-b' || arg === '--initial-branch') {
      branch = args[index + 1];
      if (branch === undefined) return gitUsage(`error: a opção ${arg} exige um valor`);
      index++;
    } else if (arg.startsWith('-')) {
      return gitUsage(`error: opção desconhecida: ${arg}`);
    } else {
      operands.push(arg);
    }
  }
  const dir = operands[0] === undefined ? session.cwd : operandPath(session, operands[0]);
  const repo = GitRepository.init(fs, dir, branch === undefined ? {} : { initialBranch: branch });
  return gitOk(`Repositório Git vazio inicializado em ${childPath(repo.root, '.git')}/`);
};

const statusCommand: Action = (_args, { fs, session }) => {
  const repo = repoAt(fs, session);
  const state = repo.status();
  const lines: string[] = [
    state.branch === null
      ? `HEAD desanexada em ${state.headSha === null ? '(sem commits)' : shortSha(state.headSha)}`
      : `Na branch ${state.branch}`,
  ];
  if (state.merging) lines.push('Você está no meio de um merge.');
  if (state.rebasing) lines.push('Você está no meio de um rebase.');
  if (state.headSha === null) lines.push('', 'Nenhum commit ainda');

  const section = (title: string, hint: string, items: string[]): void => {
    if (items.length === 0) return;
    lines.push('', title, `  (${hint})`, ...items.map((item) => `\t${item}`));
  };
  const labeled = (changes: { path: string; kind: ChangeKind }[]): string[] =>
    changes.map((change) => `${KIND_LABEL[change.kind]}:   ${change.path}`);
  section('Conflitos não resolvidos:', 'use "git add <arquivo>..." para marcar a resolução', state.conflicts.map((path) => `ambos modificados: ${path}`));
  section('Alterações a serem submetidas:', 'use "git restore --staged <arquivo>..." para remover do índice', labeled(state.staged));
  section('Alterações não preparadas para commit:', 'use "git add <arquivo>..." para atualizar o que será submetido', labeled(state.unstaged));
  section('Arquivos não rastreados:', 'use "git add <arquivo>..." para incluir na submissão', state.untracked);

  if (state.staged.length === 0 && state.unstaged.length === 0 && state.conflicts.length === 0) {
    lines.push(
      '',
      state.untracked.length > 0
        ? 'nada adicionado ao commit mas há arquivos não rastreados presentes (use "git add" para incluí-los)'
        : 'nada a submeter, árvore de trabalho limpa',
    );
  }
  return gitOk(lines.join('\n'));
};

const addCommand: Action = (args, { fs, session }) => {
  const flags = args.filter((arg) => arg.startsWith('-'));
  const unknown = flags.find((flag) => flag !== '-A' && flag !== '--all');
  if (unknown !== undefined) return gitUsage(`error: opção desconhecida: ${unknown}`);
  const repo = repoAt(fs, session);
  if (flags.length > 0) {
    repo.add([repo.root]);
    return gitOk();
  }
  const operands = args.filter((arg) => !arg.startsWith('-'));
  if (operands.length === 0) {
    return gitResult('', "Nada especificado, nada adicionado.\ndica: Talvez você quisesse dizer 'git add .'?", 0);
  }
  repo.add(operands.map((operand) => operandPath(session, operand)));
  return gitOk();
};

const commitCommand: Action = (args, { fs, session }) => {
  let message: string | undefined;
  let all = false;
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (arg === '-m' || arg === '--message') {
      message = args[index + 1];
      if (message === undefined) return gitUsage(`error: switch \`m' requires a value`);
      index++;
    } else if (arg === '-am') {
      all = true;
      message = args[index + 1];
      if (message === undefined) return gitUsage(`error: switch \`m' requires a value`);
      index++;
    } else if (arg.startsWith('--message=')) {
      message = arg.slice('--message='.length);
    } else if (arg === '-a' || arg === '--all') {
      all = true;
    } else {
      return gitUsage(`error: opção desconhecida: ${arg}`);
    }
  }

  const repo = repoAt(fs, session);
  const state = repo.status();
  const nothingStaged = state.staged.length === 0 && !(all && state.unstaged.length > 0);
  if (nothingStaged && !state.merging) {
    return gitResult(
      state.untracked.length > 0
        ? 'nenhuma alteração adicionada ao commit (use "git add" e/ou "git commit -a")'
        : 'nada a submeter, árvore de trabalho limpa',
      '',
      1,
    );
  }
  if (message === undefined || message.trim() === '') {
    return gitResult('', 'Abortando commit devido a mensagem de commit vazia.', 1);
  }

  const sha = repo.commit(message, { all });
  const stats = diffStats(commitPatchOf(repo, fs, sha));
  const branch = repo.currentBranch() ?? 'HEAD desanexada';
  const header = `[${branch} ${shortSha(sha)}] ${subjectOf(message)}`;
  return gitOk(stats.files > 0 ? `${header}\n${summaryLine(stats)}` : header);
};

const logCommand: Action = (args, { fs, session }) => {
  let oneline = false;
  let graph = false;
  let limit: number | undefined;
  let rev: string | undefined;
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (arg === '--oneline') {
      oneline = true;
    } else if (arg === '--graph') {
      graph = true;
    } else if (arg === '-n') {
      const value = args[index + 1];
      if (value === undefined || !/^\d+$/.test(value)) return gitUsage("error: switch 'n' requires a numeric value");
      limit = Number(value);
      index++;
    } else if (/^(?:-|--max-count=)\d+$/.test(arg)) {
      limit = Number(arg.replace(/^(?:-|--max-count=)/, ''));
    } else if (arg.startsWith('-')) {
      return gitUsage(`error: opção desconhecida: ${arg}`);
    } else {
      rev = arg;
    }
  }
  const repo = repoAt(fs, session);
  const commits = repo.log({ rev, limit });
  return gitOk(renderLog(commits, decorationsOf(repo), oneline, graph));
};

const showCommand: Action = (args, { fs, session }) => {
  const operands = args.filter((arg) => !arg.startsWith('-'));
  const unknown = args.find((arg) => arg.startsWith('-'));
  if (unknown !== undefined) return gitUsage(`error: opção desconhecida: ${unknown}`);
  const repo = repoAt(fs, session);
  const rev = operands[0] ?? 'HEAD';
  const [commit] = repo.log({ rev, limit: 1 });
  if (commit === undefined) return gitUsage(`fatal: objeto ambíguo: ${rev}`);
  const patch = commitPatchOf(repo, fs, commit.sha);
  const block = renderLog([commit], decorationsOf(repo), false, false);
  return gitOk(patch === '' ? block : `${block}\n\n${patch}`);
};

const diffCommand: Action = (args, { fs, session }) => {
  let staged = false;
  const operands: string[] = [];
  for (const arg of args) {
    if (arg === '--staged' || arg === '--cached') staged = true;
    else if (arg.startsWith('-')) return gitUsage(`error: opção desconhecida: ${arg}`);
    else operands.push(arg);
  }
  const repo = repoAt(fs, session);
  return gitOk(repo.diff({ staged, rev: operands[0] }));
};

const switchCommand: Action = (args, { fs, session }) => {
  let create = false;
  const operands: string[] = [];
  for (const arg of args) {
    if (arg === '-c' || arg === '--create') create = true;
    else if (arg.startsWith('-')) return gitUsage(`error: opção desconhecida: ${arg}`);
    else operands.push(arg);
  }
  const [target, start] = operands;
  if (target === undefined) return gitUsage('uso: git switch [-c] <branch> [<início>]');
  const repo = repoAt(fs, session);
  if (create) {
    repo.createBranch(target, start);
    repo.switchTo(target);
    return gitOk(`Mudou para uma nova branch '${target}'`);
  }
  if (repo.currentBranch() === target) return gitResult('', `Já está na branch '${target}'`, 0);
  repo.switchTo(target);
  return gitOk(`Mudou para a branch '${target}'`);
};

const checkoutCommand: Action = (args, ctx) => {
  if (args[0] === '-b') return switchCommand(['-c', ...args.slice(1)], ctx);
  const { fs, session } = ctx;
  const repo = repoAt(fs, session);
  const separator = args.indexOf('--');
  if (separator !== -1) {
    const paths = args.slice(separator + 1);
    if (paths.length === 0) return gitUsage('uso: git checkout [<rev>] -- <arquivo...>');
    repo.restorePaths(
      paths.map((path) => operandPath(session, path)),
      separator > 0 ? args[0] : undefined,
    );
    return gitOk();
  }
  const [operand] = args;
  if (operand === undefined) return gitUsage('uso: git checkout <branch>');
  const isBranch = repo.branches().some((branch) => branch.name === operand);
  if (!isBranch && fs.exists(operandPath(session, operand))) {
    repo.restorePaths(args.map((path) => operandPath(session, path)));
    return gitOk();
  }
  return switchCommand(args, ctx);
};

const restoreCommand: Action = (args, { fs, session }) => {
  let staged = false;
  let source: string | undefined;
  const operands: string[] = [];
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (arg === '--staged' || arg === '-S') {
      staged = true;
    } else if (arg.startsWith('--source=')) {
      source = arg.slice('--source='.length);
    } else if (arg === '--source' || arg === '-s') {
      source = args[index + 1];
      if (source === undefined) return gitUsage(`error: a opção ${arg} exige um valor`);
      index++;
    } else if (arg.startsWith('-')) {
      return gitUsage(`error: opção desconhecida: ${arg}`);
    } else {
      operands.push(arg);
    }
  }
  if (operands.length === 0) return gitUsage('uso: git restore [--staged] [--source=<rev>] <arquivo...>');
  const paths = operands.map((operand) => operandPath(session, operand));
  const repo = repoAt(fs, session);
  if (staged) {
    if (source !== undefined) return gitUsage('error: --source com --staged não é suportado');
    repo.unstage(paths);
  } else {
    repo.restorePaths(paths, source);
  }
  return gitOk();
};

const resetCommand: Action = (args, { fs, session }) => {
  let mode: ResetMode | undefined;
  const operands: string[] = [];
  for (const arg of args) {
    if (arg === '--soft') mode = 'soft';
    else if (arg === '--mixed') mode = 'mixed';
    else if (arg === '--hard') mode = 'hard';
    else if (arg.startsWith('-')) return gitUsage(`error: opção desconhecida: ${arg}`);
    else operands.push(arg);
  }
  const repo = repoAt(fs, session);
  const first = operands[0];

  if (first !== undefined && mode === undefined && !isRevision(repo, first)) {
    repo.unstage(operands.map((operand) => operandPath(session, operand)));
    return gitOk();
  }
  if (first !== undefined && !isRevision(repo, first)) {
    return gitUsage(`fatal: ambiguous argument '${first}': unknown revision`);
  }

  const rev = first ?? 'HEAD';
  repo.reset(rev, mode ?? 'mixed');
  const [top] = repo.log({ rev: 'HEAD', limit: 1 });
  if (top === undefined) return gitOk();
  return gitOk(`HEAD está agora em ${shortSha(top.sha)} ${subjectOf(top.message)}`);
};

const branchCommand: Action = (args, { fs, session }) => {
  const flags = args.filter((arg) => arg.startsWith('-'));
  const unknown = flags.find((flag) => !BRANCH_FLAGS.has(flag));
  if (unknown !== undefined) return gitUsage(`error: opção desconhecida: ${unknown}`);
  const operands = args.filter((arg) => !arg.startsWith('-'));
  const repo = repoAt(fs, session);
  const has = (...names: string[]): boolean => names.some((name) => flags.includes(name));

  if (has('-d', '--delete', '-D')) {
    if (operands.length === 0) return gitUsage('uso: git branch -d <branch...>');
    const force = has('-D');
    const lines = operands.map((name) => {
      const sha = repo.branches().find((branch) => branch.name === name)?.sha ?? '';
      repo.deleteBranch(name, { force });
      return `Branch '${name}' removida (era ${shortSha(sha)}).`;
    });
    return gitOk(lines.join('\n'));
  }

  if (has('-m', '--move')) {
    if (operands.length !== 2) return gitUsage('uso: git branch -m <antigo> <novo>');
    repo.renameBranch(operands[0], operands[1]);
    return gitOk();
  }

  if (operands.length > 0) {
    repo.createBranch(operands[0], operands[1]);
    return gitOk();
  }

  const current = repo.status();
  const lines = repo.branches().map((branch) => `${branch.current ? '* ' : '  '}${branch.name}`);
  if (current.branch === null && current.headSha !== null) {
    lines.unshift(`* (HEAD desanexada em ${shortSha(current.headSha)})`);
  }
  if (has('-a', '--all')) {
    for (const remote of repo.remotes()) {
      for (const branch of repo.remoteBranches(remote.name)) lines.push(`  remotes/${remote.name}/${branch.name}`);
    }
  }
  return gitOk(lines.join('\n'));
};

const configCommand: Action = (args, { fs, session }) => {
  const unknown = args.find((arg) => arg.startsWith('-') && arg !== '--get');
  if (unknown !== undefined) return gitUsage(`error: opção desconhecida: ${unknown}`);
  const [key, value] = args.filter((arg) => !arg.startsWith('-'));
  if (key === undefined) return gitUsage('uso: git config [--get] <chave> [<valor>]');
  const repo = repoAt(fs, session);
  if (value === undefined) {
    const current = repo.getConfig(key);
    return current === undefined ? gitResult('', '', 1) : gitOk(current);
  }
  repo.setConfig(key, value);
  return gitOk();
};

const reflogCommand: Action = (_args, { fs, session }) => {
  const entries = repoAt(fs, session).reflog();
  return gitOk(
    entries.map((entry) => `${shortSha(entry.sha)} HEAD@{${entry.index}}: ${entry.action}: ${entry.message}`).join('\n'),
  );
};

const SUBCOMMANDS = new Map<string, CommandHandler>([
  ['init', guarded(initCommand)],
  ['status', guarded(statusCommand)],
  ['add', guarded(addCommand)],
  ['commit', guarded(commitCommand)],
  ['log', guarded(logCommand)],
  ['show', guarded(showCommand)],
  ['diff', guarded(diffCommand)],
  ['branch', guarded(branchCommand)],
  ['switch', guarded(switchCommand)],
  ['checkout', guarded(checkoutCommand)],
  ['restore', guarded(restoreCommand)],
  ['reset', guarded(resetCommand)],
  ['merge', guarded(mergeCommand)],
  ['rebase', guarded(rebaseCommand)],
  ['cherry-pick', guarded(cherryPickCommand)],
  ['revert', guarded(revertCommand)],
  ['stash', guarded(stashCommand)],
  ['clone', guarded(cloneCommand)],
  ['fetch', guarded(fetchCommand)],
  ['pull', guarded(pullCommand)],
  ['push', guarded(pushCommand)],
  ['remote', guarded(remoteCommand)],
  ['config', guarded(configCommand)],
  ['reflog', guarded(reflogCommand)],
]);

const gitHandler: CommandHandler = (args, ctx) => {
  const [name, ...rest] = args;
  if (name === undefined) return gitUsage('uso: git <comando> [<argumentos>]');
  const handler = SUBCOMMANDS.get(name);
  if (handler === undefined) return gitUsage(`git: '${name}' não é um comando do git. Veja 'git --help'.`);
  return handler(rest, ctx);
};

export function createGitCommands(): Record<string, CommandHandler> {
  return { git: gitHandler, gh: ghCommand };
}
