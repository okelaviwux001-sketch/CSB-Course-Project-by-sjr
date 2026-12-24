import { pixelIds, pixelInputs, testDetector } from './detectors';
import type { Diagram } from './labModel';
import { compileNetwork, type Network, type Neuron } from './network';

export type DigitTask = 'digits' | 'features';
export const glyphs = {
  0: '111101101101111',
  6: '111100111101111',
  8: '111101111101111',
  9: '111101111001111',
  3: '111001111001111',
  5: '111100111001111',
};
export type Digit = keyof typeof glyphs;
const first: Digit[] = [0, 6, 8, 9];
export const samples: Record<DigitTask, Digit[]> = { digits: first, features: [...first, 3, 5] };
const pixels = pixelIds(15);
const output = (digit: Digit, features: Neuron[]): Neuron => ({
  id: 'D' + digit, pins: features.map(f => ({ source: f.id, weight: 0 })), threshold: 1,
});

// Two overlapping windows share the middle row. Copy the tested detector so
// later edits cannot change the player's earlier solution.
export function initialDigits(task: DigitTask, ring: Diagram, previous?: Diagram): Diagram {
  const detector = ring.network.neurons[0];
  const hidden = [0, 6].map((offset, i): Neuron => ({
    id: 'F' + (i + 1), threshold: detector.threshold,
    pins: detector.pins.map(({ weight }, j) => ({ source: pixels[offset + j], weight })),
  }));
  const labels = samples[task];
  const classifiers = labels.map(digit => {
    const saved = task === 'features' && previous?.network.neurons.find(n => n.id === 'D' + digit);
    return saved ? structuredClone(saved) : output(digit, hidden);
  });
  return { positions: {}, network: {
    inputs: [...pixels], neurons: [...hidden, ...classifiers],
    outputs: labels.map(digit => ({ id: 'Y' + digit, source: 'D' + digit })),
  } };
}

export function layers(network: Network) {
  const n = network.neurons.length - network.outputs.length;
  return { hidden: network.neurons.slice(0, n), classifiers: network.neurons.slice(n) };
}

// Preserve all weights belonging to retained features when deleting a column.
export function togglePixel(network: Network, index: number) {
  const { hidden, classifiers } = layers(network);
  const source = pixels[index];
  if (!source || network.outputs.length !== samples.features.length) return;
  const column = hidden.findIndex((node, i) => i >= 2 && node.pins[0].source === source);
  if (column !== -1) {
    hidden.splice(column, 1);
    for (const node of classifiers) node.pins.splice(column, 1);
    hidden.forEach((f, i) => {
      f.id = 'F' + (i + 1);
      for (const node of classifiers) node.pins[i].source = f.id;
    });
  } else if (hidden.length < 4) {
    const id = 'F' + (hidden.length + 1);
    hidden.push({ id, pins: [{ source, weight: 1 }], threshold: 1 });
    for (const node of classifiers) node.pins.push({ source: id, weight: 0 });
  }
  network.neurons = [...hidden, ...classifiers];
}

export function validateDigits(task: DigitTask, network: Network) {
  const labels = samples[task];
  const { hidden, classifiers } = layers(network);
  function invalid(): never { throw new Error('数字识别网络的结构或参数无效。'); }
  if (network.inputs.length !== pixels.length || pixels.some((p,i) => network.inputs[i] !== p) ||
      network.outputs.length !== labels.length || hidden.length < 2 ||
      hidden.length > (task === 'digits' ? 2 : 4) || classifiers.length !== labels.length) invalid();
  const chosen = new Set<string>();
  hidden.forEach((node,i) => {
    if (node.id !== 'F' + (i+1)) invalid();
    if (i < 2) {
      if (node.pins.length !== 9 || node.pins.some((p,j) => p.source !== pixels[i*6+j])) invalid();
      if (i === 1 && (node.threshold !== hidden[0].threshold ||
        node.pins.some((p,j) => p.weight !== hidden[0].pins[j].weight))) invalid();
    } else {
      const pin = node.pins[0];
      if (node.pins.length !== 1 || node.threshold !== 1 || pin.weight !== 1 ||
          !pin.source || !pixels.includes(pin.source) || chosen.has(pin.source)) invalid();
      chosen.add(pin.source);
    }
  });
  // Restore only genuine detectors. Test one copy, after checking both match.
  const detector = { ...hidden[0], id: 'F' };
  if (!testDetector('ring', { inputs: pixels.slice(0, 9), neurons: [detector],
    outputs: [{ id: 'Y', source: 'F' }] }).passed) invalid();
  classifiers.forEach((node,i) => {
    const out = network.outputs[i];
    if (node.id !== 'D' + labels[i] || out.id !== 'Y' + labels[i] || out.source !== node.id ||
        !Number.isInteger(node.threshold) || Math.abs(node.threshold) > 4 ||
        node.pins.length !== hidden.length ||
        node.pins.some((p,j) => p.source !== hidden[j].id || ![-1,0,1].includes(p.weight))) invalid();
  });
}

export function testDigits(task: DigitTask, network: Network) {
  const labels = samples[task];
  const run = compileNetwork(network);
  const { hidden } = layers(network);
  const rows = labels.map(digit => {
    const frame = run(pixelInputs(glyphs[digit]));
    const features = hidden.map(node => frame.values.get(node.id)!);
    const active = labels.filter(d => frame.outputs['Y' + d] === 1);
    const correct = active.length === 1 && active[0] === digit;
    return { digit, frame, features, active, correct };
  });
  const groups = new Map<string, Digit[]>();
  for (const { features, digit } of rows) {
    const key = features.join('');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(digit);
  }
  const conflicts = [...groups.values()].filter(group => group.length > 1);
  const misses = rows.filter(row => !row.correct);
  return { rows, conflicts, misses, passed: !misses.length, count: rows.length - misses.length };
}
