import { useEffect, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { APPS, type AppId } from '../../desktop/apps';
import { useDesktopStore } from '../../desktop/desktopStore';
import { useGameStore } from '../../store/gameStore';
import { playSound, startAmbient, stopAmbient } from '../../game/sound';
import { AppContent } from '../apps/AppContent';
import { AppIcon } from './AppIcon';
import { Taskbar } from './Taskbar';
import { StartMenu } from './StartMenu';
import { Toasts } from './Toasts';
import { Tux } from './Tux';
import { Window } from './Window';
import './desktop.css';

const MOBILE_BREAKPOINT = 768;

export function Desktop() {
  const areaRef = useRef<HTMLDivElement>(null);
  const startButtonRef = useRef<HTMLButtonElement>(null);
  const [selected, setSelected] = useState<AppId | null>(null);

  const windows = useDesktopStore(useShallow((s) => s.windows));
  const startMenuOpen = useDesktopStore((s) => s.startMenuOpen);
  const setStartMenu = useDesktopStore((s) => s.setStartMenu);
  const open = useDesktopStore((s) => s.open);
  const notify = useDesktopStore((s) => s.notify);

  const unread = useGameStore((s) => s.inbox.reduce((n, m) => (m.read ? n : n + 1), 0));
  const inboxCount = useGameStore((s) => s.inbox.length);
  const prevInboxCount = useRef(inboxCount);
  const soundOn = useGameStore((s) => s.soundOn);
  const ambientOn = useGameStore((s) => s.ambientOn);

  useEffect(() => {
    if (!soundOn || !ambientOn) return;
    startAmbient();
    return stopAmbient;
  }, [soundOn, ambientOn]);

  const areaSize = () => ({
    width: areaRef.current?.clientWidth ?? 0,
    height: areaRef.current?.clientHeight ?? 0,
  });

  useEffect(() => {
    if (Object.keys(useDesktopStore.getState().windows).length > 0) return;
    const area = { width: areaRef.current?.clientWidth ?? 0, height: areaRef.current?.clientHeight ?? 0 };
    open('terminal', area);
    if (area.width >= MOBILE_BREAKPOINT) open('email', area);
  }, [open]);

  useEffect(() => {
    if (inboxCount > prevInboxCount.current) {
      const latest = useGameStore
        .getState()
        .inbox.reduce((a, b) => (b.at > a.at ? b : a));
      notify('email', `Novo email de ${latest.from}`, latest.text.split('\n')[0].slice(0, 120));
      if (useGameStore.getState().soundOn) playSound('notify');
    }
    prevInboxCount.current = inboxCount;
  }, [inboxCount, notify]);

  const openWindows = APPS.map((app) => windows[app.id]).filter((w) => w !== undefined);

  return (
    <div className="dx-wallpaper fixed inset-0 flex flex-col overflow-hidden text-white">
      <div
        ref={areaRef}
        data-desktop-area
        className="relative min-h-0 flex-1 overflow-hidden"
        onPointerDown={(e) => {
          if (e.target === e.currentTarget) setSelected(null);
        }}
      >
        <nav aria-label="Ícones da área de trabalho" className="flex h-full flex-col flex-wrap content-start gap-1 p-2">
          {APPS.map((app) => (
            <AppIcon
              key={app.id}
              appId={app.id}
              selected={selected === app.id}
              badge={app.id === 'email' ? unread : undefined}
              onSelect={() => setSelected(app.id)}
              onOpen={() => open(app.id, areaSize())}
            />
          ))}
        </nav>

        <Tux />

        {openWindows.map((win) => (
          <Window key={win.appId} win={win} areaRef={areaRef}>
            <AppContent appId={win.appId} />
          </Window>
        ))}

        {startMenuOpen && <StartMenu areaRef={areaRef} anchorRef={startButtonRef} />}
        <Toasts areaRef={areaRef} />
      </div>

      <Taskbar
        areaRef={areaRef}
        startButtonRef={startButtonRef}
        startMenuOpen={startMenuOpen}
        onToggleStart={() => setStartMenu(!startMenuOpen)}
      />
    </div>
  );
}
