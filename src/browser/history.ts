export interface BrowserHistory {
  entries: readonly string[];
  index: number;
}

export function createHistory(url: string): BrowserHistory {
  return { entries: [url], index: 0 };
}

export function currentUrl(history: BrowserHistory): string {
  return history.entries[history.index]!;
}

export function canGoBack(history: BrowserHistory): boolean {
  return history.index > 0;
}

export function canGoForward(history: BrowserHistory): boolean {
  return history.index < history.entries.length - 1;
}

export function navigate(history: BrowserHistory, url: string): BrowserHistory {
  const entries = [...history.entries.slice(0, history.index + 1), url];
  return { entries, index: entries.length - 1 };
}

export function goBack(history: BrowserHistory): BrowserHistory {
  return canGoBack(history) ? { ...history, index: history.index - 1 } : history;
}

export function goForward(history: BrowserHistory): BrowserHistory {
  return canGoForward(history) ? { ...history, index: history.index + 1 } : history;
}
