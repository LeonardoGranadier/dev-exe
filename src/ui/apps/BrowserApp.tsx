import { useState, type FormEvent } from 'react';
import {
  HOME_URL,
  findPage,
  normalizeUrl,
  type PageCode,
} from '../../browser/sites';
import {
  canGoBack,
  canGoForward,
  createHistory,
  currentUrl,
  goBack,
  goForward,
  navigate,
  type BrowserHistory,
} from '../../browser/history';
import { useCopyToEditor } from '../workspace/copyToEditor';

function CodeSnippet({ code }: { code: PageCode }) {
  const copyToEditor = useCopyToEditor();
  return (
    <div className="mb-4 flex flex-col gap-2">
      <pre className="overflow-auto rounded-md border border-zinc-800 bg-zinc-900 p-3 font-mono text-xs text-zinc-200">
        {code.text}
      </pre>
      <button
        type="button"
        className="self-start rounded border border-zinc-700 px-2 py-1 text-xs text-zinc-200 hover:bg-zinc-800"
        onClick={() => copyToEditor(code.file, code.text)}
      >
        Copiar para o editor
      </button>
    </div>
  );
}

export function BrowserApp() {
  const [history, setHistory] = useState<BrowserHistory>(() => createHistory(HOME_URL));
  const url = currentUrl(history);
  const page = findPage(url);
  const [draft, setDraft] = useState<string | null>(null);

  const go = (next: BrowserHistory) => {
    setHistory(next);
    setDraft(null);
  };

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const next = normalizeUrl(draft ?? url);
    if (next === url) {
      setDraft(null);
      return;
    }
    go(navigate(history, next));
  };

  const navButton =
    'rounded px-2 py-1 text-sm text-zinc-300 hover:bg-zinc-800 disabled:text-zinc-600 disabled:hover:bg-transparent';

  return (
    <div className="flex h-full min-h-0 flex-col bg-zinc-950 text-zinc-200">
      <div className="flex items-center gap-1 border-b border-zinc-800 bg-zinc-900 p-2">
        <button type="button" className={navButton} disabled={!canGoBack(history)} onClick={() => go(goBack(history))}>
          ← Voltar
        </button>
        <button
          type="button"
          className={navButton}
          disabled={!canGoForward(history)}
          onClick={() => go(goForward(history))}
        >
          Avançar →
        </button>
        <button type="button" className={navButton} onClick={() => go(navigate(history, HOME_URL))}>
          Início
        </button>
        <form onSubmit={submit} className="ml-2 flex min-w-0 flex-1">
          <input
            aria-label="Endereço"
            data-testid="browser-address"
            value={draft ?? url}
            onChange={(e) => setDraft(e.target.value)}
            onFocus={(e) => e.target.select()}
            spellCheck={false}
            className="min-w-0 flex-1 rounded border border-zinc-700 bg-zinc-950 px-2 py-1 font-mono text-sm text-zinc-100 outline-none focus:border-sky-600"
          />
        </form>
      </div>

      <article data-testid="browser-page" className="min-h-0 flex-1 overflow-y-auto p-6">
        {page ? (
          <>
            <h2 className="mb-4 text-lg font-semibold text-zinc-100">{page.title}</h2>
            {page.body.map((paragraph) => (
              <p key={paragraph} className="mb-3 text-sm leading-relaxed text-zinc-300">
                {paragraph}
              </p>
            ))}
            {page.code && <CodeSnippet code={page.code} />}
            {page.links.length > 0 && (
              <ul className="mt-4 space-y-2 border-t border-zinc-800 pt-4">
                {page.links.map((link) => (
                  <li key={link.url}>
                    <button
                      type="button"
                      className="text-left text-sm text-sky-400 underline-offset-2 hover:underline"
                      onClick={() => go(navigate(history, link.url))}
                    >
                      {link.label}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : (
          <div className="text-center">
            <h2 className="mb-2 text-lg font-semibold text-zinc-100">Página não encontrada</h2>
            <p className="text-sm text-zinc-400">Nada existe em {url}. Confira o endereço ou volte ao início.</p>
          </div>
        )}
      </article>
    </div>
  );
}
