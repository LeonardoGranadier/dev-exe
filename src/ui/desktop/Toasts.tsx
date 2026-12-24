import { useEffect, type RefObject } from 'react';
import { useDesktopStore, type Toast } from '../../desktop/desktopStore';

const TOAST_MS = 6000;

function ToastItem({ toast, areaRef }: { toast: Toast; areaRef: RefObject<HTMLDivElement | null> }) {
  const dismiss = useDesktopStore((s) => s.dismissToast);
  const open = useDesktopStore((s) => s.open);

  useEffect(() => {
    const id = window.setTimeout(() => dismiss(toast.id), TOAST_MS);
    return () => window.clearTimeout(id);
  }, [dismiss, toast.id]);

  return (
    <button
      type="button"
      onClick={() => {
        open(toast.appId, { width: areaRef.current?.clientWidth ?? 0, height: areaRef.current?.clientHeight ?? 0 });
        dismiss(toast.id);
      }}
      className="dx-toast dx-toast-enter w-72 rounded-md p-3 text-left text-[#1e3247]"
    >
      <span className="block text-xs font-semibold text-[#3b5878]">{toast.title}</span>
      <span className="mt-0.5 line-clamp-2 block text-sm">{toast.body}</span>
    </button>
  );
}

export function Toasts({ areaRef }: { areaRef: RefObject<HTMLDivElement | null> }) {
  const toasts = useDesktopStore((s) => s.toasts);
  return (
    <div aria-live="polite" className="pointer-events-none absolute right-3 bottom-3 z-[1900] flex flex-col items-end gap-2">
      {toasts.map((toast) => (
        <div key={toast.id} className="pointer-events-auto">
          <ToastItem toast={toast} areaRef={areaRef} />
        </div>
      ))}
    </div>
  );
}
