import type { VirtualFS } from '../engine/fs/VirtualFS';
import { createBareRepository } from '../engine/git/bare';
import { GitError } from '../engine/git/errors';
import { ancestorsOf } from '../engine/git/graph';
import { HUB_ROOT } from '../engine/git/hosts';
import { childPath, listRefs, readRef, writeText } from '../engine/git/store';

export class HubError extends GitError {}

export const DEFAULT_BRANCH = 'main';
export const HUB_FILE = childPath(HUB_ROOT, 'hub.json');
const META_FILE = 'devexe.json';
const USERNAME = /^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?$/;
const REPO_NAME = /^[a-z0-9][a-z0-9._-]{0,99}$/;
const DIR_PATTERN = new RegExp(`^${HUB_ROOT}/([a-z0-9-]+)/([a-z0-9._-]+)\\.git$`);
const DISPLAY_NAME_LIMIT = 60;
const BIO_LIMIT = 160;
const DESCRIPTION_LIMIT = 160;

export interface Account {
  username: string;
  displayName: string;
  bio: string;
  createdAt: number;
  following: string[];
}

interface HubFile {
  accounts: Account[];
  session: string | null;
}

export type Visibility = 'public' | 'private';

export interface Comment {
  author: string;
  body: string;
  at: number;
}

export interface Review {
  author: string;
  verdict: 'approved' | 'changes_requested' | 'commented';
  body: string;
  at: number;
}

export interface PullRequest {
  number: number;
  title: string;
  body: string;
  author: string;
  head: string;
  base: string;
  state: 'open' | 'closed' | 'merged';
  createdAt: number;
  comments: Comment[];
  reviews: Review[];
  mergedSha: string | null;
}

export interface Issue {
  number: number;
  title: string;
  body: string;
  author: string;
  state: 'open' | 'closed';
  createdAt: number;
  comments: Comment[];
}

export interface PushRecord {
  user: string;
  branch: string;
  commits: number;
  at: number;
}

export interface RepoMeta {
  owner: string;
  name: string;
  description: string;
  visibility: Visibility;
  createdAt: number;
  stars: string[];
  pulls: PullRequest[];
  issues: Issue[];
  pushes: PushRecord[];
}

export function repoDirOf(owner: string, name: string): string {
  return childPath(childPath(HUB_ROOT, owner), `${name}.git`);
}

export function repoFromDir(dir: string): { owner: string; name: string } | null {
  const match = DIR_PATTERN.exec(dir);
  return match ? { owner: match[1], name: match[2] } : null;
}

function emptyHub(): HubFile {
  return { accounts: [], session: null };
}

function readHub(fs: VirtualFS): HubFile {
  if (!fs.isFile(HUB_FILE)) return emptyHub();
  try {
    const data: Partial<HubFile> = JSON.parse(fs.readFile(HUB_FILE));
    return {
      accounts: Array.isArray(data.accounts) ? data.accounts : [],
      session: typeof data.session === 'string' ? data.session : null,
    };
  } catch {
    return emptyHub();
  }
}

function writeHub(fs: VirtualFS, hub: HubFile): void {
  writeText(fs, HUB_FILE, `${JSON.stringify(hub, null, 2)}\n`);
}

export function normalizeUsername(raw: string): string {
  const value = raw.trim().toLowerCase();
  if (!USERNAME.test(value)) {
    throw new HubError(
      'nome de usuário inválido: use de 1 a 39 letras, números ou hífens, sem começar ou terminar com hífen',
    );
  }
  return value;
}

export function normalizeRepoName(raw: string): string {
  const value = raw.trim().toLowerCase();
  if (!REPO_NAME.test(value) || value.endsWith('.git')) {
    throw new HubError('nome de repositório inválido: use letras, números, ponto, hífen ou sublinhado');
  }
  return value;
}

export function listAccounts(fs: VirtualFS): Account[] {
  return readHub(fs).accounts;
}

export function findAccount(fs: VirtualFS, username: string): Account | undefined {
  return readHub(fs).accounts.find((account) => account.username === username);
}

