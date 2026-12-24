function pad(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatClock(date: Date): string {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function formatShortDate(date: Date): string {
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
}

export const GAME_START = new Date(2015, 2, 2);

export function addWorkdays(from: Date, workdays: number): Date {
  const date = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  let remaining = workdays;
  while (remaining > 0) {
    date.setDate(date.getDate() + 1);
    const weekday = date.getDay();
    if (weekday !== 0 && weekday !== 6) remaining--;
  }
  return date;
}

export function gameDate(workdaysElapsed: number): Date {
  return addWorkdays(GAME_START, workdaysElapsed);
}
