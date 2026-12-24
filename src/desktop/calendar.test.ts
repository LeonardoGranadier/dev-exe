import { describe, expect, it } from 'vitest';
import { addWorkdays, formatClock, formatShortDate, gameDate } from './calendar';

describe('calendar formatting', () => {
  it('formats the clock with two-digit hours and minutes', () => {
    expect(formatClock(new Date(2015, 2, 2, 9, 5))).toBe('09:05');
    expect(formatClock(new Date(2015, 2, 2, 23, 59))).toBe('23:59');
  });

  it('formats the short date as dd/mm/yyyy', () => {
    expect(formatShortDate(new Date(2015, 0, 7))).toBe('07/01/2015');
    expect(formatShortDate(new Date(2018, 11, 31))).toBe('31/12/2018');
  });

  it('addWorkdays pula fins de semana', () => {
    expect(formatShortDate(addWorkdays(new Date(2015, 2, 6), 1))).toBe('09/03/2015');
    expect(formatShortDate(addWorkdays(new Date(2015, 2, 2), 5))).toBe('09/03/2015');
    expect(addWorkdays(new Date(2015, 2, 2), 0).getTime()).toBe(new Date(2015, 2, 2).getTime());
  });

  it('gameDate começa em 02/03/2015 e avança por dias úteis', () => {
    expect(formatShortDate(gameDate(0))).toBe('02/03/2015');
    expect(formatShortDate(gameDate(4))).toBe('06/03/2015');
    expect(formatShortDate(gameDate(5))).toBe('09/03/2015');
  });
});