export function currentAccount(fs: VirtualFS): Account | null {
  const hub = readHub(fs);
  if (hub.session === null) return null;
  return hub.accounts.find((account) => account.username === hub.session) ?? null;
}

export function requireSession(fs: VirtualFS): Account {
  const account = currentAccount(fs);
  if (account === null) throw new HubError('entre na sua conta do GitHub simulado para continuar');
  return account;
}

export function createAccount(
  fs: VirtualFS,
  input: { username: string; displayName: string; bio?: string },
): Account {
  const username = normalizeUsername(input.username);
  const displayName = input.displayName.trim();
  const bio = (input.bio ?? '').trim();
  if (displayName === '') throw new HubError('informe o seu nome');
  if (displayName.length > DISPLAY_NAME_LIMIT) throw new HubError(`o nome pode ter até ${DISPLAY_NAME_LIMIT} caracteres`);
  if (bio.length > BIO_LIMIT) throw new HubError(`a bio pode ter até ${BIO_LIMIT} caracteres`);
  const hub = readHub(fs);
  if (hub.accounts.some((account) => account.username === username)) {
    throw new HubError(`o nome de usuário ${username} já está em uso`);
  }
  const account: Account = { username, displayName, bio, createdAt: Date.now(), following: [] };
  writeHub(fs, { accounts: [...hub.accounts, account], session: username });
  return account;
}

export function signIn(fs: VirtualFS, username: string): Account {
  const hub = readHub(fs);
  const account = hub.accounts.find((item) => item.username === username);
  if (account === undefined) throw new HubError(`conta ${username} não encontrada`);
  writeHub(fs, { ...hub, session: account.username });
  return account;
}

export function signOut(fs: VirtualFS): void {
  writeHub(fs, { ...readHub(fs), session: null });
}

export function toggleFollow(fs: VirtualFS, target: string): boolean {
  const hub = readHub(fs);
  const me = requireSession(fs);
  if (me.username === target) throw new HubError('você não pode seguir a si mesmo');
  if (!hub.accounts.some((account) => account.username === target)) throw new HubError(`conta ${target} não encontrada`);
  let following = false;
  const accounts = hub.accounts.map((account) => {
    if (account.username !== me.username) return account;
    const has = account.following.includes(target);
    following = !has;
    return { ...account, following: has ? account.following.filter((item) => item !== target) : [...account.following, target] };
  });
  writeHub(fs, { ...hub, accounts });
  return following;
}

export function followersOf(fs: VirtualFS, username: string): string[] {
  return readHub(fs)
    .accounts.filter((account) => account.following.includes(username))
    .map((account) => account.username);
}

function readRepoMeta(fs: VirtualFS, dir: string): RepoMeta | null {
  const file = childPath(dir, META_FILE);
  if (!fs.isFile(file)) return null;
  try {
    return JSON.parse(fs.readFile(file)) as RepoMeta;
  } catch {
    return null;
  }
}

function writeRepoMeta(fs: VirtualFS, meta: RepoMeta): void {
  writeText(fs, childPath(repoDirOf(meta.owner, meta.name), META_FILE), `${JSON.stringify(meta, null, 2)}\n`);
}

export function readRepo(fs: VirtualFS, owner: string, name: string): RepoMeta | null {
  return readRepoMeta(fs, repoDirOf(owner, name));
}

export function updateRepo<T>(fs: VirtualFS, owner: string, name: string, mutate: (meta: RepoMeta) => T): T {
  const meta = readRepo(fs, owner, name);
  if (meta === null) throw new HubError(`repositório ${owner}/${name} não encontrado`);
  const result = mutate(meta);
  writeRepoMeta(fs, meta);
  return result;
}

