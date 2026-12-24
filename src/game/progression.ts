export interface CareerLevel {
  minXp: number;
  title: string;
}

export const CAREER_LEVELS: CareerLevel[] = [
  { minXp: 0, title: 'Estagiário' },
  { minXp: 250, title: 'Desenvolvedor Júnior' },
  { minXp: 600, title: 'Desenvolvedor Pleno' },
  { minXp: 1100, title: 'Desenvolvedor Sênior' },
  { minXp: 1800, title: 'Tech Lead' },
];

export interface CareerStatus {
  level: number;
  title: string;
  nextTitle: string | null;
  nextAt: number | null;
  progress: number;
}

export function promotionBetween(xpBefore: number, xpAfter: number): CareerLevel | null {
  const before = careerFromXp(xpBefore).level;
  const after = careerFromXp(xpAfter).level;
  return after > before ? CAREER_LEVELS[after - 1] : null;
}

export function careerFromXp(xp: number): CareerStatus {
  let index = 0;
  for (let i = 0; i < CAREER_LEVELS.length; i++) {
    if (xp >= CAREER_LEVELS[i].minXp) index = i;
  }
  const current = CAREER_LEVELS[index];
  const next = CAREER_LEVELS[index + 1];
  if (!next) {
    return { level: index + 1, title: current.title, nextTitle: null, nextAt: null, progress: 1 };
  }
  const span = next.minXp - current.minXp;
  const progress = Math.min(1, Math.max(0, (xp - current.minXp) / span));
  return {
    level: index + 1,
    title: current.title,
    nextTitle: next.title,
    nextAt: next.minXp,
    progress,
  };
}
