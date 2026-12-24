import type { CommandHandler, CommandResult } from '../../types';
import { FS_COMMANDS } from './fs';
import { createGitCommands } from './git';
import { NPM_COMMANDS } from './npm';
import { TEXT_COMMANDS } from './text';
import { failure, success } from './util';

export type CommandGroup = 'Sistema de arquivos' | 'Git' | 'Outros';

export interface CommandHelp {
  nome: string;
  uso: string;
  descricao: string;
  grupo: CommandGroup;
}

const GROUP_ORDER: readonly CommandGroup[] = ['Sistema de arquivos', 'Git', 'Outros'];

export const COMMAND_HELP: CommandHelp[] = [
  { nome: 'pwd', uso: 'pwd', descricao: 'mostra o diretório atual', grupo: 'Sistema de arquivos' },
  {
    nome: 'ls',
    uso: 'ls [-a] [-l] [caminho...]',
    descricao: 'lista arquivos e diretórios (-a inclui ocultos, -l formato longo)',
    grupo: 'Sistema de arquivos',
  },
  { nome: 'cd', uso: 'cd [caminho]', descricao: 'muda o diretório atual (sem argumento vai para ~)', grupo: 'Sistema de arquivos' },
  {
    nome: 'mkdir',
    uso: 'mkdir [-p] <caminho...>',
    descricao: 'cria diretórios (-p cria também os intermediários)',
    grupo: 'Sistema de arquivos',
  },
  { nome: 'touch', uso: 'touch <arquivo...>', descricao: 'cria arquivos vazios que ainda não existem', grupo: 'Sistema de arquivos' },
  { nome: 'cat', uso: 'cat <arquivo...>', descricao: 'mostra o conteúdo de arquivos', grupo: 'Sistema de arquivos' },
  { nome: 'code', uso: 'code <arquivo>', descricao: 'abre o arquivo no Editor de Código', grupo: 'Sistema de arquivos' },
  {
    nome: 'echo',
    uso: 'echo [texto...]',
    descricao: 'imprime o texto (use > ou >> para gravar em arquivo)',
    grupo: 'Sistema de arquivos',
  },
  {
    nome: 'rm',
    uso: 'rm [-r] [-f] <caminho...>',
    descricao: 'remove arquivos (-r para diretórios, -f ignora ausentes)',
    grupo: 'Sistema de arquivos',
  },
  { nome: 'mv', uso: 'mv <origem> <destino>', descricao: 'move ou renomeia arquivos e diretórios', grupo: 'Sistema de arquivos' },
  { nome: 'cp', uso: 'cp [-r] <origem> <destino>', descricao: 'copia arquivos (-r para diretórios)', grupo: 'Sistema de arquivos' },
  {
    nome: 'grep',
    uso: 'grep [-i] [-n] <padrão> <arquivo...>',
    descricao: 'mostra linhas que contêm o texto (-i ignora maiúsculas, -n mostra o número da linha)',
    grupo: 'Sistema de arquivos',
  },
  { nome: 'head', uso: 'head [-n N] <arquivo>', descricao: 'mostra as primeiras linhas (padrão: 10)', grupo: 'Sistema de arquivos' },
  { nome: 'tail', uso: 'tail [-n N] <arquivo>', descricao: 'mostra as últimas linhas (padrão: 10)', grupo: 'Sistema de arquivos' },
  { nome: 'wc', uso: 'wc -l <arquivo>', descricao: 'conta as linhas do arquivo', grupo: 'Sistema de arquivos' },
  { nome: 'npm', uso: 'npm test', descricao: 'roda os testes do projeto atual', grupo: 'Outros' },
  { nome: 'clear', uso: 'clear', descricao: 'limpa a tela', grupo: 'Outros' },
  { nome: 'history', uso: 'history', descricao: 'lista os comandos digitados nesta sessão', grupo: 'Outros' },
  { nome: 'help', uso: 'help [comando]', descricao: 'lista os comandos ou mostra a ajuda de um comando', grupo: 'Outros' },
  {
    nome: 'git',
    uso: 'git <comando> [argumentos]',
    descricao: 'controle de versão (init, status, add, commit, log, branch, merge, rebase, push, pull e outros)',
    grupo: 'Git',
  },
  {
    nome: 'gh',
    uso: 'gh pr <create|list|view|merge> [opções]',
    descricao: 'simula a CLI do GitHub para pull requests',
    grupo: 'Git',
  },
];

const clear: CommandHandler = () => ({ stdout: '', stderr: '', exitCode: 0, clear: true });

const history: CommandHandler = (_args, { session }) => {
  const width = String(session.history.length).length;
  return success(session.history.map((line, index) => `${String(index + 1).padStart(width)}  ${line}`).join('\n'));
};

const sudo: CommandHandler = () =>
  failure('sudo: permissão negada. Você ainda não é root — ganhe experiência primeiro.');

function currentHelp(): Map<string, CommandHelp> {
  return new Map(COMMAND_HELP.map((entry) => [entry.nome, entry]));
}

function helpListing(registry: Record<string, CommandHandler>): string {
  const registered = [...currentHelp().values()].filter((entry) => Object.hasOwn(registry, entry.nome));
  const width = Math.max(0, ...registered.map((entry) => entry.nome.length));
  const sections: string[] = [];

  for (const group of GROUP_ORDER) {
    const entries = registered
      .filter((entry) => entry.grupo === group)
      .sort((a, b) => a.nome.localeCompare(b.nome));
    if (entries.length === 0) continue;
    const lines = entries.map((entry) => `  ${entry.nome.padEnd(width)}  ${entry.descricao}`);
    sections.push([`${group}:`, ...lines].join('\n'));
  }
  return sections.join('\n\n');
}

function helpFor(name: string, registry: Record<string, CommandHandler>): CommandResult {
  const entry = currentHelp().get(name);
  if (!entry || !Object.hasOwn(registry, name)) return failure(`help: comando desconhecido: ${name}`);
  return success(`Uso: ${entry.uso}\n${entry.descricao}`);
}

export function createDefaultCommands(): Record<string, CommandHandler> {
  const registry: Record<string, CommandHandler> = {
    ...FS_COMMANDS,
    ...TEXT_COMMANDS,
    ...NPM_COMMANDS,
    clear,
    history,
    sudo,
  };

  registry.help = (args) => {
    if (args.length === 0) return success(helpListing(registry));
    const results = args.map((name) => helpFor(name, registry));
    const failures = results.filter((result) => result.exitCode !== 0);
    return {
      stdout: results.map((result) => result.stdout).filter((text) => text !== '').join('\n\n'),
      stderr: failures.map((result) => result.stderr).join('\n'),
      exitCode: failures.length > 0 ? 1 : 0,
    };
  };

  return registry;
}

export function createAllCommands(): Record<string, CommandHandler> {
  return { ...createDefaultCommands(), ...createGitCommands() };
}
