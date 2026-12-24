import type { Circuit, ComponentLibrary } from './contracts';
import type { Workspace } from './storage';
import { levels } from './levels';
import { createId } from './id';

export interface SavedSolution {
  id: string; name: string; circuit: Circuit; dependencyKeys: string[]; createdAt: string; updatedAt: string;
}
export interface LevelSolutions { activeId: string; items: SavedSolution[] }
export const MAX_SOLUTIONS = 8;
export const solutionLevels = levels.filter(level => level.supportsSolutions);
export function dependencyKeys(circuit: Circuit, library: ComponentLibrary): string[] {
  const keys = new Set<string>();
  const visit = (key: string) => {
    if (keys.has(key)) return;
    const definition = library[key];
    if (!definition) throw new Error(`方案缺少组件版本：${key}`);
    keys.add(key); definition.dependencies.forEach(visit);
  };
  circuit.nodes.filter(node => node.type === 'COMPONENT').forEach(node => visit(node.componentKey!));
  return [...keys].sort();
}
function nameOf(name: string) {
  name = name.trim();
  if (!name || name.length > 60) throw new Error('方案名称需要 1 至 60 个字符。');
  return name;
}
function snapshot(circuit: Circuit, library: ComponentLibrary, name: string, id = createId('solution'), createdAt = new Date().toISOString()): SavedSolution {
  return { id, name: nameOf(name), circuit: structuredClone(circuit), dependencyKeys: dependencyKeys(circuit, library), createdAt, updatedAt: createdAt };
}
export function defaultSolutions(circuits: Record<number, Circuit>, library: ComponentLibrary): Record<number, LevelSolutions> {
  return Object.fromEntries(solutionLevels.map(level => {
    const item = snapshot(circuits[level.id], library, '默认方案', `default-${level.id}`, '1970-01-01T00:00:00.000Z');
    return [level.id, { activeId: item.id, items: [item] }];
  }));
}
export function solutionDirty(workspace: Workspace, levelId: number): boolean {
  const group = workspace.solutions[levelId];
  const saved = group?.items.find(item => item.id === group.activeId);
  const content = ({ revision: _revision, ...circuit }: Circuit) => JSON.stringify(circuit);
  return !!saved && content(workspace.circuits[levelId]) !== content(saved.circuit);
}
export type SolutionAction = { type: 'save' } | { type: 'copy' | 'rename'; name: string } | { type: 'switch'; id: string; saveCurrent?: boolean };
export function updateSolution(workspace: Workspace, levelId: number, action: SolutionAction): Workspace {
  const group = workspace.solutions[levelId];
  if (!group || !solutionLevels.some(level => level.id === levelId)) throw new Error('此关卡不支持多方案。');
  const active = group.items.find(item => item.id === group.activeId)!;
  let items = group.items, activeId = group.activeId, circuits = workspace.circuits;
  const save = () => {
    const item = snapshot(circuits[levelId], workspace.library, active.name, active.id, active.createdAt);
    item.updatedAt = new Date().toISOString();
    items = items.map(old => old.id === active.id ? item : old);
  };
  if (action.type === 'save') save();
  if (action.type === 'rename') items = items.map(item => item.id === activeId ? { ...item, name: nameOf(action.name), updatedAt: new Date().toISOString() } : item);
  if (action.type === 'copy') {
    if (items.length >= MAX_SOLUTIONS) throw new Error('每关最多保存 8 个方案。');
    const item = snapshot(circuits[levelId], workspace.library, action.name);
    items = [...items, item]; activeId = item.id;
  }
  if (action.type === 'switch') {
    const target = items.find(item => item.id === action.id);
    if (!target) throw new Error('目标方案不存在。');
    if (action.saveCurrent) save();
    activeId = target.id;
    circuits = { ...circuits, [levelId]: { ...structuredClone(target.circuit), revision: circuits[levelId].revision + 1 } };
  }
  return { ...workspace, circuits, solutions: { ...workspace.solutions, [levelId]: { activeId, items } } };
}

/** Import replaces the workspace, but must not silently redefine a known version. */
export function assertCompatibleComponentVersions(current: ComponentLibrary, incoming: ComponentLibrary) {
  const canonical = (value: unknown): unknown => Array.isArray(value) ? value.map(canonical)
    : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => [key, canonical(item)])) : value;
  const meaning = (definition: ComponentLibrary[string]) => JSON.stringify(canonical({
    inputs: definition.inputs.map(({ id, bits }) => ({ id, bits })),
    outputs: definition.outputs.map(({ id, bits }) => ({ id, bits })),
    dependencies: [...definition.dependencies].sort(),
    nodes: definition.graph.nodes.map(({ label: _label, position: _position, ...node }) => node).sort((a, b) => a.id.localeCompare(b.id)),
    wires: [...definition.graph.wires].sort((a, b) => a.id.localeCompare(b.id)),
  }));
  for (const [key, definition] of Object.entries(incoming)) {
    if (current[key] && meaning(current[key]) !== meaning(definition)) throw new Error(`组件版本 ${key} 与当前工作区定义冲突，请使用新的组件版本。`);
  }
}
