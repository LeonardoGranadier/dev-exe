import { describe, expect, it } from 'vitest';
import { VirtualFS } from '../fs/VirtualFS';
import { ignoreMatcher } from './ignore';

const ROOT = '/home/dev/app';

function matcherFor(text: string): (rel: string) => boolean {
  const fs = new VirtualFS();
  fs.mkdir(ROOT, { recursive: true });
  fs.writeFile(`${ROOT}/.gitignore`, text);
  return ignoreMatcher(fs, ROOT);
}

describe('ignoreMatcher', () => {
  it('ignora comentários e linhas em branco', () => {
    const ignored = matcherFor('# node_modules\n\n');
    expect(ignored('node_modules/x.js')).toBe(false);
  });

  it('nome exato vale em qualquer nível do repositório', () => {
    const ignored = matcherFor('.env\n');
    expect(ignored('.env')).toBe(true);
    expect(ignored('src/.env')).toBe(true);
    expect(ignored('.envrc')).toBe(false);
  });

  it('asterisco casa apenas com o nome do arquivo, em qualquer pasta', () => {
    const ignored = matcherFor('*.log\n');
    expect(ignored('app.log')).toBe(true);
    expect(ignored('logs/app.log')).toBe(true);
    expect(ignored('app.logx')).toBe(false);
  });

  it('dir/ ignora o diretório e tudo dentro dele, mas não um arquivo com o mesmo nome', () => {
    const ignored = matcherFor('build/\n');
    expect(ignored('build/out.js')).toBe(true);
    expect(ignored('src/build/out.js')).toBe(true);
    expect(ignored('build')).toBe(false);
  });

  it('padrão com barra no meio ou no início é relativo à raiz', () => {
    const ignored = matcherFor('/todo.txt\ndocs/rascunho.md\n');
    expect(ignored('todo.txt')).toBe(true);
    expect(ignored('docs/todo.txt')).toBe(false);
    expect(ignored('docs/rascunho.md')).toBe(true);
    expect(ignored('a/docs/rascunho.md')).toBe(false);
  });

  it('** casa qualquer profundidade', () => {
    const ignored = matcherFor('**/cache/*.tmp\n');
    expect(ignored('cache/a.tmp')).toBe(true);
    expect(ignored('x/y/cache/a.tmp')).toBe(true);
    expect(ignored('cache/sub/a.tmp')).toBe(false);
  });

  it('negação reinclui um arquivo, mas não um arquivo dentro de diretório excluído', () => {
    const files = matcherFor('*.log\n!keep.log\n');
    expect(files('keep.log')).toBe(false);
    expect(files('other.log')).toBe(true);

    const dirs = matcherFor('logs/\n!logs/keep.txt\n');
    expect(dirs('logs/keep.txt')).toBe(true);
  });

  it('aceita barra invertida para escapar # e ! no início da linha', () => {
    const ignored = matcherFor('\\#raw\n\\!bang\n');
    expect(ignored('#raw')).toBe(true);
    expect(ignored('!bang')).toBe(true);
  });

  it('aceita finais de linha CRLF', () => {
    const ignored = matcherFor('a.txt\r\nb.txt\r\n');
    expect(ignored('a.txt')).toBe(true);
    expect(ignored('b.txt')).toBe(true);
  });

  it('sem .gitignore nada é ignorado', () => {
    const fs = new VirtualFS();
    fs.mkdir(ROOT, { recursive: true });
    expect(ignoreMatcher(fs, ROOT)('qualquer.log')).toBe(false);
  });
});
