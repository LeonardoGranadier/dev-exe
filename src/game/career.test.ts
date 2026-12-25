import { describe, expect, it } from 'vitest';
import { CAREER_LEVELS } from './progression';
import { EQUIPMENT, jobOfferLevel, OFFER_MIN_REPUTATION, payLevelFor, purchaseBlocker, salaryFor } from './career';

const monitor = EQUIPMENT.find((e) => e.id === 'monitor-extra')!;
const ssd = EQUIPMENT.find((e) => e.id === 'ssd')!;

describe('salaryFor', () => {
  it('sobe com o nível de carreira', () => {
    expect(salaryFor(1)).toBeLessThan(salaryFor(2));
    expect(salaryFor(4)).toBeLessThan(salaryFor(5));
  });

  it('limita níveis fora da faixa de carreira', () => {
    expect(salaryFor(0)).toBe(salaryFor(1));
    expect(salaryFor(99)).toBe(salaryFor(CAREER_LEVELS.length));
  });
});

describe('EQUIPMENT', () => {
  it('tem ids únicos e níveis mínimos que existem na carreira', () => {
    const ids = EQUIPMENT.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const item of EQUIPMENT) {
      expect(item.minLevel).toBeGreaterThanOrEqual(1);
      expect(item.minLevel).toBeLessThanOrEqual(CAREER_LEVELS.length);
    }
  });
});

describe('purchaseBlocker', () => {
  it('libera a compra quando há nível e saldo', () => {
    expect(purchaseBlocker(ssd, { owned: [], money: ssd.price, level: 1 })).toBeNull();
  });

  it('recusa equipamento já instalado', () => {
    expect(purchaseBlocker(ssd, { owned: [ssd.id], money: 9999, level: 1 })).toBe('Você já tem este equipamento.');
  });

  it('recusa quando o nível de carreira é baixo e informa o cargo necessário', () => {
    const message = purchaseBlocker(monitor, { owned: [], money: 9999, level: 1 });
    expect(message).toContain(CAREER_LEVELS[monitor.minLevel - 1].title);
  });

  it('recusa quando o saldo não cobre o preço', () => {
    expect(purchaseBlocker(monitor, { owned: [], money: monitor.price - 1, level: monitor.minLevel })).toBe(
      'Saldo insuficiente.',
    );
  });
});

describe('ofertas de emprego', () => {
  it('paga pelo maior entre cargo de carreira e cargo aceito', () => {
    expect(payLevelFor(2, 0)).toBe(2);
    expect(payLevelFor(2, 4)).toBe(4);
  });

  it('só oferece depois da reputação mínima e sempre um cargo acima do que já é pago', () => {
    expect(jobOfferLevel(OFFER_MIN_REPUTATION - 1, 1)).toBeNull();
    expect(jobOfferLevel(OFFER_MIN_REPUTATION, 1)).toBe(2);
    expect(jobOfferLevel(OFFER_MIN_REPUTATION, 3)).toBe(4);
  });

  it('não oferece nada no cargo máximo', () => {
    expect(jobOfferLevel(99, CAREER_LEVELS.length)).toBeNull();
  });
});
