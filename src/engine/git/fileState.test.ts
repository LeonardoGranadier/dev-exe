import { describe, expect, it } from 'vitest';
import { VirtualFS } from '../fs/VirtualFS';
import { GitRepository } from './GitRepository';
import { fileGitState } from './fileState';

const ROOT = '/home/dev/app';
const FILE = `${ROOT}/a.txt`;

function repoWithFile(content = 'base\n') {
  const fs = new VirtualFS();
  fs.mkdir(ROOT, { recursive: true });
  const repo = GitRepository.init(fs, ROOT);
  fs.writeFile(FILE, content);
  return { fs, repo };
}

describe('fileGitState', () => {
  it('arquivo novo fora do índice aparece como não rastreado', () => {
    const { fs } = repoWithFile();
    expect(fileGitState(fs, FILE)).toBe('untracked');
  });

  it('arquivo adicionado mas não commitado aparece como modificado', () => {
    const { fs, repo } = repoWithFile();
    repo.add([FILE]);
    expect(fileGitState(fs, FILE)).toBe('modified');
  });

  it('arquivo commitado sem edição aparece como commitado', () => {
    const { fs, repo } = repoWithFile();
    repo.add([FILE]);
    repo.commit('inicial');
    expect(fileGitState(fs, FILE)).toBe('committed');
  });

  it('edição depois do commit aparece como modificado', () => {
    const { fs, repo } = repoWithFile();
    repo.add([FILE]);
    repo.commit('inicial');
    fs.writeFile(FILE, 'outro\n');
    expect(fileGitState(fs, FILE)).toBe('modified');
  });

  it('arquivo com conflito de merge aparece como em conflito', () => {
    const { fs, repo } = repoWithFile();
    repo.add([FILE]);
    repo.commit('base');
    repo.createBranch('outra');
    fs.writeFile(FILE, 'da main\n');
    repo.add([FILE]);
    repo.commit('main');
    repo.switchTo('outra');
    fs.writeFile(FILE, 'da outra\n');
    repo.add([FILE]);
    repo.commit('outra');
    repo.switchTo('main');
    expect(repo.merge('outra').kind).toBe('conflict');
    expect(fileGitState(fs, FILE)).toBe('conflict');
  });

  it('fora de um repositório não há estado', () => {
    const fs = new VirtualFS();
    fs.mkdir('/home/dev', { recursive: true });
    fs.writeFile('/home/dev/solto.txt', 'x');
    expect(fileGitState(fs, '/home/dev/solto.txt')).toBeNull();
  });

  it('arquivos dentro de .git não têm estado', () => {
    const { fs } = repoWithFile();
    expect(fileGitState(fs, `${ROOT}/.git/HEAD`)).toBeNull();
  });
});
