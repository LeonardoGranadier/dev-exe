import { describe, expect, it } from 'vitest';
import { VirtualFS } from '../fs/VirtualFS';
import { GitError } from './errors';
import { GitRepository } from './GitRepository';

function setup(): { fs: VirtualFS; repo: GitRepository } {
  const fs = new VirtualFS();
  let time = 1_700_000_000;
  const repo = GitRepository.init(fs, '/proj', { now: () => (time += 60) });
  return { fs, repo };
}

function write(fs: VirtualFS, path: string, content: string): void {
  fs.mkdir(path.slice(0, path.lastIndexOf('/')), { recursive: true });
  fs.writeFile(path, content);
}

function save(fs: VirtualFS, repo: GitRepository, name: string, content: string, message: string): string {
  write(fs, `/proj/${name}`, content);
  repo.add([`/proj/${name}`]);
  return repo.commit(message);
}

describe('init, add, commit, log, status', () => {
  it('registra arquivo novo, faz commit e volta ao estado limpo', () => {
    const { fs, repo } = setup();
    write(fs, '/proj/a.txt', 'hello\n');
    expect(repo.status().untracked).toEqual(['a.txt']);
    repo.add(['/proj/a.txt']);
    expect(repo.status().staged).toEqual([{ path: 'a.txt', kind: 'new' }]);
    const sha = repo.commit('first');
    expect(repo.log()[0]).toMatchObject({ sha, message: 'first', parents: [], author: 'Dev <dev@devexe.local>' });
    expect(repo.status()).toMatchObject({ branch: 'main', headSha: sha, staged: [], unstaged: [], untracked: [] });
  });

  it('usa user.name e user.email configurados como autor', () => {
    const { fs, repo } = setup();
    repo.setConfig('user.name', 'Ana');
    repo.setConfig('user.email', 'ana@x.dev');
    expect(repo.getConfig('user.name')).toBe('Ana');
    save(fs, repo, 'a.txt', 'x\n', 'c1');
    expect(repo.log()[0].author).toBe('Ana <ana@x.dev>');
  });

  it('recusa commit sem nada staged', () => {
    const { fs, repo } = setup();
    expect(() => repo.commit('vazio')).toThrow(GitError);
    expect(() => repo.commit('vazio')).toThrow('nothing to commit, working tree clean');
    write(fs, '/proj/a.txt', 'x\n');
    expect(() => repo.commit('vazio')).toThrow('no changes added to commit');
  });

  it('add de pasta inclui os arquivos e a remoção vira deleção', () => {
    const { fs, repo } = setup();
    write(fs, '/proj/dir/x.txt', 'x\n');
    write(fs, '/proj/dir/y.txt', 'y\n');
    repo.add(['/proj/dir']);
    expect(repo.status().staged).toEqual([
      { path: 'dir/x.txt', kind: 'new' },
      { path: 'dir/y.txt', kind: 'new' },
    ]);
    repo.commit('dir');
    fs.remove('/proj/dir/x.txt');
    expect(repo.status().unstaged).toEqual([{ path: 'dir/x.txt', kind: 'deleted' }]);
    repo.add(['/proj/dir/x.txt']);
    expect(repo.status().staged).toEqual([{ path: 'dir/x.txt', kind: 'deleted' }]);
  });

  it('add de caminho inexistente lança erro de pathspec', () => {
    const { repo } = setup();
    expect(() => repo.add(['/proj/nada.txt'])).toThrow("pathspec '/proj/nada.txt' did not match");
  });

  it('unstage remove do índice sem mexer no worktree', () => {
    const { fs, repo } = setup();
    save(fs, repo, 'a.txt', 'v1\n', 'c1');
    write(fs, '/proj/a.txt', 'v2\n');
    repo.add(['/proj/a.txt']);
    repo.unstage(['/proj/a.txt']);
    expect(repo.status().staged).toEqual([]);
    expect(repo.status().unstaged).toEqual([{ path: 'a.txt', kind: 'modified' }]);
    expect(fs.readFile('/proj/a.txt')).toBe('v2\n');
  });

  it('restorePaths restaura o arquivo a partir do commit', () => {
    const { fs, repo } = setup();
    save(fs, repo, 'a.txt', 'v1\n', 'c1');
    write(fs, '/proj/a.txt', 'v2\n');
    repo.restorePaths(['/proj/a.txt'], 'HEAD');
    expect(fs.readFile('/proj/a.txt')).toBe('v1\n');
    expect(repo.status().unstaged).toEqual([]);
  });

  it('open acha a raiz subindo a partir de um subdiretório', () => {
    const { fs } = setup();
    fs.mkdir('/proj/src/deep', { recursive: true });
    expect(GitRepository.open(fs, '/proj/src/deep').root).toBe('/proj');
  });

  it('open fora de um repositório lança erro', () => {
    const fs = new VirtualFS();
    fs.mkdir('/x', { recursive: true });
    expect(() => GitRepository.open(fs, '/x')).toThrow('not a git repository');
  });

  it('init aceita initialBranch', () => {
    const fs = new VirtualFS();
    expect(GitRepository.init(fs, '/y', { initialBranch: 'trunk' }).currentBranch()).toBe('trunk');
  });
});

