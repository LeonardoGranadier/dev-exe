import { describe, expect, it } from 'vitest';
import { VirtualFS } from '../../fs/VirtualFS';
import type { ShellSession } from '../../types';
import { Shell } from '../Shell';
import { createAllCommands } from './index';

const APP = '/home/dev/app';

function setup() {
  const fs = new VirtualFS();
  fs.mkdir(`${APP}/src`, { recursive: true });
  fs.writeFile(`${APP}/src/main.ts`, 'export const x = 1;\n');
  const session: ShellSession = { cwd: APP, history: [] };
  const shell = new Shell(createAllCommands());
  return (line: string) => shell.execute(line, fs, session);
}

describe('code <arquivo>', () => {
  it('pede a abertura do arquivo no editor, com caminho absoluto', () => {
    const run = setup();
    const result = run('code src/main.ts');
    expect(result).toMatchObject({ exitCode: 0, stderr: '', openInEditor: `${APP}/src/main.ts` });
  });

  it('recusa arquivo inexistente sem pedir abertura', () => {
    const run = setup();
    const result = run('code naoexiste.ts');
    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain('Arquivo ou diretório inexistente');
    expect(result.openInEditor).toBeUndefined();
  });

  it('recusa diretório', () => {
    const run = setup();
    const result = run('code src');
    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain('É um diretório');
    expect(result.openInEditor).toBeUndefined();
  });

  it('exige exatamente um argumento', () => {
    const run = setup();
    expect(run('code').stderr).toBe('code: uso: code <arquivo>');
    expect(run('code a.ts b.ts').exitCode).toBe(1);
  });
});
