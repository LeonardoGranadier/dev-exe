// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { VirtualFS } from '../engine/fs/VirtualFS';
import { ACHIEVEMENTS } from '../game/achievements';
import { EQUIPMENT, formatMoney, salaryFor } from '../game/career';
import { INTERVIEW_QUESTIONS } from '../game/interview';
import { SIDE_PROJECTS } from '../game/projects';
import { CAMPAIGN_MISSIONS, CHAPTERS } from '../game/missions';
import { careerFromXp } from '../game/progression';
import { activeMissions, campaignFinished, completeInput, promptFor, useGameStore } from './gameStore';

const store = () => useGameStore.getState();
const first = CAMPAIGN_MISSIONS[0];
const second = CAMPAIGN_MISSIONS[1];

beforeEach(() => {
  vi.spyOn(Math, 'random').mockReturnValue(0.99);
  localStorage.clear();
  store().resetAll();
});

describe('bootstrap e estado inicial', () => {
  it('inicia a primeira missão com briefing no inbox', () => {
    expect(store().startedMissions).toContain(first.id);
    const briefing = store().inbox.filter((m) => m.missionId === first.id);
    expect(briefing).toHaveLength(first.briefing.length);
    expect(briefing[0].text).toBe(first.briefing[0].text);
    expect(activeMissions(store())[0].id).toBe(first.id);
    expect(campaignFinished(store())).toBe(false);
  });

  it('resetAll restaura xp, missões e inbox e reinicia a primeira missão', () => {
    store().runCommand('cd loja');
    store().runCommand('mkdir src');
    expect(store().xp).toBeGreaterThan(0);
    store().resetAll();
    expect(store().xp).toBe(0);
    expect(store().completedMissions).toEqual([]);
    expect(store().commandCount).toBe(0);
    expect(store().unlockedAchievements).toEqual([]);
    expect(store().gameDay).toBe(0);
    expect(store().startedMissions).toEqual([first.id]);
    expect(store().inbox.filter((m) => m.missionId === first.id)).toHaveLength(first.briefing.length);
    expect(store().inbox).toHaveLength(first.briefing.length + 1);
  });
});

describe('runCommand', () => {
  it('retorna o resultado do shell e incrementa commandCount', () => {
    const result = store().runCommand('pwd');
    expect(result.stdout).toContain('/home/dev');
    expect(result.exitCode).toBe(0);
    expect(store().commandCount).toBe(1);
    store().runCommand('ls');
    expect(store().commandCount).toBe(2);
  });

  it('conclui a primeira missão, soma XP e inicia a próxima', () => {
    store().runCommand('cd loja');
    expect(store().completedMissions).toEqual([]);
    store().runCommand('mkdir src');
    expect(store().completedMissions).toContain(first.id);
    expect(store().xp).toBeGreaterThanOrEqual(first.xp);
    expect(store().startedMissions).toContain(second.id);
    expect(store().inbox.some((m) => m.missionId === second.id)).toBe(true);
    expect(activeMissions(store())[0].id).toBe(second.id);
  });

  it('code <arquivo> abre o arquivo como aba ativa do editor', () => {
    store().runCommand('cd loja');
    store().runCommand('touch nota.txt');
    expect(store().runCommand('code nota.txt').exitCode).toBe(0);
    expect(store().openTabs).toContain('/home/dev/loja/nota.txt');
    expect(store().activeFile).toBe('/home/dev/loja/nota.txt');
  });

  it('code com arquivo inexistente não abre aba', () => {
    store().runCommand('cd loja');
    const tabsBefore = store().openTabs;
    expect(store().runCommand('code nao-existe.js').exitCode).toBe(1);
    expect(store().openTabs).toBe(tabsBefore);
  });
});

