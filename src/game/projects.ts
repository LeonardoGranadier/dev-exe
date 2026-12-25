import { CAREER_LEVELS } from './progression';

export interface SideProject {
  id: string;
  title: string;
  description: string;
  minLevel: number;
  missions: number;
  xp: number;
  reputation: number;
}

export interface ActiveProject {
  id: string;
  missionsLeft: number;
}

export const SIDE_PROJECTS: SideProject[] = [
  {
    id: 'blog-pessoal',
    title: 'Blog pessoal',
    description: 'Um site estático com os posts que você escreve sobre o que aprendeu no trabalho.',
    minLevel: 1,
    missions: 2,
    xp: 40,
    reputation: 1,
  },
  {
    id: 'bot-relatorios',
    title: 'Bot de relatórios',
    description: 'Um script que junta os relatórios do time toda semana.',
    minLevel: 2,
    missions: 3,
    xp: 70,
    reputation: 1,
  },
  {
    id: 'biblioteca-open-source',
    title: 'Biblioteca open source',
    description: 'Uma biblioteca pequena com testes e README, publicada no GitHub.',
    minLevel: 3,
    missions: 4,
    xp: 110,
    reputation: 2,
  },
];

export interface ProjectContext {
  level: number;
  active: ActiveProject | null;
  done: string[];
}

export function projectBlocker(project: SideProject, context: ProjectContext): string | null {
  if (context.done.includes(project.id)) return 'Você já concluiu este projeto.';
  if (context.active !== null) return 'Você já tem um projeto em andamento.';
  if (context.level < project.minLevel) {
    return `Disponível a partir de ${CAREER_LEVELS[project.minLevel - 1].title}.`;
  }
  return null;
}
