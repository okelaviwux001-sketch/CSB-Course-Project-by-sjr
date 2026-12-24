import { afterEach, expect, it, vi } from 'vitest';
import { createWorkspace, parseWorkspace, saveWorkspace, serializeWorkspace } from '../src/storage';
import { assertCompatibleComponentVersions, defaultSolutions, dependencyKeys, solutionDirty, updateSolution } from '../src/solutions';
import { addComponent, connect, createCircuit } from '../src/model';
import { packageCircuit } from '../src/components';
import { assertComponentsDeletable, dependentComponentKeys, markComponentsDeleted, pruneDeletedComponents, renameComponent } from '../src/componentManagement';

afterEach(() => vi.unstubAllGlobals());
it('keeps drafts, snapshots, and proofs independent across copy/save/switch', () => {
  let w = createWorkspace(); const original = structuredClone(w);
  w.circuits[1] = connect(w.circuits[1], 'A', 'out', 'Y', 'in');
  w.proofs[1] = structuredClone(w.circuits[1]);
  expect(solutionDirty(w, 1)).toBe(true);
  w = updateSolution(w, 1, { type: 'copy', name: ' 连线方案 ' });
  const second = w.solutions[1].activeId;
  expect(w.solutions[1].items[1].name).toBe('连线方案');
  expect(w.solutions[1].items[0].circuit).toEqual(original.circuits[1]);
  w.circuits[1].nodes[0].position.x += 12;
  expect(solutionDirty(w, 1)).toBe(true);
  expect(w.solutions[1].items[1].circuit.nodes[0].position.x).not.toBe(w.circuits[1].nodes[0].position.x);
  w = updateSolution(w, 1, { type: 'switch', id: 'default-1', saveCurrent: true });
  expect(w.circuits[1].wires).toHaveLength(0);
  expect(w.proofs[1].wires).toHaveLength(1);
  w = updateSolution(w, 1, { type: 'switch', id: second });
  expect(w.circuits[1].wires).toHaveLength(1);
  expect(solutionDirty(w, 1)).toBe(false);
  expect(parseWorkspace(serializeWorkspace(w), { verifyProofs: false })).toEqual(w);
});
it('rejects limits, bad names, unknown targets and seventh-chapter operations without mutation', () => {
  let w = createWorkspace();
  for (let i = 1; i < 8; i++) w = updateSolution(w, 1, { type: 'copy', name: String(i) });
  const before = structuredClone(w);
  expect(() => updateSolution(w, 1, { type: 'copy', name: '9' })).toThrow('8');
  expect(() => updateSolution(w, 1, { type: 'rename', name: ' ' })).toThrow();
  expect(() => updateSolution(w, 1, { type: 'rename', name: 'x'.repeat(61) })).toThrow();
  expect(() => updateSolution(w, 1, { type: 'switch', id: 'missing' })).toThrow();
  expect(() => updateSolution(w, 45, { type: 'save' })).toThrow();
  expect(w).toEqual(before);
});
it.each(['missing', 'duplicate', 'active', 'dependency', 'circuit', 'chapter7', 'future'])('rejects malformed v7 %s', kind => {
  const w = createWorkspace();
  if (kind === 'missing') delete w.solutions[1];
  if (kind === 'duplicate') w.solutions[1].items.push(structuredClone(w.solutions[1].items[0]));
  if (kind === 'active') w.solutions[1].activeId = 'missing';
  if (kind === 'dependency') w.solutions[1].items[0].dependencyKeys = ['missing@1'];
  if (kind === 'circuit') w.solutions[1].items[0].circuit.nodes.pop();
  if (kind === 'chapter7') w.solutions[45] = w.solutions[1];
  const raw = JSON.stringify(kind === 'future' ? { ...w, version: 8 } : w);
  expect(() => parseWorkspace(raw, { verifyProofs: false })).toThrow();
});
it('retains transitive snapshot-only dependencies and protects saved versions from deletion', () => {
  let w = createWorkspace();
  const leaf = packageCircuit(connect(createCircuit(1), 'A', 'out', 'Y', 'in'), 'Leaf', w.library);
  const nested = addComponent(createCircuit(1), leaf.key, { x: 300, y: 100 }, leaf.library);
  const wrapper = packageCircuit(nested, 'Wrapper', leaf.library);
  w.library = wrapper.library;
  w.circuits[1] = addComponent(createCircuit(1), wrapper.key, { x: 300, y: 100 }, w.library);
  w.solutions = defaultSolutions(w.circuits, w.library);
  w.circuits[1] = createCircuit(1);
  expect(dependencyKeys(w.solutions[1].items[0].circuit, w.library)).toEqual([leaf.key, wrapper.key].sort());
  expect(() => assertComponentsDeletable(w, dependentComponentKeys(w.library, leaf.key))).toThrow('引用');
  w = renameComponent(w, wrapper.key, 'Renamed');
  expect(w.solutions[1].items[0].circuit.nodes.at(-1)?.label).toBe('Renamed');
  // Even legacy tombstones must not be pruned while an inactive snapshot reaches them.
  w.library = markComponentsDeleted(w.library, [leaf.key, wrapper.key]);
  expect(pruneDeletedComponents(w).library[leaf.key]).toBeDefined();
  const restored = parseWorkspace(serializeWorkspace(w), { verifyProofs: false });
  expect(restored.solutions[1]).toEqual(w.solutions[1]);
  expect(restored.library[leaf.key]).toBeDefined();
});
it('preflights size and preserves the old disk value on failure', () => {
  let disk = 'existing'; const setItem = vi.fn((_key: string, value: string) => { disk = value; });
  vi.stubGlobal('localStorage', { setItem });
  const w = createWorkspace(); w.solutions[1].items[0].circuit.nodes[0].label = 'x'.repeat(4_000_001);
  expect(() => saveWorkspace(w)).toThrow('4 MB');
  expect(setItem).not.toHaveBeenCalled(); expect(disk).toBe('existing');
});
it('exports compact JSON when pretty indentation would exceed the limit', () => {
  const w = createWorkspace();
  // Long graph labels exercise byte-size fallback independently of import validation.
  w.circuits[1].nodes[0].label = 'x'.repeat(3_700_000);
  const text = serializeWorkspace(w, 20);
  expect(new TextEncoder().encode(text).length).toBeLessThanOrEqual(4_000_000);
});

it('rejects same-key component redefinition but allows cosmetic rename and repositioning', () => {
  const leaf = packageCircuit(connect(createCircuit(1), 'A', 'out', 'Y', 'in'), 'Leaf', {});
  const incoming = structuredClone(leaf.library);
  incoming[leaf.key].name = 'New label'; incoming[leaf.key].graph.nodes[0].position.x += 20;
  expect(() => assertCompatibleComponentVersions(leaf.library, incoming)).not.toThrow();
  incoming[leaf.key].graph.wires = [];
  expect(() => assertCompatibleComponentVersions(leaf.library, incoming)).toThrow('冲突');
});
