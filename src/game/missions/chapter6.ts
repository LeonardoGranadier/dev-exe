import type { Mission } from '../../engine/types';
import type { VirtualFS } from '../../engine/fs/VirtualFS';
import { HOME, joinPath } from '../../engine/fs/path';
import { ensureFile } from './shared';

const LOGS_DIR = joinPath(HOME, 'servidor', 'logs');
const ARQUIVO_DIR = joinPath(HOME, 'servidor', 'arquivo');
const BACKUP_LOGS_DIR = joinPath(HOME, 'backup', 'logs');
const LOG_ATUAL = joinPath(LOGS_DIR, 'loja.log');
const LOG_LINES = [
  'INFO servidor iniciado na porta 3000',
  'INFO pedido 1042 criado',
  'ERRO pagamento recusado no pedido 1043',
  'INFO estoque sincronizado',
  'erro de timeout ao consultar o frete',
  'INFO backup diário concluído',
  'ERRO conexão perdida com o banco',
];
const LOG_CONTENT = `${LOG_LINES.join('\n')}\n`;
const ARQUIVOS_DE_LOG: Record<string, string> = {
  'loja.log': LOG_CONTENT,
  'loja-outubro.log': 'INFO log arquivado de outubro\n',
  'loja-novembro.log': 'INFO log arquivado de novembro\n',
};
const ANTIGOS = ['loja-outubro.log', 'loja-novembro.log'];
const INCIDENTES = joinPath(HOME, 'incidentes.txt');
const DEPLOY_DIR = joinPath(HOME, 'servidor', 'deploy');
const DEPLOY_LOCK = joinPath(DEPLOY_DIR, '.deploy.lock');
const BUILD_DIR = joinPath(DEPLOY_DIR, 'tmp');
const ENV_FILE = joinPath(DEPLOY_DIR, '.env');
const ENV_CONTENT = 'AMBIENTE=desenvolvimento\n';

function ensureLogs(fs: VirtualFS): void {
  for (const [name, content] of Object.entries(ARQUIVOS_DE_LOG)) {
    ensureFile(fs, joinPath(LOGS_DIR, name), content);
  }
}

function linhasComErro(content: string): string[] {
  return content.split('\n').filter((line) => /erro/i.test(line));
}

