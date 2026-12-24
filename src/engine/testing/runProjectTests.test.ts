import { describe, expect, it } from 'vitest';
import { VirtualFS } from '../fs/VirtualFS';
import { runProjectTests } from './runProjectTests';

const PROJECT = '/home/dev/loja';

const DESCONTO_JS = 'function calcularDesconto(preco, percentual) { return preco - preco * percentual / 100; }';

function buildProject(files: Record<string, string>): VirtualFS {
  const fs = new VirtualFS();
  fs.mkdir(`${PROJECT}/src`, { recursive: true });
  fs.mkdir(`${PROJECT}/tests`, { recursive: true });
  for (const [path, content] of Object.entries(files)) {
    const fullPath = `${PROJECT}/${path}`;
    fs.mkdir(fullPath.slice(0, fullPath.lastIndexOf('/')), { recursive: true });
    fs.writeFile(fullPath, content);
  }
  return fs;
}

describe('runProjectTests', () => {
  it('passa com a função de desconto correta', () => {
    const fs = buildProject({
      'src/desconto.js': DESCONTO_JS,
      'tests/desconto.spec': 'desconto 10% :: calcularDesconto(100, 10) === 90',
    });
    const report = runProjectTests(fs, PROJECT);
    expect(report.loadErrors).toEqual([]);
    expect(report.total).toBe(1);
    expect(report.passed).toBe(1);
    expect(report.failed).toBe(0);
    expect(report.results[0]).toEqual({
      file: 'tests/desconto.spec',
      line: 1,
      name: 'desconto 10%',
      passed: true,
    });
  });

  it('falha com a expressão que retorna false, sem erro de execução', () => {
    const fs = buildProject({
      'src/desconto.js': 'function calcularDesconto(preco, percentual) { return preco - percentual - 1; }',
      'tests/desconto.spec': 'errado :: calcularDesconto(100, 10) === 90',
    });
    const report = runProjectTests(fs, PROJECT);
    expect(report.failed).toBe(1);
    expect(report.results[0].passed).toBe(false);
    expect(report.results[0].error).toBe('esperado true, recebido false');
  });

  it('aceita qualquer valor truthy, não só true', () => {
    const fs = buildProject({
      'tests/a.spec': 'nome nao vazio :: "abc"',
    });
    const report = runProjectTests(fs, PROJECT);
    expect(report.results[0].passed).toBe(true);
  });

  it('reporta linha mal formada sem derrubar os outros testes', () => {
    const fs = buildProject({
      'src/desconto.js': DESCONTO_JS,
      'tests/desconto.spec': 'linha sem separador\ndesconto :: calcularDesconto(100, 10) === 90',
    });
    const report = runProjectTests(fs, PROJECT);
    expect(report.total).toBe(2);
    expect(report.results[0]).toMatchObject({
      line: 1,
      passed: false,
      error: 'formato inválido, use: nome :: expressão',
    });
    expect(report.results[1].passed).toBe(true);
  });

  it('reporta erro de expressão mal escrita como falha do teste', () => {
    const fs = buildProject({
      'src/desconto.js': DESCONTO_JS,
      'tests/desconto.spec': 'malformado :: calcularDesconto(100, 10 ===',
    });
    const report = runProjectTests(fs, PROJECT);
    expect(report.results[0].passed).toBe(false);
    expect(report.results[0].error).toMatch(/^SyntaxError: /);
  });

  it('registra erro de sintaxe em src/ com arquivo e linha, e os testes que dependem dele falham', () => {
    const fs = buildProject({
      'src/desconto.js': 'function calcularDesconto(preco, percentual) {\n  return preco - ;\n}',
      'src/outro.js': 'function dobro(x) { return x * 2; }',
      'tests/desconto.spec': 'desconto :: calcularDesconto(100, 10) === 90\ndobro :: dobro(2) === 4',
    });
    const report = runProjectTests(fs, PROJECT);
    expect(report.loadErrors).toEqual(["src/desconto.js: SyntaxError: token inesperado ';' (linha 2)"]);
    expect(report.results[0].passed).toBe(false);
    expect(report.results[0].error).toContain('ReferenceError: calcularDesconto is not defined');
    expect(report.results[1].passed).toBe(true);
  });

  it('retorna total 0 quando tests/ não existe', () => {
    const fs = new VirtualFS();
    fs.mkdir(`${PROJECT}/src`, { recursive: true });
    fs.writeFile(`${PROJECT}/src/desconto.js`, DESCONTO_JS);
    const report = runProjectTests(fs, PROJECT);
    expect(report.total).toBe(0);
    expect(report.passed).toBe(0);
    expect(report.failed).toBe(0);
    expect(report.results).toEqual([]);
    expect(report.loadErrors).toEqual(['Nenhum arquivo de teste encontrado em tests/']);
  });

  it('retorna total 0 quando tests/ existe sem arquivos .spec', () => {
    const fs = buildProject({ 'src/desconto.js': DESCONTO_JS, 'tests/notas.txt': 'nada' });
    const report = runProjectTests(fs, PROJECT);
    expect(report.total).toBe(0);
    expect(report.loadErrors).toEqual(['Nenhum arquivo de teste encontrado em tests/']);
  });

  it('ordena specs alfabeticamente e ignora linhas vazias e comentários', () => {
    const fs = buildProject({
      'src/main.js': 'function um() { return 1; }',
      'tests/b.spec': '# comentário\n\nsegundo :: um() === 1',
      'tests/a.spec': 'primeiro :: um() === 1\n   \n# outro\nterceiro :: um() === 2',
    });
    const report = runProjectTests(fs, PROJECT);
    expect(report.results.map((r) => [r.file, r.line, r.name, r.passed])).toEqual([
      ['tests/a.spec', 1, 'primeiro', true],
      ['tests/a.spec', 4, 'terceiro', false],
      ['tests/b.spec', 3, 'segundo', true],
    ]);
    expect(report.total).toBe(3);
    expect(report.passed).toBe(2);
    expect(report.failed).toBe(1);
  });

  it('separa nome e expressão no primeiro " :: ", mesmo se a expressão tiver " :: " em texto', () => {
    const fs = buildProject({
      'src/main.js': 'function f() { return "a :: b"; }',
      'tests/t.spec': 'um :: f() === "a :: b"',
    });
    const report = runProjectTests(fs, PROJECT);
    expect(report.results[0]).toMatchObject({ name: 'um', passed: true });
  });

  it('não grava nada no VirtualFS', () => {
    const fs = buildProject({
      'src/desconto.js': DESCONTO_JS,
      'tests/desconto.spec': 'desconto :: calcularDesconto(100, 10) === 90',
    });
    const before = JSON.stringify(fs.snapshot());
    runProjectTests(fs, PROJECT);
    expect(JSON.stringify(fs.snapshot())).toBe(before);
  });

  it('carrega src/ recursivamente e ignora arquivos que não são .js', () => {
    const fs = buildProject({
      'src/desconto.js': DESCONTO_JS,
      'src/lib/ajuda.js': 'function ajuda() { return 1; }',
      'src/notas.txt': 'syntax ( error',
      'tests/desconto.spec': 'desconto :: calcularDesconto(100, 10) === 90\najuda :: ajuda() === 1',
    });
    const report = runProjectTests(fs, PROJECT);
    expect(report.loadErrors).toEqual([]);
    expect(report.passed).toBe(2);
  });
});
