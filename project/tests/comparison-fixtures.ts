import { createCircuit, addGate, connect } from '../src/model';
import type { Workspace } from '../src/storage';
import { levels } from '../src/levels';
import { programmingMachineLibrary } from '../src/programmingMachine';
function createWorkspace(): Workspace {
  const circuits = Object.fromEntries(levels.map(level => [level.id, createCircuit(level.id)]));
  const library = programmingMachineLibrary();
  return { version: 7, extensionProofs: {}, currentLevel: 1, circuits, library, proofs: {}, solutions: defaultSolutions(circuits, library),
    inputs: Object.fromEntries(levels.map(level => [level.id, Object.fromEntries(level.inputs.map(name => [name, level.chapter === 7 && name === 'E' ? 1 : 0]))])) };
}
import { defaultSolutions, updateSolution } from '../src/solutions';
import { referenceCircuit } from './fixtures';

export function zeroDetector(balanced: boolean) {
  let c = createCircuit(13);
  c = addGate(c, 'SPLIT', { x: 270, y: 220 }, 'split', {}, 4);
  c = connect(c, 'A', 'out', 'split', 'in');
  for (const [i, id] of ['or1', 'or2', 'or3'].entries()) c = addGate(c, 'OR', { x: 440 + i * 170, y: 150 + i % 2 * 180 }, id);
  c = addGate(c, 'NOT', { x: 960, y: 240 }, 'invert');
  c = connect(c, 'split', 'out0', 'or1', 'a'); c = connect(c, 'split', 'out1', 'or1', 'b');
  c = connect(c, balanced ? 'split' : 'or1', balanced ? 'out2' : 'out', 'or2', 'a');
  c = connect(c, 'split', balanced ? 'out3' : 'out2', 'or2', 'b');
  c = connect(c, balanced ? 'or1' : 'or2', 'out', 'or3', 'a');
  c = connect(c, balanced ? 'or2' : 'split', balanced ? 'out' : 'out3', 'or3', 'b');
  c = connect(c, 'or3', 'out', 'invert', 'a'); c = connect(c, 'invert', 'out', 'Z', 'in');
  c.nodes.find(n => n.id === 'Z')!.position = { x: 1140, y: 240 };
  return c;
}
export function comparisonDemo(includeInvalid = false) {
  let workspace = createWorkspace(); workspace.currentLevel = 13;
  for (let i = 1; i < 13; i++) { workspace.circuits[i] = referenceCircuit(i); workspace.proofs[i] = structuredClone(workspace.circuits[i]); }
  workspace.circuits[13] = zeroDetector(false); workspace.solutions = defaultSolutions(workspace.circuits, workspace.library);
  workspace = updateSolution(workspace, 13, { type: 'rename', name: '串联OR设计' });
  workspace.circuits[13] = zeroDetector(true);
  workspace = updateSolution(workspace, 13, { type: 'copy', name: '平衡OR设计' });
  if (includeInvalid) { workspace.circuits[13] = createCircuit(13); workspace = updateSolution(workspace, 13, { type: 'copy', name: '未完成设计' }); }
  return workspace;
}
