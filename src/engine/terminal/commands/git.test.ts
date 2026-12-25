import { describe, expect, it } from 'vitest';
import { VirtualFS } from '../../fs/VirtualFS';
import { cloneRepository, seedRemoteRepository } from '../../git/bare';
import type { ShellSession } from '../../types';
import { Shell } from '../Shell';
import { createAllCommands } from './index';
import { readPullRequests } from './git';

const APP = '/home/dev/app';
const OTHER = '/home/dev/outra';
const REMOTE = '/srv/remote/app.git';

function setup() {
  const fs = new VirtualFS();
  fs.mkdir(APP, { recursive: true });
  const session: ShellSession = { cwd: APP, history: [] };
  const shell = new Shell(createAllCommands());
  const run = (line: string) => shell.execute(line, fs, session);
  const runIn = (cwd: string, line: string) => shell.execute(line, fs, { cwd, history: [] });
  return { fs, session, run, runIn };
}

function setupRepo() {
  const env = setup();
  env.run('git init');
  env.run('echo um > a.txt');
  env.run('git add .');
  env.run('git commit -m "primeiro commit"');
  return env;
}

function setupClone() {
  const env = setup();
  seedRemoteRepository(env.fs, REMOTE, { 'README.md': 'remoto\n' }, 'inicial');
  cloneRepository(env.fs, REMOTE, APP);
  return env;
}

function commitShas(log: string): string[] {
  return [...log.matchAll(/^commit ([0-9a-f]{40})/gm)].map((match) => match[1]);
}

describe('git: init, status, add e commit', () => {
  it('git init cria o repositório e informa o caminho do .git', () => {
    const { run, fs } = setup();
    const result = run('git init');
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toBe(`Repositório Git vazio inicializado em ${APP}/.git/`);
    expect(fs.isFile(`${APP}/.git/HEAD`)).toBe(true);
  });

  it('git status em repositório novo indica que não há commits', () => {
    const { run } = setup();
    run('git init');
    const result = run('git status');
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('Na branch main');
    expect(result.stdout).toContain('Nenhum commit ainda');
  });

  it('git status lista arquivos não rastreados', () => {
    const { run } = setup();
    run('git init');
    run('echo oi > novo.txt');
    expect(run('git status').stdout).toContain('novo.txt');
  });

  it('comandos git fora de um repositório falham com exitCode 128', () => {
    const { run } = setup();
    const result = run('git status');
    expect(result.exitCode).toBe(128);
    expect(result.stderr).toContain('fatal: not a git repository');
  });

  it('git add e commit mostram a branch, o hash curto e o resumo das alterações', () => {
    const { run } = setup();
    run('git init');
    run('echo um > a.txt');
    run('git add a.txt');
    const result = run('git commit -m "primeiro commit"');
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toMatch(/^\[main [0-9a-f]{7}\] primeiro commit/);
    expect(result.stdout).toContain('1 arquivo alterado, 1 inserção (+)');
  });

  it('git commit sem mensagem falha com exitCode 1', () => {
    const { run } = setupRepo();
    run('echo dois > b.txt');
    run('git add b.txt');
    const result = run('git commit');
    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain('mensagem de commit vazia');
  });

  it('git commit sem nada preparado informa árvore limpa', () => {
    const { run } = setupRepo();
    const result = run('git commit -m "vazio"');
    expect(result.exitCode).toBe(1);
    expect(result.stdout).toContain('nada a submeter, árvore de trabalho limpa');
  });

  it('git commit -am inclui alterações de arquivos já rastreados', () => {
    const { run } = setupRepo();
    run('echo dois > a.txt');
    const result = run('git commit -am "atualiza"');
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('atualiza');
  });

  it('subcomando desconhecido retorna a mensagem padrão do git', () => {
    const { run } = setup();
    const result = run('git foo');
    expect(result.exitCode).toBe(1);
    expect(result.stderr).toBe("git: 'foo' não é um comando do git. Veja 'git --help'.");
  });
});

