import type { Mission } from '../../engine/types';
import { openProject, projectPath } from './shared';
import {
  commitOnBranch,
  ensureRepo,
  isWorkingTreeClean,
  switchIfClean,
  writeIfMissing,
} from './scenario';

const CAFE_DOC = projectPath('docs/cafe.txt');
const CAFE_CONTENT = 'Receita da equipe: café coado às 9h, sem açúcar e com vista para o servidor.\n';
const CAFE_MESSAGE = 'Adiciona receita do café';
const SUDO_DOC = projectPath('docs/sudo.md');
const SUDO_CONTENT = 'Servidor com sudo liberado para o deploy da release.\n';
const SUDO_MESSAGE = 'Conserta sudo do servidor';

export const SECRET_MISSIONS: Mission[] = [
  {
    id: 'secret-cafe',
    chapter: 1,
    title: 'A receita secreta do café',
    secret: true,
    unlockedBy: 'c1-m5-primeira-alteracao',
    briefing: [
      {
        from: 'Helena',
        role: 'Product Owner',
        text: 'Alguém deixou uma receita de café na pasta docs. Ela é a melhor parte da equipe, então vale versionar.',
      },
      {
        from: 'Caio',
        role: 'Desenvolvedor pleno',
        text: 'Versione docs/cafe.txt com um commit cuja mensagem seja "Adiciona receita do café". Não esqueça de deixar a árvore limpa.',
      },
    ],
    objectives: [
      {
        id: 'receita-commitada',
        text: 'Commite docs/cafe.txt na main com a mensagem "Adiciona receita do café"',
        check: (ctx) => {
          const repo = openProject(ctx.fs);
          if (repo === null) return false;
          return repo
            .log({ rev: 'main', limit: 100 })
            .some((commit) => commit.message === CAFE_MESSAGE);
        },
      },
      {
        id: 'arvore-limpa',
        text: 'Termine na main com a árvore de trabalho limpa',
        check: (ctx) => {
          const repo = openProject(ctx.fs);
          return repo !== null && repo.currentBranch() === 'main' && isWorkingTreeClean(repo);
        },
      },
    ],
    hints: [
      'git add docs/cafe.txt prepara a receita para o commit.',
      'git commit -m "Adiciona receita do café" registra a receita.',
      'git status confirma que nada ficou pendente.',
    ],
    xp: 40,
    setup: (fs) => {
      const repo = ensureRepo(fs);
      if (repo === null) return;
      writeIfMissing(fs, CAFE_DOC, CAFE_CONTENT);
      if (repo.log({ rev: 'main', limit: 100 }).some((commit) => commit.message === CAFE_MESSAGE)) return;
      switchIfClean(fs, 'main');
    },
  },
  {
    id: 'secret-sudo-fantasma',
    chapter: 4,
    title: 'O commit fantasma do sudo',
    secret: true,
    unlockedBy: 'c4-m2-recuperar-commit',
    briefing: [
      {
        from: 'Marcos',
        role: 'DevOps',
        text: 'Alguém escreveu "Conserta sudo do servidor" e depois apagou o commit com um reset. Ninguém lembra o que era, mas o reflog ainda deve ter.',
      },
      {
        from: 'Lívia',
        role: 'Tech Lead',
        text: 'Recupere o commit com git reflog e git reset --hard. Confira se docs/sudo.md voltou.',
      },
    ],
    objectives: [
      {
        id: 'sudo-recuperado',
        text: 'Recupere o commit "Conserta sudo do servidor" na main',
        check: (ctx) => {
          const repo = openProject(ctx.fs);
          if (repo === null) return false;
          return repo
            .log({ rev: 'main', limit: 100 })
            .some((commit) => commit.message === SUDO_MESSAGE);
        },
      },
      {
        id: 'sudo-no-projeto',
        text: 'Confirme que docs/sudo.md voltou à pasta do projeto',
        check: (ctx) => ctx.fs.isFile(SUDO_DOC),
      },
    ],
    hints: [
      'git reflog mostra o hash do commit que sumiu.',
      'git reset --hard <hash> volta a main até esse commit.',
      'git log --oneline confirma a mensagem recuperada.',
    ],
    xp: 40,
    setup: (fs) => {
      const repo = ensureRepo(fs);
      if (repo === null) return;
      if (repo.reflog().some((entry) => entry.message.includes(SUDO_MESSAGE))) return;
      switchIfClean(fs, 'main');
      commitOnBranch(fs, 'main', { [SUDO_DOC]: SUDO_CONTENT }, SUDO_MESSAGE);
      const current = openProject(fs);
      if (current === null || current.currentBranch() !== 'main' || !isWorkingTreeClean(current)) return;
      if (current.log({ rev: 'main', limit: 1 })[0]?.message !== SUDO_MESSAGE) return;
      current.reset('HEAD~1', 'hard');
    },
  },
];
