import type { ExtensionLevel } from './lessonRegistry';
import type { Inputs, SimulationStep, TestSequence } from './contracts';
const ports = (spec: [string, number][]) => spec.map(([id, bits]) => ({ id, label: id, bits }));
const logic = ['NAND', 'NOT', 'AND', 'OR', 'XOR', 'XNOR', 'SPLIT', 'JOIN'] as const;
const shared = { track: 'extension' as const, supportsSolutions: true, supportsComparison: true, specVersion: 'extension-v1' };
/** Independent arithmetic state specification, never derived from the reference circuit. */
export function decimalCounterSequences(): TestSequence[] {
  const sequence = (id: string, label: string, steps: SimulationStep[]): TestSequence => {
    let q = 0;
    return { id, label, steps: steps.map(step => {
      if (step.tick) q = step.inputs.R ? 0 : step.inputs.E ? (q + 1) % 10 : q;
      return { ...step, expectedOutputs: { Q: q } };
    }) };
  };
  const step = (E: number, R: number, tick = true) => ({ inputs: { E, R }, tick });
  const exhaustive: SimulationStep[] = [];
  for (let state = 0; state < 10; state++) for (const E of [0, 1]) for (const R of [0, 1]) {
    exhaustive.push(step(0, 1), ...Array.from({ length: state }, () => step(1, 0)), step(E, R, false), step(E, R), step(0, 0, false));
  }
  return [
    sequence('wrap', '初始状态与三次回绕', [step(0, 0, false), ...Array.from({ length: 32 }, () => step(1, 0))]),
    sequence('pause-reset', '暂停、复位优先及无沿保持', [step(1, 0), step(1, 0), step(0, 0), step(0, 1, false), step(0, 1), step(1, 0), step(1, 1), step(1, 0, false)]),
    sequence('transitions', '全部合法状态与控制输入', exhaustive),
  ];
}
export const extensionLevels: ExtensionLevel[] = [
  { ...shared, id: 1001, chapter: 3, order: 11.5, prerequisites: [11], mode: 'combinational',
    title: '四位奇偶校验', caption: 'B · 用一位记录奇偶性', story: '校验位可以检测奇数个比特翻转，但不能检测所有错误。',
    goal: '输入四位无符号数A；其中1的个数为奇数时P=1，否则P=0。', formula: 'P = a0 ⊕ a1 ⊕ a2 ⊕ a3',
    inputs: ['A'], inputPorts: ports([['A', 4]]), outputPorts: ports([['P', 1]]), allowed: [...logic],
    expected: (i: Inputs) => [0,1,2,3].reduce((sum, bit) => sum + ((i.A >> bit) & 1), 0) % 2,
    expectedOutputs: i => ({ P: [0,1,2,3].reduce((sum, bit) => sum + ((i.A >> bit) & 1), 0) % 2 }),
    hints: ['XOR在两个输入不同时输出1。', '用SPLIT取出四个位，再逐次求XOR。', '也可两两XOR再合并：门数相同，平衡结构的最长路径更短。保存两种方案进行比较。'] },
  { ...shared, id: 1002, chapter: 5, order: 26.5, prerequisites: [26], mode: 'sequential',
    title: '十进制循环计数器', caption: 'F · 从9回到0', story: '计数器的状态范围由反馈逻辑决定，不一定等于位宽能表示的全部数值。',
    goal: '四位Q初始为0。时钟沿上R=1时优先清零；否则E=1时按0—9循环加一，E=0时保持。无时钟沿时保持，包括R变化时。只要求从初始状态可达的0—9行为，不要求10—15自动恢复。',
    formula: '沿上 Q ← R ? 0 : E ? (Q+1) mod 10 : Q',
    inputs: ['E', 'R'], inputPorts: ports([['E',1],['R',1]]), outputPorts: ports([['Q',4]]), allowed: [...logic, 'CONST', 'DFF'],
    expected: () => 0, expectedOutputs: () => ({ Q: 0 }), sequences: decimalCounterSequences,
    hints: ['用四位DFF保存状态，以Q反馈计算下一状态。', '先计算加一结果，检测Q=9并把下一状态改为0；用E选择保持或更新。', '检测9可用q3 AND NOT(q2) AND NOT(q1) AND q0；R接同步复位端，不能让E屏蔽复位。'] },
  { ...shared, id: 1003, chapter: 3, order: 14.5, prerequisites: [14], mode: 'combinational',
    title: '四位大小比较器', caption: 'C · 从高位决定大小', story: '无符号数比较由最高的不同位决定。',
    goal: '比较四位无符号A与B，输出GT（大于）、EQ（等于）、LT（小于）；三个输出恰好一个为1。', formula: 'GT=(A>B)；EQ=(A=B)；LT=(A<B)',
    inputs: ['A','B'], inputPorts: ports([['A',4],['B',4]]), outputPorts: ports([['GT',1],['EQ',1],['LT',1]]), allowed: [...logic],
    expected: i => Number(i.A > i.B), expectedOutputs: i => ({ GT: Number(i.A > i.B), EQ: Number(i.A === i.B), LT: Number(i.A < i.B) }),
    hints: ['从最高位开始，第一对不同位决定大小。', '各位XNOR表示相等；只有更高位全部相等，当前位的比较才有效。', 'GT合并“高位相等且当前A位=1、B位=0”的条件；EQ为四位相等的AND；LT可由NOT(GT OR EQ)得到。'] },
];
