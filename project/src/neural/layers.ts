export const kinds = ['input', 'hidden', 'output'] as const;
export type LayerKind = typeof kinds[number];
export const layerNames = { input: '输入层', hidden: '隐藏层', output: '输出层' };
export const widths = { input: [15,64], hidden: [8,16,32], output: [1,10] };
export type Layer = { kind: LayerKind; width: number };
export type Plan = { layers: Layer[] };
export const newPlan = (): Plan => ({ layers: [] });
export const makeLayer = (kind: LayerKind): Layer => ({kind, width: kind === 'hidden' ? 16 : widths[kind][0]});
export function shapeError({ layers }: Plan) {
  if (layers.length !== 3) return '依次添加输入层、隐藏层、输出层。';
  if (layers.some((layer,i) => layer.kind !== kinds[i])) return '层的顺序有误。把输入层移到最左边，输出层移到最右边。';
  if (layers[0].width !== 64) return '每张图有 8 × 8 个格子，输入层需要 64 个位置。';
  if (layers[2].width !== 10) return '0 到 9 各需要一个分数，输出层应有 10 个位置。';
  return '';
}
export function validPlan(plan: Plan, proof: boolean) {
  if (!plan || !Array.isArray(plan.layers) || plan.layers.length > 3) return false;
  const seen = new Set<LayerKind>();
  for (const layer of plan.layers) {
    if (!layer || !kinds.includes(layer.kind) || !widths[layer.kind].includes(layer.width) || seen.has(layer.kind)) return false;
    seen.add(layer.kind);
  }
  return !proof || !shapeError(plan);
}

export type Dense = { weights: number[][]; biases: number[] };
export type Classifier = { hidden: Dense; output: Dense };
export function parameters(model: Classifier) {
  return [model.hidden,model.output].reduce((total, layer) =>
    total + layer.biases.length + layer.weights.reduce((n,w) => n + w.length,0), 0);
}

// A repeatable initialization makes the same architecture comparable across samples.
export function initialize(plan: Plan): Classifier {
  if (!validPlan(plan, true)) throw new Error('请先检查网络结构。');
  let seed = 20261224;
  const random = () => {
    seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  function dense(input: number, output: number): Dense {
    const scale = Math.sqrt(6 / (input + output));
    return {
      weights: Array.from({ length:output }, () => Array.from({length:input}, () => (2*random()-1) * scale)),
      biases: Array(output).fill(0),
    };
  }
  const [a,b,c] = plan.layers;
  return { hidden: dense(a.width,b.width), output: dense(b.width,c.width) };
}
function project(layer: Dense, input: number[]) {
  return layer.weights.map((weights,i) => weights.reduce((s,w,j) => s + w * input[j],layer.biases[i]));
}
export function forward(model: Classifier, pixels: number[]) {
  if (pixels.length !== 64 || pixels.some(p => !Number.isFinite(p) || p < 0 || p > 1)) {
    throw new Error('需要 64 个从 0 到 1 的像素值。');
  }
  const hidden = project(model.hidden,pixels).map(n => Math.max(0,n));
  const logits = project(model.output,hidden);
  const max = Math.max(...logits);
  const exp = logits.map(n => Math.exp(n - max));
  const sum = exp.reduce((s,x) => s+x,0);
  const scores = exp.map(n => n/sum);
  if (!scores.every(Number.isFinite)) throw new Error('计算结果无效。');
  return { hidden, scores };
}
