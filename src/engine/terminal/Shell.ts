import type { VirtualFS } from '../fs/VirtualFS';
import { HOME, dirname, joinPath, resolvePath } from '../fs/path';
import type { CommandHandler, CommandResult, ShellSession } from '../types';
import { type Redirect, type SimpleCommand, type Statement, parseLine } from './parse';

const ENV: Record<string, string> = { HOME, USER: 'dev' };

function joinOutput(acc: string, chunk: string): string {
  if (!acc) return chunk;
  if (!chunk) return acc;
  return acc.endsWith('\n') ? `${acc}${chunk}` : `${acc}\n${chunk}`;
}

function withTrailingNewline(text: string): string {
  return text === '' || text.endsWith('\n') ? text : `${text}\n`;
}

function displayCwd(cwd: string): string {
  if (cwd === HOME) return '~';
  if (cwd.startsWith(`${HOME}/`)) return `~${cwd.slice(HOME.length)}`;
  return cwd;
}

function uniqueSorted(values: string[]): string[] {
  return [...new Set(values)].sort();
}

function redirectError(redirect: Redirect, fs: VirtualFS, session: ShellSession): CommandResult | null {
  const target = resolvePath(session.cwd, redirect.target);
  if (fs.isDir(target)) return { stdout: '', stderr: `${redirect.target}: É um diretório`, exitCode: 1 };
  if (!fs.isDir(dirname(target))) {
    return { stdout: '', stderr: `${redirect.target}: Arquivo ou diretório inexistente`, exitCode: 1 };
  }
  return null;
}

function writeRedirect(output: string, redirect: Redirect, fs: VirtualFS, session: ShellSession): void {
  const target = resolvePath(session.cwd, redirect.target);
  const content = withTrailingNewline(output);
  if (redirect.mode === '>>') fs.appendFile(target, content);
  else fs.writeFile(target, content);
}

export class Shell {
  private readonly commands: Record<string, CommandHandler>;

  constructor(commands: Record<string, CommandHandler>) {
    this.commands = commands;
  }

  execute(line: string, fs: VirtualFS, session: ShellSession): CommandResult {
    if (line.trim() === '') return { stdout: '', stderr: '', exitCode: 0 };
    session.history.push(line);

    const parsed = parseLine(line);
    if (!parsed.ok) return { stdout: '', stderr: parsed.error, exitCode: 2 };

    let stdout = '';
    let stderr = '';
    let exitCode = 0;
    let clear = false;
    let openInEditor: string | undefined;
    let previous: Statement | undefined;

    for (const statement of parsed.statements) {
      const runs = previous?.connector !== '&&' || exitCode === 0;
      previous = statement;
      if (!runs) continue;

      const result = this.runSimple(statement.command, fs, session);
      exitCode = result.exitCode;
      stdout = joinOutput(stdout, result.stdout);
      stderr = joinOutput(stderr, result.stderr);
      clear = clear || result.clear === true;
      openInEditor = result.openInEditor ?? openInEditor;
    }

    return {
      stdout,
      stderr,
      exitCode,
      ...(clear ? { clear: true } : {}),
      ...(openInEditor !== undefined ? { openInEditor } : {}),
    };
  }

  complete(partial: string, fs: VirtualFS, session: ShellSession): string[] {
    const start = partial.search(/[^\s;|>&]*$/);
    const word = partial.slice(start);
    const before = partial.slice(0, start).trimEnd();
    const isCommandPosition = before === '' || before.endsWith(';') || before.endsWith('&&');

    if (isCommandPosition && !word.includes('/')) {
      return uniqueSorted(Object.keys(this.commands).filter((name) => name.startsWith(word)));
    }

    const slash = word.lastIndexOf('/');
    const dirPart = slash === -1 ? '' : word.slice(0, slash + 1);
    const namePrefix = word.slice(slash + 1);
    const dirPath = resolvePath(session.cwd, dirPart === '' ? '.' : dirPart);
    if (!fs.isDir(dirPath)) return [];

    const matches = fs
      .readdir(dirPath)
      .filter((name) => name.startsWith(namePrefix) && (!name.startsWith('.') || namePrefix.startsWith('.')))
      .map((name) => {
        const isDir = fs.isDir(joinPath(dirPath, name));
        return `${dirPart}${name}${isDir ? '/' : ''}`;
      });
    return uniqueSorted(matches);
  }

  prompt(session: ShellSession, branch: string | null): string {
    const suffix = branch === null ? '' : ` (${branch})`;
    return `dev@devexe:${displayCwd(session.cwd)}${suffix}$ `;
  }

  private runSimple(command: SimpleCommand, fs: VirtualFS, session: ShellSession): CommandResult {
    if (command.redirect) {
      const error = redirectError(command.redirect, fs, session);
      if (error) return error;
    }

    const [name, ...args] = command.words;
    const handler = Object.hasOwn(this.commands, name) ? this.commands[name] : undefined;
    const result: CommandResult = handler
      ? handler(args, { fs, session, env: ENV })
      : { stdout: '', stderr: `comando não encontrado: ${name}`, exitCode: 127 };

    if (!command.redirect) return result;
    writeRedirect(result.stdout, command.redirect, fs, session);
    return { stdout: '', stderr: result.stderr, exitCode: result.exitCode };
  }
}
