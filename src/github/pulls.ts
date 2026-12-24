import type { VirtualFS } from '../engine/fs/VirtualFS';
import { isAncestor, filesOf, mergeBase } from '../engine/git/graph';
import { mergeFiles } from '../engine/git/merge3';
import { writeCommit } from '../engine/git/commit';
import { writeRef, type RepoContext } from '../engine/git/store';
import {
  type Account,
  type PullRequest,
  type RepoMeta,
  type Review,
  HubError,
  branchTip,
  nextNumber,
  repoDirOf,
  requireSession,
  updateRepo,
} from './hub';

export interface PullReadiness {
  upToDate: boolean;
  conflicts: string[];
  changesRequested: string[];
}

function contextOf(fs: VirtualFS, dir: string): RepoContext {
  return { fs, root: dir, gitDir: dir, now: Date.now };
}

function identityOf(account: Account): string {
  return `${account.displayName} <${account.username}@devexe.local>`;
}

function findPull(meta: RepoMeta, number: number): PullRequest {
  const pr = meta.pulls.find((item) => item.number === number);
  if (pr === undefined) throw new HubError(`não foi possível encontrar o pull request #${number}`);
  return pr;
}

function requireOwner(fs: VirtualFS, owner: string, action: string): Account {
  const me = requireSession(fs);
  if (me.username !== owner) throw new HubError(`só o dono do repositório pode ${action}`);
  return me;
}

export function latestVerdicts(pr: PullRequest): Map<string, Review['verdict']> {
  const verdicts = new Map<string, Review['verdict']>();
  for (const review of pr.reviews) {
    if (review.verdict === 'commented') continue;
    verdicts.set(review.author, review.verdict);
  }
  return verdicts;
}

export function pullReadiness(fs: VirtualFS, owner: string, name: string, pr: PullRequest): PullReadiness {
  const dir = repoDirOf(owner, name);
  const headSha = branchTip(fs, owner, name, pr.head);
  const baseSha = branchTip(fs, owner, name, pr.base);
  const changesRequested = [...latestVerdicts(pr)]
    .filter(([, verdict]) => verdict === 'changes_requested')
    .map(([author]) => author);
  if (headSha === null || baseSha === null) {
    return { upToDate: false, conflicts: [], changesRequested };
  }
  if (isAncestor(fs, dir, headSha, baseSha)) return { upToDate: true, conflicts: [], changesRequested };
  if (isAncestor(fs, dir, baseSha, headSha)) return { upToDate: false, conflicts: [], changesRequested };
  const ancestor = mergeBase(fs, dir, baseSha, headSha);
  const outcome = mergeFiles(
    fs,
    dir,
    filesOf(fs, dir, ancestor),
    filesOf(fs, dir, baseSha),
    filesOf(fs, dir, headSha),
    `#${pr.number}`,
  );
  return { upToDate: false, conflicts: outcome.conflicts, changesRequested };
}

export function openPull(
  fs: VirtualFS,
  owner: string,
  name: string,
  input: { title: string; body: string; head: string; base: string },
): PullRequest {
  const me = requireOwner(fs, owner, 'abrir pull requests neste repositório');
  const title = input.title.trim();
  if (title === '') throw new HubError('o pull request precisa de um título');
  if (input.head === input.base) throw new HubError('escolha branches diferentes para comparar');
  const headSha = branchTip(fs, owner, name, input.head);
  const baseSha = branchTip(fs, owner, name, input.base);
  if (headSha === null) throw new HubError(`a branch ${input.head} não existe em ${owner}/${name}`);
  if (baseSha === null) throw new HubError(`a branch ${input.base} não existe em ${owner}/${name}`);
  if (isAncestor(fs, repoDirOf(owner, name), headSha, baseSha)) {
    throw new HubError(`a branch ${input.head} não tem nada novo em relação a ${input.base}`);
  }
  return updateRepo(fs, owner, name, (meta) => {
    const duplicate = meta.pulls.find(
      (pr) => pr.state === 'open' && pr.head === input.head && pr.base === input.base,
    );
    if (duplicate !== undefined) {
      throw new HubError(`já existe um pull request aberto para ${input.head} em ${input.base}: #${duplicate.number}`);
    }
    const pr: PullRequest = {
      number: nextNumber(meta),
      title,
      body: input.body.trim(),
      author: me.username,
      head: input.head,
      base: input.base,
      state: 'open',
      createdAt: Date.now(),
      comments: [],
      reviews: [],
      mergedSha: null,
    };
    meta.pulls = [...meta.pulls, pr];
    return pr;
  });
}

