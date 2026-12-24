export interface PageLink {
  label: string;
  url: string;
}

export interface PageCode {
  file: string;
  text: string;
}

export interface SitePage {
  url: string;
  title: string;
  body: string[];
  code?: PageCode;
  links: PageLink[];
}

export const HOME_URL = 'devexe.local';

const PAGES: readonly SitePage[] = [
  {
    url: HOME_URL,
    title: 'DEV.EXE — Início',
    body: [
      'Bem-vindo à internet da loja. Aqui a equipe pesquisa, aprende e troca ideias.',
      'Os links abaixo são os mais usados desta semana.',
    ],
    links: [
      { label: 'Guia rápido de Git', url: 'devexe.local/docs/git' },
      { label: 'Fórum: como desfazer um commit?', url: 'devexe.local/forum/desfazer-commit' },
      { label: 'Novidades da semana', url: 'devexe.local/noticias' },
    ],
  },
  {
    url: 'devexe.local/docs/git',
    title: 'Guia rápido de Git',
    body: [
      'git status mostra o que mudou desde o último commit.',
      'git add arquivo prepara o arquivo para o próximo commit.',
      'git commit -m "mensagem" grava as mudanças preparadas.',
      'git push envia os commits para o repositório remoto.',
    ],
    code: {
      file: 'fluxo-git.sh',
      text: 'git status\ngit add src/app.js\ngit commit -m "Corrige o nome da loja"\ngit push',
    },
    links: [{ label: 'Voltar ao início', url: HOME_URL }],
  },
  {
    url: 'devexe.local/forum/desfazer-commit',
    title: 'Como desfazer o último commit sem perder o trabalho?',
    body: [
      'Resposta aceita: git reset --soft HEAD~1 desfaz o commit e mantém as mudanças preparadas.',
      'Use --hard apenas se você tiver certeza de que quer descartar o que estava no arquivo.',
    ],
    links: [
      { label: 'Guia rápido de Git', url: 'devexe.local/docs/git' },
      { label: 'Voltar ao início', url: HOME_URL },
    ],
  },
  {
    url: 'devexe.local/noticias',
    title: 'Novidades da semana',
    body: [
      'A equipe publicou a nova versão da documentação de Git.',
      'O canal de revisão de código ganhou regras para pull requests com mais de 400 linhas.',
    ],
    links: [{ label: 'Voltar ao início', url: HOME_URL }],
  },
];

export function normalizeUrl(input: string): string {
  const url = input
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/+$/, '');
  return url === '' ? HOME_URL : url;
}

export function findPage(url: string): SitePage | undefined {
  return PAGES.find((page) => page.url === url);
}
