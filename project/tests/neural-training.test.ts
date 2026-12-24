import { describe, it, expect } from 'vitest';
import { assessTraining, freshTraining, heldOut, maxSteps, observe, step, trace, trainingSet, verifyTraining } from '../src/neural/training';
import { courseKey, loadCourse } from '../src/neural/courseProgress';

describe('8-6 perceptron learning', () => {
  it('splits the synthetic samples into balanced disjoint sets', () => {
    expect(new Set([...trainingSet,...heldOut].map(s => s.bits)).size).toBe(20);
    for (const set of [trainingSet, heldOut]) {
      expect(set.filter(x => x.digit === 3)).toHaveLength(set.length / 2);
      for (const x of set) expect(x.bits).toMatch(/^[01]{15}$/);
    }
  });
  it('updates active black pixels and the threshold on mistakes, leaves correct cases alone', () => {
    const model = freshTraining([2]);
    expect(step(model)).toMatchObject({ predicted:5, delta:-1, before:0, changed:[5] });
    expect(step(model)).toMatchObject({ predicted:3, delta:1, before:1, changed:[3] });
    const saved = structuredClone(model.network);
    expect(step(model).delta).toBe(0);
    expect(model.network).toEqual(saved);
    expect(assessTraining(model).passed).toBe(false);
  });
  it('train and test calls do not modify the model or each other', () => {
    const {model, history} = trace([2,3], 12);
    const snapshot = structuredClone(model);
    expect(history).toEqual([6,12]);
    expect(assessTraining(model)).toMatchObject({passed:true, train:{count:12},test:{count:8}});
    expect(observe(model,[...heldOut].reverse()).count).toBe(8);
    expect(model).toEqual(snapshot);
  });
  it('cannot learn from any input mask lacking the second row', () => {
    for (let mask=1; mask<32; mask++) {
      const rows = [1,2,3,4,5].filter(n => mask & (1 << (n-1)));
      const {model, history} = trace(rows, maxSteps);
      if (!rows.includes(2)) {
        expect(history.every(n => n === 6)).toBe(true);
        expect(assessTraining(model).test.count).toBe(4);
      }
      expect(() => step(model)).toThrow();
    }
  });
  it('rejects invalid masks, forged weights, early completion and unbounded training', () => {
    const {model} = trace([2],12);
    expect(verifyTraining(model,true)).toBe(true);
    for (const rows of [[],[1,1],[3,2],[1,6],[-1],[1.3]]) expect(verifyTraining({...model,rows} as typeof model,false)).toBe(false);
    expect(verifyTraining(trace([2],2).model,true)).toBe(false);
    expect(verifyTraining({...model,steps:Infinity} as typeof model,false)).toBe(false);
    const forged = structuredClone(model);
    forged.network.neurons[0].pins[3].weight = 2;
    const key = courseKey('train','proof');
    const draft = courseKey('train','draft');
    const data = loadCourse(k => k === key ? JSON.stringify(forged) : k === draft ? JSON.stringify(model) : null);
    expect(data.course.train.draft).toEqual(model);
    expect(data.invalid).toEqual([key]);
  });
});
