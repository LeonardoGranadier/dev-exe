import type { AppId } from '../../desktop/apps';
import { appDef } from '../../desktop/apps';

const APP_MONOGRAM: Record<AppId, { text: string; tile: string }> = {
  computer: { text: 'PC', tile: 'from-[#7fb6e6] to-[#3f7fc0]' },
  browser: { text: 'Nav', tile: 'from-[#f6c46b] to-[#e08a2e]' },
  github: { text: 'GH', tile: 'from-[#8b96a3] to-[#3d4652]' },
  editor: { text: '{ }', tile: 'from-[#8fd3a0] to-[#3c9a57]' },
  terminal: { text: '>_', tile: 'from-[#5d6b7c] to-[#222c39]' },
  files: { text: 'Dir', tile: 'from-[#f7e08a] to-[#d1a53a]' },
  taskmanager: { text: 'Tar', tile: 'from-[#9dc4ea] to-[#4f7fb3]' },
  email: { text: '@', tile: 'from-[#f3a6a0] to-[#c4544b]' },
  settings: { text: 'Cfg', tile: 'from-[#b9bfc7] to-[#6e7782]' },
  trash: { text: 'Lix', tile: 'from-[#cfd6de] to-[#8b95a2]' },
};

export function AppTile({ appId, size = 'md' }: { appId: AppId; size?: 'sm' | 'md' }) {
  const { text, tile } = APP_MONOGRAM[appId];
  const dims = size === 'md' ? 'h-10 w-10 text-[11px]' : 'h-5 w-5 text-[8px]';
  return (
    <span
      aria-hidden="true"
      className={`flex ${dims} shrink-0 items-center justify-center rounded-md bg-gradient-to-b font-mono font-bold text-white shadow-sm ring-1 ring-black/30 ${tile}`}
    >
      {text}
    </span>
  );
}

interface AppIconProps {
  appId: AppId;
  selected: boolean;
  badge?: number;
  onSelect: () => void;
  onOpen: () => void;
}

export function AppIcon({ appId, selected, badge, onSelect, onOpen }: AppIconProps) {
  const def = appDef(appId);
  return (
    <button
      type="button"
      onClick={onSelect}
      onDoubleClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === 'Enter') onOpen();
      }}
      aria-label={def.available ? def.label : `${def.label} (em breve)`}
      aria-pressed={selected}
      className={`group flex w-20 flex-col items-center gap-1 rounded px-1 py-1.5 text-center text-[11px] leading-tight text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.8)] ${
        selected ? 'bg-[#2f6fb0]/55 ring-1 ring-[#9ccbf0]/70' : 'hover:bg-white/10'
      } dx-press`}
    >
      <span className="relative">
        <AppTile appId={appId} />
        {badge !== undefined && badge > 0 && (
          <span key={badge} className="dx-badge-pop absolute -top-1.5 -right-2 min-w-4 rounded-full bg-red-500 px-1 text-[10px] leading-4 font-bold text-white ring-1 ring-white">
            {badge > 99 ? '99+' : badge}
          </span>
        )}
      </span>
      <span className="line-clamp-2 break-words">{def.label}</span>
    </button>
  );
}
