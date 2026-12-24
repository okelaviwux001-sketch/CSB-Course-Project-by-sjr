import { initialDiagram, samples, validateDiagram, type Diagram } from './labModel';
import { compileNetwork, type Network } from './network';

export const tasks = ['and', 'or', 'xor'] as const;
export type Task = typeof tasks[number];
type Lesson = {
  label: string; title: string; goal: string; hints: string[];
  expected: (a: number, b: number) => number;
  insight: string;
};

export const lessons: Record<Task, Lesson> = {
  and: {
    label: '与门 AND', title: '第一个神经元',
    goal: '调整权重和阈值，让 A、B 同时为 1 时才输出 1。',
    hints: [
      '先点下方的 A=1、B=1。两路权重都是 1 时，加权和最大是多少？',
      '只有一路输入为 1 时，加权和是 1。阈值要高于 1，又不能超过两路同时为 1 时的加权和。',
      '保持两个权重为 1，把阈值从 3 调到 2，再检查四组结果。',
    ],
    expected: (a, b) => a & b,
    insight: '两路输入要一起达到阈值。下一步，试着让任意一路就能触发输出。',
  },
  or: {
    label: '或门 OR', title: '第一个神经元',
    goal: '仍用一个神经元，让 A、B 中至少一个为 1 时就输出 1。',
    hints: [
      '比较 A=0、B=1 和 A=0、B=0 两组输入。它们的加权和相差多少？',
      '阈值要让一路输入为 1 时就能激活神经元，但两个输入为 0 时不能激活。',
      '一组可行的参数是两个权重都设为 1，阈值也设为 1。',
    ],
    expected: (a, b) => a | b,
    insight: '同一个神经元可以实现不同的逻辑门。接下来，把多个神经元连成两层。',
  },
  xor: {
    label: '异或门 XOR', title: '神经元的组合',
    goal: '把 N1、N2 接到 N3 并调参。A、B 不同时输出 1，相同时输出 0。',
    hints: [
      '先让 N1 判断“至少一个为 1”，让 N2 判断“两个都为 1”。把它们的输出分别接到 N3。',
      '异或只在 N1 激活、N2 不激活时成立。试试把 N2 接入 N3 的权重设为负数，抵消多余的激活。',
      '一种解法是 N1、N2 的输入权重都设为 1，阈值分别设为 1、2。N3 接 N1 和 N2，对应权重为 1 和 −1，阈值为 1。Y 接 N3。',
    ],
    expected: (a, b) => a ^ b,
    insight: '第一层提取两种判断，第二层组合它们。一个阈值神经元无法独立完成异或。',
  },
};

export function initialTask(task: Task, andProof?: Diagram): Diagram {
  if (task === 'or' && andProof) return structuredClone(andProof);
  const d = initialDiagram();
  if (task === 'and') d.network.neurons[0].threshold = 3;
  if (task !== 'xor') return d;
  // The first two cells already see the inputs. The player chooses the two
  // signals and weights that feed N3. The output is wired so it can be probed.
  const first = d.network.neurons[0];
  first.threshold = 1;
  d.network.neurons.push(
    { ...structuredClone(first), id: 'N2' },
    { id: 'N3', threshold: 1, pins: [{ source: null, weight: 1 }, { source: null, weight: 1 }] },
  );
  d.network.outputs[0].source = 'N3';
  d.positions = {
    A: { x: 0, y: 40 }, B: { x: 0, y: 255 },
    N1: { x: 230, y: 0 }, N2: { x: 230, y: 220 },
    N3: { x: 540, y: 110 }, Y: { x: 840, y: 148 },
  };
  return d;
}

export function validateTask(task: Task, diagram: Diagram) {
  validateDiagram(diagram);
  if (task !== 'xor' && diagram.network.neurons.length !== 1) throw new Error('8-1 只使用一个神经元。');
}

export function outcomes(task: Task, network: Network) {
  const run = compileNetwork(network);
  return samples.map(({ A, B }) => {
    const frame = run({ A, B });
    const expected = lessons[task].expected(A, B);
    const actual = frame.outputs.Y;
    return { A, B, frame, expected, actual, correct: actual === expected };
  });
}

export function assess(task: Task, diagram: Diagram) {
  validateTask(task, diagram);
  const results = outcomes(task, diagram.network);
  const index = results.findIndex(r => !r.correct);
  const row = results[index];
  if (!row) return { passed: true, count: 4, index, message: lessons[task].insight };
  let focus: string | undefined;
  let message = 'A=' + row.A + '、B=' + row.B + ' 时，目标是 ' + row.expected + '，实际为 ' + row.actual + '。';
  if (row.actual === null) {
    // Ignore unrelated spare cells. Trace missing signals back from Y.
    let source = diagram.network.outputs[0].source;
    message = '输出 Y 没有接线，请为它选择来源。';
    while (source !== null) {
      const n = diagram.network.neurons.find(node => node.id === source)!;
      const missing = n.pins.findIndex(p => p.source === null);
      if (missing >= 0) {
        focus = n.id;
        message = n.id + ' 的第 ' + (missing + 1) + ' 个输入端未接线，请拖线或选择输入来源。';
        break;
      }
      source = n.pins.find(p => row.frame.values.get(p.source!) === null)!.source;
    }
  }
  return { passed: false, count: results.filter(r => r.correct).length, index, message, focus };
}
