import { describe, expect, it } from 'vitest';
import { INTERVIEW_PASS_SCORE, INTERVIEW_QUESTIONS, interviewPassed } from './interview';

describe('entrevista de emprego', () => {
  it('tem três perguntas, cada uma com uma resposta certa dentro das opções', () => {
    expect(INTERVIEW_QUESTIONS).toHaveLength(3);
    for (const question of INTERVIEW_QUESTIONS) {
      expect(question.answer).toBeGreaterThanOrEqual(0);
      expect(question.answer).toBeLessThan(question.options.length);
    }
  });

  it('aprova com pelo menos duas respostas certas', () => {
    expect(INTERVIEW_PASS_SCORE).toBe(2);
    expect(interviewPassed(0)).toBe(false);
    expect(interviewPassed(1)).toBe(false);
    expect(interviewPassed(2)).toBe(true);
    expect(interviewPassed(3)).toBe(true);
  });
});
