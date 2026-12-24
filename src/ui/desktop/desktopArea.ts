import type { Area } from '../../desktop/windowManager';

export function desktopArea(): Area {
  const el = document.querySelector<HTMLElement>('[data-desktop-area]');
  return { width: el?.clientWidth ?? 0, height: el?.clientHeight ?? 0 };
}
