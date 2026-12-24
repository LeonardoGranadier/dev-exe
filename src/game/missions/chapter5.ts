import type { Mission } from '../../engine/types';
import type { VirtualFS } from '../../engine/fs/VirtualFS';
import { fileContains, historyMessages, openProject, projectPath, REMOTE_NAME, serverRef } from './shared';
import {
  CUPONS_CONTENT,
  CUPONS_SRC,
  DESCONTO_SRC,
  FEATURE_CUPONS,
  FEATURE_DESCONTO,
  NOVIDADES_DOC,
  RELEASE_BRANCH,
  commitOnBranch,
  commitPending,
  ensureBranch,
  ensureFixedDesconto,
  ensureOrigin,
  ensureSpecsAndSource,
  ensureTaskBranch,
  isWorkingTreeClean,
  publishTeamCommit,
  switchIfClean,
  writeIfMissing,
} from './scenario';

const FEATURE_ALERTAS = 'feature/alertas';
const ARRED_SRC = projectPath('src/arredondamento.js');
const ARRED_MAIN = 'export const casasDecimais = 3;\n';
const DOC_TESTE_PROD = projectPath('docs/teste-producao.md');
const CUPONS_SPEC = projectPath('tests/cupons.spec');
const PR_REVERT_MESSAGE = 'Revert "Publica teste em produção"';
const PUBLISHED_TEST_MESSAGE = 'Publica teste em produção';
const CUPONS_SPEC_HEADER = '# Testes do cupom\n';

function ensurePullRequest(fs: VirtualFS): void {
  const path = projectPath('.git/pulls.json');
  if (fs.exists(path) || !fs.isDir(projectPath('.git'))) return;
  const pulls = [
    {
      number: 1,
      title: 'Corrige sinal do desconto',
      head: FEATURE_DESCONTO,
      base: 'main',
      body: 'Corrige a fórmula do desconto e inclui os testes.',
      state: 'open',
      url: 'https://devexe.local/loja/pull/1',
    },
  ];
  fs.writeFile(path, `${JSON.stringify(pulls, null, 2)}\n`);
}