describe('copyToEditor', () => {
  it('grava o conteúdo no diretório atual, abre a aba e não sobrescreve arquivos existentes', () => {
    store().runCommand('cd loja');
    const first = store().copyToEditor('nota.txt', 'primeiro');
    expect(first).toBe('/home/dev/loja/nota.txt');
    expect(store().activeFile).toBe(first);
    expect(store().openTabs).toContain(first);
    const second = store().copyToEditor('nota.txt', 'segundo');
    expect(second).toBe('/home/dev/loja/nota-2.txt');
    const fs = new VirtualFS(store().worlds.campaign.fs);
    expect(fs.readFile(first)).toBe('primeiro');
    expect(fs.readFile(second)).toBe('segundo');
  });

  it('segue o modo atual: no sandbox não toca a campanha', () => {
    store().setMode('sandbox');
    const path = store().copyToEditor('solo.js', 'x');
    expect(new VirtualFS(store().worlds.sandbox.fs).readFile(path)).toBe('x');
    expect(new VirtualFS(store().worlds.campaign.fs).exists(path)).toBe(false);
  });
});

describe('saveFile', () => {
  it('grava no fs da campanha e dispara a verificação das missões', () => {
    store().runCommand('cd loja');
    store().runCommand('mkdir src');
    store().runCommand('mkdir docs');
    expect(store().completedMissions).toEqual([first.id]);
    store().saveFile('/home/dev/loja/src/loja.js', "const nomeDaLoja = 'Loja Ágil';\n");
    const fs = new VirtualFS(store().worlds.campaign.fs);
    expect(fs.readFile('/home/dev/loja/src/loja.js')).toContain('nomeDaLoja');
    expect(store().completedMissions).toContain(second.id);
  });

  it('no sandbox grava só no fs do sandbox', () => {
    store().setMode('sandbox');
    store().saveFile('/home/dev/a.txt', 'oi');
    expect(new VirtualFS(store().worlds.sandbox.fs).readFile('/home/dev/a.txt')).toBe('oi');
    expect(new VirtualFS(store().worlds.campaign.fs).exists('/home/dev/a.txt')).toBe(false);
  });
});

describe('conquistas', () => {
  it('git init desbloqueia primeiro-repositorio uma única vez', () => {
    const ach = ACHIEVEMENTS.find((a) => a.id === 'primeiro-repositorio')!;
    store().setMode('sandbox');
    store().runCommand('mkdir proj');
    store().runCommand('cd proj');
    const xp0 = store().xp;
    expect(store().runCommand('git init').exitCode).toBe(0);
    expect(store().unlockedAchievements.filter((id) => id === 'primeiro-repositorio')).toHaveLength(1);
    expect(store().xp).toBe(xp0 + ach.xp);
    store().runCommand('git init');
    expect(store().unlockedAchievements.filter((id) => id === 'primeiro-repositorio')).toHaveLength(1);
    expect(store().xp).toBe(xp0 + ach.xp);
  });
});

describe('requestHint', () => {
  it('entrega dicas em ordem, conta uso e retorna null ao esgotar', () => {
    for (let i = 0; i < first.hints.length; i++) {
      expect(store().requestHint(first.id)).toBe(first.hints[i]);
      expect(store().hintsUsed[first.id]).toBe(i + 1);
    }
    expect(store().requestHint(first.id)).toBeNull();
    expect(store().hintsUsed[first.id]).toBe(first.hints.length);
  });

  it('retorna null para missão desconhecida', () => {
    expect(store().requestHint('nao-existe')).toBeNull();
    expect(store().hintsUsed['nao-existe']).toBeUndefined();
  });
});

describe('isolamento de modos', () => {
  it('comandos no sandbox não alteram o mundo da campanha nem concluem missões', () => {
    const before = JSON.stringify(store().worlds.campaign);
    store().setMode('sandbox');
    store().runCommand('mkdir teste');
    store().runCommand('mkdir src');
    expect(JSON.stringify(store().worlds.campaign)).toBe(before);
    expect(new VirtualFS(store().worlds.sandbox.fs).isDir('/home/dev/teste')).toBe(true);
    expect(store().completedMissions).toEqual([]);
  });

  it('voltar para a campanha restaura o comportamento de campanha', () => {
    store().setMode('sandbox');
    store().setMode('campaign');
    expect(store().mode).toBe('campaign');
    store().runCommand('cd loja');
    store().runCommand('mkdir src');
    expect(store().completedMissions).toContain(first.id);
  });
});

