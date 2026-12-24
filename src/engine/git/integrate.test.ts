import { describe, expect, it } from 'vitest';
import { VirtualFS } from '../fs/VirtualFS';
import { GitRepository } from './GitRepository';

function setup(): { fs: VirtualFS; repo: GitRepository } {
  const fs = new VirtualFS();
  let time = 1_700_000_000;
  const repo = GitRepository.init(fs, '/proj', { now: () => (time += 60) });
  return { fs, repo };
}

function save(fs: VirtualFS, repo: GitRepository, name: string, content: string, message: string): string {
  fs.mkdir('/proj', { recursive: true });
  fs.writeFile(`/proj/${name}`, content);
  repo.add([`/proj/${name}`]);
  return repo.commit(message);
}

describe('merge', () => {
  it('fast-forward move a branch para o commit alvo', () => {
    const { fs, repo } = setup();
    save(fs, repo, 'a.txt', 'a\n', 'c1');
    repo.createBranch('feature');
    repo.switchTo('feature');
    const c2 = save(fs, repo, 'b.txt', 'b\n', 'c2');
    repo.switchTo('main');
    expect(repo.merge('feature')).toEqual({ kind: 'fast-forward', conflicts: [] });
    expect(repo.resolve('HEAD')).toBe(c2);
    expect(fs.readFile('/proj/b.txt')).toBe('b\n');
  });

  it('já contido na HEAD retorna up-to-date', () => {
    const { fs, repo } = setup();
    save(fs, repo, 'a.txt', 'a\n', 'c1');
    save(fs, repo, 'a.txt', 'a2\n', 'c2');
    expect(repo.merge('HEAD~1')).toEqual({ kind: 'up-to-date', conflicts: [] });
  });

  it('merge de 3 vias sem conflito cria commit de merge com dois pais', () => {
    const { fs, repo } = setup();
    save(fs, repo, 'a.txt', 'a\n', 'c1');
    repo.createBranch('feature');
    repo.switchTo('feature');
    save(fs, repo, 'b.txt', 'b\n', 'add b');
    repo.switchTo('main');
    save(fs, repo, 'a.txt', 'a2\n', 'edit a');
    expect(repo.merge('feature')).toEqual({ kind: 'merge-commit', conflicts: [] });
    expect(repo.log()[0].parents).toHaveLength(2);
    expect(repo.log()[0].message).toBe("Merge branch 'feature'");
    expect(fs.readFile('/proj/a.txt')).toBe('a2\n');
    expect(fs.readFile('/proj/b.txt')).toBe('b\n');
    expect(repo.status()).toMatchObject({ staged: [], unstaged: [], merging: false });
  });

  it('conflito grava marcadores, bloqueia commit e mergeAbort volta ao HEAD', () => {
    const { fs, repo } = setup();
    save(fs, repo, 'a.txt', 'base\n', 'c1');
    repo.createBranch('feature');
    repo.switchTo('feature');
    save(fs, repo, 'a.txt', 'feature\n', 'feat');
    repo.switchTo('main');
    save(fs, repo, 'a.txt', 'main\n', 'main');
    expect(repo.merge('feature')).toEqual({ kind: 'conflict', conflicts: ['a.txt'] });
    expect(fs.readFile('/proj/a.txt')).toBe('<<<<<<< HEAD\nmain\n=======\nfeature\n>>>>>>> feature\n');
    expect(repo.status()).toMatchObject({ merging: true, conflicts: ['a.txt'] });
    expect(() => repo.commit('tentativa')).toThrow('unmerged files');
    repo.mergeAbort();
    expect(fs.readFile('/proj/a.txt')).toBe('main\n');
    expect(repo.status()).toMatchObject({ merging: false, conflicts: [] });
  });

  it('após resolver e fazer add, o commit fecha o merge com MERGE_HEAD como segundo pai', () => {
    const { fs, repo } = setup();
    save(fs, repo, 'a.txt', 'base\n', 'c1');
    repo.createBranch('feature');
    repo.switchTo('feature');
    const feat = save(fs, repo, 'a.txt', 'feature\n', 'feat');
    repo.switchTo('main');
    save(fs, repo, 'a.txt', 'main\n', 'main');
    repo.merge('feature');
    fs.writeFile('/proj/a.txt', 'resolvido\n');
    repo.add(['/proj/a.txt']);
    repo.commit('resolve merge');
    expect(repo.log()[0].parents[1]).toBe(feat);
    expect(repo.status()).toMatchObject({ merging: false, conflicts: [], staged: [] });
  });
});

