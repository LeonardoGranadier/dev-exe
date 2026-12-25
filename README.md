# DEV.EXE — Do Júnior ao Tech Lead

Jogo web que ensina programação, Git, GitHub e Linux por meio do dia a dia de um desenvolvedor numa equipe fictícia. Você trabalha num terminal e num editor simulados, resolve missões em 6 capítulos e sobe na carreira de Estagiário a Tech Lead.

Nada executa no sistema operacional real: o terminal, o sistema de arquivos e o Git são simulados em memória e persistidos no navegador.

## Como executar

Requisitos: Node.js 20 ou superior.

```bash
npm install
npm run dev        # http://localhost:5173
```

Outros scripts:

| Comando | O que faz |
| --- | --- |
| `npm run build` | Checagem de tipos (`tsc -b`) e build de produção em `dist/` |
| `npm run preview` | Serve o build de produção localmente |
| `npm test` | Testes unitários e de integração (Vitest) |
| `npm run test:e2e` | Testes end-to-end da campanha (Playwright) |
| `npm run lint` | Lint com oxlint |

Para o E2E, o Playwright usa `/usr/bin/chromium` quando o arquivo existe; caso contrário, usa o navegador empacotado do Playwright (`npx playwright install chromium`).

## Como jogar

- **Campanha**: 28 missões em 6 capítulos. O objetivo de cada missão é verificado pelo estado real do projeto (arquivos, conteúdo, testes, commits, branches), nunca pelo comando digitado.
- **Sandbox**: sem missões, para experimentar o terminal e o Git livremente.
- **Progresso**: XP, carreira, conquistas e missões secretas. Tudo é salvo automaticamente no `localStorage` do navegador.
- **Carreira**: cada missão da campanha paga um salário conforme o cargo. Na aba Carreira do Gerenciador de Tarefas, o saldo compra equipamentos (alguns exigem um cargo mínimo), e os feedbacks da equipe somam reputação. Com reputação suficiente, o RH oferece um cargo acima. Para aceitar, é preciso passar em uma entrevista de 3 perguntas (2 acertos bastam): aprovado, o salário por dia passa a ser o do novo cargo, sem mudar o cargo de carreira; reprovado, a oferta é cancelada e você perde 1 de reputação. Projetos pessoais, liberados por cargo, rodam um de cada vez: cada missão da campanha adianta o projeto, e concluí-lo dá XP e reputação.
- **Área de trabalho**: as janelas podem ser arrastadas, minimizadas, maximizadas e fechadas. Todos os apps já funcionam: Meu Computador, Terminal, Editor de Código, Navegador, GitHub, Gerenciador de Arquivos, Gerenciador de Tarefas, Email, Configurações e Lixeira. Em Configurações, o "Tema hacker" liga ou desliga o papel de parede verde e o pinguim (o padrão é ligado).
- **Email**: a caixa de entrada recebe os briefings das missões e eventos da equipe, com aviso em toast.
- **Calendário e narrativa**: a barra mostra a data do jogo, que começa em 02/03/2015 e avança um dia útil a cada missão da campanha. Cada capítulo abre e fecha com uma mensagem da equipe, e a subida de nível de carreira aparece no email.
- **Editor e Git**: a barra do editor mostra o estado do arquivo aberto no Git (não rastreado, modificado, commitado ou em conflito). No GitHub e no Navegador, o botão "Copiar para o editor" grava o trecho na pasta atual e abre o arquivo.
- **Certificado**: liberado ao concluir a campanha; pode ser impresso (aba no Gerenciador de Tarefas).

Comandos úteis no terminal: `help`, `help <comando>`, `ls`, `cd`, `cat`, `code <arquivo>` (abre o arquivo no editor), `git status`, `npm test`, `gh pr create`. A tecla Tab completa nomes de comandos e caminhos; as setas percorrem o histórico.

## Arquitetura

