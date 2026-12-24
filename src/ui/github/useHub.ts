import { useMemo, useState } from 'react';
import { VirtualFS } from '../../engine/fs/VirtualFS';
import { useGameStore } from '../../store/gameStore';

export function useWorldFs(): VirtualFS {
  const root = useGameStore((s) => s.worlds[s.mode].fs);
  return useMemo(() => new VirtualFS(root), [root]);
}

export function useHubAction() {
  const mutate = useGameStore((s) => s.mutateWorld);
  const [error, setError] = useState<string | null>(null);
  const run = (action: (fs: VirtualFS) => void): boolean => {
    try {
      mutate(action);
      setError(null);
      return true;
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível concluir a ação.');
      return false;
    }
  };
  return { run, error, setError };
}

export function shortSha(sha: string): string {
  return sha.slice(0, 7);
}

export function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}


export interface RepoRef {
  owner: string;
  name: string;
}

export const inputClass =
  'rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-sm text-zinc-100 outline-none focus:border-sky-500';
export const buttonClass =
  'rounded-md border border-zinc-700 px-3 py-1.5 text-xs text-zinc-200 hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40';
export const primaryButtonClass =
  'rounded-md bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-40';
export const sectionTitleClass = 'text-xs font-semibold tracking-wider text-zinc-500 uppercase';
