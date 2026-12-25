import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { GitRepository } from '../engine/git/GitRepository';
import { VirtualFS, type FsNode } from '../engine/fs/VirtualFS';
import { basename, dirname, HOME, joinPath, normalizePath } from '../engine/fs/path';
import { createAllCommands } from '../engine/terminal/commands';
import { Shell } from '../engine/terminal/Shell';
import type { CommandResult, Mission, ShellSession, TeamMessage } from '../engine/types';
import { ACHIEVEMENTS, type GameEvent } from '../game/achievements';
import { evaluateMission, missionContext, type MissionEvaluation } from '../game/evaluate';
import { EQUIPMENT, formatMoney, jobOfferLevel, payLevelFor, purchaseBlocker, salaryFor } from '../game/career';
import { pickTeamEvent } from '../game/events';
import { INTERVIEW_QUESTIONS, interviewPassed, type InterviewState } from '../game/interview';
import { CAREER_LEVELS, careerFromXp, promotionBetween } from '../game/progression';
import { SIDE_PROJECTS, projectBlocker, type ActiveProject } from '../game/projects';
import { ALL_MISSIONS, CAMPAIGN_MISSIONS, chapterOf, getMission, isChapterEnd, isChapterStart } from '../game/missions';
import { createInitialFs } from '../game/world';
import { playSound } from '../game/sound';

const NARRATOR = { from: 'Lívia', role: 'Tech Lead' };

export type GameMode = 'campaign' | 'sandbox';

export interface TrashItem {
  id: string;
  name: string;
  originalPath: string;
  node: FsNode;
  deletedAt: number;
}

export interface World {
  fs: FsNode;
  session: ShellSession;
  trash?: TrashItem[];
}

const trashOf = (world: World): TrashItem[] => world.trash ?? [];
let trashSeq = 0;

export interface InboxMessage extends TeamMessage {
  id: string;
  at: number;
  read: boolean;
  missionId?: string;
}

export interface GameState {
  mode: GameMode;
  worlds: Record<GameMode, World>;
  startedMissions: string[];
  completedMissions: string[];
  unlockedAchievements: string[];
  xp: number;
  money: number;
  ownedEquipment: string[];
  reputation: number;
  jobLevel: number;
  jobOffer: number | null;
  interview: InterviewState | null;
  sideProject: ActiveProject | null;
  sideProjectsDone: string[];
  gameDay: number;
  hintsUsed: Record<string, number>;
  commandCount: number;
  inbox: InboxMessage[];
  seenEvents: string[];
  campaignAnnounced: boolean;
  soundOn: boolean;
  ambientOn: boolean;
  temaHacker: boolean;
  certificateName: string;
  openTabs: string[];
  activeFile: string | null;
  bootstrap: () => void;
  runCommand: (line: string) => CommandResult;
  saveFile: (path: string, content: string, mode?: GameMode) => void;
  mutateWorld: (mutate: (fs: VirtualFS) => void) => void;
  createFolder: (dir: string, name: string) => string | null;
  trashPath: (path: string) => void;
  restoreTrashItem: (id: string) => void;
  purgeTrashItem: (id: string) => void;
  emptyTrash: () => void;
  buyEquipment: (id: string) => string | null;
  startInterview: () => string | null;
  answerInterview: (option: number) => void;
  closeInterview: () => void;
  declineJobOffer: () => void;
  startSideProject: (id: string) => string | null;
  openFile: (path: string) => void;
  closeFile: (path: string) => void;
  copyToEditor: (name: string, content: string) => string;
  requestHint: (missionId: string) => string | null;
  markInboxRead: () => void;
  setMode: (mode: GameMode) => void;
  toggleSound: () => void;
  toggleAmbient: () => void;
  toggleTemaHacker: () => void;
  setCertificateName: (name: string) => void;
  resetAll: () => void;
}

const shell = new Shell(createAllCommands());

const STORAGE_KEY = 'dev-exe-save-v1';
const MAX_INBOX = 200;

function newSandboxFs(): FsNode {
  return {
    kind: 'dir',
    entries: { home: { kind: 'dir', entries: { dev: { kind: 'dir', entries: {} } } } },
  };
}

