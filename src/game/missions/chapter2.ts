import type { Mission } from '../../engine/types';
import { PROJECT_DIR } from '../../engine/fs/path';
import { readPullRequests } from '../../engine/terminal/commands/git';
import { openProject, SERVER_REMOTE, serverRef } from './shared';
import {
  DESCONTO_SPEC,
  DESCONTO_SRC,
  FEATURE_DESCONTO,
  commitPending,
  ensureFixedDesconto,
  ensureRepo,
  ensureSpecsAndSource,
  ensureTaskBranch,
  isWorkingTreeClean,
} from './scenario';
import type { GitRepository } from '../../engine/git/GitRepository';

function isTracked(repo: GitRepository, rel: string): boolean {
  const status = repo.status();
  const listed =
    status.untracked.includes(rel) ||
    status.staged.some((change) => change.path === rel) ||
    status.unstaged.some((change) => change.path === rel);
  return !listed;
}

export const CHAPTER_2_MISSIONS: Mission[] = [
  {
    id: 'c2-m1-cadastro-de-descontos',
    chapter: 2,
    title: 'Cálculo de descontos no projeto',
    briefing: [
      {
        from: 'Helena',
        role: 'Product Owner',
        text: 'A equipe de vendas precisa do cálculo de descontos no sistema. O código e os testes já foram escritos pelo time.',
      },
      {
        from: 'Lívia',
        role: 'Tech Lead',
        text: 'Versione src/desconto.js e tests/desconto.spec na main com git add e git commit. Tudo que não está no repositório fica de fora do histórico.',
      },
    ],
    objectives: [
      {
        id: 'arquivos-versionados',
        text: 'Versione src/desconto.js e tests/desconto.spec na main',
        check: (ctx) => {
          const repo = openProject(ctx.fs);
          if (repo === null || !ctx.fs.isFile(DESCONTO_SRC) || !ctx.fs.isFile(DESCONTO_SPEC)) return false;
          return (
            repo.currentBranch() === 'main' &&
            isTracked(repo, 'src/desconto.js') &&
            isTracked(repo, 'tests/desconto.spec')
          );
        },
      },
    ],
    hints: [
      'git status mostra os arquivos que ainda não foram versionados.',
      'git add src/desconto.js tests/desconto.spec prepara os dois arquivos.',
      'git commit -m "Adiciona cálculo de descontos" registra o commit na main.',
    ],
    xp: 60,
    setup: (fs) => {
      ensureSpecsAndSource(fs);
    },
  },
  {
    id: 'c2-m2-branch-da-tarefa',
    chapter: 2,
    title: 'Uma branch só para a tarefa',
    briefing: [
      {
        from: 'Lívia',
        role: 'Tech Lead',
        text: 'Ninguém desenvolve direto na main. Crie a branch feature/corrige-desconto a partir da main e troque para ela.',
      },
      {
        from: 'Rafael',
        role: 'Desenvolvedor sênior',
        text: 'Com git checkout -b você cria a branch e já entra nela. As alterações da tarefa ficam isoladas até o merge.',
      },
    ],
    objectives: [
      {
        id: 'branch-criada',
        text: 'Crie a branch feature/corrige-desconto a partir da main',
        check: (ctx) => {
          const repo = openProject(ctx.fs);
          if (repo === null) return false;
          const exists = repo.branches().some((branch) => branch.name === FEATURE_DESCONTO);
          if (!exists) return false;
          return repo.log({ rev: FEATURE_DESCONTO, limit: 100 }).some((commit) => commit.sha === repo.resolve('main'));
        },
      },
      {
        id: 'head-na-branch',
        text: 'Deixe a branch feature/corrige-desconto como atual',
        check: (ctx) => openProject(ctx.fs)?.currentBranch() === FEATURE_DESCONTO,
      },
    ],
    hints: [
      'git checkout -b nome-da-branch cria a branch e troca para ela.',
      'git branch lista as branches e marca a atual com *.',
      'A branch é criada a partir do commit atual da main.',
    ],
    xp: 65,
    setup: (fs) => {
      ensureSpecsAndSource(fs);
      if (ensureRepo(fs) !== null) commitPending(fs, 'Adiciona cálculo de descontos');
    },
  },
  {
    id: 'c2-m3-corrigir-bug',
    chapter: 2,
    title: 'Bug no cálculo de desconto',
    briefing: [
      {
        from: 'Bianca',
        role: 'QA',
        text: 'Os testes de desconto estão falhando. Um cliente com 10% de desconto em um produto de 100 reais pagaria 110, e não 90.',
      },
      {
        from: 'Lívia',
        role: 'Tech Lead',
        text: 'A fórmula está com o sinal invertido. Corrija o arquivo na sua branch e rode npm test a partir da pasta da loja para confirmar.',
      },
    ],
    objectives: [
      {
        id: 'testes-passam',
        text: 'Corrija calcularDesconto e deixe todos os testes passando (npm test)',
        check: (ctx) => {
          const report = ctx.runTests();
          return report.total > 0 && report.failed === 0 && report.loadErrors.length === 0;
        },
      },
      {
        id: 'na-branch-da-tarefa',
        text: 'Faça a correção na branch feature/corrige-desconto',
        check: (ctx) => openProject(ctx.fs)?.currentBranch() === FEATURE_DESCONTO,
      },
    ],
    hints: [
      'O sinal da fórmula deveria ser de subtração: o preço menos o percentual do preço.',
      'echo "..." > src/desconto.js substitui o conteúdo do arquivo.',
      'npm test mostra os testes aprovados e os que falharam.',
    ],
    xp: 70,
    setup: (fs) => {
      ensureSpecsAndSource(fs);
      ensureTaskBranch(fs);
    },
  },
  {
    id: 'c2-m4-commit-e-push',
    chapter: 2,
    title: 'Commit e publicação da correção',
    briefing: [
      {
        from: 'Marcos',
        role: 'DevOps',
        text: 'Commite a correção na branch feature/corrige-desconto e publique a branch no servidor com git push -u origin feature/corrige-desconto.',
      },
      {
        from: 'Lívia',
        role: 'Tech Lead',
        text: 'O -u liga a branch local ao remoto. Assim o próximo git push e o git pull sabem para onde ir.',
      },
    ],
    objectives: [
      {
        id: 'correcao-commitada',
        text: 'Commite a correção e deixe a árvore de trabalho limpa na branch da tarefa',
        check: (ctx) => {
          const repo = openProject(ctx.fs);
          if (repo === null || repo.currentBranch() !== FEATURE_DESCONTO) return false;
          return (
            isWorkingTreeClean(repo) &&
            repo.resolve(FEATURE_DESCONTO) !== repo.resolve('main')
          );
        },
      },
      {
        id: 'branch-publicada',
        text: 'Publique a branch no servidor com o upstream configurado',
        check: (ctx) => {
          const repo = openProject(ctx.fs);
          if (repo === null) return false;
          const local = repo.resolve(FEATURE_DESCONTO);
          return (
            serverRef(ctx.fs, FEATURE_DESCONTO) === local &&
            repo.getConfig(`branch.${FEATURE_DESCONTO}.remote`) === 'origin'
          );
        },
      },
    ],
    hints: [
      'git add src/desconto.js seguido de git commit -m "Corrige sinal do desconto".',
      'git push -u origin feature/corrige-desconto publica a branch.',
      `O remoto origin aponta para ${SERVER_REMOTE}.`,
    ],
    xp: 70,
    setup: (fs) => {
      ensureSpecsAndSource(fs);
      ensureTaskBranch(fs);
      ensureFixedDesconto(fs);
    },
  },
  {
    id: 'c2-m5-pull-request',
    chapter: 2,
    title: 'Pull request para revisão',
    briefing: [
      {
        from: 'Lívia',
        role: 'Tech Lead',
        text: 'Abra um pull request da branch feature/corrige-desconto para a main. A revisão do time começa pelo PR, não pelo commit.',
      },
      {
        from: 'Helena',
        role: 'Product Owner',
        text: 'Dê um título claro ao PR, para eu conseguir acompanhar a correção sem abrir o código.',
      },
    ],
    objectives: [
      {
        id: 'pr-aberto',
        text: 'Abra o pull request de feature/corrige-desconto para a main (gh pr create)',
        check: (ctx) =>
          readPullRequests(ctx.fs, PROJECT_DIR).some(
            (pr) => pr.head === FEATURE_DESCONTO && pr.base === 'main' && pr.title.trim() !== '',
          ),
      },
    ],
    hints: [
      'gh pr create --title "..." --body "..." abre o pull request a partir da branch atual.',
      'A branch precisa estar publicada no origin antes de abrir o PR.',
      'O título deve dizer o que a mudança faz, em poucas palavras.',
    ],
    xp: 75,
    setup: (fs) => {
      ensureSpecsAndSource(fs);
      ensureTaskBranch(fs);
      ensureFixedDesconto(fs);
      commitPending(fs, 'Corrige sinal do desconto');
    },
  },
];
