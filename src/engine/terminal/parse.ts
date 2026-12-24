export type Connector = ';' | '&&';

export interface Redirect {
  mode: '>' | '>>';
  target: string;
}

export interface SimpleCommand {
  words: string[];
  redirect?: Redirect;
}

export interface Statement {
  command: SimpleCommand;
  connector?: Connector;
}

export type ParseResult = { ok: true; statements: Statement[] } | { ok: false; error: string };

export const SYNTAX_UNCLOSED_QUOTE = 'erro de sintaxe: aspas não fechadas';
export const PIPES_UNSUPPORTED = 'pipes ainda não suportados';

type Token = { kind: 'word'; value: string } | { kind: 'op'; value: ';' | '&&' | '>' | '>>' | '|' };

export function tokenize(line: string): { ok: true; tokens: Token[] } | { ok: false; error: string } {
  const tokens: Token[] = [];
  let current = '';
  let hasWord = false;
  let quote: '"' | "'" | null = null;
  let i = 0;

  const flush = () => {
    if (hasWord) tokens.push({ kind: 'word', value: current });
    current = '';
    hasWord = false;
  };

  while (i < line.length) {
    const ch = line[i];

    if (quote) {
      if (ch === quote) {
        quote = null;
      } else if (ch === '\\' && quote === '"' && i + 1 < line.length && (line[i + 1] === '"' || line[i + 1] === '\\')) {
        current += line[i + 1];
        i += 1;
      } else {
        current += ch;
      }
      i += 1;
      continue;
    }

    if (ch === "'" || ch === '"') {
      quote = ch;
      hasWord = true;
      i += 1;
      continue;
    }

    if (ch === '\\' && i + 1 < line.length) {
      current += line[i + 1];
      hasWord = true;
      i += 2;
      continue;
    }

    if (ch === ' ' || ch === '\t') {
      flush();
      i += 1;
      continue;
    }

    if (ch === ';') {
      flush();
      tokens.push({ kind: 'op', value: ';' });
      i += 1;
      continue;
    }

    if (ch === '&' && line[i + 1] === '&') {
      flush();
      tokens.push({ kind: 'op', value: '&&' });
      i += 2;
      continue;
    }

    if (ch === '>') {
      flush();
      if (line[i + 1] === '>') {
        tokens.push({ kind: 'op', value: '>>' });
        i += 2;
      } else {
        tokens.push({ kind: 'op', value: '>' });
        i += 1;
      }
      continue;
    }

    if (ch === '|') {
      flush();
      tokens.push({ kind: 'op', value: '|' });
      i += 1;
      continue;
    }

    current += ch;
    hasWord = true;
    i += 1;
  }

  if (quote) return { ok: false, error: SYNTAX_UNCLOSED_QUOTE };
  flush();
  return { ok: true, tokens };
}

export function parseLine(line: string): ParseResult {
  const lexed = tokenize(line);
  if (!lexed.ok) return lexed;

  const statements: Statement[] = [];
  let words: string[] = [];
  let redirect: Redirect | undefined;
  let pendingRedirect: '>' | '>>' | null = null;

  const finishCommand = (connector?: Connector): ParseResult | null => {
    if (pendingRedirect) return { ok: false, error: 'erro de sintaxe: redirecionamento sem destino' };
    if (words.length === 0) {
      if (redirect || connector) return { ok: false, error: 'erro de sintaxe: comando ausente' };
      return null;
    }
    const command: SimpleCommand = redirect ? { words, redirect } : { words };
    statements.push(connector ? { command, connector } : { command });
    words = [];
    redirect = undefined;
    return null;
  };

  for (const token of lexed.tokens) {
    if (token.kind === 'word') {
      if (pendingRedirect) {
        redirect = { mode: pendingRedirect, target: token.value };
        pendingRedirect = null;
      } else {
        words.push(token.value);
      }
      continue;
    }

    if (token.value === '|') return { ok: false, error: PIPES_UNSUPPORTED };

    if (token.value === '>' || token.value === '>>') {
      if (pendingRedirect || redirect) return { ok: false, error: 'erro de sintaxe: redirecionamento duplicado' };
      pendingRedirect = token.value;
      continue;
    }

    const connector = token.value;
    const err = finishCommand(connector);
    if (err) return err;
  }

  const trailing = finishCommand();
  if (trailing) return trailing;
  const last = statements[statements.length - 1];
  if (last?.connector === '&&') {
    return { ok: false, error: 'erro de sintaxe: operador sem comando seguinte' };
  }
  return { ok: true, statements };
}
