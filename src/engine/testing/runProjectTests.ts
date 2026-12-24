import type { VirtualFS } from '../fs/VirtualFS';
import { joinPath, normalizePath } from '../fs/path';
import { evaluateExpression, inspect, isTruthy, LangError, loadModule, type Scope, type SourceFile } from '../lang';
import type { TestCaseResult, TestReport } from '../types';

const SEPARATOR = ' :: ';
const FORMAT_ERROR = 'formato inválido, use: nome :: expressão';
const NO_TESTS_ERROR = 'Nenhum arquivo de teste encontrado em tests/';

function loadSources(fs: VirtualFS, projectDir: string): SourceFile[] {
  const root = normalizePath(projectDir);
  const prefix = root === '/' ? '/' : `${root}/`;
  return fs
    .listFiles(joinPath(root, 'src'))
    .filter((path) => path.endsWith('.js'))
    .map((path) => ({ name: path.slice(prefix.length), code: fs.readFile(path) }));
}

function listSpecFiles(fs: VirtualFS, testsDir: string): string[] {
  if (!fs.isDir(testsDir)) return [];
  return fs.readdir(testsDir).filter((name) => name.endsWith('.spec') && fs.isFile(`${testsDir}/${name}`));
}

function describeError(error: unknown): string {
  if (error instanceof LangError) {
    return error.kind === 'Error' ? error.message : `${error.kind}: ${error.message}`;
  }
  return String(error);
}

function runLine(
  line: string,
  lineNumber: number,
  file: string,
  scope: Scope,
  hasLoadErrors: boolean,
): TestCaseResult {
  const trimmed = line.trim();
  const separatorIndex = trimmed.indexOf(SEPARATOR);
  const name = separatorIndex < 0 ? trimmed : trimmed.slice(0, separatorIndex).trim();
  const code = separatorIndex < 0 ? '' : trimmed.slice(separatorIndex + SEPARATOR.length).trim();

  if (separatorIndex < 0 || name === '' || code === '') {
    return { file, line: lineNumber, name, passed: false, error: FORMAT_ERROR };
  }

  try {
    const value = evaluateExpression(code, scope);
    if (isTruthy(value)) return { file, line: lineNumber, name, passed: true };
    return { file, line: lineNumber, name, passed: false, error: `esperado true, recebido ${inspect(value)}` };
  } catch (error) {
    const message = describeError(error);
    const hint = hasLoadErrors ? ' (veja os erros de carga em src/)' : '';
    return { file, line: lineNumber, name, passed: false, error: `${message}${hint}` };
  }
}

export function runProjectTests(fs: VirtualFS, projectDir: string): TestReport {
  const root = normalizePath(projectDir);
  const testsDir = joinPath(root, 'tests');
  const specNames = listSpecFiles(fs, testsDir);

  const mod = loadModule(loadSources(fs, root));
  const loadErrors = mod.errors.map((error) => `${error.file}: ${error.message}`);

  if (specNames.length === 0) {
    loadErrors.push(NO_TESTS_ERROR);
    return { total: 0, passed: 0, failed: 0, results: [], loadErrors };
  }

  const results: TestCaseResult[] = [];
  for (const specName of specNames) {
    const file = `tests/${specName}`;
    const lines = fs.readFile(`${testsDir}/${specName}`).split(/\r?\n/);
    lines.forEach((line, index) => {
      const trimmed = line.trim();
      if (trimmed === '' || trimmed.startsWith('#')) return;
      results.push(runLine(line, index + 1, file, mod.scope, mod.errors.length > 0));
    });
  }

  const passed = results.filter((result) => result.passed).length;
  return {
    total: results.length,
    passed,
    failed: results.length - passed,
    results,
    loadErrors,
  };
}
