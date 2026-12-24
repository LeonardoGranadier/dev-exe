import { create } from 'zustand';
import type { AppId } from './apps';
import {
  EMPTY_WINDOWS,
  closeWindow,
  focusWindow,
  minimizeWindow,
  moveWindow,
  openWindow,
  taskbarClick,
  toggleMaximize,
  type Area,
  type WindowManagerState,
} from './windowManager';

export interface Toast {
  id: number;
  appId: AppId;
  title: string;
  body: string;
}

export interface DesktopState extends WindowManagerState {
  startMenuOpen: boolean;
  toasts: Toast[];
  open: (appId: AppId, area: Area) => void;
  focus: (appId: AppId) => void;
  minimize: (appId: AppId) => void;
  toggleMaximize: (appId: AppId, area: Area) => void;
  move: (appId: AppId, x: number, y: number, area: Area) => void;
  close: (appId: AppId) => void;
  taskbar: (appId: AppId, area: Area) => void;
  setStartMenu: (open: boolean) => void;
  notify: (appId: AppId, title: string, body: string) => void;
  dismissToast: (id: number) => void;
}

let toastSeq = 0;

function applyWindows(
  set: (partial: Partial<DesktopState>) => void,
  next: WindowManagerState,
): void {
  set({ windows: next.windows, topZ: next.topZ, activeId: next.activeId });
}

export const useDesktopStore = create<DesktopState>()((set, get) => ({
  ...EMPTY_WINDOWS,
  startMenuOpen: false,
  toasts: [],
  open: (appId, area) => {
    applyWindows(set, openWindow(get(), appId, area));
    set({ startMenuOpen: false });
  },
  focus: (appId) => applyWindows(set, focusWindow(get(), appId)),
  minimize: (appId) => applyWindows(set, minimizeWindow(get(), appId)),
  toggleMaximize: (appId, area) => applyWindows(set, toggleMaximize(get(), appId, area)),
  move: (appId, x, y, area) => applyWindows(set, moveWindow(get(), appId, x, y, area)),
  close: (appId) => applyWindows(set, closeWindow(get(), appId)),
  taskbar: (appId, area) => {
    applyWindows(set, taskbarClick(get(), appId, area));
    set({ startMenuOpen: false });
  },
  setStartMenu: (open) => set({ startMenuOpen: open }),
  notify: (appId, title, body) => {
    toastSeq += 1;
    set({ toasts: [...get().toasts, { id: toastSeq, appId, title, body }].slice(-4) });
  },
  dismissToast: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
}));
