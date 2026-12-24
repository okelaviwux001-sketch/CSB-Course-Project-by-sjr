import type { ComponentLibrary } from './contracts';
import type { SavedSolution } from './solutions';
import { MAX_SOLUTIONS } from './solutions';
import { getLevel, testSequences } from './levels';
import { judge } from './simulator';
import { analyzeLessonStructure, EFFICIENCY_MODEL, type Resources } from './efficiency';
import { measurePublicCycles, PUBLIC_TEST_VERSION, type CycleMetric } from './efficiencyCycles';
import { circuitSemanticContent, publicAnalysisIdentity } from './efficiencyIdentity';

export interface ComparisonRequest {
  requestId: number; levelId: number; solutions: SavedSolution[]; library: ComponentLibrary;
  modelVersion: string; testSetVersion: string;
}
export interface ComparedSolution {
  solutionId: string; status: 'valid' | 'invalid' | 'unsupported';
  correctness: { passed: boolean; passedCases: number; totalCases: number };
  fingerprint?: string; specVersion?: string; reason?: string; warnings: string[];
  metrics?: Resources & { logicDepth: number; estimatedDelay: number; cycles: CycleMetric | null };
}
export interface ComparisonResult {
  requestId: number; levelId: number; modelVersion: string; testSetVersion: string;
  rows: ComparedSolution[]; caseLabels: Record<string, string>;
}
/** Fast local freshness check; never used as a correctness proof or as the SHA-256 cache identity. */
export function comparisonSourceKey(levelId: number, solutions: SavedSolution[], library: ComponentLibrary): string {
  return JSON.stringify({ levelId, lessonVersion: getLevel(levelId).specVersion, model: EFFICIENCY_MODEL, tests: PUBLIC_TEST_VERSION, solutions: solutions.map(solution => {
    try {
      return { id: solution.id, content: circuitSemanticContent(solution.circuit, library),
        // Fixed root labels are validated by the game, unlike cosmetic component names.
        ports: solution.circuit.nodes.filter(n => n.type === 'INPUT' || n.type === 'OUTPUT').map(n => [n.id, n.label]).sort() };
    } catch { return { id: solution.id, invalid: true, circuit: solution.circuit, library }; }
  }) });
}

/** Runs only on saved snapshots, in an expendable worker; never writes a workspace or pass proof. */
export async function compareSavedSolutions(request: ComparisonRequest): Promise<ComparisonResult> {
  const { levelId, solutions, library, requestId, modelVersion, testSetVersion } = request;
  if (!getLevel(levelId).supportsComparison) throw new Error('第七章不提供方案比较。');
  if (modelVersion !== EFFICIENCY_MODEL || testSetVersion !== PUBLIC_TEST_VERSION) throw new Error('比较模型或测试版本已变化，请重新启动比较。');
  if (!Array.isArray(solutions) || solutions.length < 2 || solutions.length > MAX_SOLUTIONS
    || new Set(solutions.map(s => s.id)).size !== solutions.length) throw new Error('请选择同一关的2至8个不同方案。');
  if (solutions.some(s => s.circuit.levelId !== levelId)) throw new Error('不能跨关卡比较。');
  const rows: ComparedSolution[] = [];
  let specVersion: string | undefined;
  for (const solution of solutions) {
    const judged = judge(solution.circuit, library);
    const row: ComparedSolution = { solutionId: solution.id, status: 'invalid', warnings: [],
      correctness: { passed: judged.passed, passedCases: judged.rows.filter(r => r.passed).length, totalCases: judged.rows.length } };
    if (!judged.passed) {
      const failure = judged.failure;
      row.reason = judged.error ?? (failure ? `${failure.scenarioLabel ? `${failure.scenarioLabel}，` : ''}输入 ${Object.entries(failure.inputs).map(([k, v]) => `${k}=${v}`).join('，')}；${failure.mismatches.map(id => `${id} 期望 ${failure.expectedOutputs[id]}，实际 ${failure.actualOutputs[id]}`).join('；')}` : '没有通过公开测试。');
      rows.push(row); continue;
    }
    const structure = analyzeLessonStructure(solution.circuit, library, modelVersion);
    if (structure.status !== 'analyzed') { row.status = structure.status; row.reason = structure.errors.join(' '); rows.push(row); continue; }
    const cycles = measurePublicCycles(solution.circuit, library);
    if (cycles.status !== 'measured') { row.status = cycles.status; row.reason = cycles.errors.join(' '); rows.push(row); continue; }
    const identity = await publicAnalysisIdentity(solution.circuit, library);
    if (specVersion && specVersion !== identity.specVersion) throw new Error('测试条件不一致，不能比较。');
    specVersion = identity.specVersion;
    row.status = 'valid'; row.fingerprint = identity.fingerprint; row.specVersion = identity.specVersion;
    row.metrics = { ...structure.resources, logicDepth: structure.logicDepth, estimatedDelay: structure.estimatedDelay, cycles: cycles.cycles };
    row.warnings = [...structure.warnings.filter(w => !w.includes('结构分析不代表')), ...cycles.warnings.filter(w => !w.includes('未检查组合功能'))];
    rows.push(row);
  }
  return { requestId, levelId, modelVersion, testSetVersion, rows,
    caseLabels: Object.fromEntries(testSequences(levelId).map(s => [s.id, s.label])) };
}
