import type { VirtualFS } from '../engine/fs/VirtualFS';
import { PROJECT_DIR } from '../engine/fs/path';
import { runProjectTests } from '../engine/testing/runProjectTests';
import type { Mission, MissionContext, Objective, TestReport } from '../engine/types';

export interface ObjectiveResult {
  id: string;
  passed: boolean;
}

export interface MissionEvaluation {
  completed: boolean;
  objectives: ObjectiveResult[];
}

function emptyReport(): TestReport {
  return { total: 0, passed: 0, failed: 0, results: [], loadErrors: [] };
}

export function missionContext(fs: VirtualFS, cwd: string): MissionContext {
  return {
    fs,
    cwd,
    runTests: () => {
      try {
        return runProjectTests(fs, PROJECT_DIR);
      } catch {
        return emptyReport();
      }
    },
  };
}

function passes(objective: Objective, ctx: MissionContext): boolean {
  try {
    return objective.check(ctx) === true;
  } catch {
    return false;
  }
}

export function evaluateMission(mission: Mission, ctx: MissionContext): MissionEvaluation {
  const objectives = mission.objectives.map((objective) => ({
    id: objective.id,
    passed: passes(objective, ctx),
  }));
  return {
    completed: objectives.length > 0 && objectives.every((objective) => objective.passed),
    objectives,
  };
}
