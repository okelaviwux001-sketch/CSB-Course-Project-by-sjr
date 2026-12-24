import { describe, expect, it } from 'vitest';
import { initialDiagram, addNeuron, connectPin, editor, reduceEditor, type Diagram } from '../src/neural/labModel';
import { assess, initialTask, outcomes, tasks } from '../src/neural/lessons';
import { completed, courseTasks, courseKey, entryTask, loadCourse, unlocked } from '../src/neural/courseProgress';

function xor(alternate = false) {
  const d = initialTask('xor');
  const [, second, last] = d.network.neurons;
  last.pins[0].source = 'N1';
  last.pins[1].source = 'N2';
  if (alternate) {
    // (A OR B) AND (A NAND B)
    second.pins.forEach(p => { p.weight = -1; });
    second.threshold = -1;
    last.threshold = 2;
  } else {
    // (A OR B) minus (A AND B), threshold 1.
    second.threshold = 2;
    last.pins[1].weight = -1;
  }
  return d;
}
const and = initialDiagram();
const or = initialTask('or');
or.network.neurons[0].threshold = 1;

describe('8-1 and 8-2', () => {
  it('starts each task unsolved and has three neurons from the first frame of XOR', () => {
    for (const task of tasks) expect(assess(task, initialTask(task)).passed).toBe(false);
    expect(initialTask('xor').network.neurons).toHaveLength(3);
    expect(assess('and', initialTask('and'))).toMatchObject({ count: 3, index: 3 });
  });
  it('checks every truth table row against an independent target', () => {
    const expectations = { and: [0, 0, 0, 1], or: [0, 1, 1, 1], xor: [0, 1, 1, 0] };
    for (const task of tasks) {
      const rows = outcomes(task, and.network);
      expect(rows.map(r => r.expected)).toEqual(expectations[task]);
      expect(rows.map(r => r.actual)).toEqual(expectations.and);
    }
  });
  it('accepts multiple parameter choices, preserving the AND snapshot on transfer', () => {
    const custom = initialTask('and');
    custom.network.neurons[0].pins.forEach(p => { p.weight = 1.5; });
    expect(assess('and', custom).passed).toBe(true);
    const next = initialTask('or', custom);
    expect(next).toEqual(custom);
    next.network.neurons[0].threshold = 1.5;
    expect(assess('or', next).passed).toBe(true);
    expect(custom.network.neurons[0].threshold).toBe(3);
    addNeuron(next);
    expect(() => assess('or', next)).toThrow('一个神经元');
  });
  it('accepts both XOR constructions, independent of positions or node storage order', () => {
    for (const d of [xor(), xor(true)]) {
      d.network.neurons.reverse();
      d.positions.N1.x = 111;
      expect(assess('xor', d)).toMatchObject({ count: 4, index: -1, passed: true });
    }
  });
  it('traces a missing signal upstream without flagging an unused neuron', () => {
    const d = xor();
    addNeuron(d);
    expect(assess('xor', d).passed).toBe(true);
    connectPin(d, 'N2', 1, null);
    expect(assess('xor', d)).toMatchObject({ count: 0, focus: 'N2', message: expect.stringContaining('第 2 个输入端') });
    connectPin(d, 'Y', 0, null);
    expect(assess('xor', d).message).toContain('输出 Y');
  });
  it('resets to the correct lesson and undoes without changing the proof', () => {
    const proof = xor();
    const initial = initialTask('xor');
    const reset = reduceEditor(editor(proof), { type: 'reset', diagram: initial });
    expect(reset.diagram).toEqual(initial);
    expect(reduceEditor(reset, { type: 'undo' }).diagram).toEqual(proof);
    expect(assess('xor', proof).passed).toBe(true);
  });
});

describe('independent chapter progress', () => {
  function restore(entries: [string, Diagram | string][]) {
    const db = new Map(entries);
    return loadCourse(key => {
      const value = db.get(key);
      return typeof value === 'string' ? value : value ? JSON.stringify(value) : null;
    });
  }
  const a = courseKey('and', 'proof'), b = courseKey('or', 'proof'), c = courseKey('xor', 'proof');
  it('counts lessons instead of sub-tasks and rejects out-of-order links', () => {
    const empty = restore([]).course;
    expect(entryTask(empty, 'xor')).toBe('and');
    expect(entryTask(empty, 'unknown')).toBe('and');
    expect(unlocked(empty, 'or')).toBe(false);
    const half = restore([[a, and]]).course;
    expect(completed(half)).toBe(0);
    expect(entryTask(half, 'xor')).toBe('or');
    const first = restore([[a, and], [b, or]]).course;
    expect(completed(first)).toBe(1);
    expect(entryTask(first, null)).toBe('xor');
    expect(entryTask(first, 'and')).toBe('and');
    expect(completed(restore([[a, and], [b, or], [c, xor()]]).course)).toBe(2);
  });
  it('replays proofs and isolates errors from valid records', () => {
    const bad = courseKey('xor', 'draft');
    const { course, invalid } = restore([[a, and], [b, and], [bad, '{'], [c, xor()]]);
    expect(invalid).toEqual([b, bad]);
    expect(course.and.proof).toEqual(and);
    expect(unlocked(course, 'xor')).toBe(false);
    expect(completed(course)).toBe(0);
  });
  it('never awards credit for a draft, even if correct, and never erases a proof on edit', () => {
    const draft = courseKey('and', 'draft');
    expect(restore([[draft, and]]).course.and.proof).toBeUndefined();
    const { course } = restore([[a, and], [draft, or]]);
    expect(course.and.draft).toEqual(or);
    expect(course.and.proof).toEqual(and);
  });
  it('keeps storage read failures recoverable in memory', () => {
    const { course, invalid } = loadCourse(() => { throw new Error('disabled'); });
    expect(invalid).toHaveLength(courseTasks.length * 2);
    expect(entryTask(course, 'xor')).toBe('and');
  });
});
