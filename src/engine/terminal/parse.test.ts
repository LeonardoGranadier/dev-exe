import { describe, expect, it } from 'vitest';
import { PIPES_UNSUPPORTED, SYNTAX_UNCLOSED_QUOTE, parseLine, tokenize } from './parse';

function words(line: string): string[][] {
  const result = parseLine(line);
  if (!result.ok) throw new Error(result.error);
  return result.statements.map((statement) => statement.command.words);
}

describe('tokenize', () => {
  it('separa palavras e respeita aspas simples e duplas', () => {
    const result = tokenize(`echo "a b" 'c d' e`);
    expect(result).toEqual({
      ok: true,
      tokens: [
        { kind: 'word', value: 'echo' },
        { kind: 'word', value: 'a b' },
        { kind: 'word', value: 'c d' },
        { kind: 'word', value: 'e' },
      ],
    });
  });

  it('aceita escape de espaço com barra invertida', () => {
    expect(words('ls my\\ dir')).toEqual([['ls', 'my dir']]);
  });

  it('preserva aspas vazias como palavra', () => {
    expect(words('echo ""')).toEqual([['echo', '']]);
  });

  it('trata barra invertida dentro de aspas duplas', () => {
    expect(words('echo "a\\"b"')).toEqual([['echo', 'a"b']]);
  });

  it('trata operadores dentro de aspas como texto', () => {
    expect(words(`echo "a;b" 'c && d' 'e > f'`)).toEqual([['echo', 'a;b', 'c && d', 'e > f']]);
  });

  it('reporta aspas não fechadas', () => {
    expect(tokenize('echo "oi')).toEqual({ ok: false, error: SYNTAX_UNCLOSED_QUOTE });
    expect(tokenize("echo 'oi")).toEqual({ ok: false, error: SYNTAX_UNCLOSED_QUOTE });
  });
});

describe('parseLine', () => {
  it('separa comandos com ; e &&, marcando o conector de cada um', () => {
    const result = parseLine('a; b && c');
    expect(result).toEqual({
      ok: true,
      statements: [
        { command: { words: ['a'] }, connector: ';' },
        { command: { words: ['b'] }, connector: '&&' },
        { command: { words: ['c'] } },
      ],
    });
  });

  it('extrai redirecionamento > e >> com o destino', () => {
    expect(parseLine('echo oi >> out.txt')).toEqual({
      ok: true,
      statements: [{ command: { words: ['echo', 'oi'], redirect: { mode: '>>', target: 'out.txt' } } }],
    });
    expect(parseLine('echo oi>arq.txt')).toEqual({
      ok: true,
      statements: [{ command: { words: ['echo', 'oi'], redirect: { mode: '>', target: 'arq.txt' } } }],
    });
  });

  it('aceita ; no fim da linha', () => {
    expect(words('ls;')).toEqual([['ls']]);
  });

  it('rejeita pipes com mensagem clara', () => {
    expect(parseLine('ls | wc -l')).toEqual({ ok: false, error: PIPES_UNSUPPORTED });
  });

  it('rejeita && sem comando seguinte', () => {
    const result = parseLine('ls &&');
    expect(result.ok).toBe(false);
  });

  it('rejeita redirecionamento sem destino', () => {
    const result = parseLine('echo oi >');
    expect(result.ok).toBe(false);
  });

  it('rejeita comando ausente antes de ;', () => {
    const result = parseLine('; ls');
    expect(result.ok).toBe(false);
  });

  it('propaga erro de aspas não fechadas', () => {
    expect(parseLine('echo "x')).toEqual({ ok: false, error: SYNTAX_UNCLOSED_QUOTE });
  });
});
