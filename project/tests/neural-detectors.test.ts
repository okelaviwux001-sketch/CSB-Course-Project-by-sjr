import { describe, expect, it } from 'vitest';
import { courseKey, loadCourse } from '../src/neural/courseProgress';
import { detectorDiagram, expectedPixel, patterns, testDetector, validateDetector } from '../src/neural/detectors';

describe('8-3 image features', () => {
  it('recognizes exactly the 64 combinations with a filled middle row', () => {
    const { network } = detectorDiagram('line');
    const before = testDetector('line', network);
    expect(before.count).toBe(448);
    expect(before.misses).toHaveLength(64);
    expect(before.misses.every(row => /^...111...$/.test(row))).toBe(true);
    for (const i of [3,4,5]) network.neurons[0].pins[i].weight = 1;
    expect(testDetector('line', network).passed).toBe(true);
    expect(expectedPixel('line', '000000000')).toBe(0);
    expect(expectedPixel('line', patterns.solid)).toBe(1);
  });
  it('finds the solid square as the only false positive before inhibiting the center', () => {
    const { network } = detectorDiagram('ring');
    expect(testDetector('ring', network).misses).toEqual([patterns.ring]);
    const cell = network.neurons[0];
    cell.pins.forEach((p, i) => { p.weight = Number(i !== 4); });
    expect(testDetector('ring', network)).toEqual({ misses: [patterns.solid], count: 511, falsePositive: 1, passed: false });
    cell.pins[4].weight = -1;
    expect(testDetector('ring', network).count).toBe(512);
    cell.threshold = 7;
    expect(testDetector('ring', network).falsePositive).toBe(9);
  });
  it('rejects a swapped pixel, a fractional weight and an invalid threshold', () => {
    const { network } = detectorDiagram('line');
    const cell = network.neurons[0];
    cell.pins[0].source = 'P2';
    expect(() => validateDetector(network)).toThrow();
    cell.pins[0] = { source:'P1', weight:.1 };
    expect(() => validateDetector(network)).toThrow();
    cell.pins[0].weight = 1;
    cell.threshold = 10;
    expect(() => validateDetector(network)).toThrow();
  });
  it('keeps a valid draft but rejects the same unsolved network as proof', () => {
    const raw = JSON.stringify(detectorDiagram('ring'));
    const { course, invalid } = loadCourse(key => key.includes(':ring:') ? raw : null);
    expect(invalid).toEqual([courseKey('ring', 'proof')]);
    expect(course.ring.draft).toBeDefined();
    expect(course.ring.proof).toBeUndefined();
  });
});