describe('branches, switch, resolve', () => {
  it('trocar de branch reescreve o worktree', () => {
    const { fs, repo } = setup();
    save(fs, repo, 'a.txt', 'v1\n', 'c1');
    repo.createBranch('feature');
    repo.switchTo('feature');
    save(fs, repo, 'a.txt', 'v2\n', 'c2');
    write(fs, '/proj/b.txt', 'b\n');
    repo.add(['/proj/b.txt']);
    repo.commit('c3');
    repo.switchTo('main');
    expect(fs.readFile('/proj/a.txt')).toBe('v1\n');
    expect(fs.exists('/proj/b.txt')).toBe(false);
    expect(repo.branches().map((b) => [b.name, b.current])).toEqual([
      ['feature', false],
      ['main', true],
    ]);
    repo.switchTo('feature');
    expect(fs.readFile('/proj/a.txt')).toBe('v2\n');
  });

  it('recusa trocar de branch quando haveria sobrescrita de alteração local', () => {
    const { fs, repo } = setup();
    save(fs, repo, 'a.txt', 'v1\n', 'c1');
    repo.createBranch('feature');
    repo.switchTo('feature');
    save(fs, repo, 'a.txt', 'v2\n', 'c2');
    repo.switchTo('main');
    write(fs, '/proj/a.txt', 'local\n');
    expect(() => repo.switchTo('feature')).toThrow('would be overwritten by checkout');
    expect(fs.readFile('/proj/a.txt')).toBe('local\n');
  });

  it('checkout de sha entra em modo detached', () => {
    const { fs, repo } = setup();
    const c1 = save(fs, repo, 'a.txt', 'v1\n', 'c1');
    save(fs, repo, 'a.txt', 'v2\n', 'c2');
    repo.switchTo(c1);
    expect(repo.currentBranch()).toBeNull();
    expect(repo.status()).toMatchObject({ branch: null, headSha: c1 });
    expect(fs.readFile('/proj/a.txt')).toBe('v1\n');
  });

  it('apagar branch não mesclada exige force e a branch atual nunca é apagada', () => {
    const { fs, repo } = setup();
    save(fs, repo, 'a.txt', 'v1\n', 'c1');
    repo.createBranch('feature');
    repo.switchTo('feature');
    save(fs, repo, 'b.txt', 'b\n', 'c2');
    repo.switchTo('main');
    expect(() => repo.deleteBranch('feature')).toThrow('not fully merged');
    expect(() => repo.deleteBranch('main', { force: true })).toThrow('Cannot delete branch');
    repo.deleteBranch('feature', { force: true });
    expect(repo.branches().map((b) => b.name)).toEqual(['main']);
  });

  it('renomeia a branch atual', () => {
    const { fs, repo } = setup();
    save(fs, repo, 'a.txt', 'v1\n', 'c1');
    repo.renameBranch('main', 'trunk');
    expect(repo.currentBranch()).toBe('trunk');
    expect(repo.branches().map((b) => b.name)).toEqual(['trunk']);
  });

  it('resolve HEAD~1, HEAD^, HEAD@{1}, prefixo de sha e rejeita rev inexistente', () => {
    const { fs, repo } = setup();
    const c1 = save(fs, repo, 'a.txt', 'v1\n', 'c1');
    const c2 = save(fs, repo, 'a.txt', 'v2\n', 'c2');
    expect(repo.resolve('HEAD')).toBe(c2);
    expect(repo.resolve('HEAD~1')).toBe(c1);
    expect(repo.resolve('HEAD^')).toBe(c1);
    expect(repo.resolve('HEAD@{0}')).toBe(c2);
    expect(repo.resolve('HEAD@{1}')).toBe(c1);
    expect(repo.resolve(c1.slice(0, 7))).toBe(c1);
    expect(() => repo.resolve('HEAD~5')).toThrow("ambiguous argument 'HEAD~5': unknown revision");
  });

  it('reflog registra commit e checkout com HEAD@{0} mais recente', () => {
    const { fs, repo } = setup();
    save(fs, repo, 'a.txt', 'v1\n', 'c1');
    save(fs, repo, 'a.txt', 'v2\n', 'c2');
    repo.switchTo('feature', { create: true });
    expect(repo.reflog().map((entry) => entry.action)).toEqual(['checkout', 'commit', 'commit (initial)']);
    expect(repo.reflog()[0].index).toBe(0);
  });
});

