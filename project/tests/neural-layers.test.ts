import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { expect, describe, it } from 'vitest';
import { parseSamples } from '../src/neural/handwriting';
import { courseKey, loadCourse, unlocked } from '../src/neural/courseProgress';
import { forward, initialize, makeLayer, newPlan, parameters, shapeError, validPlan, type Plan } from '../src/neural/layers';

const file = (suffix: string) => readFileSync('src/neural/data/optdigits.' + suffix,'utf8');
const train = file('tra');
const test = file('tes');
const plan = (width = 16): Plan => ({ layers: [
  {kind:'input',width:64}, {kind:'hidden',width}, {kind:'output',width:10},
] });
describe('UCI optical handwritten digits', () => {
  it('preserves the exact source files and writer-independent split', () => {
    const digest = (s: string) => createHash('sha256').update(s).digest('hex');
    expect(digest(train)).toBe('e1b683cc211604fe8fd8c4417e6a69f31380e0c61d4af22e93cc21e9257ffedd');
    expect(digest(test)).toBe('6ebb3d2fee246a4e99363262ddf8a00a3c41bee6014c373ed9d9216ba7f651b8');
    const images = new Set(train.trim().split('\n').map(row => row.slice(0,row.lastIndexOf(','))));
    expect(test.trim().split('\n').some(row => images.has(row.slice(0,row.lastIndexOf(','))))).toBe(false);
  });
  it('separates labels, normalizes each of 64 inputs, evaluates every real image', () => {
    const a = parseSamples(train,'train'), b = parseSamples(test,'test');
    expect(a).toHaveLength(3823);
    expect(b).toHaveLength(1797);
    const source = train.split('\n')[0].split(',').map(Number);
    expect(a[0].label).toBe(source[64]);
    expect(a[0].pixels).toEqual(source.slice(0,64).map(n=>n/16));
    const network = initialize(plan());
    for (const item of [...a,...b]) {
      const {scores,hidden} = forward(network,item.pixels);
      if (hidden.length !== 16 || scores.length !== 10 ||
        !scores.every(x=>x>=0 && x<=1) || Math.abs(scores.reduce((s,x)=>s+x,0) - 1)>1e-9)
        throw Error('invalid forward pass');
    }
  });
  it('rejects missing rows, out-of-range intensities, labels, and malformed columns', () => {
    expect(()=>parseSamples(train,'test')).toThrow('数量');
    for (const s of ['17','-1','','1.2','NaN']) expect(()=>parseSamples(test.replace(/^[^,]*/,s),'test')).toThrow();
    expect(()=>parseSamples(test.replace(/,\d\n/,',10\n'),'test')).toThrow();
    expect(()=>parseSamples(test.replace(/,\d\n/,'\n'),'test')).toThrow();
    expect(()=>parseSamples(test.replace(/,\d\n/,(s)=> s === ',1\n' ? ',2\n' : ',1\n'),'test')).toThrow('类别');
  });
});
describe('8-7 whole-layer assembly', () => {
  it('distinguishes unfinished drafts from complete valid plans', () => {
    const empty = newPlan();
    expect(validPlan(empty,false)).toBe(true);
    expect(validPlan(empty,true)).toBe(false);
    const p = {layers: [makeLayer('input'),makeLayer('hidden'),makeLayer('output')]};
    expect(shapeError(p)).toContain('64');
    p.layers[0].width = 64;
    expect(shapeError(p)).toContain('10');
    p.layers[2].width = 10;
    expect(validPlan(p,true)).toBe(true);
    p.layers.reverse();
    expect(shapeError(p)).toContain('顺序');
    expect(validPlan(p,false)).toBe(true);
    expect(()=>initialize(p)).toThrow();
  });
  it('validates record types, allowed widths, layer uniqueness and progress gates', () => {
    const p=plan();
    p.layers[1]=p.layers[0];
    for (const item of [p, plan(10000), plan(1.5), {}, {layers:[null]}, {layers:[{kind:'a',width:8}]}])
      expect(validPlan(item as Plan,false)).toBe(false);
    const proof=courseKey('layers','proof'), draft=courseKey('layers','draft');
    const state = loadCourse(key=>key===proof ? JSON.stringify(plan(99)) : key===draft ? JSON.stringify(plan()) : null);
    expect(state.invalid).toEqual([proof]);
    expect(state.course.layers.draft).toEqual(plan());
    expect(unlocked(state.course,'layers')).toBe(false);
  });
  it('matches the independent count of weights and biases for every width', () => {
    for (const n of [8,16,32]) {
      const net = initialize(plan(n));
      expect(parameters(net)).toBe(65*n+10*(n+1));
      expect(net.hidden.weights.every(row=>row.length===64)).toBe(true);
      expect(net.output.weights.every(row=>row.length===n)).toBe(true);
      expect(initialize(plan(n))).toEqual(net);
    }
  });
  it('has real ReLU and stable Softmax outputs and cannot take the answer as input', () => {
    const net = initialize(plan(8));
    net.hidden.biases[0] = -1;
    net.output.biases.fill(1000);
    net.output.biases[2] += Math.log(9);
    const zeros=Array(64).fill(0);
    const {hidden,scores} = forward(net,zeros);
    expect(hidden).toEqual(Array(8).fill(0));
    expect(scores[2]).toBeCloseTo(.5);
    expect(()=>forward(net,[...zeros,1])).toThrow();
    zeros[0] = NaN;
    expect(()=>forward(net,zeros)).toThrow();
  });
});