describe('rebase', () => {
  it('rebase sem conflito reaplica os commits sobre onto', () => {
    const { fs, repo } = setup();
    save(fs, repo, 'a.txt', 'a\n', 'c1');
    repo.createBranch('feature');
    repo.switchTo('feature');
    save(fs, repo, 'b.txt', 'b\n', 'feature b');
    repo.switchTo('main');
    save(fs, repo, 'c.txt', 'c\n', 'main c');
    const mainTip = repo.resolve('main');
    repo.switchTo('feature');
    expect(repo.rebase('main')).toEqual({ kind: 'rebased', conflicts: [] });
    expect(repo.log().map((c) => c.message)).toEqual(['feature b', 'main c', 'c1']);
    expect(repo.log()[0].parents).toEqual([mainTip]);
    expect(repo.currentBranch()).toBe('feature');
    expect(fs.readFile('/proj/b.txt')).toBe('b\n');
    expect(fs.readFile('/proj/c.txt')).toBe('c\n');
  });

  it('rebase com conflito para, rebaseContinue exige resolução e termina', () => {
    const { fs, repo } = setup();
    save(fs, repo, 'a.txt', 'base\n', 'c1');
    repo.createBranch('feature');
    repo.switchTo('feature');
    save(fs, repo, 'a.txt', 'feature\n', 'feat edit');
    repo.switchTo('main');
    save(fs, repo, 'a.txt', 'main\n', 'main edit');
    repo.switchTo('feature');
    expect(repo.rebase('main')).toEqual({ kind: 'conflict', conflicts: ['a.txt'] });
    expect(repo.status()).toMatchObject({ rebasing: true, conflicts: ['a.txt'] });
    expect(() => repo.rebaseContinue()).toThrow('resolva todos os conflitos');
    fs.writeFile('/proj/a.txt', 'resolved\n');
    repo.add(['/proj/a.txt']);
    expect(repo.rebaseContinue()).toEqual({ kind: 'rebased', conflicts: [] });
    expect(repo.status()).toMatchObject({ rebasing: false, conflicts: [], branch: 'feature' });
    expect(fs.readFile('/proj/a.txt')).toBe('resolved\n');
    expect(repo.log().map((c) => c.message)).toEqual(['feat edit', 'main edit', 'c1']);
  });

  it('rebaseAbort volta a branch ao commit original', () => {
    const { fs, repo } = setup();
    save(fs, repo, 'a.txt', 'base\n', 'c1');
    repo.createBranch('feature');
    repo.switchTo('feature');
    const original = save(fs, repo, 'a.txt', 'feature\n', 'feat edit');
    repo.switchTo('main');
    save(fs, repo, 'a.txt', 'main\n', 'main edit');
    repo.switchTo('feature');
    repo.rebase('main');
    repo.rebaseAbort();
    expect(repo.currentBranch()).toBe('feature');
    expect(repo.resolve('feature')).toBe(original);
    expect(fs.readFile('/proj/a.txt')).toBe('feature\n');
    expect(repo.status().rebasing).toBe(false);
  });
});

describe('cherry-pick and revert', () => {
  it('cherry-pick aplica o commit com a mesma mensagem sobre HEAD', () => {
    const { fs, repo } = setup();
    const c1 = save(fs, repo, 'a.txt', 'a\n', 'c1');
    repo.createBranch('feature');
    repo.switchTo('feature');
    const f1 = save(fs, repo, 'b.txt', 'b\n', 'add b');
    repo.switchTo('main');
    const result = repo.cherryPick(f1);
    expect(result.kind).toBe('applied');
    expect(result.sha).toBeDefined();
    expect(repo.log()[0]).toMatchObject({ message: 'add b', parents: [c1] });
    expect(fs.readFile('/proj/b.txt')).toBe('b\n');
  });

  it('cherry-pick com conflito grava estado e o commit fecha a operação', () => {
    const { fs, repo } = setup();
    save(fs, repo, 'a.txt', 'base\n', 'c1');
    repo.createBranch('feature');
    repo.switchTo('feature');
    const f1 = save(fs, repo, 'a.txt', 'feature\n', 'feat');
    repo.switchTo('main');
    save(fs, repo, 'a.txt', 'main\n', 'main');
    expect(repo.cherryPick(f1)).toEqual({ kind: 'conflict', conflicts: ['a.txt'] });
    fs.writeFile('/proj/a.txt', 'merged\n');
    repo.add(['/proj/a.txt']);
    repo.commit('pick feat');
    expect(repo.log()[0].message).toBe('pick feat');
    expect(repo.status().conflicts).toEqual([]);
  });

  it('revert cria commit inverso com mensagem Revert "..."', () => {
    const { fs, repo } = setup();
    save(fs, repo, 'a.txt', 'a\n', 'c1');
    save(fs, repo, 'b.txt', 'b\n', 'add b');
    expect(repo.revert('HEAD')).toEqual({ kind: 'applied', sha: expect.any(String), conflicts: [] });
    expect(repo.log()[0].message).toBe('Revert "add b"');
    expect(fs.exists('/proj/b.txt')).toBe(false);
    expect(fs.readFile('/proj/a.txt')).toBe('a\n');
  });
});
