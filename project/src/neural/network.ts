/** A feed-forward threshold network. A pin owns its weight, even when unplugged. */
export type Pin = { source: string | null; weight: number };
export type Neuron = { id: string; pins: Pin[]; threshold: number };
export type Network = {
  inputs: string[];
  neurons: Neuron[];
  outputs: { id: string; source: string | null }[];
};
export type Reading = { sum: number | null; value: 0 | 1 | null };
export type Frame = {
  readings: Map<string, Reading>;
  values: Map<string, number | null>;
  outputs: Record<string, number | null>;
};
export const MAX_PINS = 64;
export const MAX_NEURONS = 128;
export const MAX_PARAMETER = 10000;
const SCALE = 10000;

// Keep four decimal places for hand-edited parameters. In binary networks we
// sum integer units, so 0.1 + 0.7 reaches 0.8 exactly, including at the boundary.
export function validParameter(n: number) {
  return Number.isFinite(n) && Math.abs(n) <= MAX_PARAMETER && Math.round(n * SCALE) / SCALE === n;
}

function checkParameter(n: number) {
  if (!validParameter(n)) throw new Error('参数须在 −10000 到 10000 之间，最多 4 位小数。');
}

/** Validate and order once; reuse the resulting evaluator across input samples. */
export function compileNetwork(graph: Network) {
  const { inputs, neurons, outputs } = structuredClone(graph);
  if (!Array.isArray(inputs) || !Array.isArray(outputs) || !Array.isArray(neurons) ||
      !inputs.length || !outputs.length || neurons.length > MAX_NEURONS) {
    throw new Error('网络需要输入和输出，神经元数量不能超过 ' + MAX_NEURONS + '。');
  }
  const ids = new Set<string>();
  function register(id: string) {
    if (typeof id !== 'string' || !id.trim() || ids.has(id)) throw new Error('节点名称不能为空或重复。');
    ids.add(id);
  }
  inputs.forEach(register);
  const byId = new Map<string, Neuron>();
  for (const neuron of neurons) {
    register(neuron.id);
    if (!Array.isArray(neuron.pins) || !neuron.pins.length || neuron.pins.length > MAX_PINS) {
      throw new Error('神经元需要 1 到 ' + MAX_PINS + ' 个输入端。');
    }
    checkParameter(neuron.threshold);
    for (const pin of neuron.pins) checkParameter(pin.weight);
    byId.set(neuron.id, neuron);
  }
  const sources = new Set(ids);
  for (const output of outputs) register(output.id);
  const ordered: Neuron[] = [];
  const done = new Set<string>();
  const visiting = new Set<string>();
  function visit(id: string | null) {
    if (id === null || done.has(id)) return;
    if (!sources.has(id)) throw new Error('只能从输入节点或神经元接出信号。');
    if (visiting.has(id)) throw new Error('这条连线会形成回路，请选择上游节点。');
    const node = byId.get(id);
    if (!node) return;
    visiting.add(id);
    for (const pin of node.pins) visit(pin.source);
    visiting.delete(id);
    done.add(id);
    ordered.push(node);
  }
  for (const output of outputs) visit(output.source);
  for (const neuron of neurons) visit(neuron.id); // Also reject disconnected cycles.

  return (sample: Record<string, number>): Frame => {
    const values = new Map<string, number | null>();
    const readings = new Map<string, Reading>();
    for (const name of inputs) {
      if (!Object.hasOwn(sample, name) || !Number.isFinite(sample[name])) {
        throw new Error('输入 ' + name + ' 缺失或不是有限数。');
      }
      values.set(name, sample[name]);
    }
    const read = (id: string | null) => id === null ? null : values.get(id) ?? null;
    for (const { id, pins, threshold } of ordered) {
      let units: number | null = 0;
      for (const pin of pins) {
        const input = read(pin.source);
        if (input === null) { units = null; break; }
        units += input * Math.round(pin.weight * SCALE);
      }
      if (units !== null && !Number.isFinite(units)) throw new Error('加权和超出计算范围。');
      const value = units === null ? null : units >= Math.round(threshold * SCALE) ? 1 : 0;
      readings.set(id, { sum: units === null ? null : units / SCALE, value });
      values.set(id, value);
    }
    const result = Object.fromEntries(outputs.map(({ id, source }) => [id, read(source)]));
    return { values, readings, outputs: result };
  };
}
