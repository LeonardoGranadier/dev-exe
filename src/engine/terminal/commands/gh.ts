import type { VirtualFS } from '../../fs/VirtualFS';
import type { GitRepository } from '../../git/GitRepository';
import { childPath } from '../../git/store';
import type { CommandContext, CommandHandler, CommandResult } from '../../types';
import { mergeOutput } from './git-flow';
import { gitOk, gitUsage, repoAt, runGuarded, subjectOf } from './git-util';
import { hostedOriginOf, hubPrCommand, hubRepoCreate } from './gh-hub';

export interface PullRequest {
  number: number;
  title: string;
  head: string;
  base: string;
  state: 'open' | 'closed';
  body: string;
  url: string;
}

interface CreateValues {
  title?: string;
  body?: string;
  base?: string;
  head?: string;
}

interface Parsed {
  values: Map<string, string>;
  positional: string[];
}

const DEFAULT_BASE = 'main';
const PR_URL_BASE = 'https://devexe.local/loja/pull';

const CREATE_FLAGS: ReadonlyMap<string, string> = new Map([
  ['--title', 'title'],
  ['-t', 'title'],
  ['--body', 'body'],
  ['-b', 'body'],
  ['--base', 'base'],
  ['-B', 'base'],
  ['--head', 'head'],
  ['-H', 'head'],
]);

const LIST_FLAGS: ReadonlyMap<string, string> = new Map([
  ['--state', 'state'],
  ['-s', 'state'],
]);

const NO_FLAGS: ReadonlyMap<string, string> = new Map();

const PR_COMMANDS = new Map<string, (args: string[], ctx: CommandContext) => CommandResult>([
  ['create', prCreate],
  ['list', prList],
  ['view', prView],
  ['merge', prMerge],
]);

function pullsFile(repoRoot: string): string {
  return childPath(childPath(repoRoot, '.git'), 'pulls.json');
}

function isPullRequest(value: unknown): value is PullRequest {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.number === 'number' &&
    typeof candidate.title === 'string' &&
    typeof candidate.head === 'string' &&
    typeof candidate.base === 'string' &&
    (candidate.state === 'open' || candidate.state === 'closed') &&
    typeof candidate.body === 'string' &&
    typeof candidate.url === 'string'
  );
}

export function readPullRequests(fs: VirtualFS, repoRoot: string): PullRequest[] {
  const file = pullsFile(repoRoot);
  if (!fs.isFile(file)) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFile(file));
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  return parsed.filter((item: unknown): item is PullRequest => isPullRequest(item));
}

function writePullRequests(fs: VirtualFS, repoRoot: string, pulls: PullRequest[]): void {
  fs.writeFile(pullsFile(repoRoot), `${JSON.stringify(pulls, null, 2)}\n`);
}

function parseValued(args: string[], flags: ReadonlyMap<string, string>): Parsed | CommandResult {
  const values = new Map<string, string>();
  const positional: string[] = [];
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (!arg.startsWith('-')) {
      positional.push(arg);
      continue;
    }
    const equals = arg.indexOf('=');
    const name = arg.startsWith('--') && equals !== -1 ? arg.slice(0, equals) : arg;
    const key = flags.get(name);
    if (key === undefined) return gitUsage(`error: opção desconhecida: ${arg}`);
    const value = name === arg ? args[++index] : arg.slice(equals + 1);
    if (value === undefined) return gitUsage(`error: a opção ${name} exige um valor`);
    values.set(key, value);
  }
  return { values, positional };
}

function locate(
  ctx: CommandContext,
  operand: string | undefined,
): { repo: GitRepository; pulls: PullRequest[]; pr: PullRequest } | CommandResult {
  const repo = repoAt(ctx.fs, ctx.session);
  const pulls = readPullRequests(ctx.fs, repo.root);
  if (operand === undefined) {
    const branch = repo.currentBranch();
    const pr = pulls.find((item) => item.state === 'open' && item.head === branch);
    if (pr === undefined) return gitUsage('nenhum pull request aberto para a branch atual');
    return { repo, pulls, pr };
  }
  const match = /^#?(\d+)$/.exec(operand);
  if (match === null) return gitUsage(`error: número de pull request inválido: ${operand}`);
  const number = Number(match[1]);
  const pr = pulls.find((item) => item.number === number);
  if (pr === undefined) return gitUsage(`não foi possível encontrar o pull request #${number}`);
  return { repo, pulls, pr };
}

