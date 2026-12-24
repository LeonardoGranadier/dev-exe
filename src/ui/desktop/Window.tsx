import { useState, type PointerEvent, type ReactNode, type RefObject } from 'react';
import { appDef, type AppId } from '../../desktop/apps';
import { useDesktopStore } from '../../desktop/desktopStore';
import type { WindowState } from '../../desktop/windowManager';

interface WindowProps {
  win: WindowState;
  areaRef: RefObject<HTMLDivElement | null>;
  children: ReactNode;
}

function areaSize(areaRef: RefObject<HTMLDivElement | null>) {
  const el = areaRef.current;
  return { width: el?.clientWidth ?? 0, height: el?.clientHeight ?? 0 };
}

function ControlButton({ label, onClick, danger, children }: { label: string; onClick: () => void; danger?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={onClick}
      className={`flex h-5 w-6 items-center justify-center rounded-sm border border-[#4a6a8c]/70 bg-[#e8f1fa]/80 text-[#1e3247] hover:bg-[#cfe3f5] ${
        danger ? 'hover:bg-[#e8a09a] hover:text-white' : ''
      }`}
    >
      {children}
    </button>
  );
}

export function Window({ win, areaRef, children }: WindowProps) {
  const appId: AppId = win.appId;
  const title = appDef(appId).label;
  const focus = useDesktopStore((s) => s.focus);
  const minimize = useDesktopStore((s) => s.minimize);
  const toggleMaximize = useDesktopStore((s) => s.toggleMaximize);
  const move = useDesktopStore((s) => s.move);
  const close = useDesktopStore((s) => s.close);
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);

  const startDrag = (e: PointerEvent<HTMLElement>) => {
    if (e.button !== 0 || win.maximized) return;
    focus(appId);
    const handle = e.currentTarget;
    const origin = { px: e.clientX, py: e.clientY, x: win.x, y: win.y };
    handle.setPointerCapture(e.pointerId);
    let latest = { x: origin.x, y: origin.y };

    const onMove = (ev: globalThis.PointerEvent) => {
      latest = { x: origin.x + ev.clientX - origin.px, y: origin.y + ev.clientY - origin.py };
      setDrag(latest);
    };
    const onUp = () => {
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onUp);
      handle.removeEventListener('pointercancel', onUp);
      setDrag(null);
      move(appId, latest.x, latest.y, areaSize(areaRef));
    };
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onUp);
    handle.addEventListener('pointercancel', onUp);
  };

  const position = drag ?? { x: win.x, y: win.y };

  return (
    <section
      aria-label={title}
      data-app={appId}
      hidden={win.minimized}
      onPointerDown={() => focus(appId)}
      className="dx-window-enter absolute flex flex-col overflow-hidden rounded-t-md border border-[#4a6a8c] bg-[#0d1117] shadow-[0_10px_30px_rgba(0,0,0,0.45)]"
      style={{
        left: position.x,
        top: position.y,
        width: win.width,
        height: win.height,
        zIndex: win.z + 10,
      }}
    >
      <header
        onPointerDown={startDrag}
        onDoubleClick={() => toggleMaximize(appId, areaSize(areaRef))}
        className="dx-titlebar flex h-8 shrink-0 cursor-default items-center justify-between gap-2 border-b border-[#4a6a8c] px-2 select-none"
      >
        <span className="truncate text-xs font-semibold text-[#1e3247]">{title}</span>
        <div className="flex shrink-0 items-center gap-1">
          <ControlButton label="Minimizar" onClick={() => minimize(appId)}>
            <span aria-hidden="true" className="mb-1 block h-0.5 w-2.5 bg-current" />
          </ControlButton>
          <ControlButton label={win.maximized ? 'Restaurar' : 'Maximizar'} onClick={() => toggleMaximize(appId, areaSize(areaRef))}>
            <span aria-hidden="true" className="block h-2 w-2.5 border-2 border-t-[3px] border-current" />
          </ControlButton>
          <ControlButton label="Fechar" danger onClick={() => close(appId)}>
            <span aria-hidden="true" className="text-[11px] leading-none font-bold">×</span>
          </ControlButton>
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{children}</div>
    </section>
  );
}
