import { CAREER_LEVELS } from './progression';

export const OFFER_MIN_REPUTATION = 3;

export interface Equipment {
  id: string;
  name: string;
  price: number;
  minLevel: number;
  description: string;
}

export const EQUIPMENT: Equipment[] = [
  {
    id: 'ssd',
    name: 'SSD 240 GB',
    price: 150,
    minLevel: 1,
    description: 'Terminal e compilações carregam bem mais rápido.',
  },
  {
    id: 'teclado-mecanico',
    name: 'Teclado mecânico',
    price: 120,
    minLevel: 1,
    description: 'Digitação mais firme nas madrugadas de deploy.',
  },
  {
    id: 'monitor-extra',
    name: 'Monitor extra',
    price: 450,
    minLevel: 2,
    description: 'Editor e terminal lado a lado, sem alternar janelas.',
  },
  {
    id: 'cadeira-ergonomica',
    name: 'Cadeira ergonômica',
    price: 700,
    minLevel: 3,
    description: 'Menos dor nas costas depois de oito horas de código.',
  },
];

const SALARY_BY_LEVEL = [300, 450, 650, 900, 1200];

export function salaryFor(level: number): number {
  const index = Math.min(Math.max(level, 1), SALARY_BY_LEVEL.length) - 1;
  return SALARY_BY_LEVEL[index];
}

export function payLevelFor(careerLevel: number, jobLevel: number): number {
  return Math.max(careerLevel, jobLevel);
}

export function jobOfferLevel(reputation: number, payLevel: number): number | null {
  if (reputation < OFFER_MIN_REPUTATION || payLevel >= CAREER_LEVELS.length) return null;
  return payLevel + 1;
}

export function formatMoney(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export interface PurchaseContext {
  owned: string[];
  money: number;
  level: number;
}

export function purchaseBlocker(item: Equipment, context: PurchaseContext): string | null {
  if (context.owned.includes(item.id)) return 'Você já tem este equipamento.';
  if (context.level < item.minLevel) {
    return `Disponível a partir de ${CAREER_LEVELS[item.minLevel - 1].title}.`;
  }
  if (context.money < item.price) return 'Saldo insuficiente.';
  return null;
}
