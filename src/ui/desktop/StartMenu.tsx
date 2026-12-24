import { useEffect, useRef, type RefObject } from 'react';
import { APPS } from '../../desktop/apps';
import { useDesktopStore } from '../../desktop/desktopStore';
import { AppTile } from './AppIcon';

interface StartMenuProps {
  areaRef: RefObject<HTMLDivElement | null>;
  anchorRef: RefObject<HTMLButtonElement | null>;
}

export function StartMenu({ areaRef, anchorRef }: StartMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const open = useDesktopStore((s) => s.open);
  const setStartMenu = useDesktopStore((s) => s.setStartMenu);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (menuRef.current?.contains(target) || anchorRef.current?.contains(target)) return;
      setStartMenu(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setStartMenu(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [anchorRef, setStartMenu]);

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label="Menu Iniciar"
      className="dx-panel dx-start-enter absolute bottom-0 left-0 z-[2000] flex w-64 flex-col gap-0.5 rounded-tr-md p-2 text-[#1e3247]"
    >
      <p className="px-2 pt-1 pb-2 text-xs font-semibold text-[#3b5878]">Aplicativos</p>
      {APPS.map((app) => (
        <button
          key={app.id}
          type="button"
          role="menuitem"
          onClick={() => {
            const area = { width: areaRef.current?.clientWidth ?? 0, height: areaRef.current?.clientHeight ?? 0 };
            open(app.id, area);
          }}
          className="flex items-center gap-3 rounded px-2 py-1.5 text-left text-sm hover:bg-[#9ccbf0]/50"
        >
          <AppTile appId={app.id} size="sm" />
          <span className="flex-1 truncate">{app.label}</span>
          {!app.available && <span className="text-[10px] text-[#5b7290]">em breve</span>}
        </button>
      ))}
    </div>
  );
}
