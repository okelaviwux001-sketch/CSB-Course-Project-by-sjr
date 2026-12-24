import type { Level } from './levels';
export interface LessonMetadata {
  mode: 'combinational' | 'sequential' | 'program';
  track: 'main' | 'extension';
  order: number;
  prerequisites: number[];
  supportsSolutions: boolean;
  supportsComparison: boolean;
  specVersion: string;
}
export type RegisteredLevel = Level & LessonMetadata;
export type ExtensionLevel = RegisteredLevel & { track: 'extension' };

/** IDs identify lessons; order and prerequisites independently determine presentation and access. */
export function buildLessonRegistry(main: Level[], extensions: ExtensionLevel[]): RegisteredLevel[] {
  const normalized: RegisteredLevel[] = main.map((level, index) => ({ ...level,
    mode: level.mode ?? 'combinational', track: 'main', order: index + 1,
    prerequisites: index ? [main[index - 1].id] : [],
    supportsSolutions: level.mode !== 'program', supportsComparison: level.mode !== 'program', specVersion: 'main-v1',
  }));
  const all = [...normalized, ...extensions];
  const byId = new Map(all.map(level => [level.id, level]));
  if (byId.size !== all.length) throw new Error('关卡ID重复。');
  for (const level of all) {
    if (!Number.isSafeInteger(level.id) || level.id < 1 || !Number.isFinite(level.order)
      || !Number.isInteger(level.chapter) || level.chapter < 1 || level.chapter > 7
      || !['main', 'extension'].includes(level.track) || !['combinational', 'sequential', 'program'].includes(level.mode)
      || !level.specVersion || !Array.isArray(level.allowed) || !Array.isArray(level.prerequisites)
      || typeof level.supportsSolutions !== 'boolean' || typeof level.supportsComparison !== 'boolean'
      || level.supportsComparison && !level.supportsSolutions
      || level.mode === 'program' && (level.supportsSolutions || level.supportsComparison)
      || level.track === 'extension' && level.mode === 'program') throw new Error('关卡元数据无效。');
    if (new Set(level.prerequisites).size !== level.prerequisites.length
      || level.prerequisites.some(id => !byId.has(id))) throw new Error('关卡先修关系无效。');
  }
  const visiting = new Set<number>(), visited = new Set<number>();
  const visit = (id: number) => {
    if (visiting.has(id)) throw new Error('关卡先修关系形成循环。');
    if (visited.has(id)) return;
    visiting.add(id); byId.get(id)!.prerequisites.forEach(visit); visiting.delete(id); visited.add(id);
  };
  all.forEach(level => visit(level.id));
  return all.sort((a, b) => a.chapter - b.chapter || a.order - b.order || a.id - b.id);
}
