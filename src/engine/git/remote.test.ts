import { describe, expect, it } from 'vitest';
import { VirtualFS } from '../fs/VirtualFS';
import { GitRepository } from './GitRepository';

function makeBare(fs: VirtualFS, path: string): void {
  fs.mkdir(`${path}/objects`, { recursive: true });
  fs.mkdir(`${path}/refs/heads`, { recursive: true });
  fs.writeFile(`${path}/HEAD`, 'ref: refs/heads/main\n');
}

function save(fs: VirtualFS, repo: GitRepository, path: string, content: string, message: string): string {
  fs.writeFile(path, content);
  repo.add([path]);
  return repo.commit(message);
}

function setup(): { fs: VirtualFS; a: GitRepository; b: GitRepository } {
  const fs = new VirtualFS();
  makeBare(fs, '/remote.git');
  let time = 1_700_000_000;
  const now = () => (time += 60);
  const a = GitRepository.init(fs, '/a', { now });
  const b = GitRepository.init(fs, '/b', { now });
  a.addRemote('origin', '/remote.git');
  b.addRemote('origin', '/remote.git');
  return { fs, a, b };
}

describe('remotes: fetch, push, pull', () => {
  it('push para o remoto bare, fetch e pull em outro repositório', () => {
    const { fs, a, b } = setup();
    fs.writeFile('/a/a.txt', 'a1\n');
    a.add(['/a/a.txt']);
    const a1 = a.commit('a1');
    a.push('origin', 'main', { setUpstream: true });
    expect(fs.readFile('/remote.git/refs/heads/main').trim()).toBe(a1);
    expect(a.getConfig('branch.main.remote')).toBe('origin');
    expect(a.remotes()).toEqual([{ name: 'origin', url: '/remote.git' }]);

    expect(b.fetch()).toEqual({ updated: [{ ref: 'origin/main', from: null, to: a1 }] });
    expect(b.resolve('origin/main')).toBe(a1);
    expect(b.remoteBranches('origin')).toEqual([{ name: 'main', sha: a1 }]);
    expect(b.pull()).toEqual({ kind: 'fast-forward', conflicts: [] });
    expect(fs.readFile('/b/a.txt')).toBe('a1\n');
    expect(b.currentBranch()).toBe('main');
  });

  it('push não fast-forward é rejeitado e pull + push depois passam', () => {
    const { fs, a, b } = setup();
    save(fs, a, '/a/a.txt', 'a1\n', 'a1');
    a.push('origin', 'main');
    b.fetch();
    b.pull();

    save(fs, a, '/a/a.txt', 'a2\n', 'a2');
    a.push('origin', 'main');
    const a2 = a.resolve('main');

    save(fs, b, '/b/b.txt', 'b2\n', 'b2');
    expect(() => b.push('origin', 'main')).toThrow('non-fast-forward');
    expect(fs.readFile('/remote.git/refs/heads/main').trim()).toBe(a2);

    expect(b.pull()).toEqual({ kind: 'merge-commit', conflicts: [] });
    expect(fs.readFile('/b/a.txt')).toBe('a2\n');
    expect(fs.readFile('/b/b.txt')).toBe('b2\n');
    b.push('origin', 'main');
    expect(fs.readFile('/remote.git/refs/heads/main').trim()).toBe(b.resolve('main'));
  });

  it('push forçado sobrescreve o remoto', () => {
    const { fs, a, b } = setup();
    save(fs, a, '/a/a.txt', 'a1\n', 'a1');
    a.push('origin', 'main');
    b.fetch();
    b.pull();
    save(fs, a, '/a/a.txt', 'a2\n', 'a2');
    a.push('origin', 'main');
    save(fs, b, '/b/b.txt', 'b2\n', 'b2');
    b.push('origin', 'main', { force: true });
    expect(fs.readFile('/remote.git/refs/heads/main').trim()).toBe(b.resolve('main'));
  });

  it('remoto inexistente lança erro', () => {
    const { b } = setup();
    expect(() => b.fetch('nope')).toThrow("'nope' does not appear to be a git repository");
  });
});
