import type { VirtualFS } from '../engine/fs/VirtualFS';
import { HubError, nextNumber, requireSession, updateRepo, type Issue } from './hub';

function findIssue(issues: Issue[], number: number): Issue {
  const issue = issues.find((item) => item.number === number);
  if (issue === undefined) throw new HubError(`não foi possível encontrar a issue #${number}`);
  return issue;
}

export function openIssue(fs: VirtualFS, owner: string, name: string, input: { title: string; body: string }): Issue {
  const me = requireSession(fs);
  const title = input.title.trim();
  if (title === '') throw new HubError('a issue precisa de um título');
  return updateRepo(fs, owner, name, (meta) => {
    const issue: Issue = {
      number: nextNumber(meta),
      title,
      body: input.body.trim(),
      author: me.username,
      state: 'open',
      createdAt: Date.now(),
      comments: [],
    };
    meta.issues = [...meta.issues, issue];
    return issue;
  });
}

export function commentOnIssue(fs: VirtualFS, owner: string, name: string, number: number, body: string): void {
  const me = requireSession(fs);
  const text = body.trim();
  if (text === '') throw new HubError('o comentário está vazio');
  updateRepo(fs, owner, name, (meta) => {
    findIssue(meta.issues, number).comments.push({ author: me.username, body: text, at: Date.now() });
  });
}

export function setIssueOpen(fs: VirtualFS, owner: string, name: string, number: number, open: boolean): void {
  const me = requireSession(fs);
  updateRepo(fs, owner, name, (meta) => {
    const issue = findIssue(meta.issues, number);
    if (me.username !== owner && me.username !== issue.author) {
      throw new HubError('só o dono do repositório ou quem abriu a issue pode mudar o estado dela');
    }
    issue.state = open ? 'open' : 'closed';
  });
}
