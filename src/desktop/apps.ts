export type AppId =
  | 'computer'
  | 'browser'
  | 'github'
  | 'editor'
  | 'terminal'
  | 'files'
  | 'taskmanager'
  | 'email'
  | 'settings'
  | 'trash';

export interface AppDef {
  id: AppId;
  label: string;
  available: boolean;
  size: { width: number; height: number };
}

export const APPS: readonly AppDef[] = [
  { id: 'computer', label: 'Meu Computador', available: false, size: { width: 520, height: 360 } },
  { id: 'browser', label: 'Navegador', available: false, size: { width: 900, height: 560 } },
  { id: 'github', label: 'GitHub', available: false, size: { width: 900, height: 560 } },
  { id: 'editor', label: 'Editor de Código', available: true, size: { width: 860, height: 520 } },
  { id: 'terminal', label: 'Terminal', available: true, size: { width: 720, height: 420 } },
  { id: 'files', label: 'Gerenciador de Arquivos', available: false, size: { width: 560, height: 400 } },
  { id: 'taskmanager', label: 'Gerenciador de Tarefas', available: true, size: { width: 420, height: 520 } },
  { id: 'email', label: 'Email', available: true, size: { width: 560, height: 460 } },
  { id: 'settings', label: 'Configurações', available: true, size: { width: 420, height: 380 } },
  { id: 'trash', label: 'Lixeira', available: false, size: { width: 480, height: 340 } },
];

export function appDef(id: AppId): AppDef {
  const def = APPS.find((app) => app.id === id);
  if (!def) throw new Error(`Aplicativo desconhecido: ${id}`);
  return def;
}
