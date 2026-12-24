import { describe, expect, it } from 'vitest';
import {
  EMPTY_WINDOWS,
  closeWindow,
  focusWindow,
  minimizeWindow,
  moveWindow,
  openWindow,
  taskbarClick,
  toggleMaximize,
  type WindowManagerState,
} from './windowManager';

const AREA = { width: 1280, height: 760 };

function open(state: WindowManagerState, ...ids: Parameters<typeof openWindow>[1][]): WindowManagerState {
  return ids.reduce((s, id) => openWindow(s, id, AREA), state);
}

describe('openWindow', () => {
  it('opens a window focused on top with the app default size', () => {
    const s = open(EMPTY_WINDOWS, 'terminal');
    expect(s.activeId).toBe('terminal');
    expect(s.windows.terminal).toMatchObject({ width: 720, height: 420, minimized: false, maximized: false });
    expect(s.windows.terminal!.z).toBe(s.topZ);
  });

  it('keeps existing windows untouched when opening another app', () => {
    const first = open(EMPTY_WINDOWS, 'terminal');
    const second = open(first, 'email');
    expect(second.windows.terminal).toEqual(first.windows.terminal);
    expect(second.activeId).toBe('email');
  });

  it('cascades new windows so they do not overlap exactly', () => {
    const s = open(EMPTY_WINDOWS, 'terminal', 'email');
    expect(s.windows.email!.x).toBeGreaterThan(s.windows.terminal!.x);
    expect(s.windows.email!.y).toBeGreaterThan(s.windows.terminal!.y);
  });

  it('reopening an open app focuses it and restores it when minimized', () => {
    let s = open(EMPTY_WINDOWS, 'terminal', 'email');
    s = minimizeWindow(s, 'terminal');
    s = openWindow(s, 'terminal', AREA);
    expect(s.windows.terminal!.minimized).toBe(false);
    expect(s.activeId).toBe('terminal');
  });

  it('opens maximized on narrow screens and restores to the cascade position', () => {
    const narrow = { width: 390, height: 700 };
    let s = openWindow(EMPTY_WINDOWS, 'terminal', narrow);
    expect(s.windows.terminal).toMatchObject({ x: 0, y: 0, width: 390, height: 700, maximized: true });
    s = toggleMaximize(s, 'terminal', narrow);
    expect(s.windows.terminal!.maximized).toBe(false);
    expect(s.windows.terminal!.width).toBe(374);
  });

  it('fits the window inside a small area', () => {
    const s = openWindow(EMPTY_WINDOWS, 'editor', { width: 400, height: 300 });
    expect(s.windows.editor!.width).toBeLessThanOrEqual(400);
    expect(s.windows.editor!.height).toBeLessThanOrEqual(300);
  });
});

describe('focusWindow', () => {
  it('raises the chosen window above the others', () => {
    let s = open(EMPTY_WINDOWS, 'terminal', 'email', 'settings');
    s = focusWindow(s, 'terminal');
    expect(s.activeId).toBe('terminal');
    expect(s.windows.terminal!.z).toBeGreaterThan(s.windows.settings!.z);
  });

  it('does not focus a minimized window', () => {
    let s = open(EMPTY_WINDOWS, 'terminal', 'email');
    s = minimizeWindow(s, 'terminal');
    expect(focusWindow(s, 'terminal')).toBe(s);
  });
});

describe('minimizeWindow', () => {
  it('hides the window but keeps it in state', () => {
    const s = minimizeWindow(open(EMPTY_WINDOWS, 'terminal', 'email'), 'email');
    expect(s.windows.email).toBeDefined();
    expect(s.windows.email!.minimized).toBe(true);
  });

  it('moves the active marker to the topmost visible window', () => {
    let s = open(EMPTY_WINDOWS, 'terminal', 'email', 'settings');
    s = minimizeWindow(s, 'settings');
    expect(s.activeId).toBe('email');
  });

  it('clears the active marker when nothing visible remains', () => {
    const s = minimizeWindow(open(EMPTY_WINDOWS, 'terminal'), 'terminal');
    expect(s.activeId).toBeNull();
  });
});

describe('toggleMaximize', () => {
  it('fills the area and restores the previous rectangle', () => {
    let s = open(EMPTY_WINDOWS, 'terminal');
    const before = { ...s.windows.terminal! };
    s = toggleMaximize(s, 'terminal', AREA);
    expect(s.windows.terminal).toMatchObject({ x: 0, y: 0, width: AREA.width, height: AREA.height, maximized: true });
    s = toggleMaximize(s, 'terminal', AREA);
    expect(s.windows.terminal).toMatchObject({
      x: before.x,
      y: before.y,
      width: before.width,
      height: before.height,
      maximized: false,
    });
  });

  it('ignores moves while maximized', () => {
    let s = toggleMaximize(open(EMPTY_WINDOWS, 'terminal'), 'terminal', AREA);
    const maximized = s;
    s = moveWindow(s, 'terminal', 300, 200, AREA);
    expect(s).toBe(maximized);
  });
});

describe('moveWindow', () => {
  it('moves the window to the given position', () => {
    const s = moveWindow(open(EMPTY_WINDOWS, 'terminal'), 'terminal', 200, 150, AREA);
    expect(s.windows.terminal).toMatchObject({ x: 200, y: 150 });
  });

  it('keeps part of the title bar visible on screen', () => {
    const s = moveWindow(open(EMPTY_WINDOWS, 'terminal'), 'terminal', -5000, 5000, AREA);
    expect(s.windows.terminal!.x).toBeGreaterThan(-720);
    expect(s.windows.terminal!.y).toBeLessThan(AREA.height);
  });
});

describe('closeWindow', () => {
  it('removes the window and its state', () => {
    const s = closeWindow(open(EMPTY_WINDOWS, 'terminal', 'email'), 'email');
    expect(s.windows.email).toBeUndefined();
    expect(s.windows.terminal).toBeDefined();
    expect(s.activeId).toBe('terminal');
  });
});

describe('taskbarClick', () => {
  it('opens a closed app', () => {
    const s = taskbarClick(EMPTY_WINDOWS, 'settings', AREA);
    expect(s.windows.settings).toBeDefined();
    expect(s.activeId).toBe('settings');
  });

  it('minimizes the active window when clicked again', () => {
    const s = taskbarClick(open(EMPTY_WINDOWS, 'settings'), 'settings', AREA);
    expect(s.windows.settings!.minimized).toBe(true);
  });

  it('brings a background window to front instead of minimizing it', () => {
    const s = taskbarClick(open(EMPTY_WINDOWS, 'terminal', 'email'), 'terminal', AREA);
    expect(s.activeId).toBe('terminal');
    expect(s.windows.terminal!.minimized).toBe(false);
  });

  it('restores a minimized window', () => {
    let s = minimizeWindow(open(EMPTY_WINDOWS, 'terminal'), 'terminal');
    s = taskbarClick(s, 'terminal', AREA);
    expect(s.windows.terminal!.minimized).toBe(false);
    expect(s.activeId).toBe('terminal');
  });
});
