import type { Circuit, ComponentLibrary } from './contracts';
import { getLevel, testSequences } from './levels';
import { validateCircuit } from './model';
import { compileSequential } from './sequentialEvaluator';

export const PUBLIC_TEST_VERSION = 'public-tests-v1';
export interface CycleMetric {
  kind: 'fixed-sequence' | 'completion'; perCase: number[]; caseIds: string[];
  excluded: { caseId: string; reason: string }[];
}
export type CycleAnalysis = { status: 'measured'; testSetVersion: string; cycles: CycleMetric | null; checkedSteps: number; warnings: string[] }
  | { status: 'invalid' | 'unsupported'; testSetVersion: string; errors: string[] };

/** Replays public scenarios on a fresh actual gate evaluator; never measures wall-clock time. */
export function measurePublicCycles(circuit: Circuit, library: ComponentLibrary = {}): CycleAnalysis {
  const testSetVersion = PUBLIC_TEST_VERSION;
  try {
    const level = getLevel(circuit.levelId);
    if (!level.supportsComparison) return { status: 'unsupported', testSetVersion, errors: ['第七章不提供效率比较。'] };
    const error = validateCircuit(circuit, library)[0]; if (error) throw new Error(error);
    if (level.mode !== 'sequential') return { status: 'measured', testSetVersion, cycles: null, checkedSteps: 0, warnings: ['组合关卡周期数不适用；此调用未检查组合功能。'] };
    const sequences = testSequences(level.id);
    const cycles: CycleMetric = { kind: level.id === 44 ? 'completion' : 'fixed-sequence', perCase: [], caseIds: [], excluded: [] };
    let checkedSteps = 0;
    for (const sequence of sequences) {
      const programmed = sequence.program === undefined ? circuit : { ...circuit, nodes: circuit.nodes.map(node => node.id === 'program'
        ? { ...node, words: [...sequence.program!], programSource: undefined } : node) };
      const evaluator = compileSequential(programmed, library);
      let activeCycles = 0, completed: number | undefined, beforeHalt = 0, executionStarted = false, firstRunEnded = false;
      for (const step of sequence.steps) {
        const actual = evaluator.step(step.inputs, step.tick); checkedSteps++;
        for (const port of level.outputPorts) {
          if (actual[port.id] !== step.expectedOutputs[port.id]) throw new Error(`场景 ${sequence.id} 的 ${port.id} 不符合期望（含未知信号），不提供周期成绩。`);
        }
        if (level.id === 44 && !firstRunEnded) {
          if (step.tick && step.inputs.R === 1) {
            // The initial reset is preparation. A reset after execution starts ends the first run.
            if (executionStarted) firstRunEnded = true;
            activeCycles = 0;
          } else if (step.tick && step.inputs.E === 1 && beforeHalt === 0) {
            executionStarted = true; activeCycles++;
          }
          if (completed === undefined && actual.Halt === 1 && actual.Fault === 0 && !firstRunEnded) completed = activeCycles;
        }
        beforeHalt = typeof actual.Halt === 'number' ? actual.Halt : 0;
      }
      if (level.id !== 44) { cycles.caseIds.push(sequence.id); cycles.perCase.push(evaluator.cycle); }
      else if (completed !== undefined) { cycles.caseIds.push(sequence.id); cycles.perCase.push(completed); }
      else cycles.excluded.push({ caseId: sequence.id, reason: '首个运行区间没有正常HLT终点（故障停止或未停止），不参与完成周期比较。' });
    }
    return { status: 'measured', testSetVersion, cycles: cycles.perCase.length ? cycles : null, checkedSteps,
      warnings: [level.id === 44 ? '仅计首个运行区间到正常HLT的有效E=1时钟沿；暂停、复位和停机后观察不计入。' : '固定测试序列的周期数包含暂停及复位时钟沿，不代表算法运行时间或性能排名。'] };
  } catch (error) { return { status: 'invalid', testSetVersion, errors: [(error as Error).message] }; }
}
