import type { VirtualFS } from '../../fs/VirtualFS';
import { HOME, basename, dirname, isInside, joinPath, resolvePath } from '../../fs/path';
import type { CommandHandler } from '../../types';
import { describeError, failure, parseFlags, success } from './util';

interface Entry {
  name: string;
  isDir: boolean;
  size: number;
}

function formatEntries(entries: Entry[], long: boolean): string {
  if (!long) return entries.map((entry) => entry.name).join('  ');
  const width = Math.max(1, ...entries.map((entry) => String(entry.size).length));
  return entries
    .map((entry) => `${entry.isDir ? 'd' : '-'} ${String(entry.size).padStart(width)} ${entry.name}`)
    .join('\n');
}

function destinationFor(fs: VirtualFS, sourcePath: string, destinationPath: string): string {
  return fs.isDir(destinationPath) ? joinPath(destinationPath, basename(sourcePath)) : destinationPath;
}

function copyNode(fs: VirtualFS, source: string, target: string): void {
  if (fs.isFile(source)) {
    fs.writeFile(target, fs.readFile(source));
    return;
  }
  if (!fs.isDir(target)) fs.mkdir(target);
  for (const name of fs.readdir(source)) copyNode(fs, joinPath(source, name), joinPath(target, name));
}

const pwd: CommandHandler = (args, { session }) => {
  const parsed = parseFlags('pwd', args, []);
  if (!parsed.ok) return failure(parsed.error, 2);
  return success(session.cwd);
};

const ls: CommandHandler = (args, { fs, session }) => {
  const parsed = parseFlags('ls', args, ['a', 'l']);
  if (!parsed.ok) return failure(parsed.error, 2);

  const showHidden = parsed.flags.has('a');
  const long = parsed.flags.has('l');
  const targets = parsed.operands.length > 0 ? parsed.operands : ['.'];
  const blocks: string[] = [];
  const errors: string[] = [];

  for (const target of targets) {
    const path = resolvePath(session.cwd, target);
    const node = fs.lookup(path);
    if (!node) {
      errors.push(`ls: não é possível acessar '${target}': Arquivo ou diretório inexistente`);
      continue;
    }

    if (node.kind === 'file') {
      blocks.push(formatEntries([{ name: target, isDir: false, size: node.content.length }], long));
      continue;
    }

    const entries: Entry[] = fs
      .readdir(path)
      .filter((name) => showHidden || !name.startsWith('.'))
      .map((name) => {
        const child = fs.lookup(joinPath(path, name));
        return {
          name,
          isDir: child?.kind === 'dir',
          size: child?.kind === 'file' ? child.content.length : 0,
        };
      });
    const body = formatEntries(entries, long);
    const header = targets.length > 1 ? `${target}:` : '';
    blocks.push([header, body].filter((part) => part !== '').join('\n'));
  }

  const stdout = blocks.filter((block) => block !== '').join('\n\n');
  return { stdout, stderr: errors.join('\n'), exitCode: errors.length > 0 ? 2 : 0 };
};

const cd: CommandHandler = (args, { fs, session }) => {
  if (args.length > 1) return failure('cd: argumentos demais');
  const target = args.length === 0 ? HOME : args[0];
  const path = resolvePath(session.cwd, target);
  if (!fs.exists(path)) return failure(`cd: ${target}: Arquivo ou diretório inexistente`);
  if (!fs.isDir(path)) return failure(`cd: ${target}: Não é um diretório`);
  session.cwd = path;
  return success();
};

const mkdir: CommandHandler = (args, { fs, session }) => {
  const parsed = parseFlags('mkdir', args, ['p']);
  if (!parsed.ok) return failure(parsed.error);
  if (parsed.operands.length === 0) return failure('mkdir: falta operando');

  const errors: string[] = [];
  for (const operand of parsed.operands) {
    try {
      fs.mkdir(resolvePath(session.cwd, operand), { recursive: parsed.flags.has('p') });
    } catch (error) {
      errors.push(`mkdir: não é possível criar o diretório '${operand}': ${describeError(error)}`);
    }
  }
  return errors.length > 0 ? failure(errors.join('\n')) : success();
};

const touch: CommandHandler = (args, { fs, session }) => {
  const parsed = parseFlags('touch', args, []);
  if (!parsed.ok) return failure(parsed.error);
  if (parsed.operands.length === 0) return failure('touch: falta operando');

  const errors: string[] = [];
  for (const operand of parsed.operands) {
    try {
      fs.touch(resolvePath(session.cwd, operand));
    } catch (error) {
      errors.push(`touch: não é possível tocar '${operand}': ${describeError(error)}`);
    }
  }
  return errors.length > 0 ? failure(errors.join('\n')) : success();
};

const cat: CommandHandler = (args, { fs, session }) => {
  if (args.length === 0) return failure('cat: falta operando');

  let stdout = '';
  const errors: string[] = [];
  for (const operand of args) {
    const node = fs.lookup(resolvePath(session.cwd, operand));
    if (!node) errors.push(`cat: ${operand}: Arquivo ou diretório inexistente`);
    else if (node.kind === 'dir') errors.push(`cat: ${operand}: É um diretório`);
    else stdout += node.content;
  }
  return { stdout, stderr: errors.join('\n'), exitCode: errors.length > 0 ? 1 : 0 };
};