describe('completeInput e promptFor', () => {
  it('sugere comandos pelo prefixo', () => {
    const candidates = completeInput('gi');
    expect(candidates.length).toBeGreaterThan(0);
    expect(candidates).toContain('git');
  });

  it('prompt mostra o diretório e o branch dentro de um repositório', () => {
    store().setMode('sandbox');
    store().runCommand('mkdir proj');
    store().runCommand('cd proj');
    expect(promptFor(store())).not.toMatch(/\(.+\)/);
    store().runCommand('git init');
    const prompt = promptFor(store());
    expect(prompt).toContain('proj');
    expect(prompt).toMatch(/\((main|master)\)/);
  });
});

describe('preferências e persistência', () => {
  it('toggleSound alterna soundOn', () => {
    expect(store().soundOn).toBe(false);
    store().toggleSound();
    expect(store().soundOn).toBe(true);
    store().toggleSound();
    expect(store().soundOn).toBe(false);
  });

  it('toggleAmbient alterna ambientOn sem apagar a preferência ao reiniciar', () => {
    expect(store().ambientOn).toBe(false);
    store().toggleAmbient();
    expect(store().ambientOn).toBe(true);
    store().resetAll();
    expect(store().ambientOn).toBe(true);
    store().toggleAmbient();
  });

  it('toggleTemaHacker começa ligado e sobrevive ao reinício', () => {
    expect(store().temaHacker).toBe(true);
    store().toggleTemaHacker();
    expect(store().temaHacker).toBe(false);
    store().resetAll();
    expect(store().temaHacker).toBe(false);
    store().toggleTemaHacker();
  });

  it('setCertificateName aplica trim e limita a 80 caracteres', () => {
    store().setCertificateName('  Maria Silva  ');
    expect(store().certificateName).toBe('Maria Silva');
    store().setCertificateName('a'.repeat(120));
    expect(store().certificateName).toHaveLength(80);
  });

  it('persiste xp e worlds sem chaves de função', () => {
    store().runCommand('cd loja');
    store().runCommand('mkdir src');
    const raw = localStorage.getItem('dev-exe-save-v1');
    expect(raw).not.toBeNull();
    const saved = JSON.parse(raw as string).state as Record<string, unknown>;
    expect(saved.xp).toBe(store().xp);
    expect(saved.worlds).toBeDefined();
    expect(saved.runCommand).toBeUndefined();
    expect(Object.values(saved).some((v) => typeof v === 'function')).toBe(false);
    expect(Object.keys(saved)).not.toContain('saveFile');
  });
});

describe('calendário e narrativa', () => {
  it('avança um dia útil por missão de campanha', () => {
    expect(store().gameDay).toBe(0);
    store().runCommand('cd loja');
    store().runCommand('mkdir src');
    expect(store().gameDay).toBe(1);
  });

  it('abre o capítulo com a mensagem da equipe antes do briefing da primeira missão', () => {
    const intro = CHAPTERS[0].intro;
    const messages = store().inbox.map((m) => m.text);
    expect(messages.indexOf(intro)).toBeGreaterThanOrEqual(0);
    expect(messages.indexOf(intro)).toBeLessThan(messages.indexOf(first.briefing[0].text));
  });

  it('não repete a abertura de capítulo dentro do mesmo capítulo', () => {
    store().runCommand('cd loja');
    store().runCommand('mkdir src');
    const intros = store().inbox.filter((m) => m.text === CHAPTERS[0].intro);
    expect(intros).toHaveLength(1);
  });
});

describe('promoção de carreira', () => {
  it('avisa no inbox quando o XP cruza o nível seguinte', () => {
    useGameStore.setState({ xp: 250 - first.xp });
    store().runCommand('cd loja');
    store().runCommand('mkdir src');
    expect(store().xp).toBeGreaterThanOrEqual(250);
    expect(store().inbox.some((m) => m.text === 'Promoção: agora você é Desenvolvedor Júnior.')).toBe(true);
  });

  it('não avisa quando o XP não muda de nível', () => {
    store().runCommand('cd loja');
    store().runCommand('mkdir src');
    expect(store().inbox.some((m) => m.text.startsWith('Promoção'))).toBe(false);
  });
});

