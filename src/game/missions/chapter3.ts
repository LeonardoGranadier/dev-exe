import type { Mission } from '../../engine/types';
import { fileContains, openProject, serverRef } from './shared';
import {
  CUPONS_CONTENT,
  CUPONS_SRC,
  EQUIPE_DOC,
  FEATURE_CUPONS,
  FEATURE_FRETE,
  FRETE_BASE,
  FRETE_FEATURE,
  FRETE_MAIN,
  FRETE_SPEC,
  FRETE_SPEC_CONTENT,
  FRETE_SRC,
  NOVIDADES_DOC,
  RASCUNHO_DOC,
  commitOnBranch,
  ensureFreteMerged,
  ensureOrigin,
  ensureRepo,
  isWorkingTreeClean,
  publishTeamCommit,
  switchIfClean,
} from './scenario';

export const CHAPTER_3_MISSIONS: Mission[] = [
  {
    id: 'c3-m1-sincronizar-com-o-time',
    chapter: 3,
    title: 'Sincronizar com o time',
    briefing: [
      {
        from: 'Caio',
        role: 'Desenvolvedor pleno',
        text: 'Publiquei no servidor a documentação da equipe. Na sua máquina a main ainda não tem essa mudança.',
      },
      {
        from: 'Lívia',
        role: 'Tech Lead',
        text: 'Antes de começar qualquer tarefa, traga as mudanças do origin com git pull origin main. Confira com git status que a árvore está limpa.',
      },
    ],
    objectives: [
      {
        id: 'main-sincronizada',
        text: 'Atualize a main com o que está no origin (git pull origin main)',
        check: (ctx) => {
          const repo = openProject(ctx.fs);
          const remote = serverRef(ctx.fs, 'main');
          return repo !== null && remote !== '' && repo.resolve('main') === remote;
        },
      },
      {
        id: 'equipe-no-projeto',
        text: 'Confirme que docs/equipe.md chegou na sua cópia do projeto',
        check: (ctx) => ctx.fs.isFile(EQUIPE_DOC),
      },
    ],
    hints: [
      'git pull origin main traz os commits do servidor e atualiza a main.',
      'Com a main atrás do origin, o pull faz um avanço direto, sem merge.',
      'git log --oneline mostra os commits depois do pull.',
    ],
    xp: 80,
    setup: (fs) => {
      const repo = ensureOrigin(fs);
      if (repo === null) return;
      if (!isWorkingTreeClean(repo)) return;
      publishTeamCommit(fs, { [EQUIPE_DOC]: '# Equipe da Loja Ágil\n' }, 'Documenta a equipe da loja');
    },
  },
  {
    id: 'c3-m2-conflito-no-frete',
    chapter: 3,
    title: 'Conflito na taxa de frete',
    briefing: [
      {
        from: 'Rafael',
        role: 'Desenvolvedor sênior',
        text: 'A feature/frete-expresso e a main mudaram a mesma linha de src/frete.js. O git merge vai parar no conflito.',
      },
      {
        from: 'Lívia',
        role: 'Tech Lead',
        text: 'Faça o merge da feature na main, mantenha a taxa padrão em 30 e feche o merge com um commit. As marcas <<<<<<< e >>>>>>> não podem ficar no arquivo.',
      },
    ],
    objectives: [
      {
        id: 'merge-concluido',
        text: 'Conclua o merge da feature/frete-expresso na main (dois pais no commit)',
        check: (ctx) => {
          const repo = openProject(ctx.fs);
          if (repo === null) return false;
          const head = repo.log({ rev: 'main', limit: 1 })[0];
          return (
            head !== undefined &&
            head.parents.length === 2 &&
            head.parents[1] === repo.resolve(FEATURE_FRETE)
          );
        },
      },
      {
        id: 'conflito-resolvido',
        text: 'Resolva src/frete.js com taxaExpressa = 30 e sem marcas de conflito',
        check: (ctx) => {
          const repo = openProject(ctx.fs);
          if (repo === null || !isWorkingTreeClean(repo)) return false;
          return (
            fileContains(ctx.fs, FRETE_SRC, /^export const taxaExpressa = 30;\s*$/m) &&
            !fileContains(ctx.fs, FRETE_SRC, /^<<<<<<< /m)
          );
        },
      },
    ],
    hints: [
      'git merge feature/frete-expresso inicia o merge e mostra os conflitos.',
      'Edite src/frete.js, apague as linhas <<<<<<<, ======= e >>>>>>> e deixe taxaExpressa = 30.',
      'git add src/frete.js seguido de git commit -m "Merge da feature de frete" conclui o merge.',
    ],
    xp: 85,
    setup: (fs) => {
      ensureRepo(fs);
      commitOnBranch(fs, 'main', { [FRETE_SRC]: FRETE_BASE }, 'Adiciona taxa expressa');
      commitOnBranch(
        fs,
        FEATURE_FRETE,
        { [FRETE_SRC]: FRETE_FEATURE, [FRETE_SPEC]: FRETE_SPEC_CONTENT },
        'Adiciona frete expresso',
        'main',
      );
      commitOnBranch(fs, 'main', { [FRETE_SRC]: FRETE_MAIN }, 'Ajusta taxa padrão do frete');
      switchIfClean(fs, 'main');
    },
  },
  {
    id: 'c3-m3-testes-depois-do-merge',
    chapter: 3,
    title: 'Testes depois do merge',
    briefing: [
      {
        from: 'Bianca',
        role: 'QA',
        text: 'Depois do merge, o teste da taxa expressa falhou. A feature ainda espera 25, e a main agora usa 30.',
      },
      {
        from: 'Lívia',
        role: 'Tech Lead',
        text: 'Corrija tests/frete.spec para refletir a regra de 30, commite na main e rode npm test para confirmar.',
      },
    ],
    objectives: [
      {
        id: 'spec-atualizada',
        text: 'Atualize tests/frete.spec para taxaExpressa === 30',
        check: (ctx) => fileContains(ctx.fs, FRETE_SPEC, /taxaExpressa === 30/),
      },
      {
        id: 'testes-do-frete-passam',
        text: 'Faça os testes do frete passarem (npm test)',
        check: (ctx) => {
          const report = ctx.runTests();
          const frete = report.results.filter((result) => result.file.endsWith('frete.spec'));
          return frete.length > 0 && frete.every((result) => result.passed);
        },
      },
      {
        id: 'correcao-commitada',
        text: 'Commite a correção na main e deixe a árvore limpa',
        check: (ctx) => {
          const repo = openProject(ctx.fs);
          return repo !== null && repo.currentBranch() === 'main' && isWorkingTreeClean(repo);
        },
      },
    ],
    hints: [
      'npm test mostra qual linha do arquivo de teste falhou.',
      'echo "taxa expressa :: taxaExpressa === 30" > tests/frete.spec atualiza a regra.',
      'git add tests/frete.spec seguido de git commit -m "Corrige teste da taxa expressa".',
    ],
    xp: 90,
    setup: (fs) => {
      ensureFreteMerged(fs);
    },
  },
  {
    id: 'c3-m4-rebase-dos-cupons',
    chapter: 3,
    title: 'Rebase da branch de cupons',
    briefing: [
      {
        from: 'Duda',
        role: 'Desenvolvedor pleno',
        text: 'A feature/cupons começou antes das últimas atualizações da main. Ela ainda não tem o histórico novo.',
      },
      {
        from: 'Rafael',
        role: 'Desenvolvedor sênior',
        text: 'Entre na branch e faça git rebase main. Os commits da feature são reaplicados sobre a main atual, sem criar commit de merge.',
      },
    ],
    objectives: [
      {
        id: 'cupons-sobre-a-main',
        text: 'Reaplique os commits de cupons sobre a main atual',
        check: (ctx) => {
          const repo = openProject(ctx.fs);
          if (repo === null) return false;
          const head = repo.resolve('main');
          const history = repo.log({ rev: FEATURE_CUPONS, limit: 100 });
          return (
            history.some((commit) => commit.sha === head) &&
            history.some((commit) => commit.message === 'Adiciona cupons de desconto')
          );
        },
      },
      {
        id: 'na-branch-cupons',
        text: 'Termine com a feature/cupons como branch atual e árvore limpa',
        check: (ctx) => {
          const repo = openProject(ctx.fs);
          return repo !== null && repo.currentBranch() === FEATURE_CUPONS && isWorkingTreeClean(repo);
        },
      },
    ],
    hints: [
      'git checkout feature/cupons entra na branch.',
      'git rebase main reaplica os commits da branch sobre a main atual.',
      'git log --oneline mostra se o commit da main aparece no histórico da branch.',
    ],
    xp: 95,
    setup: (fs) => {
      commitOnBranch(fs, FEATURE_CUPONS, { [CUPONS_SRC]: CUPONS_CONTENT }, 'Adiciona cupons de desconto', 'main');
      commitOnBranch(fs, 'main', { [NOVIDADES_DOC]: 'Novidades da loja\n' }, 'Atualiza novidades da loja');
      switchIfClean(fs, 'main');
    },
  },
  {
    id: 'c3-m5-revert-do-rascunho',
    chapter: 3,
    title: 'Desfazer um commit publicado',
    briefing: [
      {
        from: 'Lívia',
        role: 'Tech Lead',
        text: 'Um rascunho com dados de teste entrou na main por engano. Não apague o histórico: desfaça o commit com git revert.',
      },
      {
        from: 'Marcos',
        role: 'DevOps',
        text: 'Use git log --oneline para achar o hash do commit "Adiciona rascunho com dados de teste". O revert cria um commit novo que desfaz a mudança.',
      },
    ],
    objectives: [
      {
        id: 'rascunho-removido',
        text: 'Remova docs/rascunho.md com um commit de revert na main',
        check: (ctx) => {
          const repo = openProject(ctx.fs);
          if (repo === null || ctx.fs.isFile(RASCUNHO_DOC)) return false;
          return repo
            .log({ rev: 'main', limit: 100 })
            .some((commit) => commit.message === 'Revert "Adiciona rascunho com dados de teste"');
        },
      },
      {
        id: 'historico-preservado',
        text: 'Mantenha o commit original no histórico (sem git reset)',
        check: (ctx) => {
          const repo = openProject(ctx.fs);
          if (repo === null) return false;
          return repo
            .log({ rev: 'main', limit: 100 })
            .some((commit) => commit.message === 'Adiciona rascunho com dados de teste');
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
      'git log --oneline mostra o hash do commit do rascunho.',
      'git revert <hash> cria o commit que desfaz as mudanças.',
      'Não use git reset aqui: ele apagaria o commit do histórico compartilhado.',
    ],
    xp: 95,
    setup: (fs) => {
      commitOnBranch(fs, 'main', { [RASCUNHO_DOC]: 'Rascunho com dados de teste\n' }, 'Adiciona rascunho com dados de teste');
      switchIfClean(fs, 'main');
    },
  },
];