describe('git: log, show e diff', () => {
  it('log --oneline mostra uma linha por commit com as decorações da branch', () => {
    const { run } = setupRepo();
    run('echo dois > a.txt');
    run('git commit -am "segundo"');
    const lines = run('git log --oneline').stdout.split('\n');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatch(/^[0-9a-f]{7} \(HEAD -> main\) segundo$/);
    expect(lines[1]).toMatch(/^[0-9a-f]{7} primeiro commit$/);
  });

  it('log -n limita a quantidade de commits exibidos', () => {
    const { run } = setupRepo();
    run('echo dois > a.txt');
    run('git commit -am "segundo"');
    expect(run('git log -n 1 --oneline').stdout.split('\n')).toHaveLength(1);
  });

  it('log --graph prefixa cada commit com o marcador do grafo', () => {
    const { run } = setupRepo();
    expect(run('git log --graph --oneline').stdout.startsWith('* ')).toBe(true);
  });

  it('log completo mostra autor e mensagem indentada', () => {
    const { run } = setupRepo();
    const output = run('git log').stdout;
    expect(output).toContain('Autor: ');
    expect(output).toContain('    primeiro commit');
  });

  it('show exibe o commit e o diff das alterações', () => {
    const { run } = setupRepo();
    const output = run('git show').stdout;
    expect(output).toContain('primeiro commit');
    expect(output).toContain('a.txt');
    expect(output).toContain('+um');
  });

  it('diff mostra alterações no worktree e --staged mostra as do índice', () => {
    const { run } = setupRepo();
    run('echo dois > a.txt');
    expect(run('git diff').stdout).toContain('+dois');
    expect(run('git diff --staged').stdout).toBe('');
    run('git add a.txt');
    expect(run('git diff --staged').stdout).toContain('+dois');
    expect(run('git diff').stdout).toBe('');
  });
});

describe('git: branch, switch, checkout, restore e reset', () => {
  it('branch cria e lista branches com a atual marcada', () => {
    const { run } = setupRepo();
    run('git branch feature');
    const output = run('git branch').stdout;
    expect(output).toContain('* main');
    expect(output).toContain('  feature');
  });

  it('switch -c cria e troca para a nova branch', () => {
    const { run } = setupRepo();
    const result = run('git switch -c feature');
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toBe("Mudou para uma nova branch 'feature'");
    expect(run('git branch').stdout).toContain('* feature');
  });

  it('switch para a branch atual informa que já está nela', () => {
    const { run } = setupRepo();
    const result = run('git switch main');
    expect(result.exitCode).toBe(0);
    expect(result.stderr).toBe("Já está na branch 'main'");
  });

  it('checkout -b cria a branch e troca para ela', () => {
    const { run } = setupRepo();
    run('git checkout -b correcao');
    expect(run('git branch').stdout).toContain('* correcao');
  });

  it('checkout -- restaura um arquivo modificado a partir do índice', () => {
    const { run } = setupRepo();
    run('echo alterado > a.txt');
    run('git checkout -- a.txt');
    expect(run('cat a.txt').stdout).toBe('um\n');
  });

  it('restore --staged remove o arquivo do índice sem tocar no conteúdo', () => {
    const { run } = setupRepo();
    run('echo dois > a.txt');
    run('git add a.txt');
    run('git restore --staged a.txt');
    expect(run('git diff --staged').stdout).toBe('');
    expect(run('cat a.txt').stdout).toBe('dois\n');
  });

  it('reset --hard volta a branch para um commit anterior', () => {
    const { run } = setupRepo();
    const [firstSha] = commitShas(run('git log').stdout).slice(-1);
    run('echo dois > a.txt');
    run('git commit -am "segundo"');
    const result = run(`git reset --hard ${firstSha}`);
    expect(result.exitCode).toBe(0);
    expect(run('git log --oneline').stdout.split('\n')).toHaveLength(1);
    expect(run('cat a.txt').stdout).toBe('um\n');
  });

  it('reset com caminho remove o arquivo do índice', () => {
    const { run } = setupRepo();
    run('echo dois > a.txt');
    run('git add a.txt');
    run('git reset a.txt');
    expect(run('git diff --staged').stdout).toBe('');
  });

  it('reflog registra os commits da branch', () => {
    const { run } = setupRepo();
    expect(run('git reflog').stdout).toContain('primeiro commit');
  });

  it('config grava e lê valores', () => {
    const { run } = setupRepo();
    run('git config user.name Chico');
    expect(run('git config user.name').stdout).toBe('Chico');
  });
});

