export type GameEvent =
  | { type: 'command'; name: string; sub?: string; exitCode: number }
  | { type: 'mission-complete'; missionId: string; usedHints: boolean }
  | { type: 'campaign-complete' };

export interface Achievement {
  id: string;
  title: string;
  description: string;
  xp: number;
  when: (event: GameEvent) => boolean;
}

const ok = (event: GameEvent, name: string, sub?: string): boolean =>
  event.type === 'command' &&
  event.exitCode === 0 &&
  event.name === name &&
  (sub === undefined || event.sub === sub);

const missionDone = (id: string) => (event: GameEvent) =>
  event.type === 'mission-complete' && event.missionId === id;

export const ACHIEVEMENTS: Achievement[] = [
  {
    id: 'primeiro-comando',
    title: 'Primeiro comando',
    description: 'Executou um comando com sucesso no terminal.',
    xp: 10,
    when: (e) => e.type === 'command' && e.exitCode === 0,
  },
  {
    id: 'explorador',
    title: 'Explorador',
    description: 'Navegou entre diretórios com cd.',
    xp: 10,
    when: (e) => ok(e, 'cd'),
  },
  {
    id: 'primeiro-repositorio',
    title: 'Repositório à vista',
    description: 'Inicializou um repositório Git.',
    xp: 20,
    when: (e) => ok(e, 'git', 'init'),
  },
  {
    id: 'primeiro-commit',
    title: 'Ponto de salvamento',
    description: 'Fez o primeiro commit.',
    xp: 25,
    when: (e) => ok(e, 'git', 'commit'),
  },
  {
    id: 'primeira-branch',
    title: 'Galho novo',
    description: 'Criou ou trocou de branch.',
    xp: 20,
    when: (e) => ok(e, 'git', 'switch') || ok(e, 'git', 'checkout') || ok(e, 'git', 'branch'),
  },
  {
    id: 'testes-verdes',
    title: 'Tudo verde',
    description: 'Rodou npm test com todos os testes passando.',
    xp: 25,
    when: (e) => ok(e, 'npm', 'test'),
  },
  {
    id: 'pr-aberto',
    title: 'Pull request aberto',
    description: 'Abriu o primeiro pull request.',
    xp: 40,
    when: (e) => ok(e, 'gh', 'pr'),
  },
  {
    id: 'rebase-sem-medo',
    title: 'Rebase sem medo',
    description: 'Concluiu um rebase.',
    xp: 40,
    when: (e) => ok(e, 'git', 'rebase'),
  },
  {
    id: 'sudo-curioso',
    title: 'Curiosidade perigosa',
    description: 'Tentou usar sudo. Ainda não é hora.',
    xp: 5,
    when: (e) => e.type === 'command' && e.name === 'sudo',
  },
  {
    id: 'conflito-resolvido',
    title: 'Paz entre branches',
    description: 'Resolveu um conflito de merge.',
    xp: 50,
    when: missionDone('c3-m2-conflito-no-frete'),
  },
  {
    id: 'reflog-salvou',
    title: 'Reflog salvou o dia',
    description: 'Recuperou um commit perdido.',
    xp: 60,
    when: missionDone('c4-m2-recuperar-commit'),
  },
  {
    id: 'sem-muletas',
    title: 'Sem muletas',
    description: 'Concluiu uma missão sem pedir dicas.',
    xp: 30,
    when: (e) => e.type === 'mission-complete' && !e.usedHints,
  },
  {
    id: 'capitulo-1',
    title: 'Primeiro dia concluído',
    description: 'Terminou o capítulo 1.',
    xp: 30,
    when: missionDone('c1-m5-primeira-alteracao'),
  },
  {
    id: 'capitulo-2',
    title: 'Júnior de verdade',
    description: 'Terminou o capítulo 2.',
    xp: 40,
    when: missionDone('c2-m5-pull-request'),
  },
  {
    id: 'capitulo-3',
    title: 'Pleno no time',
    description: 'Terminou o capítulo 3.',
    xp: 50,
    when: missionDone('c3-m5-revert-do-rascunho'),
  },
  {
    id: 'capitulo-4',
    title: 'Sênior de plantão',
    description: 'Terminou o capítulo 4.',
    xp: 60,
    when: missionDone('c4-m5-publicar-release'),
  },
  {
    id: 'capitulo-5',
    title: 'Líder técnico',
    description: 'Terminou o capítulo 5.',
    xp: 80,
    when: missionDone('c5-m5-limpar-branches'),
  },
  {
    id: 'cafe-secreto',
    title: 'Café de verdade',
    description: 'Descobriu a receita secreta do café.',
    xp: 50,
    when: missionDone('secret-cafe'),
  },
  {
    id: 'fantasma-sudo',
    title: 'Caça-fantasmas',
    description: 'Encontrou o commit fantasma do sudo.',
    xp: 50,
    when: missionDone('secret-sudo-fantasma'),
  },
  {
    id: 'tech-lead',
    title: 'Tech Lead',
    description: 'Concluiu a campanha inteira.',
    xp: 100,
    when: (e) => e.type === 'campaign-complete',
  },
];

export function getAchievement(id: string): Achievement | undefined {
  return ACHIEVEMENTS.find((a) => a.id === id);
}
