import type { VirtualFS } from '../../fs/VirtualFS';
import { resolvePath } from '../../fs/path';
import type { CommandHandler, ShellSession } from '../../types';
import { failure, parseFlags, success } from './util';

const DEFAULT_LINE_COUNT = 10;

function splitLines(content: string): string[] {
  if (content === '') return [];
  const lines = content.split('\n');
  return content.endsWith('\n') ? lines.slice(0, -1) : lines;
}

function readTextFile(
  name: string,
  operand: string,
  fs: VirtualFS,
  session: ShellSession,
): { ok: true; content: string } | { ok: false; error: string } {
  const node = fs.lookup(resolvePath(session.cwd, operand));
  if (!node) return { ok: false, error: `${name}: ${operand}: Arquivo ou diretório inexistente` };
  if (node.kind === 'dir') return { ok: false, error: `${name}: ${operand}: É um diretório` };
  return { ok: true, content: node.content };
}

const grep: CommandHandler = (args, { fs, session }) => {
  const parsed = parseFlags('grep', args, ['i', 'n']);
  if (!parsed.ok) return failure(parsed.error, 2);
  const [pattern, ...files] = parsed.operands;
  if (pattern === undefined) return failure('grep: falta padrão', 2);
  if (files.length === 0) return failure('grep: falta arquivo', 2);

  const ignoreCase = parsed.flags.has('i');
  const numbered = parsed.flags.has('n');
  const needle = ignoreCase ? pattern.toLowerCase() : pattern;
  const withName = files.length > 1;
  const outputLines: string[] = [];
  const errors: string[] = [];

  for (const file of files) {
    const read = readTextFile('grep', file, fs, session);
    if (!read.ok) {
      errors.push(read.error);
      continue;
    }
    splitLines(read.content).forEach((line, index) => {
      const haystack = ignoreCase ? line.toLowerCase() : line;
      if (!haystack.includes(needle)) return;
      const prefix = [withName ? file : '', numbered ? String(index + 1) : ''].filter((part) => part !== '');
      outputLines.push([...prefix, line].join(':'));
    });
  }

  if (errors.length > 0) return { stdout: outputLines.join('\n'), stderr: errors.join('\n'), exitCode: 2 };
  return { stdout: outputLines.join('\n'), stderr: '', exitCode: outputLines.length > 0 ? 0 : 1 };
};

function parseLineCount(
  name: string,
  args: string[],
): { ok: true; count: number; operands: string[] } | { ok: false; error: string } {
  let count = DEFAULT_LINE_COUNT;
  const operands: string[] = [];

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg !== '-n') {
      if (arg.startsWith('-') && arg !== '-') return { ok: false, error: `${name}: opção inválida -- '${arg}'` };
      operands.push(arg);
      continue;
    }
    const value = args[index + 1];
    if (value === undefined) return { ok: false, error: `${name}: opção requer um argumento -- 'n'` };
    if (!/^\d+$/.test(value)) return { ok: false, error: `${name}: número de linhas inválido: '${value}'` };
    count = Number(value);
    index += 1;
  }

  return { ok: true, count, operands };
}

function sliceCommand(name: 'head' | 'tail'): CommandHandler {
  return (args, { fs, session }) => {
    const parsed = parseLineCount(name, args);
    if (!parsed.ok) return failure(parsed.error, 2);
    if (parsed.operands.length === 0) return failure(`${name}: falta arquivo`, 2);
    if (parsed.operands.length > 1) return failure(`${name}: apenas um arquivo por vez`, 2);

    const operand = parsed.operands[0];
    const read = readTextFile(name, operand, fs, session);
    if (!read.ok) return failure(read.error, 1);

    const lines = splitLines(read.content);
    const selected =
      name === 'head'
        ? lines.slice(0, parsed.count)
        : lines.slice(Math.max(0, lines.length - parsed.count));
    return success(selected.join('\n'));
  };
}

const wc: CommandHandler = (args, { fs, session }) => {
  const parsed = parseFlags('wc', args, ['l']);
  if (!parsed.ok) return failure(parsed.error, 2);
  if (!parsed.flags.has('l')) return failure('wc: apenas a opção -l é suportada (use: wc -l <arquivo>)', 2);
  if (parsed.operands.length === 0) return failure('wc: falta arquivo', 2);
  if (parsed.operands.length > 1) return failure('wc: apenas um arquivo por vez', 2);

  const operand = parsed.operands[0];
  const read = readTextFile('wc', operand, fs, session);
  if (!read.ok) return failure(read.error, 1);

  const newlines = read.content.split('\n').length - 1;
  return success(`${newlines} ${operand}`);
};

export const TEXT_COMMANDS: Record<string, CommandHandler> = {
  grep,
  head: sliceCommand('head'),
  tail: sliceCommand('tail'),
  wc,
};