describe('git: merge, stash, cherry-pick e revert', () => {
  it('merge fast-forward avança a branch atual', () => {
    const { run } = setupRepo();
    run('git switch -c feature');
    run('echo dois > b.txt');
    run('git add b.txt');
    run('git commit -m "feature"');
    run('git switch main');
    const result = run('git merge feature');
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('Fast-forward');
    expect(run('cat b.txt').stdout).toBe('dois\n');
  });

  it('merge com conflito retorna exitCode 1 e lista o arquivo', () => {
    const { run } = setupRepo();
    run('git switch -c feature');
    run('echo feature > a.txt');
    run('git commit -am "feature"');
    run('git switch main');
    run('echo main > a.txt');
    run('git commit -am "main"');
    const result = run('git merge feature');
    expect(result.exitCode).toBe(1);
    expect(result.stdout).toContain('CONFLITO (conteúdo): Conflito de merge em a.txt');
  });

  it('merge --abort desfaz um merge com conflito', () => {
    const { run } = setupRepo();
    run('git switch -c feature');
    run('echo feature > a.txt');
    run('git commit -am "feature"');
    run('git switch main');
    run('echo main > a.txt');
    run('git commit -am "main"');
    run('git merge feature');
    expect(run('git merge --abort').exitCode).toBe(0);
    expect(run('cat a.txt').stdout).toBe('main\n');
  });

  it('merge --no-ff cria um commit de merge', () => {
    const { run } = setupRepo();
    run('git switch -c feature');
    run('echo dois > b.txt');
    run('git add b.txt');
    run('git commit -m "feature"');
    run('git switch main');
    run('echo tres > c.txt');
    run('git add c.txt');
    run('git commit -m "main"');
    expect(run('git merge --no-ff feature').exitCode).toBe(0);
    expect(run('git log --oneline').stdout.split('\n')[0]).toContain('Merge');
  });

  it('stash salva as alterações e pop as devolve', () => {
    const { run } = setupRepo();
    run('echo dois > a.txt');
    expect(run('git stash').exitCode).toBe(0);
    expect(run('cat a.txt').stdout).toBe('um\n');
    expect(run('git stash list').stdout).toContain('stash@{0}');
    expect(run('git stash pop').exitCode).toBe(0);
    expect(run('cat a.txt').stdout).toBe('dois\n');
  });

  it('cherry-pick aplica um commit de outra branch', () => {
    const { run } = setupRepo();
    run('git switch -c feature');
    run('echo dois > b.txt');
    run('git add b.txt');
    run('git commit -m "traz isso"');
    const [featureSha] = commitShas(run('git log').stdout);
    run('git switch main');
    const result = run(`git cherry-pick ${featureSha}`);
    expect(result.exitCode).toBe(0);
    expect(run('cat b.txt').stdout).toBe('dois\n');
  });

  it('revert cria um commit que desfaz o anterior', () => {
    const { run } = setupRepo();
    run('echo dois > a.txt');
    run('git commit -am "muda"');
    expect(run('git revert HEAD').exitCode).toBe(0);
    expect(run('cat a.txt').stdout).toBe('um\n');
  });
});

describe('git: remotos, push, fetch e pull', () => {
  it('remote -v lista o origin usado pelo clone', () => {
    const { run } = setupClone();
    expect(run('git remote -v').stdout).toContain(`origin\t${REMOTE} (fetch)`);
  });

  it('fetch cria a referência remota origin/main', () => {
    const { run } = setupClone();
    expect(run('git fetch origin').exitCode).toBe(0);
    expect(run('git branch -a').stdout).toContain('remotes/origin/main');
  });

  it('push -u envia a branch nova e configura o upstream', () => {
    const { run } = setupClone();
    run('git switch -c feature');
    run('echo dois > b.txt');
    run('git add b.txt');
    run('git commit -m "feature"');
    const result = run('git push -u origin feature');
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain("configurado para rastrear 'origin/feature'");
  });

  it('push sem fast-forward é rejeitado e --force sobrescreve', () => {
    const { fs, run, runIn } = setupClone();
    cloneRepository(fs, REMOTE, OTHER);
    runIn(OTHER, 'echo outro > b.txt && git add b.txt && git commit -m "outro" && git push origin main');
    run('echo local > c.txt && git add c.txt && git commit -m "local"');
    const rejected = run('git push origin main');
    expect(rejected.exitCode).toBe(128);
    expect(rejected.stderr).toContain('rejected');
    expect(run('git push --force origin main').exitCode).toBe(0);
  });

  it('pull traz commits novos do remoto em fast-forward', () => {
    const { fs, run, runIn } = setupClone();
    cloneRepository(fs, REMOTE, OTHER);
    runIn(OTHER, 'echo novo > novo.txt && git add novo.txt && git commit -m "novo" && git push origin main');
    const result = run('git pull');
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('Fast-forward');
    expect(run('cat novo.txt').stdout).toBe('novo\n');
  });

  it('stash list vazio não mostra entradas', () => {
    const { run } = setupRepo();
    expect(run('git stash list').stdout).toBe('');
  });
});

