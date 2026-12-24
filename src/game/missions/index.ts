import type { ChapterId, Mission } from '../../engine/types';
import { CHAPTER_1_MISSIONS } from './chapter1';
import { CHAPTER_2_MISSIONS } from './chapter2';
import { CHAPTER_3_MISSIONS } from './chapter3';
import { CHAPTER_4_MISSIONS } from './chapter4';
import { CHAPTER_5_MISSIONS } from './chapter5';
import { SECRET_MISSIONS } from './secret';

export interface ChapterInfo {
  id: ChapterId;
  title: string;
  subtitle: string;
}

export const CAMPAIGN_MISSIONS: Mission[] = [
  ...CHAPTER_1_MISSIONS,
  ...CHAPTER_2_MISSIONS,
  ...CHAPTER_3_MISSIONS,
  ...CHAPTER_4_MISSIONS,
  ...CHAPTER_5_MISSIONS,
];

export { SECRET_MISSIONS };

export const ALL_MISSIONS: Mission[] = [...CAMPAIGN_MISSIONS, ...SECRET_MISSIONS];

export const CHAPTERS: ChapterInfo[] = [
  { id: 1, title: 'Primeiro dia na empresa', subtitle: 'Terminal, pastas e o primeiro commit' },
  { id: 2, title: 'Desenvolvedor júnior', subtitle: 'Branches, correções e pull requests' },
  { id: 3, title: 'Desenvolvedor pleno', subtitle: 'Sincronização, conflitos e rebase' },
  { id: 4, title: 'Desenvolvedor sênior', subtitle: 'Hotfixes, reflog e releases' },
  { id: 5, title: 'Tech Lead', subtitle: 'Integração, reverts e limpeza do repositório' },
];

export function getMission(id: string): Mission | undefined {
  return ALL_MISSIONS.find((mission) => mission.id === id);
}
