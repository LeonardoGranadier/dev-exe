import { FsError } from '../../fs/VirtualFS';
import type { CommandResult } from '../../types';

export function success(stdout = ''): CommandResult {
  return { stdout, stderr: '', exitCode: 0 };
}

export function failure(stderr: string, exitCode = 1): CommandResult {
  return { stdout: '', stderr, exitCode };
}

export function describeError(error: unknown): string {
  if (error instanceof FsError) {
    switch (error.code) {
      case 'ENOENT':
        return 'Arquivo ou diretório inexistente';
      case 'EEXIST':
        return 'Arquivo existe';
      case 'EISDIR':
        return 'É um diretório';
      case 'ENOTDIR':
        return 'Não é um diretório';
      case 'ENOTEMPTY':
        return 'Diretório não está vazio';
      case 'EPERM':
        return 'Operação não permitida';
    }
  }
  return error instanceof Error ? error.message : String(error);
}

export type FlagParse =
  | { ok: true; flags: Set<string>; operands: string[] }
  | { ok: false; error: string };

export function parseFlags(name: string, args: string[], known: readonly string[]): FlagParse {
  const flags = new Set<string>();
  const operands: string[] = [];
  let optionsEnded = false;

  for (const arg of args) {
    if (optionsEnded || arg === '-' || !arg.startsWith('-')) {
      operands.push(arg);
      continue;
    }
    if (arg === '--') {
      optionsEnded = true;
      continue;
    }
    for (const letter of arg.slice(1)) {
      if (!known.includes(letter)) return { ok: false, error: `${name}: opção inválida -- '${letter}'` };
      flags.add(letter);
    }
  }

  return { ok: true, flags, operands };
}