describe('gh: pull requests simulados', () => {
  function setupPr() {
    const env = setupClone();
    env.run('git switch -c feature');
    env.run('echo dois > b.txt');
    env.run('git add b.txt');
    env.run('git commit -m "adiciona b"');
    env.run('git push -u origin feature');
    env.run('git switch main');
    env.run('echo principal > c.txt');
    env.run('git add c.txt');
    env.run('git commit -m "main avança"');
    return env;
  }

  it('pr create exige que a branch esteja no origin', () => {
    const { run } = setupClone();
    run('git switch -c feature');
    const result = run('gh pr create --title "x"');
    expect(result.exitCode).toBe(1);
    expect(result.stderr).toBe(
      "could not find head branch 'feature' on origin — envie com git push -u origin feature primeiro",
    );
  });

  it('pr create registra o pull request e mostra a url', () => {
    const { run, fs } = setupPr();
    const result = run('gh pr create --head feature --title "Adiciona b" --body "descrição"');
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toBe('Criando pull request para feature em main\nhttps://devexe.local/loja/pull/1');
    const [pr] = readPullRequests(fs, APP);
    expect(pr).toMatchObject({ number: 1, title: 'Adiciona b', head: 'feature', base: 'main', state: 'open' });
  });

  it('pr create recusa um segundo pull request aberto para a mesma branch', () => {
    const { run } = setupPr();
    run('gh pr create --head feature --title "Adiciona b"');
    expect(run('gh pr create --head feature --title "de novo"').exitCode).toBe(1);
  });

  it('pr list e pr view mostram o pull request', () => {
    const { run } = setupPr();
    run('gh pr create --head feature --title "Adiciona b"');
    expect(run('gh pr list').stdout).toContain('#1\tAdiciona b\tfeature -> main');
    expect(run('gh pr view 1').stdout).toContain('Estado: aberto');
  });

  it('pr merge integra a branch, fecha o pull request e deixa commit de merge', () => {
    const { run, fs } = setupPr();
    run('gh pr create --head feature --title "Adiciona b"');
    const result = run('gh pr merge 1');
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('Pull request #1 mesclado: Adiciona b');
    expect(run('gh pr view 1').stdout).toContain('Estado: fechado');
    expect(run('git log --oneline').stdout.split('\n')[0]).toContain('Merge');
    expect(readPullRequests(fs, APP)[0].state).toBe('closed');
  });

  it('pr merge recusa worktree com alterações não commitadas', () => {
    const { run } = setupPr();
    run('gh pr create --head feature --title "Adiciona b"');
    run('echo sujo > README.md');
    const result = run('gh pr merge 1');
    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain('alterações locais não commitadas');
  });
});

