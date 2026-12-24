import type { Circuit, CircuitGraph, ComponentLibrary, NodeType } from './contracts';
import { getPorts, validateCircuit, validateGraph, validateLibrary } from './model';
import { getLevel } from './levels';
import { flattenGraph } from './netlist';
import { graphUsesDeletedComponent } from './componentManagement';

export const EFFICIENCY_MODEL = 'abstract-gates-v1';
const gates: Partial<Record<NodeType, number>> = { NOT: 1, NAND: 1, AND: 1, OR: 1, XOR: 2, XNOR: 2 };
export interface Resources {
  gateInstances: number; bitGateCount: number; dffBits: number; ramBits: number; romBits: number;
  ramInstances: number; romInstances: number;
}
export interface PathPoint { node: string; port: string; bit: number }
export type PathClass = 'input-output' | 'input-state' | 'state-output' | 'state-state';
export interface CriticalPath { value: number; points: PathPoint[] }
export interface PathSummary { logicDepth: CriticalPath; estimatedDelay: CriticalPath }
export type StructureAnalysis = {
  status: 'analyzed'; modelVersion: string; correctness: 'not-checked'; resources: Resources;
  logicDepth: number; estimatedDelay: number; paths: Partial<Record<PathClass, PathSummary>>; warnings: string[];
} | { status: 'invalid' | 'unsupported'; modelVersion: string; errors: string[] };

type Origin = 'input' | 'state';
interface Trace { value: number; point: PathPoint; previous?: Trace }
interface Pair { depth: Trace; delay: Trace }
interface Vertex {
  point: PathPoint; dependencies: string[]; depth: number; delay: number; source?: Origin;
  missing: boolean; best: Partial<Record<Origin, Pair>>;
}
const keyOf = (point: PathPoint) => JSON.stringify([point.node, point.port, point.bit]);
const point = (node: string, port: string, bit: number): PathPoint => ({ node, port, bit });
function unpack(trace: Trace): CriticalPath {
  const points: PathPoint[] = [];
  for (let cursor: Trace | undefined = trace; cursor; cursor = cursor.previous) points.push(cursor.point);
  return { value: trace.value, points: points.reverse() };
}