export function listRepositories(fs: VirtualFS): RepoMeta[] {
  if (!fs.isDir(HUB_ROOT)) return [];
  const repos: RepoMeta[] = [];
  for (const owner of fs.readdir(HUB_ROOT)) {
    const ownerDir = childPath(HUB_ROOT, owner);
    if (!fs.isDir(ownerDir)) continue;
    for (const entry of fs.readdir(ownerDir)) {
      if (!entry.endsWith('.git')) continue;
      const meta = readRepoMeta(fs, childPath(ownerDir, entry));
      if (meta !== null) repos.push(meta);
    }
  }
  return repos.sort((a, b) => b.createdAt - a.createdAt);
}

export function canSee(repo: RepoMeta, viewer: string | null): boolean {
  return repo.visibility === 'public' || repo.owner === viewer;
}

export function createRepository(
  fs: VirtualFS,
  input: { name: string; description: string; visibility: Visibility },
): RepoMeta {
  const owner = requireSession(fs).username;
  const name = normalizeRepoName(input.name);
  const dir = repoDirOf(owner, name);
  if (fs.exists(dir)) throw new HubError(`você já tem um repositório chamado ${name}`);
  const description = input.description.trim();
  if (description.length > DESCRIPTION_LIMIT) throw new HubError(`a descrição pode ter até ${DESCRIPTION_LIMIT} caracteres`);
  createBareRepository(fs, dir, { initialBranch: DEFAULT_BRANCH });
  const meta: RepoMeta = {
    owner,
    name,
    description,
    visibility: input.visibility,
    createdAt: Date.now(),
    stars: [],
    pulls: [],
    issues: [],
    pushes: [],
  };
  writeRepoMeta(fs, meta);
  return meta;
}

export function toggleStar(fs: VirtualFS, owner: string, name: string): boolean {
  const me = requireSession(fs).username;
  return updateRepo(fs, owner, name, (meta) => {
    if (meta.stars.includes(me)) {
      meta.stars = meta.stars.filter((user) => user !== me);
      return false;
    }
    meta.stars = [...meta.stars, me];
    return true;
  });
}

export function nextNumber(meta: RepoMeta): number {
  const numbers = [...meta.pulls.map((pr) => pr.number), ...meta.issues.map((issue) => issue.number)];
  return numbers.reduce((max, value) => Math.max(max, value), 0) + 1;
}

export function branchTip(fs: VirtualFS, owner: string, name: string, branch: string): string | null {
  return readRef(fs, repoDirOf(owner, name), `refs/heads/${branch}`);
}

export function branchNames(fs: VirtualFS, owner: string, name: string): string[] {
  return listRefs(fs, repoDirOf(owner, name), 'refs/heads').map((ref) => ref.name).sort();
}

export function assertPushAllowed(fs: VirtualFS, dir: string): string {
  const session = readHub(fs).session;
  if (session === null) {
    throw new HubError('fatal: autenticação necessária: entre na sua conta do GitHub simulado antes de enviar');
  }
  const repo = repoFromDir(dir);
  if (repo === null) throw new HubError('fatal: repositório remoto inválido');
  if (repo.owner !== session) {
    throw new HubError(
      `remote: Permissão negada a ${session} em ${repo.owner}/${repo.name}.git\nfatal: não foi possível acessar o repositório remoto`,
    );
  }
  return session;
}

export function recordPush(
  fs: VirtualFS,
  dir: string,
  push: { user: string; branch: string; before: string | null; after: string },
): void {
  if (push.before === push.after) return;
  const repo = repoFromDir(dir);
  if (repo === null) return;
  const previous = push.before === null ? new Set<string>() : ancestorsOf(fs, dir, push.before);
  const commits = [...ancestorsOf(fs, dir, push.after)].filter((sha) => !previous.has(sha)).length;
  updateRepo(fs, repo.owner, repo.name, (meta) => {
    meta.pushes = [...meta.pushes, { user: push.user, branch: push.branch, commits, at: Date.now() }];
  });
}

export function contributionsOf(repos: RepoMeta[], user: string): number {
  return repos.reduce(
    (total, repo) => total + repo.pushes.filter((push) => push.user === user).reduce((sum, push) => sum + push.commits, 0),
    0,
  );
}
