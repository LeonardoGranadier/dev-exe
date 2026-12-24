import { createRepository, readRepo, repoFromDir, type PullRequest } from '../../../github/hub';
import { commentOnPull, mergePull, openPull, pullReadiness, reviewPull, setPullOpen } from '../../../github/pulls';
import type { VirtualFS } from '../../fs/VirtualFS';
import type { GitRepository } from '../../git/GitRepository';
import { HUB_HOST, hubRepoDir } from '../../git/hosts';
import { readRef } from '../../git/store';
import type { CommandContext, CommandResult } from '../../types';
import { gitOk, gitUsage } from './git-util';

const DEFAULT_BASE = 'main';
const VALUED = new Map<string, string>([
  ['--title', 'title'],
  ['-t', 'title'],
  ['--body', 'body'],
  ['-b', 'body'],
  ['--base', 'base'],
  ['-B', 'base'],
  ['--head', 'head'],
  ['-H', 'head'],
  ['--state', 'state'],
  ['-s', 'state'],
  ['--description', 'description'],
  ['-d', 'description'],
]);
const SWITCHES = new Map<string, string>([
  ['--approve', 'approve'],
  ['--request-changes', 'request-changes'],
  ['--comment', 'comment'],
  ['--public', 'public'],
  ['--private', 'private'],
]);
const HUB_PR_COMMANDS = new Set(['create', 'list', 'view', 'merge', 'review', 'comment', 'close', 'reopen']);

interface HubArgs {
  values: Map<string, string>;
  switches: Set<string>;
  positional: string[];
}

export interface HostedOrigin {
  owner: string;
  name: string;
  dir: string;
}

function parseHubArgs(args: string[]): HubArgs | CommandResult {
  const values = new Map<string, string>();
  const switches = new Set<string>();
  const positional: string[] = [];
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (!arg.startsWith('-')) {
      positional.push(arg);
      continue;
    }
    const equals = arg.indexOf('=');
    const name = arg.startsWith('--') && equals !== -1 ? arg.slice(0, equals) : arg;
    const valuedKey = VALUED.get(name);
    if (valuedKey !== undefined) {
      const value = name === arg ? args[++index] : arg.slice(equals + 1);
      if (value === undefined) return gitUsage(`error: a opção ${name} exige um valor`);
      values.set(valuedKey, value);
      continue;
    }
    const switchKey = SWITCHES.get(name);
    if (switchKey === undefined || name !== arg) return gitUsage(`error: opção desconhecida: ${arg}`);
    switches.add(switchKey);
  }
  return { values, switches, positional };
}

function isParsed(value: HubArgs | CommandResult): value is HubArgs {
  return 'positional' in value;
}

export function hostedOriginOf(repo: GitRepository): HostedOrigin | null {
  const url = repo.remotes().find((remote) => remote.name === 'origin')?.url;
  if (url === undefined) return null;
  const dir = hubRepoDir(url);
  if (dir === null) return null;
  const parts = repoFromDir(dir);
  return parts === null ? null : { ...parts, dir };
}

export function pullUrl(owner: string, name: string, number: number): string {
  return `https://${HUB_HOST}/${owner}/${name}/pull/${number}`;
}

function stateLabel(pr: PullRequest): string {
  if (pr.state === 'merged') return 'mesclado';
  return pr.state === 'open' ? 'aberto' : 'fechado';
}

function findHubPull(fs: VirtualFS, origin: HostedOrigin, repo: GitRepository, operand: string | undefined): PullRequest | CommandResult {
  const meta = readRepo(fs, origin.owner, origin.name);
  if (meta === null) return gitUsage(`repositório ${origin.owner}/${origin.name} não encontrado`);
  if (operand === undefined) {
    const branch = repo.currentBranch();
    const pr = meta.pulls.find((item) => item.state === 'open' && item.head === branch);
    if (pr === undefined) return gitUsage('nenhum pull request aberto para a branch atual');
    return pr;
  }
  const match = /^#?(\d+)$/.exec(operand);
  if (match === null) return gitUsage(`error: número de pull request inválido: ${operand}`);
  const number = Number(match[1]);
  const pr = meta.pulls.find((item) => item.number === number);
  if (pr === undefined) return gitUsage(`não foi possível encontrar o pull request #${number}`);
  return pr;
}

function prCreate(parsed: HubArgs, ctx: CommandContext, repo: GitRepository, origin: HostedOrigin): CommandResult {
  const head = parsed.values.get('head') ?? repo.currentBranch();
  if (head === null) return gitUsage('não foi possível determinar a branch atual; use --head');
  const base = parsed.values.get('base') ?? DEFAULT_BASE;
  if (readRef(ctx.fs, origin.dir, `refs/heads/${head}`) === null) {
    return gitUsage(`could not find head branch '${head}' no servidor: envie com git push -u origin ${head} primeiro`);
  }
  const [latest] = repo.log({ rev: `origin/${head}`, limit: 1 });
  const title = parsed.values.get('title') ?? (latest === undefined ? head : latest.message.split('\n')[0]);
  const pr = openPull(ctx.fs, origin.owner, origin.name, {
    title,
    body: parsed.values.get('body') ?? '',
    head,
    base,
  });
  return gitOk(`Criando pull request para ${head} em ${base}\n${pullUrl(origin.owner, origin.name, pr.number)}`);
}

