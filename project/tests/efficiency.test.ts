import { describe, expect, it } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { compileCombinational } from '../src/combinationalEvaluator';
import type { CircuitGraph, CircuitNode, ComponentLibrary, NodeType } from '../src/contracts';
import { analyzeStructure } from '../src/efficiency';

class Graph {
  graph: CircuitGraph = { nodes: [], wires: [] };
  node(id: string, type: NodeType, bits = 1, extra: Partial<CircuitNode> = {}) {
    this.graph.nodes.push({ id, type, bits, label: id, position: { x: 0, y: 0 }, ...extra }); return id;
  }
  wire(source: string, target: string, targetHandle = 'a', sourceHandle = 'out') {
    this.graph.wires.push({ id: `w${this.graph.wires.length}`, source, target, sourceHandle, targetHandle });
  }
}
function success(graph: CircuitGraph, library: ComponentLibrary = {}) {
  const result = analyzeStructure(graph, library);
  if (result.status !== 'analyzed') throw new Error(JSON.stringify(result));
  return result;
}
export function parity(balanced: boolean): CircuitGraph {
  const b = new Graph();
  for (const id of ['A', 'B', 'C', 'D']) b.node(id, 'INPUT');
  b.node('Y', 'OUTPUT'); for (const id of ['x1', 'x2', 'x3']) b.node(id, 'XOR');
  b.wire('A', 'x1'); b.wire('B', 'x1', 'b');
  b.wire(balanced ? 'C' : 'x1', 'x2'); b.wire(balanced ? 'D' : 'C', 'x2', 'b');
  b.wire(balanced ? 'x1' : 'x2', 'x3'); b.wire(balanced ? 'x2' : 'D', 'x3', 'b'); b.wire('x3', 'Y', 'in');
  return b.graph;
}
function asDefinition(graph: CircuitGraph, id: string) {
  return { id, version: 1, name: id, graph, dependencies: [...new Set(graph.nodes.filter(n => n.type === 'COMPONENT').map(n => n.componentKey!))],
    inputs: graph.nodes.filter(n => n.type === 'INPUT').map(n => ({ id: n.id, label: n.id, bits: n.bits ?? 1 })),
    outputs: graph.nodes.filter(n => n.type === 'OUTPUT').map(n => ({ id: n.id, label: n.id, bits: n.bits ?? 1 })) };
}
describe('abstract-gates-v1 hand calculations', () => {
  it('distinguishes serial and balanced parity with equal resource count', () => {
    const serial = success(parity(false)), balanced = success(parity(true));
    expect(serial.resources).toEqual(balanced.resources);
    expect(serial.resources.gateInstances).toBe(3); expect(serial.resources.bitGateCount).toBe(3);
    expect([serial.logicDepth, serial.estimatedDelay]).toEqual([3, 6]);
    expect([balanced.logicDepth, balanced.estimatedDelay]).toEqual([2, 4]);
    expect(serial.paths['input-output']?.estimatedDelay.points.map(p => p.node)).toEqual(['A', 'x1', 'x2', 'x3', 'Y']);
    for (const balanced of [false, true]) {
      const evaluate = compileCombinational(parity(balanced))!;
      for (let i = 0; i < 16; i++) {
        const inputs = { A: i & 1, B: i >> 1 & 1, C: i >> 2 & 1, D: i >> 3 & 1 };
        expect(evaluate(inputs).Y).toBe(Object.values(inputs).reduce((sum, bit) => sum + bit, 0) % 2);
      }
    }
    mkdirSync('work/coursework-part4', { recursive: true });
    writeFileSync('work/coursework-part4/串联与平衡XOR.json', JSON.stringify({
      modelVersion: serial.modelVersion, inputsChecked: 16,
      serial: { graph: parity(false), analysis: serial }, balanced: { graph: parity(true), analysis: balanced },
    }, null, 2));
  });
  it('counts parallel bits without multiplying latency', () => {
    const b = new Graph(); for (const id of ['A', 'B']) b.node(id, 'INPUT', 16);
    b.node('x', 'XNOR', 16); b.node('Y', 'OUTPUT', 16);
    b.wire('A', 'x'); b.wire('B', 'x', 'b'); b.wire('x', 'Y', 'in');
    const result = success(b.graph);
    expect([result.resources.gateInstances, result.resources.bitGateCount, result.logicDepth, result.estimatedDelay]).toEqual([1, 16, 1, 2]);
  });
  it('tracks bus lanes through JOIN/SPLIT rather than joining unrelated timing paths', () => {
    const b = new Graph(); b.node('A', 'INPUT'); b.node('B', 'INPUT'); b.node('j', 'JOIN', 2); b.node('s', 'SPLIT', 2); b.node('Y', 'OUTPUT');
    let from = 'A'; for (let i = 0; i < 3; i++) { const id = b.node(`n${i}`, 'NOT'); b.wire(from, id); from = id; }
    b.wire(from, 'j', 'in1'); b.wire('B', 'j', 'in0'); b.wire('j', 's', 'in'); b.wire('s', 'Y', 'in', 'out0');
    const result = success(b.graph); expect(result.logicDepth).toBe(0); expect(result.estimatedDelay).toBe(0); expect(result.resources.gateInstances).toBe(3);
  });
  it('keeps separate witnesses for depth and weighted delay', () => {
    const b = new Graph(); b.node('A', 'INPUT'); b.node('Y', 'OUTPUT');
    let from = 'A'; for (let i = 0; i < 3; i++) { const id = b.node(`n${i}`, 'NOT'); b.wire(from, id); from = id; }
    b.node('x1', 'XOR'); b.node('x2', 'XOR'); b.node('end', 'OR');
    b.wire('A', 'x1'); b.wire('A', 'x1', 'b'); b.wire('x1', 'x2'); b.wire('A', 'x2', 'b');
    b.wire(from, 'end'); b.wire('x2', 'end', 'b'); b.wire('end', 'Y', 'in');
    const result = success(b.graph);
    expect([result.logicDepth, result.estimatedDelay]).toEqual([4, 5]);
    expect(result.paths['input-output']!.logicDepth.points.some(p => p.node === 'n0')).toBe(true);
    expect(result.paths['input-output']!.estimatedDelay.points.some(p => p.node === 'x1')).toBe(true);
  });
  it('counts disconnected hardware but does not give it an output timing score', () => {
    const b = new Graph(); b.node('A', 'INPUT'); b.node('Y', 'OUTPUT'); b.node('unused', 'NAND', 8); b.wire('A', 'Y', 'in');
    const result = success(b.graph); expect(result.resources.bitGateCount).toBe(8); expect(result.logicDepth).toBe(0);
    expect(result.warnings.join()).toContain('未影响'); expect(result.warnings.join()).toContain('悬空');
  });
  it('cuts DFF feedback and accounts for clock-to-q and setup at real endpoints', () => {
    const b = new Graph(); b.node('R', 'INPUT'); b.node('q', 'DFF'); b.node('n', 'NOT'); b.node('Y', 'OUTPUT');
    b.wire('q', 'n', 'a', 'q'); b.wire('n', 'q', 'd'); b.wire('R', 'q', 'rst'); b.wire('q', 'Y', 'in', 'q');
    const result = success(b.graph); expect(result.resources.dffBits).toBe(1);
    expect(result.paths['state-state']!.estimatedDelay.value).toBe(3);
    expect(result.paths['state-output']!.estimatedDelay.value).toBe(1);
    expect(result.paths['input-state']!.estimatedDelay.value).toBe(1);
    expect(result.logicDepth).toBe(1);
  });
  it('counts ROM words as storage and reads as a macro instead of free wiring', () => {
    const b = new Graph(); b.node('A', 'INPUT', 8); b.node('rom', 'ROM', 16); b.node('Y', 'OUTPUT', 16);
    b.wire('A', 'rom', 'addr'); b.wire('rom', 'Y', 'in', 'q');
    const result = success(b.graph); expect(result.resources.romBits).toBe(4096); expect(result.resources.gateInstances).toBe(0);
    expect([result.logicDepth, result.estimatedDelay]).toEqual([1, 4]);
  });
  it('preserves RAM address-to-q timing and cuts synchronous writes', () => {
    const b = new Graph(); b.node('A', 'INPUT', 8); b.node('R', 'INPUT'); b.node('E', 'INPUT'); b.node('ram', 'RAM', 8); b.node('Y', 'OUTPUT', 8);
    b.wire('A', 'ram', 'addr'); b.wire('R', 'ram', 'rst'); b.wire('E', 'ram', 'we'); b.wire('ram', 'ram', 'd', 'q'); b.wire('ram', 'Y', 'in', 'q');
    const result = success(b.graph); expect(result.resources.ramBits).toBe(2048);
    expect(result.paths['input-output']!.estimatedDelay.value).toBe(4); expect(result.paths['state-state']!.estimatedDelay.value).toBe(5);
    expect(result.paths['input-state']!.estimatedDelay.value).toBe(5);
    b.graph.wires = b.graph.wires.filter(w => w.targetHandle !== 'addr'); b.wire('ram', 'ram', 'addr', 'q');
    expect(analyzeStructure(b.graph).status).toBe('invalid');
  });
  it('includes synchronous reset logic and wide storage in timing/resource counts', () => {
    const b = new Graph(); b.node('D', 'INPUT', 8); b.node('R', 'INPUT'); b.node('n1', 'NOT'); b.node('n2', 'NOT'); b.node('q', 'DFF', 8); b.node('Y', 'OUTPUT', 8);
    b.wire('R', 'n1'); b.wire('n1', 'n2'); b.wire('n2', 'q', 'rst'); b.wire('D', 'q', 'd'); b.wire('q', 'Y', 'in', 'q');
    const result = success(b.graph); expect(result.resources.dffBits).toBe(8);
    expect(result.paths['input-state']!.estimatedDelay.value).toBe(3);
    expect(result.paths['input-state']!.estimatedDelay.points.at(-1)?.port).toBe('rst');
  });
  it('chains asynchronous memory reads without treating their outputs as independent free sources', () => {
    const b = new Graph(); b.node('A', 'INPUT', 8); b.node('zero', 'CONST', 8); b.node('off', 'CONST'); b.node('Y', 'OUTPUT', 8);
    for (const id of ['m1', 'm2']) { b.node(id, 'RAM', 8); b.wire('zero', id, 'd'); b.wire('off', id, 'we'); b.wire('off', id, 'rst'); }
    b.wire('A', 'm1', 'addr'); b.wire('m1', 'm2', 'addr', 'q'); b.wire('m2', 'Y', 'in', 'q');
    const result = success(b.graph); expect(result.resources.ramBits).toBe(4096);
    expect(result.paths['input-output']!.estimatedDelay.value).toBe(8); expect(result.paths['input-output']!.logicDepth.value).toBe(2);
    expect(result.paths['state-output']!.estimatedDelay.value).toBe(8);
  });
  it('retains packing invariance for nested repeated instances', () => {
    const leaf = asDefinition(parity(true), 'leaf');
    const wrapper = structuredClone(leaf.graph); wrapper.nodes = wrapper.nodes.filter(n => n.type === 'INPUT' || n.type === 'OUTPUT'); wrapper.wires = [];
    wrapper.nodes.push({ id: 'nested', type: 'COMPONENT', label: 'nested', position: { x: 0, y: 0 }, componentKey: 'leaf@1' });
    for (const id of ['A', 'B', 'C', 'D']) wrapper.wires.push({ id, source: id, sourceHandle: 'out', target: 'nested', targetHandle: id });
    wrapper.wires.push({ id: 'out', source: 'nested', sourceHandle: 'Y', target: 'Y', targetHandle: 'in' });
    const library = { 'leaf@1': leaf, 'wrapper@1': asDefinition(wrapper, 'wrapper') };
    const packed = structuredClone(wrapper); packed.nodes.find(n => n.id === 'nested')!.componentKey = 'wrapper@1';
    const before = success(parity(true)), after = success(packed, library);
    expect([after.resources, after.logicDepth, after.estimatedDelay]).toEqual([before.resources, before.logicDepth, before.estimatedDelay]);
    // A second unused instance still physically contains three gates.
    const second = { ...packed.nodes.at(-1)!, id: 'copy' }; packed.nodes.push(second);
    expect(success(packed, library).resources.gateInstances).toBe(6);
  });
  it('is deterministic and does not mutate source graphs or libraries', () => {
    const graph = parity(false), before = structuredClone(graph), first = success(graph);
    graph.nodes.reverse(); graph.wires.reverse();
    expect(success(graph)).toEqual(first); graph.nodes.reverse(); graph.wires.reverse(); expect(graph).toEqual(before);
  });
  it('rejects missing critical inputs, duplicate drivers, bad widths and unknown models', () => {
    const b = parity(true); b.wires.pop(); expect(analyzeStructure(b).status).toBe('invalid');
    const duplicate = parity(true); duplicate.wires.push({ ...duplicate.wires[0], id: 'extra' }); expect(analyzeStructure(duplicate).status).toBe('invalid');
    const wide = parity(true); wide.nodes[0].bits = 8; expect(analyzeStructure(wide).status).toBe('invalid');
    expect(analyzeStructure(parity(true), {}, 'future').status).toBe('unsupported');
  });
  it('rejects recursive, missing and deleted components and combinational loops', () => {
    const b = new Graph(); b.node('bad', 'COMPONENT', 1, { componentKey: 'missing@1' }); expect(analyzeStructure(b.graph).status).toBe('invalid');
    const loop = new Graph(); loop.node('n', 'NOT'); loop.node('Y', 'OUTPUT'); loop.wire('n', 'n'); loop.wire('n', 'Y', 'in'); expect(analyzeStructure(loop.graph).status).toBe('invalid');
    const def = asDefinition(parity(true), 'c'); def.graph.nodes.push({ id: 'self', type: 'COMPONENT', componentKey: 'c@1', label: 'self', position: { x: 0, y: 0 } }); def.dependencies = ['c@1'];
    expect(analyzeStructure(b.graph, { 'c@1': def }).status).toBe('invalid');
    const deleted = { ...asDefinition(parity(true), 'missing'), deleted: true as const };
    expect(analyzeStructure(b.graph, { 'missing@1': deleted }).status).toBe('invalid');
  });
});