function prCreate(args: string[], ctx: CommandContext): CommandResult {
  const parsed = parseValued(args, CREATE_FLAGS);
  if (!('values' in parsed)) return parsed;
  const values: CreateValues = {
    title: parsed.values.get('title'),
    body: parsed.values.get('body'),
    base: parsed.values.get('base'),
    head: parsed.values.get('head'),
  };

  const repo = repoAt(ctx.fs, ctx.session);
  const head = values.head ?? repo.currentBranch();
  if (head === null) return gitUsage('não foi possível determinar a branch atual; use --head');
  const base = values.base ?? DEFAULT_BASE;
  const onOrigin = repo.remoteBranches('origin').some((branch) => branch.name === head);
  if (!onOrigin) {
    return gitUsage(`could not find head branch '${head}' on origin — envie com git push -u origin ${head} primeiro`);
  }

  const pulls = readPullRequests(ctx.fs, repo.root);
  const existing = pulls.find((item) => item.state === 'open' && item.head === head && item.base === base);
  if (existing !== undefined) {
    return gitUsage(`já existe um pull request aberto para ${head} em ${base}: #${existing.number}`);
  }

  const number = pulls.reduce((max, item) => Math.max(max, item.number), 0) + 1;
  const [latest] = repo.log({ rev: `origin/${head}`, limit: 1 });
  const title = values.title ?? (latest === undefined ? head : subjectOf(latest.message));
  const pr: PullRequest = {
    number,
    title,
    head,
    base,
    state: 'open',
    body: values.body ?? '',
    url: `${PR_URL_BASE}/${number}`,
  };
  writePullRequests(ctx.fs, repo.root, [...pulls, pr]);
  return gitOk(`Criando pull request para ${head} em ${base}\n${pr.url}`);
}

function prList(args: string[], ctx: CommandContext): CommandResult {
  const parsed = parseValued(args, LIST_FLAGS);
  if (!('values' in parsed)) return parsed;
  const state = parsed.values.get('state') ?? 'open';
  if (state !== 'open' && state !== 'closed' && state !== 'all') {
    return gitUsage(`error: estado inválido: ${state} (use open, closed ou all)`);
  }
  const repo = repoAt(ctx.fs, ctx.session);
  const pulls = readPullRequests(ctx.fs, repo.root).filter((item) => state === 'all' || item.state === state);
  if (pulls.length === 0) return gitOk('Nenhum pull request correspondente');
  return gitOk(pulls.map((item) => `#${item.number}\t${item.title}\t${item.head} -> ${item.base}`).join('\n'));
}

function prView(args: string[], ctx: CommandContext): CommandResult {
  const parsed = parseValued(args, NO_FLAGS);
  if (!('positional' in parsed)) return parsed;
  const located = locate(ctx, parsed.positional[0]);
  if (!('pr' in located)) return located;
  const { pr } = located;
  const lines = [
    `#${pr.number} ${pr.title}`,
    `Estado: ${pr.state === 'open' ? 'aberto' : 'fechado'}`,
    `Branch: ${pr.head} -> ${pr.base}`,
    `URL: ${pr.url}`,
  ];
  if (pr.body !== '') lines.push('', pr.body);
  return gitOk(lines.join('\n'));
}

function prMerge(args: string[], ctx: CommandContext): CommandResult {
  const parsed = parseValued(args, NO_FLAGS);
  if (!('positional' in parsed)) return parsed;
  const located = locate(ctx, parsed.positional[0]);
  if (!('pr' in located)) return located;
  const { repo, pulls, pr } = located;
  if (pr.state === 'closed') return gitUsage(`o pull request #${pr.number} já está fechado`);

  const state = repo.status();
  const dirty =
    state.staged.length > 0 || state.unstaged.length > 0 || state.conflicts.length > 0 || state.merging || state.rebasing;
  if (dirty) return gitUsage('não é possível fazer merge: há alterações locais não commitadas');

  if (state.branch !== pr.base) repo.switchTo(pr.base);
  const source = repo.branches().some((branch) => branch.name === pr.head) ? pr.head : `origin/${pr.head}`;
  const oldSha = repo.status().headSha;
  const result = repo.merge(source, { noFastForward: true });
  const output = mergeOutput(repo, result, oldSha);
  if (result.kind === 'conflict') return output;

  const closed = pulls.map((item): PullRequest => (item.number === pr.number ? { ...item, state: 'closed' } : item));
  writePullRequests(ctx.fs, repo.root, closed);
  const message = `Pull request #${pr.number} mesclado: ${pr.title}`;
  return { ...output, stdout: [output.stdout, message].filter((line) => line !== '').join('\n') };
}

export const ghCommand: CommandHandler = (args, ctx) =>
  runGuarded(() => {
    const [group, sub, ...rest] = args;
    if (group === undefined) return gitUsage('uso: gh <comando> <subcomando> [opções]');
    if (group === 'repo') {
      if (sub !== 'create') return gitUsage(`unknown command "${sub ?? ''}" for "gh repo"`);
      return hubRepoCreate(rest, ctx);
    }
    if (group !== 'pr') return gitUsage(`unknown command "${group}" for "gh"`);
    if (sub === undefined) return gitUsage('uso: gh pr <create|list|view|merge|review|comment|close|reopen>');
    const repo = repoAt(ctx.fs, ctx.session);
    const origin = hostedOriginOf(repo);
    if (origin !== null) return hubPrCommand(sub, rest, ctx, repo, origin);
    const action = PR_COMMANDS.get(sub);
    if (action === undefined) return gitUsage(`unknown command "${sub}" for "gh pr"`);
    return action(rest, ctx);
  });
