import { expect, it, vi } from 'vitest';
vi.mock('../src/extensionLevels', async () => ({ extensionLevels: (await import('../src/courseworkTestLevels')).courseworkTestLevels }));
import { buildLessonRegistry } from '../src/lessonRegistry';
import { courseworkTestLevels } from '../src/courseworkTestLevels';
import { levels, mainLevels, getLevel, isLessonUnlocked, nextMainLevel } from '../src/levels';
import { createWorkspace, parseWorkspace, serializeWorkspace } from '../src/storage';
import { addGate, addComponent, connect, createCircuit } from '../src/model';
import { isProgrammingLevel } from '../src/programmingMachine';
import { defaultSolutions, updateSolution } from '../src/solutions';
import { compareSavedSolutions, comparisonSourceKey } from '../src/comparison';
import { EFFICIENCY_MODEL } from '../src/efficiency';
import { PUBLIC_TEST_VERSION } from '../src/efficiencyCycles';
import { packageCircuit } from '../src/components';
import { assertComponentsDeletable, markComponentsDeleted, pruneDeletedComponents, renameComponent } from '../src/componentManagement';
import { architectureLibrary } from '../src/architectureCircuits';
import { referenceCircuit } from './fixtures';

const wire = (id: number) => connect(createCircuit(id), 'A', 'out', 'Y', 'in');
function latch() {
  let c = addGate(createCircuit(9002), 'DFF', { x: 300, y: 100 }, 'reg');
  c = connect(c, 'A', 'out', 'reg', 'd'); c = connect(c, 'R', 'out', 'reg', 'rst');
  return connect(c, 'reg', 'q', 'Q', 'in');
}
it('registers independent display order, explicit modes and capability flags; rejects invalid catalogs', () => {
  expect(levels.slice(0, 4).map(l => l.id)).toEqual([1, 9001, 9002, 2]);
  expect(mainLevels.map(l => l.id)).toEqual(Array.from({ length: 56 }, (_, i) => i + 1));
  expect(nextMainLevel(1)).toBe(2); expect(nextMainLevel(9001)).toBeUndefined(); expect(nextMainLevel(56)).toBeUndefined();
  expect(isProgrammingLevel(9001)).toBe(false); expect(isProgrammingLevel(45)).toBe(true);
  expect(getLevel(9002).mode).toBe('sequential');
  const level = getLevel(9001), version = level.specVersion, before = comparisonSourceKey(9001, [], {});
  try { level.specVersion = 'acceptance-v2'; expect(comparisonSourceKey(9001, [], {})).not.toBe(before); }
  finally { level.specVersion = version; }
  expect(() => buildLessonRegistry(mainLevels, [courseworkTestLevels[0], courseworkTestLevels[0]])).toThrow('重复');
  expect(() => buildLessonRegistry(mainLevels, [{ ...courseworkTestLevels[0], prerequisites: [9999] }])).toThrow('先修');
  expect(() => buildLessonRegistry(mainLevels, courseworkTestLevels.map(l => ({ ...l, prerequisites: [l.id === 9001 ? 9002 : 9001] })))).toThrow('循环');
  expect(() => addGate(createCircuit(9001), 'AND', { x: 1, y: 1 })).toThrow('当前关卡不能使用这个逻辑门。');
});
it('migrates v6 snapshots losslessly and fills newly registered drafts without unlocking them', () => {
  const w = createWorkspace(); w.circuits[1] = wire(1); w.proofs[1] = wire(1);
  const raw = JSON.parse(serializeWorkspace(w)); raw.version = 6; delete raw.extensionProofs;
  for (const key of ['circuits', 'solutions', 'inputs']) for (const id of [9001, 9002]) delete raw[key][id];
  raw.currentLevel = 2;
  const restored = parseWorkspace(JSON.stringify(raw));
  expect(restored.version).toBe(7); expect(restored.solutions[1]).toEqual(raw.solutions[1]);
  expect(restored.extensionProofs).toEqual({}); expect(restored.circuits[9002].nodes.map(n => n.id)).toEqual(['A', 'R', 'Q']);
  expect(isLessonUnlocked(9001, restored)).toBe(true); expect(isLessonUnlocked(9002, restored)).toBe(false);
  expect(restored.currentLevel).toBe(2);
  const oldV7 = { ...raw, version: 7, extensionProofs: {} };
  expect(parseWorkspace(JSON.stringify(oldV7))).toEqual(restored);
  const v5 = { ...raw, version: 5 as const }; delete v5.solutions;
  expect(JSON.parse(serializeWorkspace(v5)).circuits[9001]).toBeDefined();
  expect(parseWorkspace(serializeWorkspace(restored))).toEqual(restored);
});
it('verifies extension proofs independently, rejects locked achievements and restores a valid extension selection', () => {
  const w = createWorkspace(); w.proofs[1] = wire(1); w.extensionProofs = { 9001: wire(9001), 9002: latch() }; w.currentLevel = 9002;
  const restored = parseWorkspace(serializeWorkspace(w));
  expect(Object.keys(restored.proofs)).toEqual(['1']); expect(Object.keys(restored.extensionProofs)).toEqual(['9001', '9002']);
  expect(restored.currentLevel).toBe(9002); expect(isLessonUnlocked(2, restored)).toBe(true);
  w.extensionProofs[9001] = createCircuit(9001);
  const invalid = parseWorkspace(serializeWorkspace(w)); expect(invalid.extensionProofs).toEqual({}); expect(invalid.currentLevel).toBe(2);
  w.proofs = {}; w.extensionProofs = { 9001: wire(9001) }; w.currentLevel = 9001;
  expect(parseWorkspace(serializeWorkspace(w)).extensionProofs).toEqual({});
  expect(parseWorkspace(serializeWorkspace(w)).currentLevel).toBe(1);
});
it('keeps all 56 main proofs despite an invalid optional proof', () => {
  const w = createWorkspace(); w.currentLevel = 56; w.library = architectureLibrary();
  for (const l of mainLevels) w.proofs[l.id] = referenceCircuit(l.id);
  w.extensionProofs[9001] = createCircuit(9001);
  const restored = parseWorkspace(serializeWorkspace(w));
  expect(Object.keys(restored.proofs)).toHaveLength(56); expect(restored.extensionProofs).toEqual({}); expect(restored.currentLevel).toBe(56);
}, 120_000);
it('rejects unknown IDs, cross-track proofs and unknown versions rather than silently discarding data', () => {
  const w = createWorkspace();
  for (const field of ['circuits', 'inputs', 'solutions', 'extensionProofs']) {
    const raw = JSON.parse(serializeWorkspace(w)); raw[field][9999] = raw[field][9001] ?? {};
    expect(() => parseWorkspace(JSON.stringify(raw))).toThrow('编号');
  }
  const raw = JSON.parse(serializeWorkspace(w)); raw.proofs[9001] = wire(9001);
  expect(() => parseWorkspace(JSON.stringify(raw))).toThrow('编号');
  delete raw.proofs[9001]; raw.extensionProofs[1] = wire(1);
  expect(() => parseWorkspace(JSON.stringify(raw))).toThrow('编号');
  expect(() => parseWorkspace(JSON.stringify({ ...w, currentLevel: 9999 }))).toThrow('编号');
  expect(() => parseWorkspace(JSON.stringify({ ...w, version: 8 }))).toThrow('兼容');
});
it('reuses saved solutions, combination/sequence comparison and round-trip without modifying proofs', async () => {
  let w = createWorkspace(); w.proofs[1] = wire(1);
  w.circuits[9001] = wire(9001); w.circuits[9002] = latch(); w.extensionProofs[9001] = wire(9001);
  w.solutions = defaultSolutions(w.circuits, w.library);
  for (const id of [9001, 9002]) {
    w = updateSolution(w, id, { type: 'copy', name: '验收副本' }); const before = serializeWorkspace(w);
    const result = await compareSavedSolutions({ requestId: id, levelId: id, solutions: w.solutions[id].items, library: w.library, modelVersion: EFFICIENCY_MODEL, testSetVersion: PUBLIC_TEST_VERSION });
    expect(result.rows.every(row => row.status === 'valid')).toBe(true);
    expect(result.rows[0].metrics!.cycles?.kind ?? null).toBe(id === 9001 ? null : 'fixed-sequence');
    expect(serializeWorkspace(w)).toBe(before);
  }
  expect(parseWorkspace(serializeWorkspace(w))).toEqual(w);
});
it('protects extension-proof-only component versions through rename, deletion and pruning', () => {
  let w = createWorkspace();
  const packed = packageCircuit(wire(1), '连线组件', w.library); w.library = packed.library;
  let c = addComponent(createCircuit(9001), packed.key, { x: 300, y: 100 }, w.library, 'nested');
  c = connect(c, 'A', 'out', 'nested', 'A', w.library); c = connect(c, 'nested', 'Y', 'Y', 'in', w.library);
  w.extensionProofs[9001] = c;
  expect(() => assertComponentsDeletable(w, [packed.key])).toThrow('引用');
  w = renameComponent(w, packed.key, '新名称'); expect(w.extensionProofs[9001].nodes.find(n => n.id === 'nested')!.label).toBe('新名称');
  w.library = markComponentsDeleted(w.library, [packed.key]); expect(pruneDeletedComponents(w).library[packed.key]).toBeDefined();
});
