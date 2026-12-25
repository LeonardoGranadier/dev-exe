import { describe, expect, it } from 'vitest';
import { VirtualFS } from '../../engine/fs/VirtualFS';
import { HOME } from '../../engine/fs/path';
import { createAllCommands } from '../../engine/terminal/commands';
import { Shell } from '../../engine/terminal/Shell';
import type { Mission, ShellSession } from '../../engine/types';
import { evaluateMission, missionContext } from '../evaluate';
import { createInitialFs } from '../world';
import { ALL_MISSIONS, CAMPAIGN_MISSIONS, CHAPTERS, getMission, SECRET_MISSIONS } from './index';
import { openProject } from './shared';

const SOLUTIONS: Record<string, string[]> = {
  'c1-m1-primeiro-dia': ['cd loja', 'mkdir src'],
  'c1-m2-arquivos-do-projeto': ['mkdir docs', `echo "const nomeDaLoja = 'Loja Ágil';" > src/loja.js`],
  'c1-m3-primeiro-commit': ['git init', 'git add .', 'git commit -m "Estrutura inicial da loja"'],
  'c1-m4-publicar-no-servidor': ['git remote add origin /home/dev/servidor/loja.git', 'git push -u origin main'],
  'c1-m5-primeira-alteracao': [
    'echo "## Como rodar" >> README.md',
    'git add README.md',
    'git commit -m "Documenta como rodar a loja"',
  ],
  'c2-m1-cadastro-de-descontos': ['git add src/desconto.js tests/desconto.spec', 'git commit -m "Adiciona cálculo de descontos"'],
  'c2-m2-branch-da-tarefa': ['git checkout -b feature/corrige-desconto'],
  'c2-m3-corrigir-bug': [
    'echo "export function calcularDesconto(preco, percentual) { return preco - preco * percentual / 100; }" > src/desconto.js',
  ],
  'c2-m4-commit-e-push': [
    'git add src/desconto.js',
    'git commit -m "Corrige sinal do desconto"',
    'git push -u origin feature/corrige-desconto',
  ],
  'c2-m5-pull-request': ['gh pr create --title "Corrige sinal do desconto" --body "Corrige a fórmula do desconto"'],
  'c3-m1-sincronizar-com-o-time': ['git checkout main', 'git pull origin main'],
  'c3-m2-conflito-no-frete': [
    'git merge feature/frete-expresso',
    'echo "export const taxaExpressa = 30;" > src/frete.js',
    'git add src/frete.js',
    'git commit -m "Merge da feature de frete"',
  ],
  'c3-m3-testes-depois-do-merge': [
    'echo "taxa expressa :: taxaExpressa === 30" > tests/frete.spec',
    'git add tests/frete.spec',
    'git commit -m "Corrige teste da taxa expressa"',
    'npm test',
  ],
  'c3-m4-rebase-dos-cupons': ['git checkout feature/cupons', 'git rebase main'],
  'c3-m5-revert-do-rascunho': ['git revert {{Adiciona rascunho com dados de teste}}'],
  'c4-m1-hotfix-com-cherry-pick': ['git checkout release/0.9', 'git cherry-pick {{Corrige arredondamento do frete}}'],
  'c4-m2-recuperar-commit': ['git reflog', 'git reset --hard {{Adiciona relatório de vendas}}'],
  'c4-m3-squash-antes-do-merge': [
    'git checkout feature/relatorio',
    'git reset --soft main',
    'git commit -m "Adiciona relatório de vendas"',
  ],
  'c4-m4-merge-sem-avanco': ['git merge --no-ff feature/alertas'],
  'c4-m5-publicar-release': ['git push -u origin release/0.9'],
  'c5-m1-integrar-o-pr': ['git merge --no-ff feature/corrige-desconto', 'git push origin main'],
  'c5-m2-revert-em-producao': [
    'git pull origin main',
    'git revert {{Publica teste em produção}}',
    'git push origin main',
  ],
  'c5-m3-testes-do-cupom': [
    'git merge feature/cupons',
    'echo "limite :: cupomMaximo === 10" >> tests/cupons.spec',
    'echo "limite positivo :: cupomMaximo > 0" >> tests/cupons.spec',
    'git add tests/cupons.spec',
    'git commit -m "Adiciona testes do cupom"',
    'npm test',
  ],
  'c5-m4-conflito-da-release': [
    'git merge release/0.9',
    'echo "export const casasDecimais = 3;" > src/arredondamento.js',
    'git add src/arredondamento.js',
    'git commit -m "Merge da release 0.9"',
  ],
  'c5-m5-limpar-branches': ['git branch -d feature/alertas', 'git branch -d feature/corrige-desconto'],
  'c6-m1-erros-no-log': ['grep -i erro /home/dev/servidor/logs/loja.log > /home/dev/incidentes.txt'],
  'c6-m2-backup-e-arquivo': [
    'mkdir /home/dev/backup',
    'cp -r /home/dev/servidor/logs /home/dev/backup',
    'mkdir -p /home/dev/servidor/arquivo',
    'mv /home/dev/servidor/logs/loja-outubro.log /home/dev/servidor/arquivo',
    'mv /home/dev/servidor/logs/loja-novembro.log /home/dev/servidor/arquivo',
  ],
  'c6-m3-limpeza-do-deploy': [
    'ls -a /home/dev/servidor/deploy',
    'rm /home/dev/servidor/deploy/.deploy.lock',
    'rm -r /home/dev/servidor/deploy/tmp',
  ],
  'secret-cafe': ['git add docs/cafe.txt', 'git commit -m "Adiciona receita do café"'],
  'secret-sudo-fantasma': ['git reflog', 'git reset --hard {{Conserta sudo do servidor}}'],
};

