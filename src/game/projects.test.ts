import { describe, expect, it } from 'vitest';
import { CAREER_LEVELS } from './progression';
import { projectBlocker, SIDE_PROJECTS } from './projects';

const blog = SIDE_PROJECTS[0];
const bot = SIDE_PROJECTS[1];

describe('projectBlocker', () => {
  it('libera um projeto cujo cargo mínimo já foi atingido', () => {
    expect(projectBlocker(blog, { level: 1, active: null, done: [] })).toBeNull();
  });

  it('bloqueia projeto que exige cargo mais alto', () => {
    expect(projectBlocker(bot, { level: 1, active: null, done: [] })).toBe(
      `Disponível a partir de ${CAREER_LEVELS[1].title}.`,
    );
  });

  it('bloqueia quando já existe outro projeto em andamento', () => {
    expect(projectBlocker(blog, { level: 1, active: { id: bot.id, missionsLeft: 2 }, done: [] })).toBe(
      'Você já tem um projeto em andamento.',
    );
  });

  it('bloqueia projeto já concluído', () => {
    expect(projectBlocker(blog, { level: 3, active: null, done: [blog.id] })).toBe('Você já concluiu este projeto.');
  });
});

describe('SIDE_PROJECTS', () => {
  it('tem ids únicos e cargos mínimos que existem na carreira', () => {
    const ids = SIDE_PROJECTS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const project of SIDE_PROJECTS) {
      expect(project.minLevel).toBeGreaterThanOrEqual(1);
      expect(project.minLevel).toBeLessThanOrEqual(CAREER_LEVELS.length);
      expect(project.missions).toBeGreaterThan(0);
    }
  });
});