describe('carreira e vida', () => {
  const ssd = EQUIPMENT.find((e) => e.id === 'ssd')!;
  const monitor = EQUIPMENT.find((e) => e.id === 'monitor-extra')!;

  it('concluir missão de campanha deposita o salário do nível atual', () => {
    useGameStore.setState({ xp: 600 });
    store().runCommand('cd loja');
    store().runCommand('mkdir src');
    expect(store().completedMissions).toContain(first.id);
    expect(store().money).toBe(salaryFor(3));
    expect(store().inbox.some((m) => m.text.includes(formatMoney(salaryFor(3))))).toBe(true);
  });

  it('compra equipamento, desconta o saldo e não repete a compra', () => {
    useGameStore.setState({ money: ssd.price + 10 });
    expect(store().buyEquipment(ssd.id)).toBeNull();
    expect(store().money).toBe(10);
    expect(store().ownedEquipment).toEqual([ssd.id]);
    expect(store().buyEquipment(ssd.id)).toBe('Você já tem este equipamento.');
    expect(store().money).toBe(10);
  });

  it('recusa compra por nível de carreira, saldo ou id desconhecido', () => {
    useGameStore.setState({ money: 9999 });
    expect(store().buyEquipment(monitor.id)).toContain('Desenvolvedor Júnior');
    useGameStore.setState({ xp: 600, money: 0 });
    expect(store().buyEquipment(monitor.id)).toBe('Saldo insuficiente.');
    expect(store().buyEquipment('nao-existe')).toBe('Equipamento não encontrado.');
    expect(store().ownedEquipment).toEqual([]);
  });

  it('feedback da equipe soma reputação', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    store().runCommand('git init');
    expect(store().seenEvents).toHaveLength(1);
    expect(store().reputation).toBeGreaterThan(0);
  });

  it('resetAll zera saldo, equipamentos e reputação', () => {
    useGameStore.setState({ money: 999, ownedEquipment: [ssd.id], reputation: 5 });
    store().resetAll();
    expect(store().money).toBe(0);
    expect(store().ownedEquipment).toEqual([]);
    expect(store().reputation).toBe(0);
  });
});

describe('ofertas de emprego', () => {
  const offerLevel = 2;

  function reachReputation(value: number) {
    useGameStore.setState({ reputation: value });
    vi.spyOn(Math, 'random').mockReturnValue(0);
    store().runCommand('git init');
  }

  function answerInterview(correct: number) {
    for (let i = 0; i < INTERVIEW_QUESTIONS.length; i++) {
      const { answer, options } = INTERVIEW_QUESTIONS[i];
      store().answerInterview(i < correct ? answer : (answer + 1) % options.length);
    }
  }

  it('reputação mínima gera oferta e avisa o RH', () => {
    reachReputation(2);
    expect(store().reputation).toBeGreaterThanOrEqual(3);
    expect(store().jobOffer).toBe(offerLevel);
    expect(store().inbox.some((m) => m.from === 'RH' && m.text.includes('Oferta de emprego'))).toBe(true);
  });

  it('entrevista aprovada eleva o salário por dia sem mudar o cargo de carreira', () => {
    reachReputation(2);
    const reputation = store().reputation;
    expect(store().startInterview()).toBeNull();
    answerInterview(2);
    expect(store().interview?.passed).toBe(true);
    expect(store().jobLevel).toBe(offerLevel);
    expect(store().jobOffer).toBeNull();
    expect(store().reputation).toBe(reputation);
    expect(store().inbox.some((m) => m.from === 'RH' && m.text.includes('Entrevista aprovada'))).toBe(true);
    expect(careerFromXp(store().xp).level).toBe(1);
    store().closeInterview();
    expect(store().interview).toBeNull();
    useGameStore.setState({ money: 0 });
    store().runCommand('cd loja');
    store().runCommand('mkdir src');
    expect(store().money).toBe(salaryFor(offerLevel));
  });

  it('entrevista reprovada tira a oferta e 1 de reputação', () => {
    reachReputation(2);
    const reputation = store().reputation;
    expect(store().startInterview()).toBeNull();
    answerInterview(1);
    expect(store().interview?.passed).toBe(false);
    expect(store().jobOffer).toBeNull();
    expect(store().jobLevel).toBe(0);
    expect(store().reputation).toBe(reputation - 1);
    expect(store().inbox.some((m) => m.from === 'RH' && m.text.includes('Entrevista reprovada'))).toBe(true);
  });

  it('respostas sem entrevista aberta são ignoradas', () => {
    store().answerInterview(0);
    expect(store().interview).toBeNull();
    expect(store().jobLevel).toBe(0);
  });

  it('recusar limpa a oferta e nova reputação oferece de novo', () => {
    reachReputation(2);
    store().declineJobOffer();
    expect(store().jobOffer).toBeNull();
    expect(store().jobLevel).toBe(0);
    reachReputation(store().reputation);
    expect(store().jobOffer).toBe(offerLevel);
  });

  it('oferta já coberta pela carreira não é entrevistada', () => {
    useGameStore.setState({ xp: 600, jobOffer: 2 });
    expect(store().startInterview()).toBe('Esta oferta já não se aplica ao seu cargo.');
    expect(store().interview).toBeNull();
    expect(store().jobLevel).toBe(0);
    expect(store().jobOffer).toBeNull();
  });

  it('sem oferta pendente, entrevista avisa', () => {
    expect(store().startInterview()).toBe('Nenhuma oferta no momento.');
  });

  it('resetAll zera cargo, oferta e entrevista', () => {
    useGameStore.setState({ jobLevel: 3, jobOffer: 4 });
    store().resetAll();
    expect(store().jobLevel).toBe(0);
    expect(store().jobOffer).toBeNull();
    expect(store().interview).toBeNull();
  });
});