export function commentOnPull(fs: VirtualFS, owner: string, name: string, number: number, body: string): void {
  const me = requireSession(fs);
  const text = body.trim();
  if (text === '') throw new HubError('o comentário está vazio');
  updateRepo(fs, owner, name, (meta) => {
    findPull(meta, number).comments.push({ author: me.username, body: text, at: Date.now() });
  });
}

export function reviewPull(
  fs: VirtualFS,
  owner: string,
  name: string,
  number: number,
  verdict: Review['verdict'],
  body: string,
): void {
  const me = requireSession(fs);
  const text = body.trim();
  updateRepo(fs, owner, name, (meta) => {
    const pr = findPull(meta, number);
    if (pr.state !== 'open') throw new HubError(`o pull request #${number} não está aberto`);
    if (pr.author === me.username && verdict !== 'commented') {
      throw new HubError('você não pode aprovar nem pedir mudanças no próprio pull request');
    }
    if (verdict === 'changes_requested' && text === '') throw new HubError('escreva o motivo do pedido de mudanças');
    pr.reviews.push({ author: me.username, verdict, body: text, at: Date.now() });
  });
}

export function setPullOpen(fs: VirtualFS, owner: string, name: string, number: number, open: boolean): void {
  requireOwner(fs, owner, open ? 'reabrir pull requests' : 'fechar pull requests');
  updateRepo(fs, owner, name, (meta) => {
    const pr = findPull(meta, number);
    if (pr.state === 'merged') throw new HubError(`o pull request #${number} já foi mesclado`);
    if (open && pr.state === 'open') throw new HubError(`o pull request #${number} já está aberto`);
    if (open && branchTip(fs, owner, name, pr.head) === null) {
      throw new HubError(`a branch ${pr.head} não existe mais`);
    }
    pr.state = open ? 'open' : 'closed';
  });
}

export function mergePull(fs: VirtualFS, owner: string, name: string, number: number): string {
  const me = requireOwner(fs, owner, 'mesclar pull requests neste repositório');
  const dir = repoDirOf(owner, name);
  return updateRepo(fs, owner, name, (meta) => {
    const pr = findPull(meta, number);
    if (pr.state !== 'open') throw new HubError(`o pull request #${number} não está aberto`);
    const readiness = pullReadiness(fs, owner, name, pr);
    if (readiness.changesRequested.length > 0) {
      throw new HubError(`há pedido de mudanças de ${readiness.changesRequested.join(', ')}: resolva antes de mesclar`);
    }
    if (readiness.conflicts.length > 0) {
      throw new HubError(`não é possível mesclar: conflitos em ${readiness.conflicts.join(', ')}`);
    }
    if (readiness.upToDate) throw new HubError(`o pull request #${number} não tem nada novo para mesclar`);

    const headSha = branchTip(fs, owner, name, pr.head);
    const baseSha = branchTip(fs, owner, name, pr.base);
    if (headSha === null || baseSha === null) throw new HubError('uma das branches do pull request não existe mais');

    let sha = headSha;
    if (!isAncestor(fs, dir, baseSha, headSha)) {
      const ctx = contextOf(fs, dir);
      const ancestor = mergeBase(fs, dir, baseSha, headSha);
      const outcome = mergeFiles(
        fs,
        dir,
        filesOf(fs, dir, ancestor),
        filesOf(fs, dir, baseSha),
        filesOf(fs, dir, headSha),
        `#${number}`,
      );
      sha = writeCommit(
        ctx,
        outcome.files,
        [baseSha, headSha],
        `Merge pull request #${number} de ${owner}/${pr.head}\n\n${pr.title}`,
        identityOf(me),
        Date.now(),
      );
    }
    writeRef(fs, dir, `refs/heads/${pr.base}`, sha);
    pr.state = 'merged';
    pr.mergedSha = sha;
    return sha;
  });
}
