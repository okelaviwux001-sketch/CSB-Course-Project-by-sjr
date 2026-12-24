import { describe, expect, it } from 'vitest';
import { compileNetwork, validParameter, type Network, type Neuron } from '../src/neural/network';
import { addNeuron, connectPin, editor, initialDiagram, readDiagram, reduceEditor, removeNeuron, samples } from '../src/neural/labModel';

function neuron(id: string, threshold: number, entries: [string, number][]): Neuron {
  return { id, threshold, pins: entries.map(([source, weight]) => ({ source, weight })) };
}
function sequence(net: Network) {
  return samples.map(compileNetwork(net)).map(f => f.outputs.Y);
}

describe('threshold network', () => {
  it('computes AND and OR across all samples, including equality', () => {
    const { network } = initialDiagram();
    expect(sequence(network)).toEqual([0, 0, 0, 1]);
    network.neurons[0].threshold = 1;
    expect(sequence(network)).toEqual([0, 1, 1, 1]);
  });
  it('supports negative weights, fractional thresholds and stable binary boundaries', () => {
    const { network } = initialDiagram();
    network.neurons = [neuron('N1', 0.8, [['A', 0.1], ['B', 0.7]])];
    const run = compileNetwork(network);
    expect(run({ A: 1, B: 1 }).readings.get('N1')).toEqual({ value: 1, sum: 0.8 });
    network.neurons = [neuron('N1', -0.8, [['A', -0.1], ['B', -0.7001]])];
    expect(sequence(network)).toEqual([1, 1, 1, 0]);
    expect(run({ A: 1, B: 1 }).outputs.Y).toBe(1);
  });
  it('orders unsorted layers, supports fan-out, and exposes independent intermediate values', () => {
    const net: Network = {
      inputs: ['A', 'B'],
      neurons: [
        neuron('XOR', 2, [['OR', 1], ['NAND', 1]]),
        neuron('NAND', -1, [['A', -1], ['B', -1]]),
        neuron('OR', 1, [['A', 1], ['B', 1]]),
      ],
      outputs: [{ id: 'Y', source: 'XOR' }, { id: 'Z', source: 'NAND' }],
    };
    const frames = samples.map(compileNetwork(net));
    expect(frames.map(f => f.outputs.Y)).toEqual([0, 1, 1, 0]);
    expect(frames.map(f => f.outputs.Z)).toEqual([1, 1, 1, 0]);
    expect(frames[1].values.get('OR')).toBe(1);
    expect(frames[3].readings.get('NAND')?.sum).toBe(-2);
  });
  it('encodes the eight-pixel perimeter and negative centre of a 3×3 patch', () => {
    const inputs = Array.from({ length: 9 }, (_, i) => 'P' + i);
    const run = compileNetwork({ inputs, neurons: [neuron('N', 8, inputs.map((p, i) => [p, i === 4 ? -1 : 1]))],
      outputs: [{ id: 'Y', source: 'N' }] });
    const hits = [];
    for (let pixels = 0; pixels < 512; pixels++) {
      const sample = Object.fromEntries(inputs.map((p, i) => [p, (pixels >> i) & 1]));
      if (run(sample).outputs.Y === 1) hits.push(pixels);
    }
    expect(hits).toEqual([0b111101111]);
  });
  it('propagates missing connections without replacing unknown inputs by zero', () => {
    const d = initialDiagram();
    const n = addNeuron(d);
    connectPin(d, 'N1', 0, n);
    const f = compileNetwork(d.network)({ A: 0, B: 0 });
    expect(f.readings.get('N1')).toEqual({ value: null, sum: null });
    expect(f.outputs.Y).toBeNull();
    connectPin(d, 'Y', 0, 'A');
    expect(sequence(d.network)).toEqual([0, 0, 1, 1]);
  });
  it('checks invalid sources, duplicate identifiers and disconnected feedback loops', () => {
    const d = initialDiagram();
    const n = addNeuron(d);
    connectPin(d, n, 0, n);
    expect(() => compileNetwork(d.network)).toThrow('回路');
    connectPin(d, n, 0, 'Y');
    expect(() => compileNetwork(d.network)).toThrow('输入节点');
    connectPin(d, n, 0, 'NOT_THERE');
    expect(() => compileNetwork(d.network)).toThrow('输入节点');
    d.network.neurons[1].id = 'A';
    expect(() => compileNetwork(d.network)).toThrow('重复');
  });
  it('validates editor precision, finite inputs and port counts', () => {
    expect([0, -1, -10000, 10000, 0.0001].every(validParameter)).toBe(true);
    expect([NaN, Infinity, -Infinity, 10001, 0.00001].some(validParameter)).toBe(false);
    const { network } = initialDiagram();
    const run = compileNetwork(network);
    expect(() => run({ A: 0 })).toThrow('输入 B');
    expect(() => run({ A: Infinity, B: 0 })).toThrow('有限数');
    expect(run({ A: 0.5, B: 1.5 }).outputs.Y).toBe(1);
    network.neurons[0].pins = [];
    expect(() => compileNetwork(network)).toThrow('输入端');
  });
});

describe('lab editing', () => {
  it('round-trips the isolated draft and rejects bad coordinates, ports or parameters', () => {
    const d = initialDiagram();
    expect(readDiagram(null)).toEqual(d);
    expect(readDiagram(JSON.stringify(d))).toEqual(d);
    expect(() => readDiagram('{')).toThrow();
    d.positions.A.x = Infinity;
    expect(() => readDiagram(JSON.stringify(d))).toThrow('位置');
    d.positions.A.x = 0;
    d.network.neurons[0].threshold = 0.00001;
    expect(() => readDiagram(JSON.stringify(d))).toThrow('参数');
    d.network.neurons[0].threshold = 1;
    d.network.inputs = ['A', 'B', 'C'];
    expect(() => readDiagram(JSON.stringify(d))).toThrow('节点不匹配');
  });
  it('rolls back the full change on a cycle and clears all downstream connections on removal', () => {
    const d = initialDiagram();
    const n = addNeuron(d);
    connectPin(d, n, 0, 'N1');
    connectPin(d, n, 1, 'N1');
    const original = editor(d);
    const next = reduceEditor(original, { type: 'change', apply: draft => connectPin(draft, 'N1', 0, n) });
    expect(next.error).toContain('回路');
    expect(next.diagram).toBe(d);
    expect(next.past).toHaveLength(0);
    removeNeuron(d, 'N1');
    expect(d.network.neurons[0].pins.map(p => p.source)).toEqual([null, null]);
    expect(d.network.outputs[0].source).toBeNull();
    expect(d.positions.N1).toBeUndefined();
  });
  it('groups a drag into one undo step, restores redo and clears it on branching', () => {
    let state = editor(initialDiagram());
    for (const x of [15, 20, 30]) {
      state = reduceEditor(state, { type: 'change', group: 'drag', apply: d => { d.positions.A.x = x; } });
    }
    expect(state.past).toHaveLength(1);
    state = reduceEditor(state, { type: 'undo' });
    expect(state.diagram.positions.A.x).toBe(0);
    expect(reduceEditor(state, { type: 'redo' }).diagram.positions.A.x).toBe(30);
    expect(reduceEditor(state, { type: 'change', apply: addNeuron }).future).toHaveLength(0);
  });
});
