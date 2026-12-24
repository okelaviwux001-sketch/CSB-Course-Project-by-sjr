import { describe, expect, it } from 'vitest';
import { courseKey, loadCourse } from '../src/neural/courseProgress';
import { detectorDiagram } from '../src/neural/detectors';
import { glyphs, initialDigits, layers, samples, testDigits, togglePixel, validateDigits, type DigitTask } from '../src/neural/digits';
import type { Diagram } from '../src/neural/labModel';

function detector() {
  const ring = detectorDiagram('ring');
  ring.network.neurons[0].pins.forEach((p, i) => { p.weight = i === 4 ? -1 : 1; });
  return ring;
}

function matchRows(task: DigitTask, diagram: Diagram) {
  const { classifiers } = layers(diagram.network);
  testDigits(task, diagram.network).rows.forEach(({ features }, i) => {
    classifiers[i].pins.forEach((pin,j) => { pin.weight = features[j] ? 1 : -1; });
    classifiers[i].threshold = features.filter(Boolean).length;
  });
  return diagram;
}
const four = () => matchRows('digits', initialDigits('digits', detector()));
const six = () => initialDigits('features', detector(), four());

describe('8-4 and 8-5 digit classifiers', () => {
  it('reads both overlapping 3x3 windows, with no label as an input', () => {
    const ring = detector();
    const { network } = initialDigits('digits', ring);
    expect(network.inputs).toEqual(Array.from({length:15}, (_,i) => 'P' + (i+1)));
    expect(network.neurons[1].pins.map(p => p.source)).toEqual(network.inputs.slice(6));
    expect(network.neurons[0].pins).not.toBe(ring.network.neurons[0].pins);
    for (const d of samples.features) expect(glyphs[d]).toMatch(/^[01]{15}$/);
    expect(testDigits('digits', network).rows.map(r => r.features)).toEqual([[0,0],[0,1],[1,1],[1,0]]);
    expect(testDigits('digits', network).count).toBe(0);
    expect(testDigits('digits', four().network).passed).toBe(true);
  });
  it('rejects both silence and a second firing output even if one matches', () => {
    const {network} = four();
    const outputs = layers(network).classifiers;
    outputs[0].threshold = 1;
    expect(testDigits('digits', network).misses[0].active).toEqual([]);
    outputs[0].threshold = -2;
    expect(testDigits('digits', network).misses.map(r => r.active)).toEqual([[0,6],[0,8],[0,9]]);
  });
  it('reuses four passing rows without sharing mutable values', () => {
    const prev = four();
    const { network } = initialDigits('features', detector(), prev);
    expect(testDigits('features', network)).toMatchObject({ count: 4, conflicts: [[0,3,5]] });
    togglePixel(network, 3);
    expect(testDigits('features', network).conflicts).toEqual([[0,5]]);
    togglePixel(network, 9);
    expect(testDigits('features', network).conflicts).toEqual([]);
    expect(layers(prev.network).classifiers[0].pins).toHaveLength(2);
    expect(testDigits('digits', prev.network).passed).toBe(true);
    expect(testDigits('features', network).count).toBe(4);
  });
  it('accepts different pairs, in either order, and caps additions at two', () => {
    for (const [a,b] of [[3,9],[9,3],[3,7]]) {
      const d = six();
      togglePixel(d.network, a);
      togglePixel(d.network, b);
      togglePixel(d.network, 0);
      expect(layers(d.network).hidden).toHaveLength(4);
      matchRows('features', d);
      validateDigits('features', d.network);
      expect(testDigits('features', d.network)).toMatchObject({passed:true, count:6});
    }
  });
  it('cannot separate 0, 3 and 5 with just one added bit', () => {
    for (let i = 0; i < 15; i++) {
      const d = six();
      togglePixel(d.network, i);
      expect(testDigits('features', d.network).conflicts.length).toBeGreaterThan(0);
    }
  });
  it('keeps the other column and its weights when the first is removed', () => {
    const d = six();
    togglePixel(d.network, 3);
    togglePixel(d.network, 9);
    matchRows('features', d);
    const kept = layers(d.network).classifiers.map(n => n.pins[3].weight);
    togglePixel(d.network, 3);
    const { hidden, classifiers } = layers(d.network);
    expect(hidden[2].pins[0].source).toBe('P10');
    expect(classifiers.map(n => n.pins[2].weight)).toEqual(kept);
    validateDigits('features', d.network);
    togglePixel(d.network, 9);
    validateDigits('features', d.network);
  });
  it('rechecks a saved solution and rejects tampered topology, parameters and fake proof', () => {
    const d = six();
    togglePixel(d.network, 3);
    togglePixel(d.network, 9);
    matchRows('features', d);
    const key = courseKey('features','proof');
    const restore = (x: Diagram) => loadCourse(k => k === key ? JSON.stringify(x) : null);
    expect(restore(d).course.features.proof).toEqual(d);
    const changes: ((x: Diagram) => void)[] = [
      x => { x.network.neurons[0].pins[0].source = 'P6'; },
      x => { x.network.neurons[1].threshold = 7; },
      x => { x.network.neurons[0].threshold = x.network.neurons[1].threshold = 7; },
      x => { x.network.neurons[3].pins[0].source = 'P4'; },
      x => { x.network.outputs[1].source = 'D3'; },
      x => { x.network.neurons[4].pins[0].source = 'P1'; },
      x => { x.network.neurons[4].pins[0].weight = 0.5; },
      x => { x.network.neurons[4].threshold = 4; },
    ];
    for (const change of changes) {
      const x = structuredClone(d);
      change(x);
      expect(restore(x).invalid).toEqual([key]);
    }
  });
});
