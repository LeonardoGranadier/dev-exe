import { describe, expect, it } from 'vitest';
import { VirtualFS } from '../engine/fs/VirtualFS';
import { hubRepoDir, remoteDirOf } from '../engine/git/hosts';
import {
  createAccount,
  createRepository,
  currentAccount,
  followersOf,
  listRepositories,
  readRepo,
  signIn,
  signOut,
  toggleFollow,
  toggleStar,
} from './hub';
import { commentOnIssue, openIssue, setIssueOpen } from './issues';

function setup() {
  const fs = new VirtualFS();
  createAccount(fs, { username: 'ana', displayName: 'Ana' });
  return fs;
}

describe('hosts', () => {
  it('mapeia a URL do GitHub simulado para o repositório no servidor', () => {
    expect(hubRepoDir('https://github.devexe.local/ana/app.git')).toBe('/srv/github/ana/app.git');
    expect(hubRepoDir('https://github.devexe.local/ana/app')).toBe('/srv/github/ana/app.git');
    expect(hubRepoDir('/srv/remote/app.git')).toBeNull();
  });

  it('mantém o caminho local quando a URL não é hospedada', () => {
    expect(remoteDirOf('/srv/remote/app.git/')).toBe('/srv/remote/app.git');
    expect(remoteDirOf('https://github.devexe.local/ana/app.git')).toBe('/srv/github/ana/app.git');
  });
});

describe('contas', () => {
  it('cria a conta e já a deixa conectada', () => {
    const fs = setup();
    expect(currentAccount(fs)?.username).toBe('ana');
  });

  it('normaliza o nome de usuário e recusa nomes inválidos', () => {
    const fs = setup();
    expect(createAccount(fs, { username: 'Bob-Dev', displayName: 'Bob' }).username).toBe('bob-dev');
    expect(() => createAccount(fs, { username: '-x', displayName: 'X' })).toThrow('nome de usuário inválido');
    expect(() => createAccount(fs, { username: 'ana', displayName: 'Outra' })).toThrow('já está em uso');
  });

  it('entra e sai da conta', () => {
    const fs = setup();
    signOut(fs);
    expect(currentAccount(fs)).toBeNull();
    signIn(fs, 'ana');
    expect(currentAccount(fs)?.username).toBe('ana');
    expect(() => signIn(fs, 'ninguem')).toThrow('não encontrada');
  });

  it('segue e deixa de seguir outra conta', () => {
    const fs = setup();
    createAccount(fs, { username: 'bob', displayName: 'Bob' });
    signIn(fs, 'ana');
    expect(toggleFollow(fs, 'bob')).toBe(true);
    expect(followersOf(fs, 'bob')).toEqual(['ana']);
    expect(toggleFollow(fs, 'bob')).toBe(false);
    expect(followersOf(fs, 'bob')).toEqual([]);
    expect(() => toggleFollow(fs, 'ana')).toThrow('não pode seguir a si mesmo');
  });
});

describe('repositórios', () => {
  it('cria repositório com descrição e visibilidade e recusa nome repetido', () => {
    const fs = setup();
    const repo = createRepository(fs, { name: 'Loja', description: ' vendas ', visibility: 'private' });
    expect(repo).toMatchObject({ owner: 'ana', name: 'loja', description: 'vendas', visibility: 'private' });
    expect(() => createRepository(fs, { name: 'loja', description: '', visibility: 'public' })).toThrow('já tem um repositório');
    expect(listRepositories(fs)).toHaveLength(1);
  });

  it('marca estrelas e alterna a marcação', () => {
    const fs = setup();
    createRepository(fs, { name: 'loja', description: '', visibility: 'public' });
    expect(toggleStar(fs, 'ana', 'loja')).toBe(true);
    expect(readRepo(fs, 'ana', 'loja')?.stars).toEqual(['ana']);
    expect(toggleStar(fs, 'ana', 'loja')).toBe(false);
    expect(readRepo(fs, 'ana', 'loja')?.stars).toEqual([]);
  });
});

describe('issues', () => {
  it('abre, comenta e fecha uma issue com numeração própria', () => {
    const fs = setup();
    createRepository(fs, { name: 'loja', description: '', visibility: 'public' });
    const issue = openIssue(fs, 'ana', 'loja', { title: 'Bug no carrinho', body: 'soma errada' });
    expect(issue).toMatchObject({ number: 1, state: 'open', author: 'ana' });
    commentOnIssue(fs, 'ana', 'loja', 1, 'confirmado');
    setIssueOpen(fs, 'ana', 'loja', 1, false);
    const stored = readRepo(fs, 'ana', 'loja');
    expect(stored?.issues[0]).toMatchObject({ state: 'closed', comments: [expect.objectContaining({ body: 'confirmado' })] });
  });

  it('recusa issue sem título', () => {
    const fs = setup();
    createRepository(fs, { name: 'loja', description: '', visibility: 'public' });
    expect(() => openIssue(fs, 'ana', 'loja', { title: '  ', body: '' })).toThrow('precisa de um título');
  });

  it('só o dono ou quem abriu a issue pode fechá-la', () => {
    const fs = setup();
    createRepository(fs, { name: 'loja', description: '', visibility: 'public' });
    openIssue(fs, 'ana', 'loja', { title: 'Bug', body: '' });
    createAccount(fs, { username: 'bob', displayName: 'Bob' });
    expect(() => setIssueOpen(fs, 'ana', 'loja', 1, false)).toThrow('só o dono do repositório ou quem abriu');
    expect(readRepo(fs, 'ana', 'loja')?.issues[0].state).toBe('open');
  });
});
