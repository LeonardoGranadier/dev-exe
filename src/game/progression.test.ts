import { describe, expect, it } from 'vitest';
import { careerFromXp, promotionBetween } from './progression';

describe('promotionBetween', () => {
  it('retorna o nível alcançado quando o XP cruza um limiar', () => {
    expect(promotionBetween(240, 260)?.title).toBe('Desenvolvedor Júnior');
  });

  it('retorna null quando o nível não muda', () => {
    expect(promotionBetween(0, 100)).toBeNull();
    expect(promotionBetween(250, 300)).toBeNull();
  });

  it('retorna o nível mais alto quando um ganho pula vários níveis', () => {
    expect(promotionBetween(0, 1800)?.title).toBe('Tech Lead');
  });

  it('fica em null no nível máximo', () => {
    expect(promotionBetween(1800, 2500)).toBeNull();
    expect(careerFromXp(2500).nextTitle).toBeNull();
  });
});
