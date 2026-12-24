import { compileNetwork, type Network, type Neuron } from './network';
import type { Diagram } from './labModel';

export type Detector = 'line' | 'ring';
export const patterns = { line: '000111000', ring: '111101111', solid: '111111111', broken: '111101101' };
export const detectors = {
  line: {
    name: '横线', goal: '只要中间一行三个格子全黑就输出 1，上下两行不影响结果。',
    hints: ['试着在第一行多涂一个格子。它不应该改变结果。', '不相关的像素用 0 权重。中间的三个黑格都要有贡献。', '中间一行权重都设为 +1，其他为 0。阈值设为 3。'],
    examples: [['横线', patterns.line], ['缺一格', '000110000'], ['有杂点', '101111010']],
  },
  ring: {
    name: '圆圈', goal: '仅当外圈八格全黑、中心留白时输出 1。实心方块也要排除。',
    hints: ['比较圆圈和实心方块。两张图只有中心不同。', '让外围黑格加分，中心黑格扣分。外圈只缺一格时也不应达到阈值。', '外圈八格权重都设为 +1，中心设为 −1，阈值为 8。'],
    examples: [['圆圈', patterns.ring], ['实心', patterns.solid], ['有缺口', patterns.broken]],
  },
} as const;

export const pixelIds = (count: number) => Array.from({ length: count }, (_, i) => 'P' + (i + 1));
export const pixelInputs = (bits: string) => Object.fromEntries(Array.from(bits, (b, i) => ['P' + (i + 1), Number(b)]));
export function expectedPixel(task: Detector, bits: string): number {
  return Number(task === 'line' ? bits.slice(3, 6) === '111' : bits === patterns.ring);
}
export function detectorDiagram(task: Detector): Diagram {
  const inputs = pixelIds(9);
  const cell: Neuron = { id: 'F', pins: inputs.map(source => ({ source, weight: 0 })), threshold: task === 'line' ? 3 : 8 };
  return { network: { inputs, neurons: [cell], outputs: [{ id: 'Y', source: cell.id }] }, positions: {} };
}
export function validateDetector(network: Network) {
  const cell = network.neurons[0];
  const ids = pixelIds(9);
  if (network.inputs.length !== 9 || !ids.every((id, i) => network.inputs[i] === id) ||
      network.outputs.length !== 1 || network.outputs[0].id !== 'Y' || network.outputs[0].source !== 'F' ||
      network.neurons.length !== 1 || cell.id !== 'F' || cell.pins.length !== 9 ||
      cell.pins.some((p, i) => p.source !== ids[i] || ![-1,0,1].includes(p.weight)) ||
      !Number.isInteger(cell.threshold) || Math.abs(cell.threshold) > 9) throw new Error('图像检测器的连接或参数无效。');
  return compileNetwork(network);
}
export function testDetector(task: Detector, network: Network) {
  const run = validateDetector(network);
  const misses: string[] = [];
  let falsePositive = 0;
  for (let mask = 0; mask < 512; mask++) {
    const bits = mask.toString(2).padStart(9, '0');
    const actual = run(pixelInputs(bits)).outputs.Y;
    if (actual !== expectedPixel(task, bits)) {
      misses.push(bits);
      if (actual === 1) falsePositive++;
    }
  }
  return { misses, falsePositive, passed: misses.length === 0, count: 512 - misses.length };
}
