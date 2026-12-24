import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseSamples } from '../src/neural/handwriting';
import { epoch, newModel, evaluate, verifyModel, PASS } from '../src/neural/recognition';
import { raster } from '../src/neural/ink';
import { forward, type Plan } from '../src/neural/layers';

const plan = (n:number):Plan => ({layers:[{kind:'input',width:64},{kind:'hidden',width:n},{kind:'output',width:10}]});
const train = parseSamples(readFileSync('src/neural/data/optdigits.tra','utf8'),'train');
const test = parseSamples(readFileSync('src/neural/data/optdigits.tes','utf8'),'test');
describe('8-7 training on independent UCI splits', () => {
  it.each([8,16,32])('trains width %i for ten rounds and evaluates the fixed model', width => {
    let state = newModel(plan(width));
    const initial = evaluate(state.model,test).summary.correct;
    for (let i=0;i<10;i++) state = epoch(state,train);
    const snapshot = structuredClone(state);
    const {summary, misses} = evaluate(state.model,test);
    console.log(JSON.stringify({width, epochs:10, initial, train:Math.round(state.history[9]*train.length),
      test:summary.correct, errors:misses.length, total:test.length, byClass:summary.byClass}));
    expect(state).toEqual(snapshot);
    expect(summary.correct+misses.length).toBe(test.length);
    expect(summary.correct/test.length).toBeGreaterThanOrEqual(PASS);
    expect(summary.correct).toBeGreaterThan(initial);
    const proof = {...state,evaluation:summary,tried:true};
    expect(verifyModel(state,true)).toBe(false);
    expect(verifyModel({...proof,tried:false},true)).toBe(false);
    expect(verifyModel(proof,true)).toBe(true);
    proof.model.hidden.weights[0][0]=NaN;
    expect(verifyModel(proof,false)).toBe(false);
  }, 30000);
  it('resumes deterministically, never mutates a checkpoint, drops outdated scores',()=>{
    const subset=train.slice(0,71);
    const a=newModel(plan(8));
    const frozen=structuredClone(a);
    const b=epoch(a,subset);
    expect(a).toEqual(frozen);
    expect(epoch({...b,tried:true,evaluation:evaluate(b.model,test).summary},subset)).toEqual(epoch(JSON.parse(JSON.stringify(b)),subset));
    expect(forward(a.model,subset[0].pixels)).not.toEqual(forward(b.model,subset[0].pixels));
    expect(verifyModel({...b,width:16},false)).toBe(false);
  });
});
describe('handwriting preprocessing',()=>{
  it('rejects empty and nearly stationary strokes',()=>{
    expect(raster([])).toBeNull();
    expect(raster([[{x:100,y:100},{x:101,y:102}]])).toBeNull();
  });
  it('preserves stroke gaps, fills sparse segments and normalizes position and size',()=>{
    const strokes=[[{x:10,y:20},{x:10,y:120}],[{x:85,y:20},{x:85,y:120}]];
    const image=raster(strokes)!;
    expect(image).toEqual(raster(strokes.map(stroke=>stroke.map(({x,y})=>({x:x*2+17,y:y*2+1})))));
    expect(image).toHaveLength(64);
    for (let row=0;row<8;row++) {
      expect(image[row*8+3]).toBe(0);
      expect(image[row*8+1]).toBeGreaterThan(0);
    }
    expect(image.every(x=>x>=0&&x<=1)).toBe(true);
  });
});
