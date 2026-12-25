import type { AppId } from '../../desktop/apps';
import { Terminal } from '../workspace/Terminal';
import { BrowserApp } from './BrowserApp';
import { ComputerApp } from './ComputerApp';
import { EditorApp } from './EditorApp';
import { EmailApp } from './EmailApp';
import { FilesApp } from './FilesApp';
import { SettingsApp } from './SettingsApp';
import { TaskManagerApp } from './TaskManagerApp';
import { TrashApp } from './TrashApp';
import { GithubApp } from '../github/GithubApp';

export function AppContent({ appId }: { appId: AppId }) {
  switch (appId) {
    case 'computer':
      return <ComputerApp />;
    case 'files':
      return <FilesApp />;
    case 'trash':
      return <TrashApp />;
    case 'browser':
      return <BrowserApp />;
    case 'terminal':
      return <Terminal />;
    case 'editor':
      return <EditorApp />;
    case 'taskmanager':
      return <TaskManagerApp />;
    case 'email':
      return <EmailApp />;
    case 'settings':
      return <SettingsApp />;
    case 'github':
      return <GithubApp />;
    default:
      return (
        <div className="flex h-full items-center justify-center bg-zinc-950 p-6 text-center text-sm text-zinc-500">
          Este aplicativo ainda não está disponível neste computador.
        </div>
      );
  }
}
