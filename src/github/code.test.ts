import { describe, expect, it } from 'vitest';
import { VirtualFS } from '../engine/fs/VirtualFS';
import { createBranch } from './code';
import { createAccount, createRepository } from './hub';

function setup() {
  const fs = new VirtualFS();
  createAccount(fs, { username: 'ana', displayName: 'Ana' });
  createRepository(fs, { name: 'loja', description: '', visibility: 'public' });
  return fs;
}

describe('branches no GitHub simulado', () => {
  it('só o dono do repositório cria branches', () => {
    const fs = setup();
    createAccount(fs, { username: 'bob', displayName: 'Bob' });
    expect(() => createBranch(fs, 'ana', 'loja', 'feat', 'main')).toThrow('só o dono do repositório');
  });

  it('informa quando a branch de origem não existe', () => {
    const fs = setup();
    expect(() => createBranch(fs, 'ana', 'loja', 'feat', 'main')).toThrow('a branch main não existe');
  });
});
