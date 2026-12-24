import type { Circuit, CircuitGraph, ComponentLibrary } from './contracts';
import { dependencyKeys } from './solutions';
import { getLevel, testInputs, testSequences } from './levels';
import { EFFICIENCY_MODEL } from './efficiency';
import { PUBLIC_TEST_VERSION } from './efficiencyCycles';

const ordered = <T extends { id: string }>(items: T[]) => [...items].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
const graphMeaning = (graph: CircuitGraph) => ({
  nodes: ordered(graph.nodes).map(node => ({ id: node.id, type: node.type, bits: node.bits ?? 1,
    ...(node.type === 'CONST' ? { value: node.value ?? 0 } : {}),
    ...(node.type === 'COMPONENT' ? { componentKey: node.componentKey } : {}),
    ...(node.type === 'ROM' ? { words: Array.from({ length: 256 }, (_, i) => node.words?.[i] ?? 0) } : {}),
  })),
  wires: ordered(graph.wires).map(wire => ({ id: wire.id, source: wire.source, sourceHandle: wire.sourceHandle, target: wire.target, targetHandle: wire.targetHandle })),
});
const canonical = (value: unknown): unknown => Array.isArray(value) ? value.map(canonical)
  : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([k, v]) => [k, canonical(v)])) : value;
async function sha256(value: unknown): Promise<string> {
  if (!globalThis.crypto?.subtle) throw new Error('当前环境不支持SHA-256，不能生成可信分析缓存键。');
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(canonical(value))));
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}
/** Positions, display names, source comments and revisions are not circuit semantics. */
export function circuitSemanticContent(circuit: Circuit, library: ComponentLibrary) {
  return canonical({ levelId: circuit.levelId, graph: graphMeaning(circuit),
    library: dependencyKeys(circuit, library).map(key => {
      const definition = library[key];
      return { key, deleted: !!definition.deleted, inputs: definition.inputs.map(({ id, bits }) => ({ id, bits })),
        outputs: definition.outputs.map(({ id, bits }) => ({ id, bits })), graph: graphMeaning(definition.graph), dependencies: [...definition.dependencies].sort() };
    }),
  });
}
export function circuitFingerprint(circuit: Circuit, library: ComponentLibrary, specVersion: string): Promise<string> {
  return sha256({ specVersion, content: circuitSemanticContent(circuit, library) });
}
/** Includes actual public test data so stale scores cannot survive a test change without a version bump. */
export async function publicAnalysisIdentity(circuit: Circuit, library: ComponentLibrary = {}) {
  const level = getLevel(circuit.levelId);
  if (!level.supportsComparison) throw new Error('第七章不提供效率比较。');
  const tests = level.mode === 'sequential' ? testSequences(level.id)
    : testInputs(level.id).map(inputs => ({ inputs, expectedOutputs: level.expectedOutputs(inputs) }));
  const specVersion = `${PUBLIC_TEST_VERSION}:${await sha256({ lessonVersion: level.specVersion, inputs: level.inputPorts.map(({ id, bits }) => ({ id, bits })), outputs: level.outputPorts.map(({ id, bits }) => ({ id, bits })), mode: level.mode ?? 'combinational', tests })}`;
  const fingerprint = await circuitFingerprint(circuit, library, specVersion);
  return { fingerprint, modelVersion: EFFICIENCY_MODEL, testSetVersion: PUBLIC_TEST_VERSION, specVersion,
    cacheKey: await sha256({ fingerprint, modelVersion: EFFICIENCY_MODEL, specVersion }) };
}