function newWorlds(): Record<GameMode, World> {
  return {
    campaign: { fs: createInitialFs(), session: { cwd: HOME, history: [] } },
    sandbox: { fs: newSandboxFs(), session: { cwd: HOME, history: [] } },
  };
}

function freeFileName(fs: VirtualFS, dir: string, name: string): string {
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : '';
  let path = joinPath(dir, name);
  for (let n = 2; fs.exists(path); n++) path = joinPath(dir, `${stem}-${n}${ext}`);
  return path;
}

function branchAt(fs: VirtualFS, cwd: string): string | null {
  try {
    return GitRepository.open(fs, cwd).currentBranch();
  } catch {
    return null;
  }
}

export function promptFor(state: Pick<GameState, 'mode' | 'worlds'>): string {
  const world = state.worlds[state.mode];
  const fs = new VirtualFS(world.fs);
  return shell.prompt(world.session, branchAt(fs, world.session.cwd));
}

export function completeInput(partial: string): string[] {
  const state = useGameStore.getState();
  const world = state.worlds[state.mode];
  return shell.complete(partial, new VirtualFS(world.fs), world.session);
}

function messageId(): string {
  return `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function inboxEntry(from: string, role: string, text: string, missionId?: string): InboxMessage {
  return { id: messageId(), from, role, text, at: Date.now(), read: false, missionId };
}

function capInbox(inbox: InboxMessage[]): InboxMessage[] {
  return inbox.length > MAX_INBOX ? inbox.slice(inbox.length - MAX_INBOX) : inbox;
}

function reputationGain(state: GameState, delta: number) {
  const reputation = state.reputation + delta;
  const offer = jobOfferLevel(reputation, payLevelFor(careerFromXp(state.xp).level, state.jobLevel));
  const offerArrived = offer !== null && offer !== state.jobOffer;
  const offerNote = offerArrived
    ? [
        inboxEntry(
          'RH',
          'Recursos Humanos',
          `Oferta de emprego: ${CAREER_LEVELS[offer - 1].title} por ${formatMoney(salaryFor(offer))} por dia. Aceite ou recuse na aba Carreira.`,
        ),
      ]
    : [];
  return { reputation, jobOffer: offer, offerNote };
}

function activeCampaignMission(state: Pick<GameState, 'completedMissions'>): Mission | undefined {
  return CAMPAIGN_MISSIONS.find((m) => !state.completedMissions.includes(m.id));
}

function unlockedSecretMissions(
  state: Pick<GameState, 'completedMissions' | 'unlockedAchievements'>,
): Mission[] {
  return ALL_MISSIONS.filter(
    (m) =>
      m.secret === true &&
      m.unlockedBy !== undefined &&
      state.unlockedAchievements.includes(m.unlockedBy) &&
      !state.completedMissions.includes(m.id),
  );
}

export function activeMissions(state: Pick<GameState, 'completedMissions' | 'unlockedAchievements'>): Mission[] {
  const campaign = activeCampaignMission(state);
  return [...(campaign ? [campaign] : []), ...unlockedSecretMissions(state)];
}

export function evaluateCampaignMission(state: Pick<GameState, 'worlds' | 'completedMissions' | 'unlockedAchievements'>, mission: Mission): MissionEvaluation {
  const world = state.worlds.campaign;
  return evaluateMission(mission, missionContext(new VirtualFS(world.fs), world.session.cwd));
}

export function campaignFinished(state: Pick<GameState, 'completedMissions'>): boolean {
  return CAMPAIGN_MISSIONS.every((m) => state.completedMissions.includes(m.id));
}

export const useGameStore = create<GameState>()(
  persist(
    (set, get) => {
      function addXp(amount: number): void {
        const before = get().xp;
        const after = before + amount;
        set({ xp: after });
        const promoted = promotionBetween(before, after);
        if (promoted) {
          set({
            inbox: capInbox([
              ...get().inbox,
              inboxEntry('Sistema', 'Carreira', `Promoção: agora você é ${promoted.title}.`),
            ]),
          });
        }
      }

      function applyEvent(event: GameEvent): void {
        const state = get();
        const newlyUnlocked = ACHIEVEMENTS.filter(
          (a) => !state.unlockedAchievements.includes(a.id) && a.when(event),
        );
        if (newlyUnlocked.length === 0) return;
        const xpGain = newlyUnlocked.reduce((sum, a) => sum + a.xp, 0);
        const notes = newlyUnlocked.map((a) =>
          inboxEntry('Sistema', 'Carreira', `Conquista desbloqueada: ${a.title} (+${a.xp} XP). ${a.description}`),
        );
        set({
          unlockedAchievements: [...state.unlockedAchievements, ...newlyUnlocked.map((a) => a.id)],
          inbox: capInbox([...state.inbox, ...notes]),
        });
        addXp(xpGain);
        if (state.soundOn) playSound('unlock');
      }

      function startMissionIfNeeded(): void {
        const state = get();
        const missions = activeMissions(state);
        const pending = missions.find((m) => !state.startedMissions.includes(m.id));
        if (!pending) return;
        const world = state.worlds.campaign;
        const vfs = new VirtualFS(world.fs);
        pending.setup?.(vfs);
        const chapter = pending.secret !== true && isChapterStart(pending) ? chapterOf(pending) : undefined;
        const intro = chapter ? [inboxEntry(NARRATOR.from, NARRATOR.role, chapter.intro)] : [];
        const briefing = pending.briefing.map((msg) => inboxEntry(msg.from, msg.role, msg.text, pending.id));
        set({
          worlds: { ...state.worlds, campaign: { ...world, fs: vfs.snapshot() } },
          startedMissions: [...state.startedMissions, pending.id],
          inbox: capInbox([...state.inbox, ...intro, ...briefing]),
        });
        startMissionIfNeeded();
      }

      function paySalary(): void {
        const state = get();
        const amount = salaryFor(payLevelFor(careerFromXp(state.xp).level, state.jobLevel));
        set({
          money: state.money + amount,
          inbox: capInbox([
            ...state.inbox,
            inboxEntry('RH', 'Recursos Humanos', `Salário do dia depositado: ${formatMoney(amount)}.`),
          ]),
        });
      }

      function completeMission(mission: Mission): void {
        const state = get();
        const usedHints = (state.hintsUsed[mission.id] ?? 0) > 0;
        const isCampaign = mission.secret !== true;
        const chapter = isCampaign && isChapterEnd(mission) ? chapterOf(mission) : undefined;
        const outro = chapter ? [inboxEntry(NARRATOR.from, NARRATOR.role, chapter.outro)] : [];
        set({
          completedMissions: [...state.completedMissions, mission.id],
          gameDay: isCampaign ? state.gameDay + 1 : state.gameDay,
          inbox: capInbox([
            ...state.inbox,
            inboxEntry('Sistema', 'Carreira', `Missão concluída: ${mission.title} (+${mission.xp} XP)`, mission.id),
            ...outro,
          ]),
        });
        addXp(mission.xp);
        if (isCampaign) {
          paySalary();
          tickSideProject();
        }
        if (get().soundOn) playSound('success');
        applyEvent({ type: 'mission-complete', missionId: mission.id, usedHints });
        if (campaignFinished(get()) && !get().campaignAnnounced) {
          set({
            campaignAnnounced: true,
            inbox: capInbox([
              ...get().inbox,
              inboxEntry('Sistema', 'Carreira', 'Campanha concluída! Seu certificado já está disponível no painel de conquistas.'),
            ]),
          });
          applyEvent({ type: 'campaign-complete' });
        }
        startMissionIfNeeded();
      }

      function checkCampaign(): void {
        const state = get();
        if (state.mode !== 'campaign') return;
        for (const mission of activeMissions(state)) {
          if (evaluateCampaignMission(state, mission).completed) {
            completeMission(mission);
            return checkCampaign();
          }
        }
      }

      function maybeTeamEvent(): void {
        const state = get();
        const event = pickTeamEvent(state.seenEvents);
        if (!event) return;
        const gain = reputationGain(state, event.reputation);
        set({
          seenEvents: [...state.seenEvents, event.id],
          reputation: gain.reputation,
          jobOffer: gain.jobOffer,
          inbox: capInbox([...state.inbox, inboxEntry(event.from, event.role, event.text), ...gain.offerNote]),
        });
        addXp(event.xp);
      }

      function tickSideProject(): void {
        const state = get();
        const active = state.sideProject;
        if (active === null) return;
        const project = SIDE_PROJECTS.find((p) => p.id === active.id);
        if (!project) return;
        const missionsLeft = active.missionsLeft - 1;
        if (missionsLeft > 0) {
          set({ sideProject: { ...active, missionsLeft } });
          return;
        }
        const gain = reputationGain(state, project.reputation);
        set({
          sideProject: null,
          sideProjectsDone: [...state.sideProjectsDone, project.id],
          reputation: gain.reputation,
          jobOffer: gain.jobOffer,
          inbox: capInbox([
            ...state.inbox,
            inboxEntry(
              'Sistema',
              'Carreira',
              `Projeto pessoal concluído: ${project.title} (+${project.xp} XP, +${project.reputation} de reputação).`,
            ),
            ...gain.offerNote,
          ]),
        });
        addXp(project.xp);
      }

      return {
        mode: 'campaign',
        worlds: newWorlds(),
        startedMissions: [],
        completedMissions: [],
        unlockedAchievements: [],
        xp: 0,
        money: 0,
        ownedEquipment: [],
        reputation: 0,
        jobLevel: 0,
        jobOffer: null,
        interview: null,
        sideProject: null,
        sideProjectsDone: [],
        gameDay: 0,
        hintsUsed: {},
        commandCount: 0,
        inbox: [],
        seenEvents: [],
        campaignAnnounced: false,
        soundOn: false,
        ambientOn: false,
        temaHacker: true,
        certificateName: '',
        openTabs: [],
        activeFile: null,

        bootstrap: () => {
          startMissionIfNeeded();
          checkCampaign();
        },

        runCommand: (line) => {
          const state = get();
          const world = state.worlds[state.mode];
          const fs = new VirtualFS(world.fs);
          const session: ShellSession = { cwd: world.session.cwd, history: [...world.session.history] };
          const result = shell.execute(line, fs, session);
          set({
            worlds: { ...state.worlds, [state.mode]: { fs: fs.snapshot(), session } },
            commandCount: state.commandCount + 1,
          });
          if (result.openInEditor !== undefined) get().openFile(result.openInEditor);

          const words = line.trim().split(/\s+/);
          const name = words[0] ?? '';
          const sub = words[1];
          if (name !== '') {
            applyEvent({ type: 'command', name, sub, exitCode: result.exitCode });
          }
          if (result.exitCode === 0 && name === 'git' && get().mode === 'campaign') {
            maybeTeamEvent();
          }
          if (get().mode === 'campaign') checkCampaign();
          return result;
        },

        mutateWorld: (mutate) => {
          const state = get();
          const world = state.worlds[state.mode];
          const fs = new VirtualFS(world.fs);
          mutate(fs);
          set({ worlds: { ...state.worlds, [state.mode]: { ...world, fs: fs.snapshot() } } });
        },

        createFolder: (dir, name) => {
          const state = get();
          const world = state.worlds[state.mode];
          if (name === '' || name === '.' || name === '..' || name.includes('/')) return 'Nome inválido.';
          const fs = new VirtualFS(world.fs);
          const path = joinPath(dir, name);
          if (fs.exists(path)) return 'Já existe um item com esse nome.';
          try {
            fs.mkdir(path);
          } catch {
            return 'Não foi possível criar a pasta aqui.';
          }
          set({ worlds: { ...state.worlds, [state.mode]: { ...world, fs: fs.snapshot() } } });
          return null;
        },

        trashPath: (path) => {
          const state = get();
          const target = normalizePath(path);
          if (target === HOME || target === '/') return;
          const world = state.worlds[state.mode];
          const fs = new VirtualFS(world.fs);
          const node = fs.lookup(target);
          if (!node) return;
          fs.remove(target, { recursive: true });
          const now = Date.now();
          trashSeq += 1;
          const item: TrashItem = {
            id: `${now}-${trashSeq}`,
            name: basename(target),
            originalPath: target,
            node,
            deletedAt: now,
          };
          const affected = (p: string) => p === target || p.startsWith(`${target}/`);
          const openTabs = state.openTabs.filter((t) => !affected(t));
          const activeFile =
            state.activeFile !== null && affected(state.activeFile)
              ? (openTabs[openTabs.length - 1] ?? null)
              : state.activeFile;
          set({
            worlds: {
              ...state.worlds,
              [state.mode]: { ...world, fs: fs.snapshot(), trash: [...trashOf(world), item] },
            },
            openTabs,
            activeFile,
          });
        },

        restoreTrashItem: (id) => {
          const state = get();
          const world = state.worlds[state.mode];
          const item = trashOf(world).find((t) => t.id === id);
          if (!item) return;
          const fs = new VirtualFS(world.fs);
          const original = dirname(item.originalPath);
          const parent = fs.isDir(original) ? original : HOME;
          fs.place(freeFileName(fs, parent, item.name), item.node);
          set({
            worlds: {
              ...state.worlds,
              [state.mode]: {
                ...world,
                fs: fs.snapshot(),
                trash: trashOf(world).filter((t) => t.id !== id),
              },
            },
          });
        },

        purgeTrashItem: (id) => {
          const state = get();
          const world = state.worlds[state.mode];
          set({
            worlds: {
              ...state.worlds,
              [state.mode]: { ...world, trash: trashOf(world).filter((t) => t.id !== id) },
            },
          });
        },

        emptyTrash: () => {
          const state = get();
          const world = state.worlds[state.mode];
          set({ worlds: { ...state.worlds, [state.mode]: { ...world, trash: [] } } });
        },

        buyEquipment: (id) => {
          const state = get();
          const item = EQUIPMENT.find((e) => e.id === id);
          if (!item) return 'Equipamento não encontrado.';
          const blocker = purchaseBlocker(item, {
            owned: state.ownedEquipment,
            money: state.money,
            level: careerFromXp(state.xp).level,
          });
          if (blocker) return blocker;
          set({
            money: state.money - item.price,
            ownedEquipment: [...state.ownedEquipment, item.id],
          });
          return null;
        },

        startInterview: () => {
          const state = get();
          if (state.jobOffer === null) return 'Nenhuma oferta no momento.';
          const payLevel = payLevelFor(careerFromXp(state.xp).level, state.jobLevel);
          if (state.jobOffer <= payLevel) {
            set({ jobOffer: null });
            return 'Esta oferta já não se aplica ao seu cargo.';
          }
          set({ interview: { level: state.jobOffer, step: 0, correct: 0, passed: null } });
          return null;
        },

        answerInterview: (option) => {
          const state = get();
          const current = state.interview;
          if (current === null || current.passed !== null) return;
          const correct = current.correct + (option === INTERVIEW_QUESTIONS[current.step].answer ? 1 : 0);
          const step = current.step + 1;
          if (step < INTERVIEW_QUESTIONS.length) {
            set({ interview: { ...current, step, correct } });
            return;
          }
          const passed = interviewPassed(correct);
          const title = CAREER_LEVELS[current.level - 1].title;
          const verdict = passed
            ? `Entrevista aprovada: seu salário por dia agora é o de ${title}, ${formatMoney(salaryFor(current.level))}.`
            : `Entrevista reprovada: a vaga de ${title} foi cancelada e você perdeu 1 de reputação.`;
          set({
            interview: { ...current, step, correct, passed },
            jobLevel: passed ? current.level : state.jobLevel,
            jobOffer: null,
            reputation: passed ? state.reputation : state.reputation - 1,
            inbox: capInbox([...state.inbox, inboxEntry('RH', 'Recursos Humanos', verdict)]),
          });
        },

        closeInterview: () => set({ interview: null }),

        declineJobOffer: () => set({ jobOffer: null, interview: null }),

        startSideProject: (id) => {
          const state = get();
          const project = SIDE_PROJECTS.find((p) => p.id === id);
          if (!project) return 'Projeto não encontrado.';
          const blocker = projectBlocker(project, {
            level: careerFromXp(state.xp).level,
            active: state.sideProject,
            done: state.sideProjectsDone,
          });
          if (blocker) return blocker;
          set({ sideProject: { id: project.id, missionsLeft: project.missions } });
          return null;
        },

        saveFile: (path, content, mode) => {
          const state = get();
          const target = mode ?? state.mode;
          const world = state.worlds[target];
          const fs = new VirtualFS(world.fs);
          fs.writeFile(path, content);
          set({ worlds: { ...state.worlds, [target]: { ...world, fs: fs.snapshot() } } });
          if (get().mode === 'campaign') checkCampaign();
        },

        openFile: (path) => {
          const state = get();
          const tabs = state.openTabs.includes(path) ? state.openTabs : [...state.openTabs, path];
          set({ openTabs: tabs, activeFile: path });
        },

        closeFile: (path) => {
          const state = get();
          const tabs = state.openTabs.filter((t) => t !== path);
          const active = state.activeFile === path ? (tabs[tabs.length - 1] ?? null) : state.activeFile;
          set({ openTabs: tabs, activeFile: active });
        },

        copyToEditor: (name, content) => {
          const { mode, worlds } = get();
          const world = worlds[mode];
          const path = freeFileName(new VirtualFS(world.fs), world.session.cwd, name);
          get().saveFile(path, content);
          get().openFile(path);
          return path;
        },

        requestHint: (missionId) => {
          const mission = getMission(missionId);
          if (!mission) return null;
          const used = get().hintsUsed[missionId] ?? 0;
          if (used >= mission.hints.length) return null;
          set({ hintsUsed: { ...get().hintsUsed, [missionId]: used + 1 } });
          return mission.hints[used];
        },

        markInboxRead: () => {
          set({ inbox: get().inbox.map((m) => (m.read ? m : { ...m, read: true })) });
        },

        setMode: (mode) => {
          const state = get();
          // Editor tabs are shared between worlds: drop the ones that do not exist in the target world.
          const target = new VirtualFS(state.worlds[mode].fs);
          const openTabs = state.openTabs.filter((path) => target.isFile(path));
          const activeFile =
            state.activeFile !== null && openTabs.includes(state.activeFile)
              ? state.activeFile
              : (openTabs[openTabs.length - 1] ?? null);
          set({ mode, openTabs, activeFile });
          if (mode === 'campaign') {
            startMissionIfNeeded();
            checkCampaign();
          }
        },

        toggleSound: () => set({ soundOn: !get().soundOn }),

        toggleAmbient: () => set({ ambientOn: !get().ambientOn }),

        toggleTemaHacker: () => set({ temaHacker: !get().temaHacker }),

        setCertificateName: (name) => set({ certificateName: name.trim().slice(0, 80) }),

        resetAll: () => {
          set({
            mode: 'campaign',
            worlds: newWorlds(),
            startedMissions: [],
            completedMissions: [],
            unlockedAchievements: [],
            xp: 0,
            money: 0,
            ownedEquipment: [],
            reputation: 0,
            jobLevel: 0,
            jobOffer: null,
            interview: null,
            sideProject: null,
            sideProjectsDone: [],
            gameDay: 0,
            hintsUsed: {},
            commandCount: 0,
            inbox: [],
            seenEvents: [],
            campaignAnnounced: false,
            openTabs: [],
            activeFile: null,
          });
          startMissionIfNeeded();
        },
      };
    },
    {
      name: STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        mode: state.mode,
        worlds: state.worlds,
        startedMissions: state.startedMissions,
        completedMissions: state.completedMissions,
        unlockedAchievements: state.unlockedAchievements,
        xp: state.xp,
        money: state.money,
        ownedEquipment: state.ownedEquipment,
        reputation: state.reputation,
        jobLevel: state.jobLevel,
        jobOffer: state.jobOffer,
        sideProject: state.sideProject,
        sideProjectsDone: state.sideProjectsDone,
        gameDay: state.gameDay,
        hintsUsed: state.hintsUsed,
        commandCount: state.commandCount,
        inbox: state.inbox,
        seenEvents: state.seenEvents,
        campaignAnnounced: state.campaignAnnounced,
        soundOn: state.soundOn,
        ambientOn: state.ambientOn,
        temaHacker: state.temaHacker,
        certificateName: state.certificateName,
        openTabs: state.openTabs,
        activeFile: state.activeFile,
      }),
    },
  ),
);