describe('projetos pessoais', () => {
  const blog = SIDE_PROJECTS[0];

  function completeFirstMission() {
    store().runCommand('cd loja');
    store().runCommand('mkdir src');
  }

  it('bloqueia projeto que exige cargo mais alto', () => {
    expect(store().startSideProject('bot-relatorios')).toBe('Disponível a partir de Desenvolvedor Júnior.');
    expect(store().sideProject).toBeNull();
  });

  it('começa um projeto e bloqueia outro enquanto ele não termina', () => {
    expect(store().startSideProject(blog.id)).toBeNull();
    expect(store().sideProject).toEqual({ id: blog.id, missionsLeft: blog.missions });
    expect(store().startSideProject(blog.id)).toBe('Você já tem um projeto em andamento.');
  });

  it('concluir o projeto paga XP e reputação, registra no inbox e libera um novo', () => {
    expect(store().startSideProject(blog.id)).toBeNull();
    useGameStore.setState({ sideProject: { id: blog.id, missionsLeft: 1 } });
    const xpBefore = store().xp;
    completeFirstMission();
    expect(store().sideProject).toBeNull();
    expect(store().sideProjectsDone).toEqual([blog.id]);
    expect(store().reputation).toBe(blog.reputation);
    expect(store().xp).toBeGreaterThanOrEqual(xpBefore + blog.xp);
    expect(store().inbox.some((m) => m.text.includes(`Projeto pessoal concluído: ${blog.title}`))).toBe(true);
    expect(store().startSideProject(blog.id)).toBe('Você já concluiu este projeto.');
  });

  it('cada missão da campanha adianta o projeto em andamento', () => {
    expect(store().startSideProject(blog.id)).toBeNull();
    completeFirstMission();
    expect(store().completedMissions).toContain(first.id);
    expect(store().sideProject).toEqual({ id: blog.id, missionsLeft: blog.missions - 1 });
    expect(store().sideProjectsDone).toEqual([]);
  });

  it('resetAll zera projeto em andamento e concluídos', () => {
    useGameStore.setState({ sideProject: { id: blog.id, missionsLeft: 1 }, sideProjectsDone: [SIDE_PROJECTS[1].id] });
    store().resetAll();
    expect(store().sideProject).toBeNull();
    expect(store().sideProjectsDone).toEqual([]);
  });
});
