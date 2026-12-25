import { describe, expect, it } from 'vitest';
import { CAMPAIGN_MISSIONS, CHAPTERS, chapterOf, isChapterEnd, isChapterStart, SECRET_MISSIONS } from './index';

describe('capítulos', () => {
  it('cada capítulo tem abertura e fechamento', () => {
    for (const chapter of CHAPTERS) {
      expect(chapter.intro.length).toBeGreaterThan(0);
      expect(chapter.outro.length).toBeGreaterThan(0);
    }
  });

  it('a primeira e a última missão de cada capítulo marcam início e fim', () => {
    for (const chapter of CHAPTERS) {
      const missions = CAMPAIGN_MISSIONS.filter((m) => m.chapter === chapter.id);
      expect(missions.length).toBeGreaterThan(1);
      expect(isChapterStart(missions[0])).toBe(true);
      expect(isChapterEnd(missions[missions.length - 1])).toBe(true);
      expect(isChapterStart(missions[1])).toBe(false);
      expect(isChapterEnd(missions[0])).toBe(false);
    }
  });

  it('chapterOf devolve as informações do capítulo da missão', () => {
    expect(chapterOf(CAMPAIGN_MISSIONS[0])?.id).toBe(1);
    expect(chapterOf(CAMPAIGN_MISSIONS[CAMPAIGN_MISSIONS.length - 1])?.id).toBe(6);
  });

  it('missões secretas não são campanha', () => {
    expect(SECRET_MISSIONS.every((m) => !CAMPAIGN_MISSIONS.includes(m))).toBe(true);
  });
});
