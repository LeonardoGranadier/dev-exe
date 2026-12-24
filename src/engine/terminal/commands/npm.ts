import { runProjectTests } from '../../testing/runProjectTests';
import type { CommandHandler, CommandResult } from '../../types';
import { failure } from './util';

const npm: CommandHandler = (args, { fs, session }) => {
  const subcommand = args[0];
  if (subcommand === undefined) return failure('npm: falta subcomando (use: npm test)');
  if (subcommand !== 'test') {
    return failure(`npm: subcomando não suportado: ${subcommand} (use: npm test)`);
  }

  const report = runProjectTests(fs, session.cwd);
  const lines = report.results.map((result) =>
    result.passed ? `✔ ${result.name}` : `✘ ${result.name} — ${result.error ?? 'falhou'}`,
  );
  lines.push(`Testes: ${report.passed} aprovados, ${report.failed} falharam, ${report.total} no total`);

  const result: CommandResult = {
    stdout: lines.join('\n'),
    stderr: report.loadErrors.join('\n'),
    exitCode: report.failed === 0 && report.total > 0 ? 0 : 1,
  };
  return result;
};

export const NPM_COMMANDS: Record<string, CommandHandler> = { npm };
