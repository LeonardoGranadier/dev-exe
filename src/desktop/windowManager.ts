import { appDef, type AppId } from './apps';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Area {
  width: number;
  height: number;
}

export interface WindowState extends Rect {
  appId: AppId;
  z: number;
  minimized: boolean;
  maximized: boolean;
  restore: Rect | null;
}

export interface WindowManagerState {
  windows: Partial<Record<AppId, WindowState>>;
  topZ: number;
  activeId: AppId | null;
}

export const EMPTY_WINDOWS: WindowManagerState = { windows: {}, topZ: 0, activeId: null };

const MOBILE_BREAKPOINT = 768;
const CASCADE_STEP = 28;
const CASCADE_START = 48;
const TITLE_VISIBLE = 80;
const TITLE_BAR_HEIGHT = 32;

function openWindows(state: WindowManagerState): WindowState[] {
  return Object.values(state.windows).filter((w): w is WindowState => w !== undefined);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

function fitSize(size: { width: number; height: number }, area: Area): { width: number; height: number } {
  return {
    width: Math.min(size.width, Math.max(240, area.width - 16)),
    height: Math.min(size.height, Math.max(160, area.height - 16)),
  };
}

function cascadePosition(state: WindowManagerState, area: Area, size: { width: number; height: number }): { x: number; y: number } {
  const step = openWindows(state).length * CASCADE_STEP;
  const x = CASCADE_START + step;
  const y = CASCADE_START + step;
  return {
    x: clamp(x, 0, area.width - size.width),
    y: clamp(y, 0, area.height - TITLE_BAR_HEIGHT),
  };
}

function maximizedRect(area: Area): Rect {
  return { x: 0, y: 0, width: area.width, height: area.height };
}

function focusOn(state: WindowManagerState, appId: AppId): WindowManagerState {
  const current = state.windows[appId];
  if (!current) return state;
  const topZ = state.topZ + 1;
  return {
    windows: { ...state.windows, [appId]: { ...current, z: topZ } },
    topZ,
    activeId: appId,
  };
}

function topmostVisible(state: WindowManagerState): AppId | null {
  const visible = openWindows(state).filter((w) => !w.minimized);
  if (visible.length === 0) return null;
  return visible.reduce((top, w) => (w.z > top.z ? w : top)).appId;
}

export function openWindow(state: WindowManagerState, appId: AppId, area: Area): WindowManagerState {
  const existing = state.windows[appId];
  if (existing) {
    const restored = existing.minimized
      ? { ...state, windows: { ...state.windows, [appId]: { ...existing, minimized: false } } }
      : state;
    return focusOn(restored, appId);
  }
  const size = fitSize(appDef(appId).size, area);
  const { x, y } = cascadePosition(state, area, size);
  const cascaded: Rect = { x, y, width: size.width, height: size.height };
  const narrow = area.width < MOBILE_BREAKPOINT;
  const created: WindowState = {
    appId,
    ...(narrow ? maximizedRect(area) : cascaded),
    z: 0,
    minimized: false,
    maximized: narrow,
    restore: narrow ? cascaded : null,
  };
  const withWindow: WindowManagerState = {
    ...state,
    windows: { ...state.windows, [appId]: created },
  };
  return focusOn(withWindow, appId);
}

export function focusWindow(state: WindowManagerState, appId: AppId): WindowManagerState {
  const current = state.windows[appId];
  if (!current || current.minimized) return state;
  return focusOn(state, appId);
}

export function minimizeWindow(state: WindowManagerState, appId: AppId): WindowManagerState {
  const current = state.windows[appId];
  if (!current || current.minimized) return state;
  const next: WindowManagerState = {
    ...state,
    windows: { ...state.windows, [appId]: { ...current, minimized: true } },
  };
  return { ...next, activeId: topmostVisible(next) };
}

export function toggleMaximize(state: WindowManagerState, appId: AppId, area: Area): WindowManagerState {
  const current = state.windows[appId];
  if (!current) return state;
  const updated: WindowState = current.maximized
    ? { ...current, maximized: false, ...(current.restore ?? {}), restore: null }
    : {
        ...current,
        maximized: true,
        restore: { x: current.x, y: current.y, width: current.width, height: current.height },
        ...maximizedRect(area),
      };
  return focusOn({ ...state, windows: { ...state.windows, [appId]: updated } }, appId);
}

export function moveWindow(state: WindowManagerState, appId: AppId, x: number, y: number, area: Area): WindowManagerState {
  const current = state.windows[appId];
  if (!current || current.maximized) return state;
  const moved: WindowState = {
    ...current,
    x: clamp(x, TITLE_VISIBLE - current.width, area.width - TITLE_VISIBLE),
    y: clamp(y, 0, area.height - TITLE_BAR_HEIGHT),
  };
  return { ...state, windows: { ...state.windows, [appId]: moved } };
}

export function closeWindow(state: WindowManagerState, appId: AppId): WindowManagerState {
  if (!state.windows[appId]) return state;
  const rest = Object.fromEntries(Object.entries(state.windows).filter(([id]) => id !== appId)) as WindowManagerState['windows'];
  const next: WindowManagerState = { ...state, windows: rest };
  return { ...next, activeId: state.activeId === appId ? topmostVisible(next) : state.activeId };
}

export function taskbarClick(state: WindowManagerState, appId: AppId, area: Area): WindowManagerState {
  const current = state.windows[appId];
  if (!current) return openWindow(state, appId, area);
  if (current.minimized || state.activeId !== appId) return openWindow(state, appId, area);
  return minimizeWindow(state, appId);
}
