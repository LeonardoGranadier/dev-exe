import type { VirtualFS } from '../../fs/VirtualFS';
import { resolvePath } from '../../fs/path';
import { GitRepository } from '../../git/GitRepository';
import { GitError } from '../../git/errors';
import type { CommandResult, ShellSession } from '../../types';
import { describeError } from './util';

export function gitOk(stdout = ''): CommandResult {
  return { stdout, stderr: '', exitCode: 0 };
}

export function gitUsage(stderr: string): CommandResult {
  return { stdout: '', stderr, exitCode: 1 };
}

export function gitFatal(stderr: string): CommandResult {
  return { stdout: '', stderr, exitCode: 128 };
}

export function gitResult(stdout: string, stderr: string, exitCode: number): CommandResult {
  return { stdout, stderr, exitCode };
}

export function runGuarded(action: () => CommandResult): CommandResult {
  try {
    return action();
  } catch (error) {
    if (error instanceof GitError) return gitFatal(error.message);
    return gitFatal(`fatal: ${describeError(error)}`);
  }
}

export function repoAt(fs: VirtualFS, session: ShellSession): GitRepository {
  return GitRepository.open(fs, session.cwd);
}

export function shortSha(sha: string): string {
  return sha.slice(0, 7);
}

export function subjectOf(message: string): string {
  return message.split('\n')[0] ?? '';
}

export function plural(count: number, singular: string, pluralForm: string): string {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

export function operandPath(session: ShellSession, operand: string): string {
  return resolvePath(session.cwd, operand);
}

export function conflictLines(paths: string[]): string[] {
  return paths.map((path) => `CONFLITO (conteúdo): Conflito de merge em ${path}`);
}

export function formatDate(timestamp: number): string {
  return `${new Date(timestamp).toISOString().replace('T', ' ').slice(0, 19)} +0000`;
}

export function diffStats(diffText: string): { files: number; insertions: number; deletions: number } {
  let files = 0;
  let insertions = 0;
  let deletions = 0;
  for (const line of diffText.split('\n')) {
    if (line.startsWith('diff --git ')) files++;
    else if (line.startsWith('+') && !line.startsWith('+++')) insertions++;
    else if (line.startsWith('-') && !line.startsWith('---')) deletions++;
  }
  return { files, insertions, deletions };
}

export function summaryLine(stats: { files: number; insertions: number; deletions: number }): string {
  const parts = [plural(stats.files, 'arquivo alterado', 'arquivos alterados')];
  if (stats.insertions > 0) parts.push(plural(stats.insertions, 'inserção (+)', 'inserções (+)'));
  if (stats.deletions > 0) parts.push(plural(stats.deletions, 'deleção (-)', 'deleções (-)'));
  return ` ${parts.join(', ')}`;
}

export function decorationsOf(repo: GitRepository): Map<string, string[]> {
  const decorations = new Map<string, string[]>();
  const add = (sha: string, name: string): void => {
    decorations.set(sha, [...(decorations.get(sha) ?? []), name]);
  };
  const head = repo.status();
  for (const branch of repo.branches()) {
    add(branch.sha, branch.current ? `HEAD -> ${branch.name}` : branch.name);
  }
  if (head.branch === null && head.headSha !== null) add(head.headSha, 'HEAD');
  for (const remote of repo.remotes()) {
    for (const branch of repo.remoteBranches(remote.name)) add(branch.sha, `${remote.name}/${branch.name}`);
  }
  return decorations;
}

export function refLabel(decorations: Map<string, string[]>, sha: string): string {
  const names = decorations.get(sha);
  return names && names.length > 0 ? ` (${names.join(', ')})` : '';
}
