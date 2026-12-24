import { forward, initialize, type Classifier, type Dense, type Plan, widths } from './layers';
import type { HandSample } from './handwriting';

export const PASS = .90;
export const LIMIT = 40;
export type ModelState = {
  width: number; model: Classifier; history: number[];
  evaluation?: { correct: number; byClass: number[]; attempts: number[] };
  tried?: boolean;
};
export const newModel = (plan: Plan): ModelState =>
  ({width: plan.layers[1].width, model: initialize(plan), history: []});
export const percent = (n: number) => (100*n).toFixed(1) + '%';
export function best(scores: number[]) { return scores.indexOf(Math.max(...scores)); }

export function evaluate(model: Classifier, data: HandSample[]) {
  const byClass = Array<number>(10).fill(0), attempts = Array<number>(10).fill(0);
  const misses: {index:number; predicted:number}[] = [];
  data.forEach(({pixels,label}, index) => {
    const predicted = best(forward(model,pixels).scores);
    attempts[label]++;
    if (predicted === label) byClass[label]++;
    else misses.push({ index,predicted });
  });
  return { summary: { correct: data.length - misses.length, byClass, attempts }, misses };
}

function zero(layer: Dense): Dense {
  return { weights:layer.weights.map(row=>row.map(()=>0)), biases:layer.biases.map(()=>0) };
}
function apply(layer: Dense, delta: Dense, rate: number) {
  for (let i=0;i<layer.weights.length;i++) {
    const row = layer.weights[i], grad = delta.weights[i];
    layer.biases[i] -= rate*delta.biases[i];
    for (let j=0;j<row.length;j++) row[j] -= rate*grad[j];
  }
}

// Deterministic shuffling makes a resumed run identical to uninterrupted training.
// Mini-batch SGD uses cross-entropy and the derivative of ReLU. The test set
// never enters this function or the worker that calls it.
export function epoch(state: ModelState, data: HandSample[]): ModelState {
  if (!data.length || state.history.length>=LIMIT) throw new Error('无法继续训练。');
  const model = structuredClone(state.model);
  const {hidden,output} = model;
  const order = data.map((_,i)=>i);
  let seed = 128077 + state.history.length;
  for (let i=order.length-1;i>0;i--) {
    seed = (Math.imul(seed,1664525)+1013904223)>>>0;
    const j = Math.floor(seed/4294967296*(i+1));
    [order[i],order[j]] = [order[j],order[i]];
  }
  const batch = 32;
  const rate = .18 / (1 + .065*state.history.length);
  for (let start=0;start<data.length;start+=batch) {
    const end = Math.min(start+batch,data.length);
    const dh = zero(hidden), dout = zero(output);
    for (let k=start;k<end;k++) {
      const {pixels,label} = data[order[k]];
      const {hidden:h,scores} = forward(model,pixels);
      const grad = Array<number>(h.length).fill(0);
      for (let c=0;c<10;c++) {
        const d = scores[c] - Number(c===label);
        dout.biases[c] += d;
        for (let m=0;m<h.length;m++) {
          dout.weights[c][m] += d*h[m];
          grad[m] += d*output.weights[c][m];
        }
      }
      for (let m=0;m<h.length;m++) if (h[m]>0) {
        dh.biases[m] += grad[m];
        for (let j=0;j<pixels.length;j++) dh.weights[m][j] += grad[m]*pixels[j];
      }
    }
    apply(hidden,dh,rate/(end-start));
    apply(output,dout,rate/(end-start));
  }
  const score = evaluate(model,data).summary.correct/data.length;
  return { model, width:state.width, history:[...state.history,score] };
}

function validDense(layer: Dense, rows: number, cols: number) {
  const vector = (v: number[],size:number) => Array.isArray(v) && v.length===size &&
    v.every(x=>Number.isFinite(x) && Math.abs(x)<1000);
  return layer && vector(layer.biases,rows) && Array.isArray(layer.weights) &&
    layer.weights.length===rows && layer.weights.every(w=>vector(w,cols));
}
export function verifyModel(state: ModelState, proof: boolean) {
  if (!state || !widths.hidden.includes(state.width) || !state.model ||
      !validDense(state.model.hidden,state.width,64) || !validDense(state.model.output,10,state.width) ||
      !Array.isArray(state.history) || state.history.length>LIMIT ||
      state.history.some(n=>!Number.isFinite(n)||n<0||n>1)) return false;
  const e = state.evaluation;
  if (!e) return !proof && !state.tried;
  const totals = [178,182,177,183,181,182,181,179,174,180];
  if (!state.history.length || !Array.isArray(e.attempts) || !Array.isArray(e.byClass) ||
    e.attempts.length!==10 || e.byClass.length!==10 || totals.some((count,i)=>e.attempts[i]!==count ||
      !Number.isInteger(e.byClass[i]) || e.byClass[i]<0 || e.byClass[i]>count) ||
    e.byClass.reduce((s,n)=>s+n,0)!==e.correct) return false;
  return !proof || (state.tried===true && e.correct/1797>=PASS);
}
