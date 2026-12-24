import { describe, expect, it } from 'vitest';
import { VirtualFS } from '../fs/VirtualFS';
import { cloneRepository, createBareRepository, seedRemoteRepository } from './bare';
import { GitRepository } from './GitRepository';
import { readRef } from './store';

const REMOTE = '/srv/remote/loja.git';
const TARGET = '/home/dev/loja';

describe('createBareRepository', () => {
  it('cria HEAD apontando para a branch informada e o diretório de objetos', () => {
    const fs = new VirtualFS();
    createBareRepository(fs, REMOTE, { initialBranch: 'trunk' });
    expect(fs.readFile(`${REMOTE}/HEAD`)).toBe('ref: refs/heads/trunk\n');
    expect(fs.isDir(`${REMOTE}/objects`)).toBe(true);
  });

  it('rejeita nomes de branch inválidos', () => {
    const fs = new VirtualFS();
    expect(() => createBareRepository(fs, REMOTE, { initialBranch: 'a..b' })).toThrow();
  });
});

describe('seedRemoteRepository', () => {
  it('grava o primeiro commit na branch padrão e devolve o sha', () => {
    const fs = new VirtualFS();
    const sha = seedRemoteRepository(fs, REMOTE, { 'README.md': 'oi\n' }, 'inicial', { now: () => 1 });
    expect(readRef(fs, REMOTE, 'refs/heads/main')).toBe(sha);
    expect(sha).toMatch(/^[0-9a-f]{40}$/);
  });
});

describe('cloneRepository', () => {
  it('copia os arquivos do remoto, configura origin e o upstream da branch', () => {
    const fs = new VirtualFS();
    seedRemoteRepository(fs, REMOTE, { 'README.md': 'oi\n', 'src/a.js': 'a\n' }, 'inicial');
    cloneRepository(fs, REMOTE, TARGET);

    expect(fs.readFile(`${TARGET}/README.md`)).toBe('oi\n');
    expect(fs.readFile(`${TARGET}/src/a.js`)).toBe('a\n');

    const repo = GitRepository.open(fs, TARGET);
    expect(repo.currentBranch()).toBe('main');
    expect(repo.remotes()).toEqual([{ name: 'origin', url: REMOTE }]);
    expect(repo.getConfig('branch.main.remote')).toBe('origin');
    expect(repo.getConfig('branch.main.merge')).toBe('refs/heads/main');
    expect(repo.status().staged).toEqual([]);
  });

  it('recusa um remoto que não é um repositório', () => {
    const fs = new VirtualFS();
    fs.mkdir('/srv/remote/vazio', { recursive: true });
    expect(() => cloneRepository(fs, '/srv/remote/vazio', TARGET)).toThrow(/does not appear to be a git repository/);
  });

  it('recusa um destino que já tem conteúdo', () => {
    const fs = new VirtualFS();
    seedRemoteRepository(fs, REMOTE, { 'README.md': 'oi\n' }, 'inicial');
    fs.mkdir(TARGET, { recursive: true });
    fs.writeFile(`${TARGET}/existente.txt`, 'x');
    expect(() => cloneRepository(fs, REMOTE, TARGET)).toThrow(/already exists and is not an empty directory/);
  });
});
