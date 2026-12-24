import { expect, it } from 'vitest';
import { writeFileSync, mkdirSync } from 'node:fs';
import { referenceCircuit } from './fixtures';
import { architectureLibrary } from '../src/architectureCircuits';
import { analyzeLessonStructure } from '../src/efficiency';
import { measurePublicCycles } from '../src/efficiencyCycles';
import { circuitFingerprint, publicAnalysisIdentity } from '../src/efficiencyIdentity';
import { testSequences } from '../src/levels';
import { addComponent, connect, createCircuit } from '../src/model';
import { packageCircuit } from '../src/components';
import { readFileSync } from 'node:fs';
import { parseWorkspace } from '../src/storage';

it('analyzes all 44 reference circuits and measures every sequential public scenario', () => {
  const library = architectureLibrary();
  const summary: unknown[] = [];
  for (let id = 1; id <= 44; id++) {
    const circuit = referenceCircuit(id), before = JSON.stringify(circuit);
    const structure = analyzeLessonStructure(circuit, library);
    expect(structure.status, `structure level ${id}: ${JSON.stringify(structure)}`).toBe('analyzed');
    const measured = measurePublicCycles(circuit, library);
    expect(measured.status, `cycles level ${id}: ${JSON.stringify(measured)}`).toBe('measured');
    if (structure.status !== 'analyzed' || measured.status !== 'measured') throw new Error('Missing metrics');
    if (id === 44) {
      expect(measured.cycles?.kind).toBe('completion');
      expect(measured.cycles?.perCase).toEqual([24, 21, 18, 30, 15]);
      expect(measured.cycles?.excluded).toHaveLength(5);
      expect(structure.resources.ramBits).toBe(2048); expect(structure.resources.romBits).toBe(4096);
    } else if (testSequences(id).length) {
      expect(measured.cycles?.kind).toBe('fixed-sequence');
      expect(measured.cycles?.perCase).toEqual(testSequences(id).map(seq => seq.steps.filter(step => step.tick).length));
    } else expect(measured.cycles).toBeNull();
    expect(JSON.stringify(circuit)).toBe(before);
    summary.push({ id, resources: structure.resources, logicDepth: structure.logicDepth, estimatedDelay: structure.estimatedDelay,
      pathClasses: Object.keys(structure.paths), cycles: measured.cycles, checkedSteps: measured.checkedSteps });
  }
  mkdirSync('work/coursework-part4', { recursive: true });
  writeFileSync('work/coursework-part4/44关分析结果.json', JSON.stringify(summary, null, 2));
}, 120_000);

it('returns no cycle score for failed/unknown temporal outputs and excludes chapter seven', () => {
  expect(analyzeLessonStructure(referenceCircuit(45), architectureLibrary()).status).toBe('unsupported');
  const bad = referenceCircuit(1); bad.nodes[0].id = 'unknown-input';
  expect(analyzeLessonStructure(bad).status).toBe('invalid');
  expect(measurePublicCycles(createCircuit(21)).status).toBe('invalid');
  expect(measurePublicCycles(referenceCircuit(45), architectureLibrary()).status).toBe('unsupported');
  expect(measurePublicCycles(referenceCircuit(1)).status).toBe('measured');
});

it('hashes semantics, ignores layout and order, and invalidates changed logic or specification', async () => {
  const circuit = referenceCircuit(6), before = JSON.stringify(circuit);
  const hash = await circuitFingerprint(circuit, {}, 'spec-v1');
  const moved = structuredClone(circuit); moved.revision++; moved.nodes.reverse(); moved.wires.reverse();
  for (const node of moved.nodes) { node.position.x += 50; node.label += ' cosmetic'; }
  expect(await circuitFingerprint(moved, {}, 'spec-v1')).toBe(hash);
  expect(await circuitFingerprint(circuit, {}, 'spec-v2')).not.toBe(hash);
  const gate = moved.nodes.find(node => ['AND', 'NAND', 'OR', 'XOR', 'XNOR'].includes(node.type))!;
  gate.type = gate.type === 'OR' ? 'AND' : 'OR';
  expect(await circuitFingerprint(moved, {}, 'spec-v1')).not.toBe(hash);
  expect(JSON.stringify(circuit)).toBe(before); expect(hash).toMatch(/^[a-f0-9]{64}$/);
});

it('hashes transitive dependency and ROM content but not unrelated library entries', async () => {
  const leaf = packageCircuit(connect(createCircuit(1), 'A', 'out', 'Y', 'in'), 'leaf');
  const wrapped = packageCircuit(addComponent(createCircuit(1), leaf.key, { x: 0, y: 0 }, leaf.library), 'outer', leaf.library);
  const circuit = addComponent(createCircuit(1), wrapped.key, { x: 0, y: 0 }, wrapped.library);
  const hash = await circuitFingerprint(circuit, wrapped.library, 'v1');
  const extra = packageCircuit(createCircuit(1), 'unrelated', wrapped.library);
  expect(await circuitFingerprint(circuit, extra.library, 'v1')).toBe(hash);
  const changed = structuredClone(wrapped.library); changed[leaf.key].graph.wires = [];
  expect(await circuitFingerprint(circuit, changed, 'v1')).not.toBe(hash);
  const rom = referenceCircuit(38), library = architectureLibrary();
  const romHash = await circuitFingerprint(rom, library, 'v1');
  rom.nodes.find(n => n.id === 'program')!.words![0] ^= 1;
  expect(await circuitFingerprint(rom, library, 'v1')).not.toBe(romHash);
  const identity = await publicAnalysisIdentity(referenceCircuit(1));
  expect(identity.cacheKey).toMatch(/^[a-f0-9]{64}$/);
  expect(identity.specVersion).toContain('public-tests-v1:');
  await expect(publicAnalysisIdentity(referenceCircuit(45), library)).rejects.toThrow('第七章');
});
