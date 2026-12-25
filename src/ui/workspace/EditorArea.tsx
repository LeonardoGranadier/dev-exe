import { lazy, Suspense, useCallback, useEffect, useMemo, useRef } from 'react';
import type { OnMount } from '@monaco-editor/react';
import { useGameStore, type GameMode } from '../../store/gameStore';
import { VirtualFS } from '../../engine/fs/VirtualFS';
import { HOME } from '../../engine/fs/path';
import { fileGitState, type FileGitState } from '../../engine/git/fileState';
import { fileIcon, languageFor, readContent } from './fsUtils';

type CodeEditor = Parameters<OnMount>[0];

const MonacoEditor = lazy(async () => {
  await import('./monacoSetup');
  return import('@monaco-editor/react');
});

const EDITOR_LOADING = <span className="text-sm text-[#8b949e]">Carregando editor…</span>;

const GIT_BADGE: Record<FileGitState, { label: string; className: string }> = {
  conflict: { label: 'conflito', className: 'text-[#f85149]' },
  modified: { label: 'modificado', className: 'text-[#d29922]' },
  untracked: { label: 'não rastreado', className: 'text-[#8b949e]' },
  committed: { label: 'commitado', className: 'text-[#3fb950]' },
};

interface PendingSave {
  mode: GameMode;
  path: string;
  value: string;
  timer: ReturnType<typeof setTimeout>;
}

const SAVE_DELAY = 400;

function displayPath(path: string): string {
  return path.startsWith(HOME) ? `~${path.slice(HOME.length)}` : path;
}

function TabBar() {
  const openTabs = useGameStore((s) => s.openTabs);
  const activeFile = useGameStore((s) => s.activeFile);
  const openFile = useGameStore((s) => s.openFile);
  const closeFile = useGameStore((s) => s.closeFile);

  if (openTabs.length === 0) return null;
  return (
    <div role="tablist" aria-label="Arquivos abertos" className="flex h-9 shrink-0 overflow-x-auto border-b border-[#30363d] bg-[#010409]">
      {openTabs.map((path) => {
        const active = path === activeFile;
        const name = path.slice(path.lastIndexOf('/') + 1);
        const icon = fileIcon(name);
        return (
          <div
            key={path}
            role="tab"
            aria-selected={active}
            title={displayPath(path)}
            className={`group flex shrink-0 items-center gap-1.5 border-r border-[#30363d] pr-1 pl-3 text-[13px] ${
              active
                ? 'bg-[#0d1117] text-[#e6edf3] shadow-[inset_0_2px_0_#2f81f7]'
                : 'text-[#8b949e] hover:bg-[#161b22] hover:text-[#c9d1d9]'
            }`}
          >
            <button type="button" onClick={() => openFile(path)} className="flex h-full items-center gap-1.5">
              <span className="font-mono text-[10px] font-bold" style={{ color: icon.color }} aria-hidden="true">
                {icon.label}
              </span>
              <span>{name}</span>
            </button>
            <button
              type="button"
              onClick={() => closeFile(path)}
              aria-label={`Fechar ${name}`}
              className={`flex h-5 w-5 items-center justify-center rounded text-base leading-none hover:bg-[#30363d] ${
                active ? 'opacity-100' : 'opacity-60 group-hover:opacity-100'
              }`}
            >
              ×
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function EditorArea() {
  const activeFile = useGameStore((s) => s.activeFile);
  const mode = useGameStore((s) => s.mode);
  const fsNode = useGameStore((s) => s.worlds[s.mode].fs);
  const storedContent = readContent(fsNode, activeFile);
  const saveFile = useGameStore((s) => s.saveFile);
  const gitState = useMemo(
    () => (activeFile !== null && storedContent !== undefined ? fileGitState(new VirtualFS(fsNode), activeFile) : null),
    [fsNode, activeFile, storedContent],
  );

  const editorRef = useRef<CodeEditor | null>(null);
  const pendingRef = useRef<PendingSave | null>(null);
  const applyingExternalRef = useRef(false);
  const activeFileRef = useRef(activeFile);
  useEffect(() => {
    activeFileRef.current = activeFile;
  }, [activeFile]);

  const flush = useCallback(() => {
    const pending = pendingRef.current;
    if (!pending) return;
    clearTimeout(pending.timer);
    pendingRef.current = null;
    saveFile(pending.path, pending.value, pending.mode);
  }, [saveFile]);

  useEffect(() => {
    return () => flush();
  }, [activeFile, mode, flush]);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor || storedContent === undefined || pendingRef.current) return;
    const model = editor.getModel();
    if (!model || model.getValue() === storedContent) return;
    applyingExternalRef.current = true;
    model.pushEditOperations([], [{ range: model.getFullModelRange(), text: storedContent }], () => null);
    applyingExternalRef.current = false;
  }, [storedContent, activeFile]);

  const handleMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => flush());
    const model = editor.getModel();
    const current = useGameStore.getState();
    const content = readContent(current.worlds[current.mode].fs, current.activeFile);
    if (model && content !== undefined && model.getValue() !== content) {
      applyingExternalRef.current = true;
      model.setValue(content);
      applyingExternalRef.current = false;
    }
  };

  const handleChange = (value: string | undefined) => {
    const path = activeFileRef.current;
    if (applyingExternalRef.current || value === undefined || path === null) return;
    if (pendingRef.current) clearTimeout(pendingRef.current.timer);
    pendingRef.current = { mode: useGameStore.getState().mode, path, value, timer: setTimeout(flush, SAVE_DELAY) };
  };

  return (
    <section aria-label="Editor" className="flex h-full min-h-0 flex-col bg-[#0d1117]">
      <TabBar />
      {activeFile === null ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
          <span className="font-mono text-3xl text-[#30363d]" aria-hidden="true">
            {'</>'}
          </span>
          <p className="text-sm text-[#8b949e]">Abra um arquivo no explorador ou use o terminal</p>
        </div>
      ) : storedContent === undefined ? (
        <div className="flex flex-1 items-center justify-center p-6 text-center text-sm text-[#8b949e]">
          O arquivo {displayPath(activeFile)} não existe mais no disco.
        </div>
      ) : (
        <>
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#21262d] px-3 py-1 font-mono text-[11px] text-[#6e7681]">
            <span className="truncate">{displayPath(activeFile)}</span>
            {gitState && <span className={`shrink-0 ${GIT_BADGE[gitState].className}`}>{GIT_BADGE[gitState].label}</span>}
          </div>
          <div className="min-h-0 flex-1">
            <Suspense fallback={EDITOR_LOADING}>
              <MonacoEditor
                path={activeFile}
                defaultValue={storedContent}
                defaultLanguage={languageFor(activeFile)}
                language={languageFor(activeFile)}
                theme="devexe-dark"
                onMount={handleMount}
                onChange={handleChange}
                loading={EDITOR_LOADING}
                options={{
                  automaticLayout: true,
                  fontFamily: "ui-monospace, SFMono-Regular, 'JetBrains Mono', Menlo, Consolas, monospace",
                  fontSize: 14,
                  minimap: { enabled: false },
                  scrollBeyondLastLine: false,
                  tabSize: 2,
                  wordWrap: 'on',
                  renderLineHighlight: 'line',
                  padding: { top: 8 },
                }}
              />
            </Suspense>
          </div>
        </>
      )}
    </section>
  );
}