describe('git clone', () => {
  const CASA = '/home/dev/casa';

  function setupCasa() {
    const env = setup();
    env.fs.mkdir(CASA, { recursive: true });
    seedRemoteRepository(env.fs, REMOTE, { 'README.md': 'remoto\n', 'src/a.js': 'a\n' }, 'inicial');
    return env;
  }

  it('clona o remoto local para um diretório com o nome do repositório', () => {
    const { fs, runIn } = setupCasa();
    const result = runIn(CASA, `git clone ${REMOTE}`);
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toBe("Clonando em 'app'...");
    expect(fs.readFile(`${CASA}/app/README.md`)).toBe('remoto\n');
    expect(fs.readFile(`${CASA}/app/src/a.js`)).toBe('a\n');
    expect(runIn(`${CASA}/app`, 'git status').stdout).toContain('nada a submeter, árvore de trabalho limpa');
    expect(runIn(`${CASA}/app`, 'git remote -v').stdout).toContain(`origin\t${REMOTE} (fetch)`);
  });

  it('aceita o diretório de destino informado', () => {
    const { fs, runIn } = setupCasa();
    expect(runIn(CASA, `git clone ${REMOTE} loja`).exitCode).toBe(0);
    expect(fs.readFile(`${CASA}/loja/README.md`)).toBe('remoto\n');
  });

  it('recusa um destino que já tem conteúdo', () => {
    const { fs, runIn } = setupCasa();
    fs.mkdir(`${CASA}/app`, { recursive: true });
    fs.writeFile(`${CASA}/app/existente.txt`, 'x');
    const result = runIn(CASA, `git clone ${REMOTE}`);
    expect(result.exitCode).toBe(128);
    expect(result.stderr).toContain('já existe e não é um diretório vazio');
  });

  it('recusa uma origem que não é um repositório', () => {
    const { fs, runIn } = setupCasa();
    fs.mkdir('/srv/remote/vazio', { recursive: true });
    const result = runIn(CASA, 'git clone /srv/remote/vazio');
    expect(result.exitCode).toBe(128);
    expect(result.stderr).toContain('não parece ser um repositório Git');
  });

  it('sem origem mostra o uso do comando', () => {
    const { runIn } = setupCasa();
    const result = runIn(CASA, 'git clone');
    expect(result.exitCode).toBe(1);
    expect(result.stderr).toBe('uso: git clone <repositório> [<diretório>]');
  });
});

describe('git: .gitignore', () => {
  function setupIgnored() {
    const env = setupRepo();
    env.fs.writeFile(`${APP}/.gitignore`, '# logs e build\n*.log\nbuild/\n');
    env.fs.writeFile(`${APP}/erro.log`, 'falhou\n');
    env.fs.mkdir(`${APP}/build`, { recursive: true });
    env.fs.writeFile(`${APP}/build/saida.js`, 'x\n');
    env.fs.writeFile(`${APP}/novo.txt`, 'novo\n');
    return env;
  }

  it('git status não lista arquivos ignorados como não rastreados', () => {
    const { run } = setupIgnored();
    const status = run('git status').stdout;
    expect(status).toContain('.gitignore');
    expect(status).toContain('novo.txt');
    expect(status).not.toContain('erro.log');
    expect(status).not.toContain('build/saida.js');
  });

  it('git add . e git add -A não preparam arquivos ignorados', () => {
    const { run } = setupIgnored();
    expect(run('git add .').exitCode).toBe(0);
    const staged = run('git status').stdout;
    expect(staged).toContain('novo arquivo:   novo.txt');
    expect(staged).toContain('novo arquivo:   .gitignore');
    expect(staged).not.toContain('erro.log');
    expect(staged).not.toContain('build/saida.js');

    const { run: runAll } = setupIgnored();
    runAll('git add -A');
    expect(runAll('git status').stdout).not.toContain('erro.log');
  });

  it('git add de um arquivo ignorado explicitamente falha', () => {
    const { run } = setupIgnored();
    const result = run('git add erro.log');
    expect(result.exitCode).toBe(128);
    expect(result.stderr).toContain('são ignorados por um dos seus arquivos .gitignore');
    expect(result.stderr).toContain('erro.log');
    expect(run('git status').stdout).not.toContain('novo arquivo:   erro.log');
  });

  it('git commit sem nada a submeter ignora arquivos ignorados', () => {
    const { run, fs } = setupRepo();
    fs.writeFile(`${APP}/.gitignore`, '*.log\n');
    fs.writeFile(`${APP}/run.log`, 'log\n');
    run('git add .gitignore');
    run('git commit -m "ignora logs"');
    const result = run('git commit -m "vazio"');
    expect(result.exitCode).toBe(1);
    expect(result.stdout).toContain('nada a submeter, árvore de trabalho limpa');
  });

  it('arquivo já rastreado continua sendo acompanhado mesmo se um padrão o ignora', () => {
    const { run, fs } = setupRepo();
    run('echo v1 > legado.log');
    run('git add legado.log');
    run('git commit -m "log antigo"');
    fs.writeFile(`${APP}/.gitignore`, '*.log\n');
    run('echo v2 > legado.log');
    expect(run('git status').stdout).toContain('modificado:   legado.log');
  });
});