function prList(parsed: HubArgs, ctx: CommandContext, origin: HostedOrigin): CommandResult {
  const state = parsed.values.get('state') ?? 'open';
  if (state !== 'open' && state !== 'closed' && state !== 'all') {
    return gitUsage(`error: estado inválido: ${state} (use open, closed ou all)`);
  }
  const meta = readRepo(ctx.fs, origin.owner, origin.name);
  const pulls = (meta?.pulls ?? []).filter((pr) => state === 'all' || pr.state === state || (state === 'closed' && pr.state === 'merged'));
  if (pulls.length === 0) return gitOk('Nenhum pull request correspondente');
  return gitOk(pulls.map((pr) => `#${pr.number}\t${pr.title}\t${pr.head} -> ${pr.base}`).join('\n'));
}

function prView(parsed: HubArgs, ctx: CommandContext, repo: GitRepository, origin: HostedOrigin): CommandResult {
  const pr = findHubPull(ctx.fs, origin, repo, parsed.positional[0]);
  if (!('number' in pr)) return pr;
  const readiness = pullReadiness(ctx.fs, origin.owner, origin.name, pr);
  const lines = [
    `#${pr.number} ${pr.title}`,
    `Estado: ${stateLabel(pr)}`,
    `Branch: ${pr.head} -> ${pr.base}`,
    `Autor: ${pr.author}`,
    `URL: ${pullUrl(origin.owner, origin.name, pr.number)}`,
  ];
  if (readiness.conflicts.length > 0) lines.push(`Conflitos: ${readiness.conflicts.join(', ')}`);
  if (readiness.changesRequested.length > 0) lines.push(`Mudanças pedidas por: ${readiness.changesRequested.join(', ')}`);
  if (pr.body !== '') lines.push('', pr.body);
  return gitOk(lines.join('\n'));
}

function prMerge(parsed: HubArgs, ctx: CommandContext, repo: GitRepository, origin: HostedOrigin): CommandResult {
  const pr = findHubPull(ctx.fs, origin, repo, parsed.positional[0]);
  if (!('number' in pr)) return pr;
  mergePull(ctx.fs, origin.owner, origin.name, pr.number);
  return gitOk(`Pull request #${pr.number} mesclado: ${pr.title}`);
}

function prReview(parsed: HubArgs, ctx: CommandContext, repo: GitRepository, origin: HostedOrigin): CommandResult {
  const chosen = [...parsed.switches].filter((item) => ['approve', 'request-changes', 'comment'].includes(item));
  if (chosen.length !== 1) return gitUsage('uso: gh pr review <número> --approve | --request-changes | --comment -b "texto"');
  const pr = findHubPull(ctx.fs, origin, repo, parsed.positional[0]);
  if (!('number' in pr)) return pr;
  const verdict = chosen[0] === 'approve' ? 'approved' : chosen[0] === 'request-changes' ? 'changes_requested' : 'commented';
  reviewPull(ctx.fs, origin.owner, origin.name, pr.number, verdict, parsed.values.get('body') ?? '');
  return gitOk(`Revisão enviada para #${pr.number}`);
}

function prComment(parsed: HubArgs, ctx: CommandContext, repo: GitRepository, origin: HostedOrigin): CommandResult {
  const body = parsed.values.get('body');
  if (body === undefined) return gitUsage('uso: gh pr comment <número> -b "texto"');
  const pr = findHubPull(ctx.fs, origin, repo, parsed.positional[0]);
  if (!('number' in pr)) return pr;
  commentOnPull(ctx.fs, origin.owner, origin.name, pr.number, body);
  return gitOk(`Comentário enviado em #${pr.number}`);
}

function prSetState(open: boolean, parsed: HubArgs, ctx: CommandContext, repo: GitRepository, origin: HostedOrigin): CommandResult {
  const pr = findHubPull(ctx.fs, origin, repo, parsed.positional[0]);
  if (!('number' in pr)) return pr;
  setPullOpen(ctx.fs, origin.owner, origin.name, pr.number, open);
  return gitOk(`Pull request #${pr.number} ${open ? 'reaberto' : 'fechado'}`);
}

export function hubPrCommand(sub: string, args: string[], ctx: CommandContext, repo: GitRepository, origin: HostedOrigin): CommandResult {
  if (!HUB_PR_COMMANDS.has(sub)) return gitUsage(`unknown command "${sub}" for "gh pr"`);
  const parsed = parseHubArgs(args);
  if (!isParsed(parsed)) return parsed;
  switch (sub) {
    case 'create':
      return prCreate(parsed, ctx, repo, origin);
    case 'list':
      return prList(parsed, ctx, origin);
    case 'view':
      return prView(parsed, ctx, repo, origin);
    case 'merge':
      return prMerge(parsed, ctx, repo, origin);
    case 'review':
      return prReview(parsed, ctx, repo, origin);
    case 'comment':
      return prComment(parsed, ctx, repo, origin);
    case 'close':
      return prSetState(false, parsed, ctx, repo, origin);
    default:
      return prSetState(true, parsed, ctx, repo, origin);
  }
}

export function hubRepoCreate(args: string[], ctx: CommandContext): CommandResult {
  const parsed = parseHubArgs(args);
  if (!isParsed(parsed)) return parsed;
  const [name] = parsed.positional;
  if (name === undefined) return gitUsage('uso: gh repo create <nome> [-d "descrição"] [--public|--private]');
  if (parsed.switches.has('public') && parsed.switches.has('private')) {
    return gitUsage('error: escolha --public ou --private, não os dois');
  }
  const visibility = parsed.switches.has('private') ? 'private' : 'public';
  const meta = createRepository(ctx.fs, {
    name,
    description: parsed.values.get('description') ?? '',
    visibility,
  });
  return gitOk(`Criado repositório ${meta.owner}/${meta.name}\nhttps://${HUB_HOST}/${meta.owner}/${meta.name}`);
}
