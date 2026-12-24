import { useDesktopStore } from '../../desktop/desktopStore';
import { useGameStore } from '../../store/gameStore';
import { desktopArea } from '../desktop/desktopArea';

export function useCopyToEditor(): (name: string, content: string) => void {
  const copy = useGameStore((s) => s.copyToEditor);
  const openApp = useDesktopStore((s) => s.open);
  return (name, content) => {
    copy(name, content);
    openApp('editor', desktopArea());
  };
}
