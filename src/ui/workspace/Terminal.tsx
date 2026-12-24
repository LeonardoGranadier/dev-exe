import { useEffect, useRef } from 'react';
import { Terminal as XTerm } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import { completeInput, promptFor, useGameStore } from '../../store/gameStore';
import { playSound } from '../../game/sound';

const RED = '\x1b[31m';
const RESET = '\x1b[0m';
const BOLD_BLUE = '\x1b[1;34m';
const DIM = '\x1b[2m';

const BANNER = [
  `${BOLD_BLUE}DEV.EXE${RESET} — Do Júnior ao Tech Lead`,
  `${DIM}Terminal virtual: tudo roda no seu navegador.${RESET}`,
  `Digite ${BOLD_BLUE}help${RESET} para ver os comandos disponíveis.`,
  '',
].join('\r\n');

function crlf(text: string): string {
  return text.replace(/\r?\n/g, '\r\n');
}

function commonPrefix(items: string[]): string {
  if (items.length === 0) return '';
  let prefix = items[0];
  for (const item of items.slice(1)) {
    let i = 0;
    while (i < prefix.length && i < item.length && prefix[i] === item[i]) i++;
    prefix = prefix.slice(0, i);
  }
  return prefix;
}

function currentPrompt(): string {
  return promptFor(useGameStore.getState());
}

function colorPrompt(prompt: string): string {
  const match = /^(.*?):(.*?)(\s\([^)]*\))?(\$ )$/.exec(prompt);
  if (!match) return prompt;
  const [, who, cwd, branch = '', tail] = match;
  return `\x1b[1;32m${who}${RESET}:\x1b[1;34m${cwd}${RESET}\x1b[33m${branch}${RESET}${tail}`;
}

