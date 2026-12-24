import { compileNetwork, MAX_NEURONS, type Network, type Neuron } from './network';

export const LAB_KEY = 'logic-workshop:neuron-lab:v1';
export const samples = [{ A: 0, B: 0 }, { A: 0, B: 1 }, { A: 1, B: 0 }, { A: 1, B: 1 }];
export type Point = { x: number; y: number };
export type Diagram = { network: Network; positions: Record<string, Point> };
export function initialDiagram(): Diagram {
  return {
    network: {
      inputs: ['A', 'B'],
      neurons: [{ id: 'N1', pins: [{ source: 'A', weight: 1 }, { source: 'B', weight: 1 }], threshold: 2 }],
      outputs: [{ id: 'Y', source: 'N1' }],
    },
    positions: { A: { x: 0, y: 0 }, B: { x: 0, y: 156 }, N1: { x: 248, y: 37 }, Y: { x: 586, y: 78 } },
  };
}

export function validateDiagram({ network, positions }: Diagram) {
  compileNetwork(network);
  if (network.inputs.length !== 2 || network.inputs[0] !== 'A' || network.inputs[1] !== 'B' ||
      network.outputs.length !== 1 || network.outputs[0].id !== 'Y' ||
      network.neurons.some(n => !/^N[1-9]\d{0,2}$/.test(n.id))) throw new Error('实验台节点不匹配。');
  for (const id of [...network.inputs, ...network.neurons.map(n => n.id), 'Y']) {
    const point = positions[id];
    if (!point || ![point.x, point.y].every(v => Number.isFinite(v) && Math.abs(v) <= 100000)) {
      throw new Error('节点位置不在画布范围内。');
    }
  }
}

export function readDiagram(text: string | null): Diagram {
  if (text === null) return initialDiagram();
  const data = JSON.parse(text) as Diagram;
  validateDiagram(data);
  return data;
}

// Mutations below only run on a scratch copy. The editor validates the entire
// result before committing it to history or local storage.
export function neuronById(d: Diagram, id: string) {
  const n = d.network.neurons.find(item => item.id === id);
  if (!n) throw new Error('找不到该神经元。');
  return n;
}
export function connectPin(d: Diagram, target: string, pin: number, source: string | null) {
  if (target === 'Y' && pin === 0) d.network.outputs[0].source = source;
  else neuronById(d, target).pins[pin].source = source;
}
export function addNeuron(d: Diagram): string {
  const neurons = d.network.neurons;
  if (neurons.length >= MAX_NEURONS) throw new Error('已达到神经元数量上限。');
  let i = 1;
  while (d.positions['N' + i]) i++;
  const id = 'N' + i;
  const node: Neuron = { id, pins: [{ source: null, weight: 1 }, { source: null, weight: 1 }], threshold: 1 };
  // Use a free row under existing neurons without moving the player's wiring.
  const y = Math.max(37, ...neurons.map(n => d.positions[n.id].y + 142 + 32 * Math.max(2, n.pins.length)));
  d.positions[id] = { x: 248, y };
  neurons.push(node);
  return id;
}
export function removeNeuron(d: Diagram, id: string) {
  neuronById(d, id);
  delete d.positions[id];
  d.network.neurons = d.network.neurons.filter(n => n.id !== id);
  for (const n of d.network.neurons) for (const pin of n.pins) if (pin.source === id) pin.source = null;
  for (const out of d.network.outputs) if (out.source === id) out.source = null;
}

type Snapshot = { diagram: Diagram; selected: string };
export type Editor = Snapshot & {
  past: Snapshot[]; future: Snapshot[]; group?: string; error: string;
};
export function editor(diagram: Diagram): Editor {
  return { diagram, selected: diagram.network.neurons[0]?.id ?? '', past: [], future: [], error: '' };
}
export type Edit =
  | { type: 'change'; apply: (draft: Diagram) => string | void; group?: string }
  | { type: 'select'; id: string }
  | { type: 'reset'; diagram?: Diagram }
  | { type: 'undo' | 'redo' | 'finish' | 'clearError' };

export function reduceEditor(state: Editor, action: Edit): Editor {
  const now = { diagram: state.diagram, selected: state.selected };
  const past = () => [...state.past.slice(-49), now];
  switch (action.type) {
    case 'undo': {
      const last = state.past.at(-1);
      return last ? { ...last, past: state.past.slice(0, -1), future: [...state.future, now], error: '' } : state;
    }
    case 'redo': {
      const last = state.future.at(-1);
      return last ? { ...last, past: past(), future: state.future.slice(0, -1), error: '' } : state;
    }
    case 'select': return { ...state, selected: action.id, error: '', group: undefined };
    case 'finish': return { ...state, group: undefined };
    case 'clearError': return { ...state, error: '' };
    case 'reset': return { ...editor(action.diagram ?? initialDiagram()), past: past() };
    case 'change': {
      const diagram = structuredClone(state.diagram);
      try {
        const requested = action.apply(diagram) ?? state.selected;
        validateDiagram(diagram);
        const nodes = diagram.network.neurons;
        const selected = nodes.some(n => n.id === requested) ? requested : nodes[0]?.id ?? '';
        const merge = action.group && action.group === state.group;
        return { diagram, selected, past: merge ? state.past : past(), future: [], group: action.group, error: '' };
      } catch (err) {
        return { ...state, error: err instanceof Error ? err.message : '无法保存本次编辑。' };
      }
    }
  }
}