/** Structural upper bound only; a functional judge must pass before ranking a design. */
export function analyzeStructure(graph: CircuitGraph, library: ComponentLibrary = {}, modelVersion = EFFICIENCY_MODEL): StructureAnalysis {
  if (modelVersion !== EFFICIENCY_MODEL) return { status: 'unsupported', modelVersion, errors: ['不支持此延迟模型版本。'] };
  try {
    const errors = [...validateLibrary(library), ...validateGraph(graph, library)];
    if (errors.length) throw new Error([...new Set(errors)].join(' '));
    if (graphUsesDeletedComponent(graph, library)) throw new Error('电路引用了已删除的组件。');
    let count = 0, wires = 0;
    const measure = (item: CircuitGraph, depth: number) => {
      count += item.nodes.length; wires += item.wires.length;
      if (depth > 16 || count > 2000 || wires > 5000) throw new Error('组件展开超过规模或深度限制。');
      for (const node of item.nodes) if (node.type === 'COMPONENT') measure(library[node.componentKey!].graph, depth + 1);
    };
    measure(graph, 0);
    const flat = flattenGraph(graph, library);
    const nodes = [...flat.nodes].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    const sources = new Map(flat.wires.map(w => [JSON.stringify([w.to.id, w.to.port]), w.from]));
    const vertices = new Map<string, Vertex>();
    const sinks: { key: string; point: PathPoint; kind: 'output' | 'state'; setup: number }[] = [];
    const resources: Resources = { gateInstances: 0, bitGateCount: 0, dffBits: 0, ramBits: 0, romBits: 0, ramInstances: 0, romInstances: 0 };
    const add = (p: PathPoint, deps: (string | undefined)[], depth = 0, delay = 0, source?: Origin) => {
      vertices.set(keyOf(p), { point: p, dependencies: deps.filter((d): d is string => d !== undefined), depth, delay, source, missing: deps.some(d => d === undefined), best: {} });
    };
    for (const { id, node, root } of nodes) {
      const bits = node.bits ?? 1;
      const input = (port: string, bit: number) => {
        const from = sources.get(JSON.stringify([id, port]));
        return from ? keyOf(point(from.id, from.port, bit)) : undefined;
      };
      if (gates[node.type] !== undefined) { resources.gateInstances++; resources.bitGateCount += bits; }
      if (node.type === 'DFF') resources.dffBits += bits;
      if (node.type === 'RAM') { resources.ramBits += 2048; resources.ramInstances++; }
      if (node.type === 'ROM') { resources.romBits += 4096; resources.romInstances++; }
      // RAM content is a state source. Address-to-q remains combinational, with the same read cost.
      if (node.type === 'RAM') add(point(id, 'memory', 0), [], 0, 0, 'state');
      const outputPorts = node.type === 'OUTPUT' ? [{ id: 'out', bits }] : getPorts(node, library).outputs;
      for (const port of outputPorts) for (let bit = 0; bit < port.bits; bit++) {
        const p = point(id, port.id, bit);
        if (node.type === 'INPUT' && root || node.type === 'CONST') add(p, [], 0, 0, 'input');
        else if (node.type === 'DFF') add(p, [], 0, 1, 'state');
        else if (node.type === 'RAM' || node.type === 'ROM') {
          add(p, [...Array.from({ length: 8 }, (_, i) => input('addr', i)), ...(node.type === 'RAM' ? [keyOf(point(id, 'memory', 0))] : [])], 1, 4);
        } else if (node.type === 'JOIN') add(p, [input(`in${bit}`, 0)]);
        else if (node.type === 'SPLIT') add(p, [input('in', Number(port.id.slice(3)))]);
        else if (node.type === 'INPUT' || node.type === 'OUTPUT') add(p, [input('in', bit)]);
        else if (gates[node.type] !== undefined) add(p, node.type === 'NOT' ? [input('a', bit)] : [input('a', bit), input('b', bit)], 1, gates[node.type]);
        else throw new Error(`没有定义元件 ${node.type} 的分析模型。`);
        if (root && node.type === 'OUTPUT') sinks.push({ key: keyOf(p), point: p, kind: 'output', setup: 0 });
      }
      if (node.type === 'DFF' || node.type === 'RAM') {
        for (const port of getPorts(node, library).inputs) for (let bit = 0; bit < port.bits; bit++) {
          const p = point(id, port.id, bit);
          // Every synchronous collector is an endpoint; RAM addr is also an ordinary read dependency above.
          add(p, [input(port.id, bit)]);
          sinks.push({ key: keyOf(p), point: p, kind: 'state', setup: 1 });
        }
      }
    }
    if (!sinks.length) throw new Error('电路没有可分析的输出或状态端点。');
    const indegree = new Map<string, number>(), outgoing = new Map<string, string[]>();
    for (const [key, vertex] of vertices) {
      indegree.set(key, vertex.dependencies.length);
      for (const dependency of vertex.dependencies) {
        if (!vertices.has(dependency)) throw new Error('展开后的端口引用无效。');
        const targets = outgoing.get(dependency) ?? []; targets.push(key); outgoing.set(dependency, targets);
      }
    }
    const ready = [...vertices.keys()].filter(key => indegree.get(key) === 0).sort();
    for (let index = 0; index < ready.length; index++) {
      const key = ready[index], v = vertices.get(key)!;
      if (v.source) v.best[v.source] = {
        depth: { value: v.depth, point: v.point }, delay: { value: v.delay, point: v.point },
      };
      for (const dependency of v.dependencies) {
        const before = vertices.get(dependency)!; v.missing ||= before.missing;
        for (const origin of ['input', 'state'] as const) {
          const pair = before.best[origin]; if (!pair) continue;
          const candidate: Pair = { depth: { value: pair.depth.value + v.depth, point: v.point, previous: pair.depth },
            delay: { value: pair.delay.value + v.delay, point: v.point, previous: pair.delay } };
          const old = v.best[origin];
          v.best[origin] = old ? { depth: candidate.depth.value > old.depth.value ? candidate.depth : old.depth,
            delay: candidate.delay.value > old.delay.value ? candidate.delay : old.delay } : candidate;
        }
      }
      for (const next of outgoing.get(key) ?? []) {
        const remaining = indegree.get(next)! - 1; indegree.set(next, remaining); if (!remaining) ready.push(next);
      }
    }
    if (ready.length !== vertices.size) throw new Error('组合路径存在反馈循环，不能计算有限延迟。');
    const paths: Partial<Record<PathClass, PathSummary>> = {};
    const missing = sinks.filter(sink => vertices.get(sink.key)!.missing);
    if (missing.length) throw new Error(`关键路径存在未连接端口：${missing.slice(0, 4).map(s => `${s.point.node}.${s.point.port}[${s.point.bit}]`).join('、')}。`);
    for (const sink of sinks) for (const origin of ['input', 'state'] as const) {
      const pair = vertices.get(sink.key)!.best[origin]; if (!pair) continue;
      const kind: PathClass = `${origin}-${sink.kind}`;
      const depth = unpack(pair.depth), delay = unpack(pair.delay); delay.value += sink.setup;
      const old = paths[kind];
      paths[kind] = old ? { logicDepth: depth.value > old.logicDepth.value ? depth : old.logicDepth,
        estimatedDelay: delay.value > old.estimatedDelay.value ? delay : old.estimatedDelay } : { logicDepth: depth, estimatedDelay: delay };
    }
    const relevant = new Set<string>(), pending = sinks.map(s => s.key);
    while (pending.length) { const key = pending.pop()!; if (relevant.has(key)) continue; relevant.add(key); pending.push(...vertices.get(key)!.dependencies); }
    const unused = nodes.filter(({ id, node }) => gates[node.type] !== undefined && ![...Array(node.bits ?? 1).keys()].some(bit => relevant.has(keyOf(point(id, 'out', bit))))).length;
    const summaries = Object.values(paths);
    return { status: 'analyzed', modelVersion, correctness: 'not-checked', resources,
      logicDepth: Math.max(0, ...summaries.map(path => path.logicDepth.value)),
      estimatedDelay: Math.max(0, ...summaries.map(path => path.estimatedDelay.value)), paths,
      warnings: ['模型延迟单位不是纳秒；结构分析不代表功能正确。',
        '不做常量传播或路径可激活性证明，延迟是结构上界。',
        ...(resources.ramInstances || resources.romInstances ? ['RAM/ROM读路径为4单位、1层的黑盒假设；RAM内容源包含在该读延迟内。'] : []),
        ...(unused ? [`${unused} 个逻辑门未影响输出或状态端点，仍计入资源。`] : []),
        ...(vertices.size > relevant.size && [...vertices.values()].some(v => v.missing) ? ['存在不影响输出或状态端点的悬空支路。'] : [])] };
  } catch (error) { return { status: 'invalid', modelVersion, errors: [(error as Error).message] }; }
}

/** Game-facing entry point: enforces lesson ports, available gates, and the chapter boundary. */
export function analyzeLessonStructure(circuit: Circuit, library: ComponentLibrary = {}, modelVersion = EFFICIENCY_MODEL): StructureAnalysis {
  try {
    if (!getLevel(circuit.levelId).supportsComparison) return { status: 'unsupported', modelVersion, errors: ['第七章不提供效率比较。'] };
    const errors = validateCircuit(circuit, library);
    if (errors.length) return { status: 'invalid', modelVersion, errors };
    return analyzeStructure(circuit, library, modelVersion);
  } catch (error) { return { status: 'invalid', modelVersion, errors: [(error as Error).message] }; }
}
