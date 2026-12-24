import type { Mission } from '../../engine/types';
import { PROJECT_DIR } from '../../engine/fs/path';
import { ensureDir, ensureFile, fileContains, openProject, projectPath, SERVER_REMOTE, ensureBareRemote } from './shared';

const README = projectPath('README.md');
const LOJA_JS = projectPath('src/loja.js');
const README_CONTENT = '# Loja Ágil\n\nSistema de vendas da loja.\n';
const LOJA_JS_CONTENT = 'const nomeDaLoja = "Loja Ágil";\n';

export const CHAPTER_1_MISSIONS: Mission[] = [
  {
    id: 'c1-m1-primeiro-dia',
    chapter: 1,
    title: 'Primeiro dia na empresa',
    briefing: [
      {
        from: 'Lívia',
        role: 'Tech Lead',
        text: 'Bem-vindo à Loja Ágil! O código da loja fica na pasta loja, dentro da sua pasta pessoal.',
      },
      {
        from: 'Lívia',
        role: 'Tech Lead',
        text: 'Use ls para ver o que há por aqui e cd para entrar na pasta. Depois crie a pasta src, onde ficam os arquivos do código.',
      },
    ],
    objectives: [
      {
        id: 'entrar-na-loja',
        text: 'Entre na pasta da loja (cd loja)',
        check: (ctx) => ctx.cwd === PROJECT_DIR,
      },
      {
        id: 'criar-src',
        text: 'Crie a pasta src dentro da loja',
        check: (ctx) => ctx.fs.isDir(projectPath('src')),
      },
    ],
    hints: [
      'Use ls para listar o conteúdo da pasta atual.',
      'cd loja entra na pasta loja a partir de /home/dev.',
      'mkdir src cria a pasta src no diretório atual.',
    ],
    xp: 40,
    setup: (fs) => {
      ensureDir(fs, PROJECT_DIR);
      ensureFile(fs, README, README_CONTENT);
    },
  },
  {
    id: 'c1-m2-arquivos-do-projeto',
    chapter: 1,
    title: 'Organizando o projeto',
    briefing: [
      {
        from: 'Lívia',
        role: 'Tech Lead',
        text: 'Precisamos da pasta docs para a documentação e do arquivo src/loja.js com o nome da loja, que o time usa em todo o sistema.',
      },
      {
        from: 'Rafael',
        role: 'Desenvolvedor sênior',
        text: 'Para criar um arquivo com conteúdo, use echo com o sinal > apontando para o arquivo. Cuidado: > sobrescreve o que já existia.',
      },
    ],
    objectives: [
      {
        id: 'criar-docs',
        text: 'Crie a pasta docs dentro da loja',
        check: (ctx) => ctx.fs.isDir(projectPath('docs')),
      },
      {
        id: 'escrever-loja-js',
        text: 'Grave em src/loja.js: const nomeDaLoja = "Loja Ágil";',
        check: (ctx) => fileContains(ctx.fs, LOJA_JS, /^const nomeDaLoja = ["']Loja Ágil["'];\s*$/m),
      },
    ],
    hints: [
      'mkdir docs cria a pasta docs.',
      'echo "texto" > arquivo grava o texto no arquivo, criando-o se necessário.',
      'Use aspas para manter os espaços em "Loja Ágil".',
    ],
    xp: 45,
    setup: (fs) => {
      ensureDir(fs, PROJECT_DIR);
      ensureDir(fs, projectPath('src'));
      ensureFile(fs, README, README_CONTENT);
    },
  },
  {
    id: 'c1-m3-primeiro-commit',
    chapter: 1,
    title: 'Primeiro commit',
    briefing: [
      {
        from: 'Lívia',
        role: 'Tech Lead',
        text: 'A pasta da loja ainda não é um repositório Git. Inicialize o repositório com git init; a branch principal se chama main.',
      },
      {
        from: 'Rafael',
        role: 'Desenvolvedor sênior',
        text: 'Depois de git init, adicione os arquivos com git add e registre o estado com git commit -m "mensagem". Sem commit, o trabalho não existe para o time.',
      },
    ],
    objectives: [
      {
        id: 'repositorio-na-main',
        text: 'Inicialize o repositório Git na pasta da loja, com a branch main',
        check: (ctx) => openProject(ctx.fs)?.currentBranch() === 'main',
      },
      {
        id: 'primeiro-commit',
        text: 'Faça o primeiro commit e deixe a árvore de trabalho limpa',
        check: (ctx) => {
          const repo = openProject(ctx.fs);
          if (repo === null || repo.log().length < 1) return false;
          const status = repo.status();
          return status.staged.length === 0 && status.unstaged.length === 0 && status.untracked.length === 0;
        },
      },
    ],
    hints: [
      'git init, dentro da pasta da loja, cria o repositório.',
      'git add . prepara todos os arquivos para o commit.',
      'git commit -m "Estrutura inicial da loja" registra o commit.',
    ],
    xp: 50,
    setup: (fs) => {
      ensureDir(fs, PROJECT_DIR);
      ensureFile(fs, README, README_CONTENT);
      ensureDir(fs, projectPath('src'));
      ensureFile(fs, LOJA_JS, LOJA_JS_CONTENT);
      ensureDir(fs, projectPath('docs'));
    },
  },
  {
    id: 'c1-m4-publicar-no-servidor',
    chapter: 1,
    title: 'Publicar no servidor da equipe',
    briefing: [
      {
        from: 'Marcos',
        role: 'DevOps',
        text: 'O servidor da equipe fica em /home/dev/servidor/loja.git. Adicione-o como remoto chamado origin.',
      },
      {
        from: 'Marcos',
        role: 'DevOps',
        text: 'Envie a main com git push -u origin main. O -u liga a branch local ao remoto, e os próximos comandos ficam mais curtos.',
      },
    ],
    objectives: [
      {
        id: 'remoto-origin',
        text: 'Configure o remoto origin apontando para /home/dev/servidor/loja.git',
        check: (ctx) => {
          const repo = openProject(ctx.fs);
          if (repo === null) return false;
          return repo.remotes().some(
            (remote) => remote.name === 'origin' && remote.url.replace(/\/+$/, '') === SERVER_REMOTE,
          );
        },
      },
      {
        id: 'main-publicada',
        text: 'Publique a main no servidor (git push -u origin main)',
        check: (ctx) => {
          const repo = openProject(ctx.fs);
          if (repo === null) return false;
          const serverMain = ctx.fs.isFile(`${SERVER_REMOTE}/refs/heads/main`)
            ? ctx.fs.readFile(`${SERVER_REMOTE}/refs/heads/main`).trim()
            : '';
          return serverMain !== '' && serverMain === repo.resolve('main');
        },
      },
      {
        id: 'upstream-configurado',
        text: 'Deixe a main ligada ao origin como upstream',
        check: (ctx) => openProject(ctx.fs)?.getConfig('branch.main.remote') === 'origin',
      },
    ],
    hints: [
      'git remote add origin /home/dev/servidor/loja.git cadastra o remoto.',
      'git push -u origin main envia a main e configura o upstream.',
      'Use git remotes para conferir os remotos cadastrados.',
    ],
    xp: 55,
    setup: (fs) => {
      ensureBareRemote(fs, SERVER_REMOTE);
    },
  },
  {
    id: 'c1-m5-primeira-alteracao',
    chapter: 1,
    title: 'Primeira alteração registrada',
    briefing: [
      {
        from: 'Lívia',
        role: 'Tech Lead',
        text: 'O README ainda não explica como rodar o projeto. Adicione a seção "## Como rodar" no final do arquivo.',
      },
      {
        from: 'Rafael',
        role: 'Desenvolvedor sênior',
        text: 'Use echo com >> para acrescentar texto ao final. Depois, confira com git status o que mudou antes de commitar.',
      },
    ],
    objectives: [
      {
        id: 'readme-atualizado',
        text: 'Acrescente a seção "## Como rodar" ao README.md',
        check: (ctx) => fileContains(ctx.fs, README, /^## Como rodar\s*$/m),
      },
      {
        id: 'alteracao-commitada',
        text: 'Commite a alteração e deixe a árvore de trabalho limpa',
        check: (ctx) => {
          const repo = openProject(ctx.fs);
          if (repo === null || repo.log().length < 2) return false;
          const status = repo.status();
          return status.staged.length === 0 && status.unstaged.length === 0 && status.untracked.length === 0;
        },
      },
    ],
    hints: [
      'echo "## Como rodar" >> README.md acrescenta a linha ao final do arquivo.',
      'git status mostra os arquivos modificados antes do commit.',
      'git add README.md seguido de git commit -m "..." registra a alteração.',
    ],
    xp: 60,
    setup: (fs) => {
      ensureDir(fs, PROJECT_DIR);
      ensureFile(fs, README, README_CONTENT);
    },
  },
];