function findSha(fs: VirtualFS, message: string): string | undefined {
  const repo = openProject(fs);
  if (repo === null) return undefined;
  const inMain = repo.log({ rev: 'main', limit: 200 }).find((commit) => commit.message === message);
  if (inMain !== undefined) return inMain.sha;
  return repo.reflog().find((entry) => entry.message.includes(message))?.sha;
}

function resolvePlaceholders(fs: VirtualFS, line: string): string {
  return line.replace(/\{\{(.+?)\}\}/g, (_match, message: string) => findSha(fs, message) ?? message);
}

function failingObjectives(mission: Mission, fs: VirtualFS, cwd: string): string[] {
  return evaluateMission(mission, missionContext(fs, cwd))
    .objectives.filter((objective) => !objective.passed)
    .map((objective) => objective.id);
}

function freshFs(): VirtualFS {
  return new VirtualFS(createInitialFs());
}

describe('estrutura da campanha', () => {
  it('tem 28 missões de campanha e 2 secretas', () => {
    expect(CAMPAIGN_MISSIONS).toHaveLength(28);
    expect(SECRET_MISSIONS).toHaveLength(2);
    expect(ALL_MISSIONS).toHaveLength(30);
  });

  it('todos os ids são únicos', () => {
    const ids = ALL_MISSIONS.map((mission) => mission.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('as missões de campanha seguem a ordem de cinco por capítulo, exceto o último', () => {
    CAMPAIGN_MISSIONS.forEach((mission, index) => {
      expect(mission.chapter).toBe(Math.floor(index / 5) + 1);
    });
  });

  it('o xp fica entre 40 e 120 e não diminui de um capítulo para o outro', () => {
    CAMPAIGN_MISSIONS.forEach((mission) => {
      expect(mission.xp).toBeGreaterThanOrEqual(40);
      expect(mission.xp).toBeLessThanOrEqual(120);
    });
    CAMPAIGN_MISSIONS.slice(1).forEach((mission, index) => {
      expect(mission.xp).toBeGreaterThanOrEqual(CAMPAIGN_MISSIONS[index].xp);
    });
  });

  it('cada missão tem briefing de 2 a 4 mensagens, de 2 a 3 dicas e ao menos um objetivo', () => {
    ALL_MISSIONS.forEach((mission) => {
      expect(mission.briefing.length).toBeGreaterThanOrEqual(2);
      expect(mission.briefing.length).toBeLessThanOrEqual(4);
      expect(mission.hints.length).toBeGreaterThanOrEqual(2);
      expect(mission.hints.length).toBeLessThanOrEqual(3);
      expect(mission.objectives.length).toBeGreaterThanOrEqual(1);
    });
  });

  it('cada mensagem do briefing tem nome e papel', () => {
    ALL_MISSIONS.forEach((mission) => {
      mission.briefing.forEach((message) => {
        expect(message.from.trim()).not.toBe('');
        expect(message.role.trim()).not.toBe('');
      });
    });
  });

  it('missões secretas são marcadas e apontam para missões da campanha', () => {
    const campaignIds = new Set(CAMPAIGN_MISSIONS.map((mission) => mission.id));
    SECRET_MISSIONS.forEach((mission) => {
      expect(mission.secret).toBe(true);
      expect(mission.unlockedBy).toBeDefined();
      expect(campaignIds.has(mission.unlockedBy ?? '')).toBe(true);
    });
    CAMPAIGN_MISSIONS.forEach((mission) => {
      expect(mission.secret).not.toBe(true);
    });
  });

  it('CHAPTERS cobre os seis capítulos em ordem', () => {
    expect(CHAPTERS.map((chapter) => chapter.id)).toEqual([1, 2, 3, 4, 5, 6]);
    CHAPTERS.forEach((chapter) => {
      expect(chapter.title.trim()).not.toBe('');
      expect(chapter.subtitle.trim()).not.toBe('');
    });
  });

  it('getMission encontra missões pelo id e devolve undefined para ids inexistentes', () => {
    expect(getMission('c1-m1-primeiro-dia')?.chapter).toBe(1);
    expect(getMission('c5-m5-limpar-branches')?.chapter).toBe(5);
    expect(getMission('secret-cafe')?.secret).toBe(true);
    expect(getMission('nao-existe')).toBeUndefined();
  });
});

describe('avaliação', () => {
  it('um check que lança exceção conta como não cumprido', () => {
    const mission: Mission = {
      id: 'missao-quebrada',
      chapter: 1,
      title: 'Missão quebrada',
      briefing: [{ from: 'Teste', role: 'QA', text: 'Teste' }],
      objectives: [
        {
          id: 'explode',
          text: 'Explode',
          check: () => {
            throw new Error('falha de propósito');
          },
        },
      ],
      hints: ['Dica 1', 'Dica 2'],
      xp: 40,
    };
    const evaluation = evaluateMission(mission, missionContext(freshFs(), HOME));
    expect(evaluation.completed).toBe(false);
    expect(evaluation.objectives).toEqual([{ id: 'explode', passed: false }]);
  });

  it('runTests devolve relatório vazio quando não há projeto', () => {
    const report = missionContext(freshFs(), HOME).runTests();
    expect(report.total).toBe(0);
    expect(report.failed).toBe(0);
  });

  it('nenhuma missão começa concluída, mesmo depois do setup', () => {
    ALL_MISSIONS.forEach((mission) => {
      const fs = freshFs();
      mission.setup?.(fs);
      expect(failingObjectives(mission, fs, HOME)).not.toEqual([]);
    });
  });
});

describe('solução de cada missão, em sequência', () => {
  const fs = freshFs();
  const shell = new Shell(createAllCommands());
  const session: ShellSession = { cwd: HOME, history: [] };

  ALL_MISSIONS.forEach((mission) => {
    it(`${mission.id} é concluída pela solução`, () => {
      mission.setup?.(fs);
      for (const line of SOLUTIONS[mission.id] ?? []) {
        shell.execute(resolvePlaceholders(fs, line), fs, session);
      }
      expect(failingObjectives(mission, fs, session.cwd)).toEqual([]);
    });
  });
});
