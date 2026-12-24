# DEV.EXE — Do Júnior ao Tech Lead

Jogo web que ensina programação, Git, GitHub e Linux por meio do dia a dia de um desenvolvedor numa equipe fictícia. Você trabalha num terminal e num editor simulados, resolve missões em 5 capítulos e sobe na carreira de Estagiário a Tech Lead.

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

- **Campanha**: 25 missões em 5 capítulos. O objetivo de cada missão é verificado pelo estado real do projeto (arquivos, conteúdo, testes, commits, branches), nunca pelo comando digitado.
- **Sandbox**: sem missões, para experimentar o terminal e o Git livremente.
- **Progresso**: XP, carreira, conquistas e missões secretas. Tudo é salvo automaticamente no `localStorage` do navegador.
- **Equipe**: a caixa de entrada recebe os briefings das missões e eventos da equipe.
- **Certificado**: liberado ao concluir a campanha; pode ser impresso.

Comandos úteis no terminal: `help`, `help <comando>`, `ls`, `cd`, `cat`, `git status`, `npm test`, `gh pr create`. A tecla Tab completa nomes de comandos e caminhos; as setas percorrem o histórico.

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
  store/           Estado global (Zustand + persistência em localStorage)
  ui/
    workspace/     Explorador, editor Monaco, terminal xterm.js
    panels/        Missões, equipe, grafo de branches, conquistas, certificado
    hud/           Barra superior (XP, carreira, modo, som, reinício)
e2e/               Testes Playwright da campanha
```

Pontos de decisão:

- O repositório Git vive dentro do próprio sistema de arquivos virtual, em `<projeto>/.git/`. Um clone, push ou fetch é uma cópia de diretório bare dentro do mesmo sistema.
- Missões são dados puros: cada objetivo é uma função `check(ctx)` sobre o sistema de arquivos e o executor de testes. Não há `eval` nem execução de código arbitrário no host.
- O Monaco é carregado localmente pelo pacote `monaco-editor` e seus workers pelo `?worker` do Vite; nenhuma requisição vai para CDN.

## Testes

Resultado da última execução:

- **Vitest**: 12 arquivos, 307 testes, todos passando. Cobrem o motor Git (repositório, integração, remotos, bare), o parser e o Shell do terminal, os comandos, o interpretador de linguagem, o executor de testes, as missões (cada uma com script de solução) e o store.
- **Playwright**: 6 testes na campanha. Carregamento sem erros, briefing na caixa de entrada, `pwd`/`help`/Tab, conclusão da missão 1 com XP, troca de modo, editor com Monaco local e layout de 390px sem overflow horizontal.

Verificação manual: o build de produção passa e os fluxos principais foram conferidos no navegador em 1280×800 e 390px.

## Limitações conhecidas

- O Git é uma simulação didática: os hashes não são compatíveis com o Git real, o histórico é tratado de forma linear e `log --graph` não desenha uma topologia completa.
- Merge de três vias é feito por arquivo; não há granularidade por trecho (hunk). Conflitos são marcados no arquivo inteiro.
- Não há `.gitignore`, `git clone` no terminal nem `restore --staged` com `--source`.
- `checkout` usa heurística para distinguir branch de caminho.
- O `gh` é simulado: não há rede nem autenticação real; os pull requests ficam em `.git/pulls.json` do projeto simulado.
- O interpretador JavaScript aceita um subconjunto: sem classes, template literals e arrow functions.
- Todos os arquivos do jogo compartilham um escopo global.
- O bundle de produção tem cerca de 4,8 MB (minificado) por causa do Monaco; o carregamento sob demanda do editor ainda não foi implementado.
- A progressão e o progresso ficam só no navegador atual; não há contas nem sincronização.
