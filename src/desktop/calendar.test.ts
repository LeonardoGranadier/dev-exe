import { describe, expect, it } from 'vitest';
import { formatClock, formatShortDate } from './calendar';

describe('calendar formatting', () => {
  it('formats the clock with two-digit hours and minutes', () => {
    expect(formatClock(new Date(2015, 2, 2, 9, 5))).toBe('09:05');
    expect(formatClock(new Date(2015, 2, 2, 23, 59))).toBe('23:59');
  });

  it('formats the short date as dd/mm/yyyy', () => {
    expect(formatShortDate(new Date(2015, 0, 7))).toBe('07/01/2015');
    expect(formatShortDate(new Date(2018, 11, 31))).toBe('31/12/2018');
  });
});
