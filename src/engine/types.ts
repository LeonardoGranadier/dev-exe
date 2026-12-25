import type { VirtualFS } from './fs/VirtualFS';

export interface ShellSession {
  cwd: string;
  history: string[];
}

export interface CommandContext {
  fs: VirtualFS;
  session: ShellSession;
  env: Record<string, string>;
}

export interface CommandResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  clear?: boolean;
  openInEditor?: string;
}

export type CommandHandler = (args: string[], ctx: CommandContext) => CommandResult;

export interface TestCaseResult {
  file: string;
  line: number;
  name: string;
  passed: boolean;
  error?: string;
}

export interface TestReport {
  total: number;
  passed: number;
  failed: number;
  results: TestCaseResult[];
  loadErrors: string[];
}

export interface MissionContext {
  fs: VirtualFS;
  cwd: string;
  runTests: () => TestReport;
}

export interface Objective {
  id: string;
  text: string;
  check: (ctx: MissionContext) => boolean;
}

export interface TeamMessage {
  from: string;
  role: string;
  text: string;
}

export type ChapterId = 1 | 2 | 3 | 4 | 5 | 6;

export interface Mission {
  id: string;
  chapter: ChapterId;
  title: string;
  briefing: TeamMessage[];
  objectives: Objective[];
  hints: string[];
  xp: number;
  secret?: boolean;
  unlockedBy?: string;
  setup?: (fs: VirtualFS) => void;
}