export const CHAPTER_5_MISSIONS: Mission[] = [
  {
    id: 'c5-m1-integrar-o-pr',
    chapter: 5,
    title: 'Integrar o PR de descontos',
    briefing: [
      {
        from: 'Lívia',
        role: 'Tech Lead',
        text: 'O PR da correção de descontos está aberto há dias. Integre a feature/corrige-desconto na main com um commit de merge e publique.',
      },
      {
        from: 'Helena',
        role: 'Product Owner',
        text: 'Quero o merge do PR registrado no histórico, para o relatório de release mostrar quando a correção entrou.',
      },
    ],
    objectives: [
      {
        id: 'pr-integrado',
        text: 'Faça o merge da feature/corrige-desconto na main com commit de merge',
        check: (ctx) => {
          const repo = openProject(ctx.fs);
          if (repo === null) return false;
          const head = repo.log({ rev: 'main', limit: 1 })[0];
          return (
            head !== undefined &&
            head.parents.length === 2 &&
            head.parents[1] === repo.resolve(FEATURE_DESCONTO)
          );
        },
      },
      {
        id: 'desconto-corrigido',
        text: 'Confirme que src/desconto.js com a fórmula corrigida está na main',
        check: (ctx) => fileContains(ctx.fs, DESCONTO_SRC, /preco - preco \* percentual/),
      },
      {
        id: 'publicado-no-origin',
        text: 'Publique a main no origin (git push origin main)',
        check: (ctx) => {
          const repo = openProject(ctx.fs);
          if (repo === null) return false;
          const remote = serverRef(ctx.fs, 'main');
          return remote !== '' && remote === repo.resolve('main');
        },
      },
    ],
    hints: [
      'git merge --no-ff feature/corrige-desconto integra a branch com commit de merge.',
      'O PR aberto na etapa anterior está em .git/pulls.json, e gh pr list mostra o número.',
      'git push origin main envia o merge ao servidor.',
    ],
    xp: 115,
    setup: (fs) => {
      ensureSpecsAndSource(fs);
      const repo = ensureOrigin(fs);
      if (repo === null) return;
      ensureTaskBranch(fs);
      ensureFixedDesconto(fs);
      commitPending(fs, 'Corrige sinal do desconto');
      if (serverRef(fs, FEATURE_DESCONTO) === '' && repo.branches().some((info) => info.name === FEATURE_DESCONTO)) {
        repo.push(REMOTE_NAME, FEATURE_DESCONTO, { setUpstream: true });
      }
      ensurePullRequest(fs);
      switchIfClean(fs, 'main');
    },
  },
  {
    id: 'c5-m2-revert-em-producao',
    chapter: 5,
    title: 'Revert de uma publicação indevida',
    briefing: [
      {
        from: 'Marcos',
        role: 'DevOps',
        text: 'Alguém publicou um arquivo de teste direto no servidor. O commit já está no origin, mas não na sua main.',
      },
      {
        from: 'Lívia',
        role: 'Tech Lead',
        text: 'Traga o commit com git pull origin main e desfaça com git revert. Depois envie o revert com git push origin main.',
      },
    ],
    objectives: [
      {
        id: 'revert-feito',
        text: 'Desfaça a publicação com um commit de revert e remova docs/teste-producao.md',
        check: (ctx) => {
          const repo = openProject(ctx.fs);
          if (repo === null || ctx.fs.isFile(DOC_TESTE_PROD)) return false;
          return repo
            .log({ rev: 'main', limit: 100 })
            .some((commit) => commit.message === PR_REVERT_MESSAGE);
        },
      },
      {
        id: 'revert-publicado',
        text: 'Envie o revert ao origin e deixe o servidor igual à sua main',
        check: (ctx) => {
          const repo = openProject(ctx.fs);
          if (repo === null) return false;
          const remote = serverRef(ctx.fs, 'main');
          const head = repo.log({ rev: 'main', limit: 1 })[0];
          return (
            remote !== '' &&
            remote === repo.resolve('main') &&
            head !== undefined &&
            head.message === PR_REVERT_MESSAGE
          );
        },
      },
    ],
    hints: [
      'git pull origin main traz o commit publicado pelo time.',
      'git log --oneline mostra o hash do commit "Publica teste em produção".',
      'git revert <hash> desfaz a publicação sem apagar o histórico.',
    ],
    xp: 115,
    setup: (fs) => {
      const repo = ensureOrigin(fs);
      if (repo === null || !isWorkingTreeClean(repo)) return;
      publishTeamCommit(fs, { [DOC_TESTE_PROD]: 'Arquivo de teste publicado por engano\n' }, PUBLISHED_TEST_MESSAGE);
    },
  },
  {
    id: 'c5-m3-testes-do-cupom',
    chapter: 5,
    title: 'Testes do limite de cupons',
    briefing: [
      {
        from: 'Bianca',
        role: 'QA',
        text: 'Antes da release 1.0 precisamos de testes para o limite de cupons. Hoje o arquivo src/cupons.js nem está na main.',
      },
      {
        from: 'Rafael',
        role: 'Desenvolvedor sênior',
        text: 'Traga a feature/cupons para a main, escreva pelo menos duas linhas em tests/cupons.spec sobre cupomMaximo e rode npm test. Todos os testes precisam passar.',
      },
    ],
    objectives: [
      {
        id: 'cupons-na-main',
        text: 'Traga o src/cupons.js da feature/cupons para a main',
        check: (ctx) => {
          const repo = openProject(ctx.fs);
          if (repo === null || !ctx.fs.isFile(CUPONS_SRC)) return false;
          return historyMessages(repo, 'main').includes('Adiciona cupons de desconto');
        },
      },
      {
        id: 'testes-do-cupom',
        text: 'Escreva ao menos duas linhas em tests/cupons.spec sobre cupomMaximo',
        check: (ctx) => {
          if (!ctx.fs.isFile(CUPONS_SPEC)) return false;
          const lines = ctx.fs.readFile(CUPONS_SPEC).split('\n');
          return lines.filter((line) => line.includes('::') && line.includes('cupomMaximo')).length >= 2;
        },
      },
      {
        id: 'npm-test-verde',
        text: 'Rode npm test e deixe todos os testes passando',
        check: (ctx) => {
          const report = ctx.runTests();
          return report.total > 0 && report.failed === 0 && report.loadErrors.length === 0;
        },
      },
    ],
    hints: [
      'git merge feature/cupons traz src/cupons.js para a main.',
      'Cada linha do arquivo .spec tem o formato nome :: expressão.',
      'echo "limite :: cupomMaximo === 10" >> tests/cupons.spec acrescenta uma linha.',
    ],
    xp: 118,
    setup: (fs) => {
      commitOnBranch(fs, FEATURE_CUPONS, { [CUPONS_SRC]: CUPONS_CONTENT }, 'Adiciona cupons de desconto', 'main');
      commitOnBranch(fs, 'main', { [NOVIDADES_DOC]: 'Novidades da loja\n' }, 'Atualiza novidades da loja');
      writeIfMissing(fs, CUPONS_SPEC, CUPONS_SPEC_HEADER);
      switchIfClean(fs, 'main');
    },
  },
  {
    id: 'c5-m4-conflito-da-release',
    chapter: 5,
    title: 'Conflito entre release e main',
    briefing: [
      {
        from: 'Lívia',
        role: 'Tech Lead',
        text: 'Os dois lados mudaram casasDecimais em src/arredondamento.js. A main passa a usar 3 casas no 1.0, e a release precisa seguir essa decisão.',
      },
      {
        from: 'Marcos',
        role: 'DevOps',
        text: 'Faça o merge da release/0.9 na main com commit de merge. Resolva o conflito mantendo 3 casas e confirme com git status antes de commitar.',
      },
    ],
    objectives: [
      {
        id: 'release-mesclada',
        text: 'Faça o merge da release/0.9 na main com commit de merge',
        check: (ctx) => {
          const repo = openProject(ctx.fs);
          if (repo === null) return false;
          const head = repo.log({ rev: 'main', limit: 1 })[0];
          return (
            head !== undefined &&
            head.parents.length === 2 &&
            head.parents[1] === repo.resolve(RELEASE_BRANCH)
          );
        },
      },
      {
        id: 'conflito-resolvido',
        text: 'Resolva src/arredondamento.js com casasDecimais = 3 e sem marcas de conflito',
        check: (ctx) => {
          const repo = openProject(ctx.fs);
          if (repo === null || !isWorkingTreeClean(repo)) return false;
          return (
            fileContains(ctx.fs, ARRED_SRC, /^export const casasDecimais = 3;\s*$/m) &&
            !fileContains(ctx.fs, ARRED_SRC, /^<<<<<<< /m)
          );
        },
      },
    ],
    hints: [
      'git merge release/0.9 inicia o merge e mostra o conflito.',
      'Edite src/arredondamento.js, apague as marcas e deixe casasDecimais = 3.',
      'git add src/arredondamento.js seguido de git commit -m "Merge da release 0.9" conclui o merge.',
    ],
    xp: 118,
    setup: (fs) => {
      commitOnBranch(fs, 'main', { [ARRED_SRC]: ARRED_MAIN }, 'Ajusta casas decimais na main');
      switchIfClean(fs, 'main');
    },
  },
  {
    id: 'c5-m5-limpar-branches',
    chapter: 5,
    title: 'Limpeza das branches concluídas',
    briefing: [
      {
        from: 'Helena',
        role: 'Product Owner',
        text: 'Quero o repositório limpo antes do fechamento da sprint. Branches que já foram integradas na main não devem continuar na lista.',
      },
      {
        from: 'Lívia',
        role: 'Tech Lead',
        text: 'Use git branch -d para remover só as branches já integradas. Confira antes com git branch quais existem.',
      },
    ],
    objectives: [
      {
        id: 'branches-removidas',
        text: 'Remova feature/corrige-desconto e feature/alertas das branches locais',
        check: (ctx) => {
          const repo = openProject(ctx.fs);
          if (repo === null) return false;
          const names = repo.branches().map((info) => info.name);
          return !names.includes(FEATURE_DESCONTO) && !names.includes(FEATURE_ALERTAS);
        },
      },
      {
        id: 'alertas-na-main',
        text: 'Confirme que a feature de alertas continua no histórico da main',
        check: (ctx) => {
          const repo = openProject(ctx.fs);
          if (repo === null) return false;
          return historyMessages(repo, 'main').includes('Adiciona alertas de estoque');
        },
      },
    ],
    hints: [
      'git branch lista as branches locais.',
      'git branch -d feature/alertas remove a branch quando ela já está na main.',
      'git branch -d feature/corrige-desconto remove a outra branch integrada.',
    ],
    xp: 120,
    setup: (fs) => {
      ensureBranch(fs, FEATURE_ALERTAS, 'main');
      ensureBranch(fs, FEATURE_DESCONTO, 'main');
      switchIfClean(fs, 'main');
    },
  },
];
