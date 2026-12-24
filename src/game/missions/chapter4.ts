import type { Mission } from '../../engine/types';
import { openProject, projectPath, serverRef } from './shared';
import {
  RELEASE_BRANCH,
  commitOnBranch,
  ensureBranch,
  ensureOrigin,
  ensureRepo,
  isWorkingTreeClean,
  switchIfClean,
} from './scenario';

const FEATURE_RELATORIO = 'feature/relatorio';
const FEATURE_ALERTAS = 'feature/alertas';
const ARRED_SRC = projectPath('src/arredondamento.js');
const ARRED_BASE = 'export const casasDecimais = 0;\n';
const ARRED_FIXED = 'export const casasDecimais = 2;\n';
const RELATORIO_DOC = projectPath('docs/relatorio.md');
const RELATORIO_SRC = projectPath('src/relatorio.js');
const ALERTAS_SRC = projectPath('src/alertas.js');
const HOTFIX_MESSAGE = 'Corrige arredondamento do frete';
const RELATORIO_MESSAGE = 'Adiciona relatório de vendas';

export const CHAPTER_4_MISSIONS: Mission[] = [
  {
    id: 'c4-m1-hotfix-com-cherry-pick',
    chapter: 4,
    title: 'Hotfix para a versão 0.9',
    briefing: [
      {
        from: 'Rafael',
        role: 'Desenvolvedor sênior',
        text: 'A versão 0.9 em produção arredonda o frete errado. A correção já está na main, mas a release ainda não tem essa mudança.',
      },
      {
        from: 'Lívia',
        role: 'Tech Lead',
        text: 'Não leve a main inteira para a release. Aplique só o commit do hotfix com git cherry-pick. A mensagem original do commit é mantida.',
      },
    ],
    objectives: [
      {
        id: 'hotfix-na-release',
        text: 'Traga o commit "Corrige arredondamento do frete" para a release/0.9',
        check: (ctx) => {
          const repo = openProject(ctx.fs);
          if (repo === null) return false;
          return repo
            .log({ rev: RELEASE_BRANCH, limit: 100 })
            .some((commit) => commit.message === HOTFIX_MESSAGE);
        },
      },
      {
        id: 'na-release',
        text: 'Termine com a release/0.9 como branch atual e árvore limpa',
        check: (ctx) => {
          const repo = openProject(ctx.fs);
          return repo !== null && repo.currentBranch() === RELEASE_BRANCH && isWorkingTreeClean(repo);
        },
      },
    ],
    hints: [
      'git log --oneline main mostra o hash do commit do hotfix.',
      'git checkout release/0.9 entra na branch de release.',
      'git cherry-pick <hash> aplica só esse commit sobre a branch atual.',
    ],
    xp: 100,
    setup: (fs) => {
      ensureRepo(fs);
      commitOnBranch(fs, 'main', { [ARRED_SRC]: ARRED_BASE }, 'Adiciona arredondamento do frete');
      ensureBranch(fs, RELEASE_BRANCH, 'main');
      commitOnBranch(fs, 'main', { [ARRED_SRC]: ARRED_FIXED }, HOTFIX_MESSAGE);
      switchIfClean(fs, 'main');
    },
  },
  {
    id: 'c4-m2-recuperar-commit',
    chapter: 4,
    title: 'Commit perdido no reset',
    briefing: [
      {
        from: 'Helena',
        role: 'Product Owner',
        text: 'O relatório de vendas sumiu da main depois de um reset feito com pressa. A equipe de vendas precisa dele de volta hoje.',
      },
      {
        from: 'Marcos',
        role: 'DevOps',
        text: 'O git reflog guarda onde o HEAD esteve, mesmo depois de um reset. Procure o commit "Adiciona relatório de vendas" e volte a main até ele.',
      },
    ],
    objectives: [
      {
        id: 'relatorio-de-volta',
        text: 'Recupere o commit "Adiciona relatório de vendas" no histórico da main',
        check: (ctx) => {
          const repo = openProject(ctx.fs);
          if (repo === null) return false;
          return repo
            .log({ rev: 'main', limit: 100 })
            .some((commit) => commit.message === RELATORIO_MESSAGE);
        },
      },
      {
        id: 'arquivo-recuperado',
        text: 'Confirme que docs/relatorio.md voltou à pasta do projeto',
        check: (ctx) => ctx.fs.isFile(RELATORIO_DOC),
      },
    ],
    hints: [
      'git reflog lista os últimos lugares onde o HEAD esteve, com os hashes.',
      'git reset --hard <hash> volta a main até o commit encontrado.',
      'git log --oneline confere se o commit voltou ao histórico.',
    ],
    xp: 105,
    setup: (fs) => {
      const repo = ensureRepo(fs);
      if (repo === null) return;
      if (repo.reflog().some((entry) => entry.message.includes(RELATORIO_MESSAGE))) return;
      switchIfClean(fs, 'main');
      commitOnBranch(fs, 'main', { [RELATORIO_DOC]: 'Relatório de vendas\n' }, RELATORIO_MESSAGE);
      const current = openProject(fs);
      if (current === null || current.currentBranch() !== 'main' || !isWorkingTreeClean(current)) return;
      if (current.log({ rev: 'main', limit: 1 })[0]?.message !== RELATORIO_MESSAGE) return;
      current.reset('HEAD~1', 'hard');
    },
  },
  {
    id: 'c4-m3-squash-antes-do-merge',
    chapter: 4,
    title: 'Um commit só para a revisão',
    briefing: [
      {
        from: 'Helena',
        role: 'Product Owner',
        text: 'Preciso de um único commit na feature de relatórios para revisar com calma. Os três commits de rascunho confundem a revisão.',
      },
      {
        from: 'Rafael',
        role: 'Desenvolvedor sênior',
        text: 'Na branch, git reset --soft main volta o histórico para a main e mantém as mudanças preparadas. Depois, um commit só com a mensagem final.',
      },
    ],
    objectives: [
      {
        id: 'um-commit-na-feature',
        text: 'Deixe a feature/relatorio com exatamente um commit em cima da main',
        check: (ctx) => {
          const repo = openProject(ctx.fs);
          if (repo === null) return false;
          const history = repo.log({ rev: FEATURE_RELATORIO, limit: 100 });
          const base = repo.resolve('main');
          const index = history.findIndex((commit) => commit.sha === base);
          return index === 1 && history[0].message === RELATORIO_MESSAGE;
        },
      },
      {
        id: 'feature-limpa',
        text: 'Termine na feature/relatorio com a árvore limpa',
        check: (ctx) => {
          const repo = openProject(ctx.fs);
          return repo !== null && repo.currentBranch() === FEATURE_RELATORIO && isWorkingTreeClean(repo);
        },
      },
    ],
    hints: [
      'git log --oneline feature/relatorio mostra os commits de rascunho.',
      'git reset --soft main move a branch para a main e mantém as mudanças.',
      'git commit -m "Adiciona relatório de vendas" cria o commit final.',
    ],
    xp: 105,
    setup: (fs) => {
      commitOnBranch(fs, FEATURE_RELATORIO, { [RELATORIO_SRC]: 'export const relatorio = 1;\n' }, 'WIP relatório 1', 'main');
      commitOnBranch(fs, FEATURE_RELATORIO, { [RELATORIO_SRC]: 'export const relatorio = 2;\n' }, 'WIP relatório 2');
      commitOnBranch(fs, FEATURE_RELATORIO, { [RELATORIO_SRC]: 'export const relatorio = 3;\n' }, 'WIP relatório 3');
      switchIfClean(fs, 'main');
    },
  },
  {
    id: 'c4-m4-merge-sem-avanco',
    chapter: 4,
    title: 'Merge que deixa rastro',
    briefing: [
      {
        from: 'Lívia',
        role: 'Tech Lead',
        text: 'Queremos que o histórico mostre quando a feature de alertas entrou na main. Um avanço direto apaga essa marca.',
      },
      {
        from: 'Rafael',
        role: 'Desenvolvedor sênior',
        text: 'Use git merge --no-ff feature/alertas. Sem a flag, o git avança a main e não cria commit de merge.',
      },
    ],
    objectives: [
      {
        id: 'merge-com-dois-pais',
        text: 'Faça o merge da feature/alertas na main com commit de merge (--no-ff)',
        check: (ctx) => {
          const repo = openProject(ctx.fs);
          if (repo === null) return false;
          const head = repo.log({ rev: 'main', limit: 1 })[0];
          return (
            head !== undefined &&
            head.parents.length === 2 &&
            head.parents[1] === repo.resolve(FEATURE_ALERTAS)
          );
        },
      },
      {
        id: 'main-limpa',
        text: 'Termine na main com a árvore limpa',
        check: (ctx) => {
          const repo = openProject(ctx.fs);
          return repo !== null && repo.currentBranch() === 'main' && isWorkingTreeClean(repo);
        },
      },
    ],
    hints: [
      'git merge --no-ff feature/alertas cria o commit de merge.',
      'Sem --no-ff, a main apenas avança até a feature.',
      'git log --oneline mostra o commit de merge no topo da main.',
    ],
    xp: 110,
    setup: (fs) => {
      commitOnBranch(fs, FEATURE_ALERTAS, { [ALERTAS_SRC]: 'export const limiteEstoque = 5;\n' }, 'Adiciona alertas de estoque', 'main');
      switchIfClean(fs, 'main');
    },
  },
  {
    id: 'c4-m5-publicar-release',
    chapter: 4,
    title: 'Publicar o release 0.9',
    briefing: [
      {
        from: 'Marcos',
        role: 'DevOps',
        text: 'A equipe de implantação precisa da release/0.9 no servidor para gerar o pacote da versão.',
      },
      {
        from: 'Lívia',
        role: 'Tech Lead',
        text: 'Publique a release com git push -u origin release/0.9. Sem o -u, a branch local não fica ligada ao remoto.',
      },
    ],
    objectives: [
      {
        id: 'release-no-servidor',
        text: 'Publique a release/0.9 no origin',
        check: (ctx) => {
          const repo = openProject(ctx.fs);
          if (repo === null) return false;
          const remote = serverRef(ctx.fs, RELEASE_BRANCH);
          return remote !== '' && remote === repo.resolve(RELEASE_BRANCH);
        },
      },
      {
        id: 'upstream-da-release',
        text: 'Ligue a release/0.9 ao origin como upstream',
        check: (ctx) => openProject(ctx.fs)?.getConfig(`branch.${RELEASE_BRANCH}.remote`) === 'origin',
      },
    ],
    hints: [
      'git push -u origin release/0.9 publica a branch e configura o upstream.',
      'O -u liga a branch local ao remoto origin.',
      'git remotes lista o origin configurado.',
    ],
    xp: 110,
    setup: (fs) => {
      ensureOrigin(fs);
    },
  },
];