export const CHAPTER_6_MISSIONS: Mission[] = [
  {
    id: 'c6-m1-erros-no-log',
    chapter: 6,
    title: 'Procurar erros no log',
    briefing: [
      {
        from: 'Marcos',
        role: 'DevOps',
        text: 'O servidor da loja gravou o log em /home/dev/servidor/logs/loja.log. Ontem o pagamento falhou algumas vezes e o time quer entender o que aconteceu.',
      },
      {
        from: 'Lívia',
        role: 'Tech Lead',
        text: 'Use grep para pegar as linhas de erro, sem se importar com maiúsculas, e salve o resultado em /home/dev/incidentes.txt. O log original não pode ser alterado.',
      },
    ],
    objectives: [
      {
        id: 'incidentes-salvos',
        text: 'Salve em /home/dev/incidentes.txt todas as linhas do log que mencionam erro, em qualquer caixa',
        check: (ctx) => {
          if (!ctx.fs.isFile(INCIDENTES) || !ctx.fs.isFile(LOG_ATUAL)) return false;
          const esperado = linhasComErro(ctx.fs.readFile(LOG_ATUAL));
          const salvo = ctx.fs.readFile(INCIDENTES).split('\n').filter((line) => line !== '');
          return esperado.length > 0 && esperado.join('\n') === salvo.join('\n');
        },
      },
      {
        id: 'log-preservado',
        text: 'Deixe o log original intacto em /home/dev/servidor/logs/loja.log',
        check: (ctx) => ctx.fs.isFile(LOG_ATUAL) && ctx.fs.readFile(LOG_ATUAL) === LOG_CONTENT,
      },
    ],
    hints: [
      'grep procura um texto dentro de um arquivo: grep erro arquivo.log.',
      'grep -i ignora maiúsculas e minúsculas, então pega "ERRO" e "erro".',
      'O sinal > grava a saída de um comando em um arquivo novo ou substitui o existente.',
    ],
    xp: 120,
    setup: (fs) => {
      ensureLogs(fs);
    },
  },
  {
    id: 'c6-m2-backup-e-arquivo',
    chapter: 6,
    title: 'Backup antes da rotação',
    briefing: [
      {
        from: 'Marcos',
        role: 'DevOps',
        text: 'Vamos trocar a máquina do servidor na sexta. Antes disso, copie a pasta de logs inteira para /home/dev/backup, com tudo o que estiver dentro.',
      },
      {
        from: 'Helena',
        role: 'Product Owner',
        text: 'Depois do backup, mova os logs de outubro e novembro para /home/dev/servidor/arquivo. O loja.log atual fica onde está, porque o sistema continua gravando nele.',
      },
    ],
    objectives: [
      {
        id: 'backup-completo',
        text: 'Copie a pasta de logs para /home/dev/backup/logs, com os três arquivos',
        check: (ctx) =>
          Object.entries(ARQUIVOS_DE_LOG).every(([name, content]) => {
            const copy = joinPath(BACKUP_LOGS_DIR, name);
            return ctx.fs.isFile(copy) && ctx.fs.readFile(copy) === content;
          }),
      },
      {
        id: 'logs-antigos-arquivados',
        text: 'Mova os logs de outubro e novembro para /home/dev/servidor/arquivo',
        check: (ctx) =>
          ANTIGOS.every(
            (name) => ctx.fs.isFile(joinPath(ARQUIVO_DIR, name)) && !ctx.fs.exists(joinPath(LOGS_DIR, name)),
          ),
      },
      {
        id: 'log-atual-no-lugar',
        text: 'Mantenha loja.log na pasta de logs, com o conteúdo original',
        check: (ctx) => ctx.fs.isFile(LOG_ATUAL) && ctx.fs.readFile(LOG_ATUAL) === LOG_CONTENT,
      },
    ],
    hints: [
      'cp -r copia uma pasta com tudo o que tem dentro. Sem -r, o cp recusa pastas.',
      'mkdir -p cria a pasta arquivo e as pastas acima dela, se faltarem.',
      'mv origem destino move o arquivo; se o destino é uma pasta existente, o arquivo entra nela.',
    ],
    xp: 120,
    setup: (fs) => {
      ensureLogs(fs);
    },
  },
  {
    id: 'c6-m3-limpeza-do-deploy',
    chapter: 6,
    title: 'Limpeza do deploy anterior',
    briefing: [
      {
        from: 'Lívia',
        role: 'Tech Lead',
        text: 'Um deploy anterior travou e deixou o arquivo .deploy.lock em /home/dev/servidor/deploy. Ele não aparece no ls comum, então use ls -a para ver os arquivos ocultos.',
      },
      {
        from: 'Marcos',
        role: 'DevOps',
        text: 'Nenhum deploy está rodando, então pode remover o lock e a pasta tmp com os arquivos de build antigos. Não apague o .env, ele pertence ao ambiente.',
      },
    ],
    objectives: [
      {
        id: 'lock-removido',
        text: 'Remova o .deploy.lock travado da pasta de deploy',
        check: (ctx) => !ctx.fs.isFile(DEPLOY_LOCK),
      },
      {
        id: 'build-removido',
        text: 'Remova a pasta tmp com os arquivos de build antigos',
        check: (ctx) => !ctx.fs.exists(BUILD_DIR),
      },
      {
        id: 'env-preservado',
        text: 'Mantenha o .env intacto',
        check: (ctx) => ctx.fs.isFile(ENV_FILE) && ctx.fs.readFile(ENV_FILE) === ENV_CONTENT,
      },
    ],
    hints: [
      'ls -a mostra arquivos que começam com ponto, como o .deploy.lock.',
      'rm apaga um arquivo; rm -r apaga uma pasta junto com tudo o que tem dentro.',
      'Antes de apagar uma pasta, ls tmp mostra o que ela contém.',
    ],
    xp: 120,
    setup: (fs) => {
      ensureFile(fs, DEPLOY_LOCK, 'deploy antigo travado\n');
      ensureFile(fs, joinPath(BUILD_DIR, 'build', 'bundle.js'), 'console.log("build antigo");\n');
      ensureFile(fs, ENV_FILE, ENV_CONTENT);
    },
  },
];