const echo: CommandHandler = (args) => success(args.join(' '));

const code: CommandHandler = (args, { fs, session }) => {
  if (args.length !== 1) return failure('code: uso: code <arquivo>');
  const path = resolvePath(session.cwd, args[0]);
  const node = fs.lookup(path);
  if (!node) return failure(`code: ${args[0]}: Arquivo ou diretório inexistente`);
  if (node.kind === 'dir') return failure(`code: ${args[0]}: É um diretório`);
  return { ...success(), openInEditor: path };
};

const rm: CommandHandler = (args, { fs, session }) => {
  const parsed = parseFlags('rm', args, ['r', 'f']);
  if (!parsed.ok) return failure(parsed.error);
  if (parsed.operands.length === 0) return failure('rm: falta operando');

  const recursive = parsed.flags.has('r');
  const force = parsed.flags.has('f');
  const errors: string[] = [];

  for (const operand of parsed.operands) {
    const path = resolvePath(session.cwd, operand);
    const prefix = `rm: não é possível remover '${operand}'`;
    const node = fs.lookup(path);

    if (!node) {
      if (!force) errors.push(`${prefix}: Arquivo ou diretório inexistente`);
    } else if (path === '/' || path === HOME) {
      errors.push(`${prefix}: Operação não permitida`);
    } else if (isInside(session.cwd, path)) {
      errors.push(`${prefix}: Diretório em uso`);
    } else if (node.kind === 'dir' && !recursive) {
      errors.push(`${prefix}: É um diretório`);
    } else {
      try {
        fs.remove(path, { recursive });
      } catch (error) {
        errors.push(`${prefix}: ${describeError(error)}`);
      }
    }
  }
  return errors.length > 0 ? failure(errors.join('\n')) : success();
};

const mv: CommandHandler = (args, { fs, session }) => {
  const parsed = parseFlags('mv', args, []);
  if (!parsed.ok) return failure(parsed.error);
  if (parsed.operands.length === 0) return failure('mv: falta operando');
  if (parsed.operands.length === 1) return failure(`mv: falta operando de destino após '${parsed.operands[0]}'`);
  if (parsed.operands.length > 2) return failure('mv: argumentos demais');

  const [source, destination] = parsed.operands;
  const sourcePath = resolvePath(session.cwd, source);
  const destinationPath = resolvePath(session.cwd, destination);
  const node = fs.lookup(sourcePath);
  if (!node) return failure(`mv: não é possível acessar '${source}': Arquivo ou diretório inexistente`);
  if (isInside(session.cwd, sourcePath)) return failure(`mv: não é possível mover '${source}': Diretório em uso`);

  const target = destinationFor(fs, sourcePath, destinationPath);
  if (node.kind === 'dir' && isInside(target, sourcePath)) {
    return failure(`mv: não é possível mover '${source}' para dentro de si mesmo`);
  }
  if (!fs.isDir(dirname(target))) {
    return failure(`mv: não é possível mover '${source}' para '${destination}': Arquivo ou diretório inexistente`);
  }
  if (node.kind === 'dir' && fs.isFile(target)) {
    return failure(`mv: não é possível sobrescrever arquivo não-diretório '${destination}' com diretório '${source}'`);
  }

  try {
    fs.move(sourcePath, destinationPath);
  } catch (error) {
    return failure(`mv: ${describeError(error)}`);
  }
  return success();
};

const cp: CommandHandler = (args, { fs, session }) => {
  const parsed = parseFlags('cp', args, ['r']);
  if (!parsed.ok) return failure(parsed.error);
  if (parsed.operands.length === 0) return failure('cp: falta operando');
  if (parsed.operands.length === 1) return failure(`cp: falta operando de destino após '${parsed.operands[0]}'`);
  if (parsed.operands.length > 2) return failure('cp: argumentos demais');

  const [source, destination] = parsed.operands;
  const sourcePath = resolvePath(session.cwd, source);
  const node = fs.lookup(sourcePath);
  if (!node) return failure(`cp: não é possível acessar '${source}': Arquivo ou diretório inexistente`);
  if (node.kind === 'dir' && !parsed.flags.has('r')) {
    return failure(`cp: -r não especificado; omitindo diretório '${source}'`);
  }

  const target = destinationFor(fs, sourcePath, resolvePath(session.cwd, destination));
  if (!fs.isDir(dirname(target))) {
    return failure(`cp: não é possível criar '${destination}': Arquivo ou diretório inexistente`);
  }
  if (node.kind === 'dir' && fs.isFile(target)) {
    return failure(`cp: não é possível sobrescrever arquivo não-diretório '${destination}' com diretório '${source}'`);
  }
  if (node.kind === 'dir' && isInside(target, sourcePath)) {
    return failure(`cp: não é possível copiar '${source}' para dentro de si mesmo`);
  }

  try {
    copyNode(fs, sourcePath, target);
  } catch (error) {
    return failure(`cp: ${describeError(error)}`);
  }
  return success();
};

export const FS_COMMANDS: Record<string, CommandHandler> = {
  pwd,
  ls,
  cd,
  mkdir,
  touch,
  cat,
  code,
  echo,
  rm,
  mv,
  cp,
};