describe('reset', () => {
  function twoCommits(): { fs: VirtualFS; repo: GitRepository; c1: string } {
    const { fs, repo } = setup();
    const c1 = save(fs, repo, 'a.txt', 'v1\n', 'c1');
    write(fs, '/proj/a.txt', 'v2\n');
    write(fs, '/proj/b.txt', 'b\n');
    repo.add(['/proj/a.txt', '/proj/b.txt']);
    repo.commit('c2');
    return { fs, repo, c1 };
  }

  it('soft move a branch e mantém índice e worktree', () => {
    const { fs, repo, c1 } = twoCommits();
    repo.reset('HEAD~1', 'soft');
    expect(repo.status().headSha).toBe(c1);
    expect(repo.status().staged).toEqual([
      { path: 'a.txt', kind: 'modified' },
      { path: 'b.txt', kind: 'new' },
    ]);
    expect(fs.readFile('/proj/a.txt')).toBe('v2\n');
  });

  it('mixed limpa o índice e mantém o worktree', () => {
    const { fs, repo } = twoCommits();
    repo.reset('HEAD~1', 'mixed');
    expect(repo.status().staged).toEqual([]);
    expect(repo.status().unstaged).toEqual([{ path: 'a.txt', kind: 'modified' }]);
    expect(repo.status().untracked).toEqual(['b.txt']);
    expect(fs.readFile('/proj/a.txt')).toBe('v2\n');
  });

  it('hard reescreve o worktree e o índice', () => {
    const { fs, repo } = twoCommits();
    repo.reset('HEAD~1', 'hard');
    expect(fs.readFile('/proj/a.txt')).toBe('v1\n');
    expect(fs.exists('/proj/b.txt')).toBe(false);
    expect(repo.status()).toMatchObject({ staged: [], unstaged: [], untracked: [] });
  });
});

describe('diff', () => {
  it('sem alterações é vazio e mostra diff unificado com +/-', () => {
    const { fs, repo } = setup();
    save(fs, repo, 'a.txt', 'v1\n', 'c1');
    expect(repo.diff()).toBe('');
    write(fs, '/proj/a.txt', 'v2\n');
    const unstaged = repo.diff();
    expect(unstaged).toContain('diff --git a/a.txt b/a.txt');
    expect(unstaged).toContain('--- a/a.txt');
    expect(unstaged).toContain('+++ b/a.txt');
    expect(unstaged).toContain('-v1');
    expect(unstaged).toContain('+v2');
    repo.add(['/proj/a.txt']);
    expect(repo.diff()).toBe('');
    expect(repo.diff({ staged: true })).toContain('+v2');
    expect(repo.diff({ rev: 'HEAD' })).toContain('+v2');
  });
});

describe('stash', () => {
  it('push limpa o worktree e pop restaura as alterações', () => {
    const { fs, repo } = setup();
    save(fs, repo, 'a.txt', 'v1\n', 'c1');
    write(fs, '/proj/a.txt', 'v2\n');
    repo.stashPush('wip');
    expect(fs.readFile('/proj/a.txt')).toBe('v1\n');
    expect(repo.status()).toMatchObject({ staged: [], unstaged: [] });
    expect(repo.stashList()).toEqual([{ index: 0, message: 'wip', sha: expect.any(String) }]);
    expect(repo.reflog()[0].action).toBe('stash');
    repo.stashPop();
    expect(fs.readFile('/proj/a.txt')).toBe('v2\n');
    expect(repo.status().unstaged).toEqual([{ path: 'a.txt', kind: 'modified' }]);
    expect(repo.stashList()).toEqual([]);
  });

  it('stash mais recente sai primeiro e sem mudanças lança erro', () => {
    const { fs, repo } = setup();
    save(fs, repo, 'a.txt', 'v1\n', 'c1');
    expect(() => repo.stashPush()).toThrow('No local changes to save');
    write(fs, '/proj/a.txt', 'v2\n');
    repo.stashPush('first');
    write(fs, '/proj/a.txt', 'v3\n');
    repo.stashPush('second');
    expect(repo.stashList().map((entry) => entry.message)).toEqual(['second', 'first']);
    repo.stashPop();
    expect(fs.readFile('/proj/a.txt')).toBe('v3\n');
    expect(repo.stashList().map((entry) => entry.message)).toEqual(['first']);
    repo.stashDrop();
    expect(repo.stashList()).toEqual([]);
  });
});
