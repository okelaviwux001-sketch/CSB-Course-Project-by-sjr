import type { ExtensionLevel } from './lessonRegistry';
// Acceptance-only fixtures. Enabled only by a development build flag; excluded from production.
const base = { track: 'extension' as const, supportsSolutions: true, supportsComparison: true,
  specVersion: 'acceptance-v1', story: '接入验收用，不是正式课程内容。', hints: ['连接相应端口。'], caption: '仅用于接入验收',
  expected: (i: Record<string, number>) => i.A, expectedOutputs: (i: Record<string, number>) => ({ Y: i.A }),
};
export const courseworkTestLevels: ExtensionLevel[] = [
  { ...base, id: 9001, chapter: 1, order: 1.5, prerequisites: [1], mode: 'combinational',
    title: '接入验收连线', goal: 'Y=A', formula: 'Y=A', inputs: ['A'], inputPorts: [{ id: 'A', label: 'A', bits: 1 }],
    outputPorts: [{ id: 'Y', label: 'Y', bits: 1 }], allowed: ['NOT'] },
  { ...base, id: 9002, chapter: 1, order: 1.6, prerequisites: [9001], mode: 'sequential',
    title: '接入验收寄存器', goal: '沿上采样A，R同步复位', formula: 'Q ← R ? 0 : A', inputs: ['A', 'R'],
    inputPorts: [{ id: 'A', label: 'A', bits: 1 }, { id: 'R', label: 'R', bits: 1 }],
    outputPorts: [{ id: 'Q', label: 'Q', bits: 1 }], allowed: ['DFF'],
    sequences: () => [{ id: 'capture', label: '保持、采样与同步复位', steps: [
      { inputs: { A: 1, R: 0 }, tick: false, expectedOutputs: { Q: 0 } },
      { inputs: { A: 1, R: 0 }, tick: true, expectedOutputs: { Q: 1 } },
      { inputs: { A: 0, R: 0 }, tick: false, expectedOutputs: { Q: 1 } },
      { inputs: { A: 1, R: 1 }, tick: true, expectedOutputs: { Q: 0 } },
    ] }] },
];