export function Terminal() {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const term = new XTerm({
      cursorBlink: true,
      convertEol: false,
      fontFamily: "ui-monospace, SFMono-Regular, 'JetBrains Mono', Menlo, Consolas, monospace",
      fontSize: 13,
      lineHeight: 1.2,
      scrollback: 2000,
      theme: {
        background: '#0d1117',
        foreground: '#e6edf3',
        cursor: '#2f81f7',
        selectionBackground: '#264f78',
        black: '#484f58',
        red: '#ff7b72',
        green: '#3fb950',
        yellow: '#d29922',
        blue: '#58a6ff',
        magenta: '#bc8cff',
        cyan: '#39c5cf',
        white: '#b1bac4',
        brightBlack: '#6e7681',
        brightRed: '#ffa198',
        brightGreen: '#56d364',
        brightYellow: '#e3b341',
        brightBlue: '#79c0ff',
        brightMagenta: '#d2a8ff',
        brightCyan: '#56d4dd',
        brightWhite: '#ffffff',
      },
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(container);

    const safeFit = () => {
      if (container.clientWidth === 0 || container.clientHeight === 0) return;
      try {
        fit.fit();
      } catch {
        /* terminal not measurable yet */
      }
    };
    safeFit();

    let line = '';
    let historyIndex: number | null = null;
    let draft = '';

    const writePrompt = () => term.write(colorPrompt(currentPrompt()));
    const replaceLine = (next: string) => {
      term.write(`\r\x1b[K`);
      writePrompt();
      line = next;
      term.write(line);
    };

    term.write(BANNER + '\r\n');
    writePrompt();

    const execute = () => {
      term.write('\r\n');
      const input = line;
      line = '';
      historyIndex = null;
      draft = '';
      if (input.trim() !== '') {
        const result = useGameStore.getState().runCommand(input);
        if (result.clear) term.write('\x1b[2J\x1b[3J\x1b[H');
        if (result.stdout) {
          const out = crlf(result.stdout);
          term.write(out.endsWith('\r\n') ? out : out + '\r\n');
        }
        if (result.stderr) {
          const err = crlf(result.stderr.replace(/\n$/, ''));
          term.write(`${RED}${err}${RESET}\r\n`);
          if (useGameStore.getState().soundOn) playSound('error');
        }
      }
      writePrompt();
    };

    const navigateHistory = (direction: -1 | 1) => {
      const state = useGameStore.getState();
      const history = state.worlds[state.mode].session.history;
      if (history.length === 0) return;
      if (historyIndex === null) {
        if (direction === 1) return;
        draft = line;
        historyIndex = history.length - 1;
      } else {
        historyIndex += direction;
      }
      if (historyIndex < 0) historyIndex = 0;
      if (historyIndex >= history.length) {
        historyIndex = null;
        replaceLine(draft);
        return;
      }
      replaceLine(history[historyIndex]);
    };

    const complete = () => {
      const candidates = completeInput(line);
      if (candidates.length === 0) {
        term.write('\x07');
        return;
      }
      const start = line.search(/[^\s;|>&]*$/);
      const word = line.slice(start);
      if (candidates.length === 1) {
        const only = candidates[0];
        const addition = only.slice(word.length) + (only.endsWith('/') ? '' : ' ');
        line += addition;
        term.write(addition);
        return;
      }
      const prefix = commonPrefix(candidates);
      const display = candidates.map((c) => {
        const trimmed = c.endsWith('/') ? c.slice(0, -1) : c;
        return trimmed.slice(trimmed.lastIndexOf('/') + 1) + (c.endsWith('/') ? '/' : '');
      });
      term.write('\r\n' + display.join('  ') + '\r\n');
      line = line.slice(0, start) + (prefix.length > word.length ? prefix : word);
      writePrompt();
      term.write(line);
    };

    const handleData = (data: string) => {
      let i = 0;
      while (i < data.length) {
        if (data.startsWith('\x1b[A', i)) {
          navigateHistory(-1);
          i += 3;
          continue;
        }
        if (data.startsWith('\x1b[B', i)) {
          navigateHistory(1);
          i += 3;
          continue;
        }
        const ch = data[i];
        if (ch === '\x1b') {
          i += 1;
          if (data[i] === 'O') {
            i += 2;
          } else if (data[i] === '[') {
            i += 1;
            while (i < data.length && /[0-9;]/.test(data[i])) i += 1;
            i += 1;
          }
          continue;
        }
        i += 1;
        if (ch === '\r') {
          execute();
          if (data[i] === '\n') i += 1;
        } else if (ch === '\n') {
          execute();
        } else if (ch === '\x7f' || ch === '\b') {
          if (line.length > 0) {
            line = line.slice(0, -1);
            term.write('\b \b');
          }
        } else if (ch === '\x03') {
          term.write('^C\r\n');
          line = '';
          historyIndex = null;
          writePrompt();
        } else if (ch === '\x0c') {
          term.write('\x1b[2J\x1b[3J\x1b[H');
          writePrompt();
          term.write(line);
        } else if (ch === '\t') {
          complete();
        } else if (ch >= ' ') {
          line += ch;
          term.write(ch);
          if (useGameStore.getState().soundOn) playSound('key');
        }
      }
    };

    const dataSub = term.onData(handleData);

    let previousMode = useGameStore.getState().mode;
    const unsubscribe = useGameStore.subscribe((state) => {
      if (state.mode === previousMode) return;
      previousMode = state.mode;
      line = '';
      historyIndex = null;
      const label = state.mode === 'campaign' ? 'Modo campanha' : 'Modo sandbox';
      term.write(`\r\x1b[K${DIM}— ${label} —${RESET}\r\n`);
      writePrompt();
    });

    const observer = new ResizeObserver(() => safeFit());
    observer.observe(container);

    return () => {
      observer.disconnect();
      unsubscribe();
      dataSub.dispose();
      term.dispose();
    };
  }, []);

  return (
    <section aria-label="Terminal" className="flex h-full min-h-0 flex-col bg-[#0d1117]">
      <div className="flex h-8 shrink-0 items-center gap-2 border-b border-[#30363d] px-3">
        <span className="text-[11px] font-semibold tracking-wider text-[#8b949e] uppercase">Terminal</span>
        <span className="font-mono text-[11px] text-[#6e7681]">bash</span>
      </div>
      <div className="min-h-0 flex-1 overflow-hidden py-1 pl-2">
        <div ref={containerRef} className="h-full w-full" data-testid="terminal" />
      </div>
    </section>
  );
}
