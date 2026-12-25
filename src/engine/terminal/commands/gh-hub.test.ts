import { describe, expect, it } from 'vitest';
import { VirtualFS } from '../../fs/VirtualFS';
import {
  branchTip,
  createAccount,
  createRepository,
  readRepo,
  repoDirOf,
  signIn,
  signOut,
} from '../../../github/hub';
import { GitRepository } from '../../git/GitRepository';
import { readCommit } from '../../git/objects';
import type { ShellSession } from '../../types';
import { Shell } from '../Shell';
import { createAllCommands } from './index';

const APP = '/home/dev/app';
const HOST = 'https://github.devexe.local';

function setup() {
  const fs = new VirtualFS();
  fs.mkdir(APP, { recursive: true });
  const session: ShellSession = { cwd: APP, history: [] };
  const shell = new Shell(createAllCommands());
  const run = (line: string) => shell.execute(line, fs, session);
  return { fs, run };
}

function setupHostedRepo() {
  const env = setup();
  createAccount(env.fs, { username: 'ana', displayName: 'Ana' });
  createRepository(env.fs, { name: 'app', description: 'loja', visibility: 'public' });
  env.run('git init');
  env.run('echo base > a.txt');
  env.run('git add .');
  env.run('git commit -m "primeiro commit"');
  env.run(`git remote add origin ${HOST}/ana/app.git`);
  return env;
}

describe('git push para o GitHub simulado', () => {
  it('recusa o envio sem conta conectada', () => {
    const { fs, run } = setupHostedRepo();
    signOut(fs);
    const result = run('git push -u origin main');
    expect(result.exitCode).toBe(128);
    expect(result.stderr).toContain('autenticação necessária');
    expect(branchTip(fs, 'ana', 'app', 'main')).toBeNull();
  });

  it('recusa enviar para o repositório de outra pessoa', () => {
    const { fs, run } = setupHostedRepo();
    createAccount(fs, { username: 'bob', displayName: 'Bob' });
    signIn(fs, 'bob');
    const result = run(`git push -u origin main`);
    expect(result.exitCode).toBe(128);
    expect(result.stderr).toContain('Permissão negada');
  });

  it('registra os commits enviados no histórico do repositório', () => {
    const { fs, run } = setupHostedRepo();
    expect(run('git push -u origin main').exitCode).toBe(0);
    const meta = readRepo(fs, 'ana', 'app');
    expect(meta?.pushes).toEqual([expect.objectContaining({ user: 'ana', branch: 'main', commits: 1 })]);
  });
});

describe('gh pr no GitHub simulado', () => {
  it('abre, revisa e mescla um pull request com merge commit', () => {
    const { fs, run } = setupHostedRepo();
    run('git push -u origin main');
    run('git checkout -b feat');
    run('echo novo > b.txt');
    run('git add .');
    run('git commit -m "adiciona b"');
    expect(run('git push -u origin feat').exitCode).toBe(0);
    run('git checkout main');
    run('echo outra > c.txt');
    run('git add .');
    run('git commit -m "adiciona c"');
    run('git push origin main');

    const created = run('gh pr create --head feat --base main --title "Adiciona b"');
    expect(created.exitCode).toBe(0);
    expect(created.stdout).toContain(`${HOST}/ana/app/pull/1`);

    const viewed = run('gh pr view 1');
    expect(viewed.stdout).toContain('Estado: aberto');
    expect(viewed.stdout).not.toContain('Conflitos');

    const selfApprove = run('gh pr review 1 --approve');
    expect(selfApprove.exitCode).toBe(128);
    expect(selfApprove.stderr).toContain('próprio pull request');

    const merged = run('gh pr merge 1');
    expect(merged.exitCode).toBe(0);
    expect(merged.stdout).toContain('mesclado');

    const meta = readRepo(fs, 'ana', 'app');
    const pr = meta?.pulls[0];
    expect(pr?.state).toBe('merged');
    const tip = branchTip(fs, 'ana', 'app', 'main');
    expect(tip).toBe(pr?.mergedSha);
    const commit = readCommit(fs, repoDirOf('ana', 'app'), tip as string);
    expect(commit.parents).toHaveLength(2);
  });

  it('informa conflitos e impede o merge', () => {
    const { fs, run } = setupHostedRepo();
    run('git push -u origin main');
    run('git checkout -b feat');
    run('echo dois > a.txt');
    run('git add .');
    run('git commit -m "muda a para dois"');
    run('git push -u origin feat');
    run('git checkout main');
    run('echo tres > a.txt');
    run('git add .');
    run('git commit -m "muda a para tres"');
    run('git push origin main');

    run('gh pr create --head feat --base main --title "Muda a"');
    expect(run('gh pr view 1').stdout).toContain('Conflitos: a.txt');
    const result = run('gh pr merge 1');
    expect(result.exitCode).toBe(128);
    expect(result.stderr).toContain('conflitos em a.txt');
    expect(readRepo(fs, 'ana', 'app')?.pulls[0].state).toBe('open');
  });

  it('aceita revisão de outra conta e recusa comentário vazio', () => {
    const { fs, run } = setupHostedRepo();
    run('git push -u origin main');
    run('git checkout -b feat');
    run('echo novo > b.txt');
    run('git add .');
    run('git commit -m "adiciona b"');
    run('git push -u origin feat');
    run('gh pr create --head feat --base main --title "Adiciona b"');

    createAccount(fs, { username: 'bob', displayName: 'Bob' });
    signIn(fs, 'bob');
    expect(run('gh pr review 1 --approve -b "ok"').exitCode).toBe(0);
    expect(run('gh pr review 1 --request-changes').exitCode).toBe(128);
    expect(run('gh pr comment 1 -b ""').exitCode).toBe(128);
    expect(readRepo(fs, 'ana', 'app')?.pulls[0].reviews).toEqual([
      expect.objectContaining({ author: 'bob', verdict: 'approved' }),
    ]);
  });
});

describe('gh repo create', () => {
  it('cria o repositório no servidor e mostra o endereço', () => {
    const { fs, run } = setup();
    createAccount(fs, { username: 'ana', displayName: 'Ana' });
    const result = run('gh repo create projeto -d "um projeto" --private');
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain(`${HOST}/ana/projeto`);
    expect(readRepo(fs, 'ana', 'projeto')).toMatchObject({ visibility: 'private', description: 'um projeto' });
  });
});

describe('git clone de repositório hospedado', () => {
  it('clona pelo endereço do GitHub simulado e mantém o endereço como origin', () => {
    const { fs, run } = setupHostedRepo();
    run('git push -u origin main');
    fs.mkdir('/home/dev/copias', { recursive: true });
    const session = { cwd: '/home/dev/copias', history: [] };
    const shell = new Shell(createAllCommands());
    const result = shell.execute(`git clone ${HOST}/ana/app.git`, fs, session);
    expect(result.exitCode).toBe(0);
    expect(fs.readFile('/home/dev/copias/app/a.txt')).toBe('base\n');
    expect(GitRepository.open(fs, '/home/dev/copias/app').remotes()).toEqual([
      { name: 'origin', url: `${HOST}/ana/app.git` },
    ]);
  });

  it('não clona repositório privado de outra pessoa', () => {
    const { fs, run } = setupHostedRepo();
    createRepository(fs, { name: 'segredo', description: '', visibility: 'private' });
    createAccount(fs, { username: 'bob', displayName: 'Bob' });
    signIn(fs, 'bob');
    const result = run(`git clone ${HOST}/ana/segredo.git`);
    expect(result.exitCode).toBe(128);
    expect(result.stderr).toContain('não encontrado');
  });
});