```
src/
  engine/          Núcleo puro, sem React (testável isoladamente)
    fs/            VirtualFS em memória, caminhos POSIX simulados
    git/           Motor Git: objetos, commits, branches, merge de 3 vias,
                   rebase, cherry-pick, revert, stash, reflog, remotos bare
    lang/          Interpretador de um subconjunto de JavaScript (sem eval)
                   usado pelos testes do projeto simulado
    terminal/      Parser de linha, Shell, comandos (fs, texto, git, gh, npm)
    testing/       Executor de testes do projeto simulado
  game/            Dados do jogo: missões, capítulos, conquistas, eventos,
                   progressão de carreira, avaliação de objetivos
  github/          GitHub simulado: contas, repositórios hospedados, pull requests,
                   revisões, issues, estrelas e seguidores (funções sobre o VirtualFS)
  store/           Estado global (Zustand + persistência em localStorage)
  desktop/         Área de trabalho sem React: catálogo de apps, gerenciador de
                   janelas (funções puras sobre estado imutável), store de janelas
                   sem persistência, calendário
  browser/         Internet simulada: páginas de `devexe.local`, normalização de
                   endereços e histórico de navegação (funções puras)
  ui/
    desktop/       Área de trabalho: ícones, janelas, barra de tarefas, menu Iniciar, toasts
    apps/          Conteúdo de cada app aberto em uma janela
    workspace/     Explorador, editor Monaco, terminal xterm.js
    panels/        Missões, email, grafo de branches, conquistas, certificado
    github/        Aplicativo GitHub: conta, repositórios, código, PRs e issues
e2e/               Testes Playwright da campanha e do GitHub
```

Pontos de decisão:

- O repositório Git vive dentro do próprio sistema de arquivos virtual, em `<projeto>/.git/`. Um clone, push ou fetch é uma cópia de diretório bare dentro do mesmo sistema.
- Missões são dados puros: cada objetivo é uma função `check(ctx)` sobre o sistema de arquivos e o executor de testes. Não há `eval` nem execução de código arbitrário no host.
- O Monaco é carregado localmente pelo pacote `monaco-editor` e seus workers pelo `?worker` do Vite; nenhuma requisição vai para CDN.

## Testes

Resultado da última execução:

- **Vitest**: 27 arquivos, 443 testes, todos passando. Cobrem o motor Git (repositório, integração, remotos, bare), o parser e o Shell do terminal, os comandos (inclusive `gh` e `git push` para repositórios hospedados), o GitHub simulado (contas, repositórios, branches, PRs, revisões, issues), o interpretador de linguagem, o executor de testes, as missões (cada uma com script de solução), o store, o gerenciador de janelas, o calendário, o áudio (sons sintetizados e trilha ambiente, com um `AudioContext` falso) e o histórico e endereços do navegador.
- **Playwright**: 17 testes. Na campanha (14): carregamento com barra de tarefas e email de boas-vindas, menu Iniciar, `pwd`/`help`/Tab, conclusão da missão 1 com XP, capítulo 1 aberto e fechado por mensagens da equipe, troca de modo, controles de janela (minimizar mantém o estado do terminal, arrastar, maximizar, fechar), editor com Monaco local e selo de estado Git, navegador (endereço, links, voltar/avançar, página não encontrada, trecho copiado para o editor) preferências de som e música ambiente que sobrevivem ao recarregar, comando com erro com sons ligados e layout de 390px sem overflow horizontal. No GitHub (3): criação de conta e repositório, validação de nome, estrela e issue; `git push` seguido de PR mesclado pelo app; layout de 390px.

O build de produção passa. Os screenshots de 1280×800 e 390px foram conferidos visualmente.

## Limitações conhecidas

- O Git é uma simulação didática: os hashes não são compatíveis com o Git real, o histórico é tratado de forma linear e `log --graph` não desenha uma topologia completa.
- Merge de três vias é feito por arquivo; não há granularidade por trecho (hunk). Conflitos são marcados no arquivo inteiro.
- Não há `.gitignore`, `git clone` no terminal nem `restore --staged` com `--source`.
- `checkout` usa heurística para distinguir branch de caminho.
- O GitHub e o `gh` são simulados: não há rede nem autenticação real. Repositórios criados no GitHub simulado (URL `https://github.devexe.local/<conta>/<repo>.git`) guardam pull requests, issues, estrelas e pushes no próprio GitHub simulado. Os pull requests do remoto da campanha continuam em `.git/pulls.json` do projeto. Conflitos são resolvidos no terminal (`git fetch`, `git merge`, `git push`); o app só lista os arquivos em conflito.
- O interpretador JavaScript aceita um subconjunto: sem classes, template literals e arrow functions.
- Todos os arquivos do jogo compartilham um escopo global.
- O bundle de produção tem cerca de 4,8 MB (minificado) por causa do Monaco; o carregamento sob demanda do editor ainda não foi implementado.
- A progressão e o progresso ficam só no navegador atual; não há contas nem sincronização.
