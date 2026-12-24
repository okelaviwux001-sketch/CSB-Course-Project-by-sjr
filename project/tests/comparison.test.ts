import { expect, it } from 'vitest';
import { compareSavedSolutions, comparisonSourceKey, type ComparisonRequest } from '../src/comparison';
import { EFFICIENCY_MODEL } from '../src/efficiency';
import { PUBLIC_TEST_VERSION } from '../src/efficiencyCycles';
import { comparisonDemo } from './comparison-fixtures';
import { referenceCircuit } from './fixtures';
import { defaultSolutions, updateSolution } from '../src/solutions';
import { architectureLibrary } from '../src/architectureCircuits';
import { addComponent, connect, createCircuit } from '../src/model';
import { packageCircuit } from '../src/components';
const request = (): ComparisonRequest => {
  const w = comparisonDemo(true); return { requestId: 8, levelId: 13, solutions: w.solutions[13].items, library: w.library, modelVersion: EFFICIENCY_MODEL, testSetVersion: PUBLIC_TEST_VERSION };
};
it('judges saved designs first and exposes per-metric tradeoffs without scoring wrong designs', async () => {
  const input = request(), before = JSON.stringify(input); const result = await compareSavedSolutions(input);
  expect(result.requestId).toBe(8); expect(result.rows.map(row => row.status)).toEqual(['valid', 'valid', 'invalid']);
  expect(result.rows[0].metrics?.gateInstances).toBe(4); expect(result.rows[1].metrics?.gateInstances).toBe(4);
  expect(result.rows.map(row => row.metrics?.logicDepth)).toEqual([4, 3, undefined]);
  expect(result.rows.map(row => row.metrics?.estimatedDelay)).toEqual([4, 3, undefined]);
  expect(result.rows[0].correctness).toEqual({ passed: true, passedCases: 16, totalCases: 16 });
  expect(result.rows[2].reason).toContain('实际 X'); expect(result.rows[2].metrics).toBeUndefined();
  expect(result.rows[0].specVersion).toBe(result.rows[1].specVersion); expect(JSON.stringify(input)).toBe(before);
});
it('rejects cross-lesson, duplicate, single, future-version and chapter-seven requests', async () => {
  const r = request();
  await expect(compareSavedSolutions({ ...r, solutions: r.solutions.slice(0, 1) })).rejects.toThrow('2至8');
  await expect(compareSavedSolutions({ ...r, solutions: [r.solutions[0], r.solutions[0]] })).rejects.toThrow();
  await expect(compareSavedSolutions({ ...r, levelId: 12 })).rejects.toThrow('跨关卡');
  await expect(compareSavedSolutions({ ...r, levelId: 45 })).rejects.toThrow('第七章');
  await expect(compareSavedSolutions({ ...r, modelVersion: 'future' })).rejects.toThrow('版本');
  await expect(compareSavedSolutions({ ...r, testSetVersion: 'future' })).rejects.toThrow('版本');
});
it('keeps fixed sequence cycles separate from CPU completion cycles and never changes runtime', async () => {
  for (const id of [26, 44]) {
    let w = comparisonDemo(); w.library = architectureLibrary(); w.circuits[id] = referenceCircuit(id); w.solutions = defaultSolutions(w.circuits, w.library);
    w = updateSolution(w, id, { type: 'copy', name: '另一方案' });
    const result = await compareSavedSolutions({ ...request(), levelId: id, library: w.library, solutions: w.solutions[id].items });
    expect(result.rows.every(row => row.status === 'valid')).toBe(true);
    expect(result.rows[0].metrics?.cycles).toEqual(result.rows[1].metrics?.cycles);
    expect(result.rows[0].metrics?.cycles?.kind).toBe(id === 44 ? 'completion' : 'fixed-sequence');
    if (id === 44) expect(result.rows[0].metrics?.cycles?.perCase).toEqual([24, 21, 18, 30, 15]);
  }
}, 60_000);
it('invalidates semantic snapshot changes but keeps position/name/revision-only changes current', () => {
  const r = request(), key = comparisonSourceKey(r.levelId, r.solutions, r.library);
  r.solutions[0].name = 'rename'; r.solutions[0].circuit.revision++;
  r.solutions[0].circuit.nodes.forEach(n => { n.position.x += 30; });
  expect(comparisonSourceKey(r.levelId, r.solutions, r.library)).toBe(key);
  r.solutions[0].circuit.wires.pop(); expect(comparisonSourceKey(r.levelId, r.solutions, r.library)).not.toBe(key);
});
it('invalidates transitive dependency edits, not unrelated library entries', () => {
  let w = comparisonDemo(); const leaf = packageCircuit(connect(createCircuit(1), 'A', 'out', 'Y', 'in'), 'leaf', w.library);
  const wrapper = packageCircuit(addComponent(createCircuit(1), leaf.key, { x: 0, y: 0 }, leaf.library), 'wrapper', leaf.library);
  w.library = wrapper.library; w.circuits[1] = addComponent(createCircuit(1), wrapper.key, { x: 0, y: 0 }, w.library);
  w.solutions = defaultSolutions(w.circuits, w.library); const items = w.solutions[1].items;
  const key = comparisonSourceKey(1, items, w.library);
  const extra = packageCircuit(createCircuit(1), 'unrelated', w.library);
  expect(comparisonSourceKey(1, items, extra.library)).toBe(key);
  w.library[leaf.key].graph.wires = []; expect(comparisonSourceKey(1, items, w.library)).not.toBe(key);
});
