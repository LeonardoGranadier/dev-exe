import { useEffect, useRef, type RefObject } from 'react';
import { useDesktopStore } from '../../desktop/desktopStore';
import { useGameStore } from '../../store/gameStore';

interface DesktopMenuProps {
  x: number;
  y: number;
  areaRef: RefObject<HTMLDivElement | null>;
  onClose: () => void;
}

export function DesktopMenu({ x, y, areaRef, onClose }: DesktopMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const open = useDesktopStore((s) => s.open);
  const temaHacker = useGameStore((s) => s.temaHacker);
  const toggleTemaHacker = useGameStore((s) => s.toggleTemaHacker);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label="Menu da área de trabalho"
      className="dx-panel dx-start-enter absolute z-[2000] flex w-52 flex-col gap-0.5 rounded-md p-1.5 text-sm text-[#1e3247]"
      style={{ left: x, top: y }}
    >
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          const area = { width: areaRef.current?.clientWidth ?? 0, height: areaRef.current?.clientHeight ?? 0 };
          open('settings', area);
          onClose();
        }}
        className="rounded px-2 py-1.5 text-left hover:bg-[#9ccbf0]/50"
      >
        Abrir Configurações
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          toggleTemaHacker();
          onClose();
        }}
        className="rounded px-2 py-1.5 text-left hover:bg-[#9ccbf0]/50"
      >
        {temaHacker ? 'Desligar tema hacker' : 'Ligar tema hacker'}
      </button>
    </div>
  );
}
