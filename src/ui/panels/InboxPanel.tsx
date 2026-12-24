import { useEffect, useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '../../store/gameStore';

function formatTime(at: number): string {
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function InboxPanel() {
  const inbox = useGameStore(useShallow((s) => s.inbox));
  const markInboxRead = useGameStore((s) => s.markInboxRead);
  // Snapshot unread ids before marking them read so they stay highlighted while the panel is open.
  const [freshIds, setFreshIds] = useState<Set<string>>(() => new Set(inbox.filter((m) => !m.read).map((m) => m.id)));

  const unreadCount = inbox.reduce((n, m) => (m.read ? n : n + 1), 0);
  useEffect(() => {
    if (unreadCount === 0) return;
    const unread = useGameStore.getState().inbox.filter((m) => !m.read);
    setFreshIds((prev) => {
      const next = new Set(prev);
      for (const m of unread) next.add(m.id);
      return next;
    });
    markInboxRead();
  }, [unreadCount, markInboxRead]);

  const messages = useMemo(() => [...inbox].sort((a, b) => b.at - a.at), [inbox]);

  if (messages.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-zinc-800 p-6 text-center text-sm text-zinc-500">
        Nenhuma mensagem da equipe ainda. Fique de olho: novidades chegam conforme você avança.
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <p className="text-xs text-zinc-500">
        {freshIds.size > 0 ? (
          <span className="font-semibold text-sky-300">
            {freshIds.size} {freshIds.size === 1 ? 'nova mensagem' : 'novas mensagens'}
          </span>
        ) : (
          'Nenhuma mensagem não lida'
        )}
        <span> · {messages.length} no total</span>
      </p>
      <ul className="space-y-2">
        {messages.map((m) => {
          const system = m.from === 'Sistema';
          const fresh = freshIds.has(m.id);
          return (
            <li
              key={m.id}
              className={`rounded-lg border p-2.5 ${
                system ? 'border-amber-500/30 bg-amber-500/5' : 'border-zinc-800 bg-zinc-900/60'
              } ${fresh ? 'ring-1 ring-sky-500/40' : ''}`}
            >
              <div className="flex items-center gap-2">
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                    system ? 'bg-amber-500/20 text-amber-300' : 'bg-sky-500/20 text-sky-300'
                  }`}
                  aria-hidden="true"
                >
                  {system ? '★' : initials(m.from)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-zinc-100">{m.from}</p>
                  <p className="truncate text-[11px] text-zinc-500">{m.role}</p>
                </div>
                <time className="shrink-0 font-mono text-[11px] text-zinc-500" dateTime={new Date(m.at).toISOString()}>
                  {formatTime(m.at)}
                </time>
              </div>
              <p className={`mt-1.5 text-sm whitespace-pre-wrap ${system ? 'text-amber-100' : 'text-zinc-300'}`}>{m.text}</p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
