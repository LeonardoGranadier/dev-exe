import type { ChapterId, Mission } from '../../engine/types';
import { CHAPTER_1_MISSIONS } from './chapter1';
import { CHAPTER_2_MISSIONS } from './chapter2';
import { CHAPTER_3_MISSIONS } from './chapter3';
import { CHAPTER_4_MISSIONS } from './chapter4';
import { CHAPTER_5_MISSIONS } from './chapter5';
import { CHAPTER_6_MISSIONS } from './chapter6';
import { SECRET_MISSIONS } from './secret';

export interface ChapterInfo {
  id: ChapterId;
  title: string;
  subtitle: string;
  intro: string;
  outro: string;
}

export const CAMPAIGN_MISSIONS: Mission[] = [
  ...CHAPTER_1_MISSIONS,
  ...CHAPTER_2_MISSIONS,
  ...CHAPTER_3_MISSIONS,
  ...CHAPTER_4_MISSIONS,
  ...CHAPTER_5_MISSIONS,
  ...CHAPTER_6_MISSIONS,
];

export { SECRET_MISSIONS };

export const ALL_MISSIONS: Mission[] = [...CAMPAIGN_MISSIONS, ...SECRET_MISSIONS];

export const CHAPTERS: ChapterInfo[] = [
  {
    id: 1,
    title: 'Primeiro dia na empresa',
    subtitle: 'Terminal, pastas e o primeiro commit',
    intro: 'Seja bem-vindo à Loja Ágil. Hoje você só precisa se achar no terminal e salvar o seu primeiro trabalho.',
    outro: 'Primeiro dia concluído. Amanhã o time vai te dar tarefas de verdade, em branches próprias.',
  },
  {
    id: 2,
    title: 'Desenvolvedor júnior',
    subtitle: 'Branches, correções e pull requests',
    intro: 'Chegou a hora de trabalhar em uma branch sua, corrigir um bug e abrir o seu primeiro pull request.',
    outro: 'O PR foi revisado e integrado. Agora você já sabe o caminho completo de uma mudança até o time.',
  },
  {
    id: 3,
    title: 'Desenvolvedor pleno',
    subtitle: 'Sincronização, conflitos e rebase',
    intro: 'A main andou enquanto você trabalhava. Vamos sincronizar, resolver conflitos e manter o histórico limpo.',
    outro: 'Os conflitos ficaram para trás e o histórico está organizado. O time confia em você para mudanças maiores.',
  },
  {
    id: 4,
    title: 'Desenvolvedor sênior',
    subtitle: 'Hotfixes, reflog e releases',
    intro: 'Produção está com um problema e o cliente está esperando. Você vai corrigir, recuperar o que se perdeu e publicar.',
    outro: 'Hotfix no ar e release publicada. Quando a produção pega fogo, você sabe o que fazer.',
  },
  {
    id: 5,
    title: 'Tech Lead',
    subtitle: 'Integração, reverts e limpeza do repositório',
    intro: 'Agora o time é seu. Integre o que está pendente, desfaça o que não deveria estar lá e deixe o repositório limpo.',
    outro: 'Repositório limpo, time integrado e a campanha chegando ao fim. Você foi de estagiário a Tech Lead.',
  },
  {
    id: 6,
    title: 'Operações do servidor',
    subtitle: 'Logs, backups e limpeza do deploy',
    intro: 'O servidor da loja também é sua responsabilidade. Hoje você lê os logs, guarda cópias de segurança e limpa o que um deploy antigo deixou para trás.',
    outro: 'Logs lidos, backup feito e o deploy limpo. Você já mexe nos arquivos do servidor sem medo de perder nada.',
  },
];

export function getMission(id: string): Mission | undefined {
  return ALL_MISSIONS.find((mission) => mission.id === id);
}

function chapterMissions(mission: Mission): Mission[] {
  return CAMPAIGN_MISSIONS.filter((m) => m.chapter === mission.chapter);
}

export function isChapterStart(mission: Mission): boolean {
  return chapterMissions(mission)[0] === mission;
}

export function isChapterEnd(mission: Mission): boolean {
  const missions = chapterMissions(mission);
  return missions[missions.length - 1] === mission;
}

export function chapterOf(mission: Mission): ChapterInfo | undefined {
  return CHAPTERS.find((chapter) => chapter.id === mission.chapter);
}
