import { syntaxError } from './errors';

export type TokenKind = 'number' | 'string' | 'ident' | 'punct' | 'eof';

export interface Token {
  kind: TokenKind;
  value: string;
  line: number;
  number?: number;
}

const PUNCTUATORS = [
  '===', '!==',
  '==', '!=', '<=', '>=', '&&', '||', '++', '--', '+=', '-=', '*=', '/=',
  '+', '-', '*', '/', '%', '<', '>', '=', '!', '?', ':', '(', ')', '[', ']', '{', '}', ',', ';', '.',
];

const ESCAPES: Record<string, string> = {
  n: '\n',
  t: '\t',
  r: '\r',
  '0': '\0',
  '\\': '\\',
  "'": "'",
  '"': '"',
};

function isDigit(ch: string): boolean {
  return ch >= '0' && ch <= '9';
}

function isIdentStart(ch: string): boolean {
  return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_' || ch === '$';
}

function isIdentPart(ch: string): boolean {
  return isIdentStart(ch) || isDigit(ch);
}

export function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  let line = 1;

  const peekAt = (offset: number): string => source.charAt(i + offset);

  while (i < source.length) {
    const ch = source.charAt(i);

    if (ch === '\n') {
      line++;
      i++;
      continue;
    }
    if (ch === ' ' || ch === '\t' || ch === '\r') {
      i++;
      continue;
    }
    if (ch === '/' && peekAt(1) === '/') {
      while (i < source.length && source.charAt(i) !== '\n') i++;
      continue;
    }
    if (ch === '/' && peekAt(1) === '*') {
      const startLine = line;
      i += 2;
      while (i < source.length && !(source.charAt(i) === '*' && peekAt(1) === '/')) {
        if (source.charAt(i) === '\n') line++;
        i++;
      }
      if (i >= source.length) throw syntaxError('comentário /* não foi fechado', startLine);
      i += 2;
      continue;
    }

    if (isDigit(ch) || (ch === '.' && isDigit(peekAt(1)))) {
      const start = i;
      while (i < source.length && isDigit(source.charAt(i))) i++;
      if (source.charAt(i) === '.' && isDigit(peekAt(1))) {
        i++;
        while (i < source.length && isDigit(source.charAt(i))) i++;
      }
      const text = source.slice(start, i);
      tokens.push({ kind: 'number', value: text, line, number: Number(text) });
      continue;
    }

    if (isIdentStart(ch)) {
      const start = i;
      while (i < source.length && isIdentPart(source.charAt(i))) i++;
      tokens.push({ kind: 'ident', value: source.slice(start, i), line });
      continue;
    }

    if (ch === '"' || ch === "'") {
      const startLine = line;
      i++;
      let value = '';
      let closed = false;
      while (i < source.length) {
        const c = source.charAt(i);
        if (c === ch) {
          closed = true;
          i++;
          break;
        }
        if (c === '\n') throw syntaxError('string não fechada antes do fim da linha', startLine);
        if (c === '\\') {
          const next = peekAt(1);
          if (next in ESCAPES) {
            value += ESCAPES[next];
            i += 2;
            continue;
          }
          value += next;
          i += 2;
          continue;
        }
        value += c;
        i++;
      }
      if (!closed) throw syntaxError('string não fechada', startLine);
      tokens.push({ kind: 'string', value, line: startLine });
      continue;
    }

    const punct = PUNCTUATORS.find((p) => source.startsWith(p, i));
    if (punct) {
      tokens.push({ kind: 'punct', value: punct, line });
      i += punct.length;
      continue;
    }

    throw syntaxError(`caractere inesperado '${ch}'`, line);
  }

  tokens.push({ kind: 'eof', value: '', line });
  return tokens;
}
