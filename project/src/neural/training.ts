import { glyphs } from './digits';
import { pixelIds, pixelInputs } from './detectors';
import type { Diagram } from './labModel';
import { compileNetwork } from './network';

export type Training = Diagram & { rows: number[]; steps: number };
export type Example = { digit: 3 | 5; bits: string };
const examples = (changes: number[]): Example[] => changes.flatMap(index => ([3,5] as const).map(digit => {
  const bits = Array.from(glyphs[digit]);
  if (index >= 0) bits[index] = bits[index] === '1' ? '0' : '1';
  return { digit, bits: bits.join('') };
}));
// Both classes receive identical perturbations, away from their distinguishing row.
export const trainingSet = examples([-1,0,2,12,14,9]);
export const heldOut = examples([1,10,11,13]);
export const maxSteps = trainingSet.length * 12;
export function freshTraining(rows = [3]): Training {
  const inputs = pixelIds(15);
  return { rows, steps: 0, positions: {}, network: {
    inputs, neurons: [{ id: 'F', threshold: 0, pins: inputs.map(source => ({ source, weight: 0 })) }],
    outputs: [{ id: 'Y', source: 'F' }],
  } };
}
export function observe(model: Training, batch: Example[]) {
  const calculate = compileNetwork(model.network);
  const samples = batch.map(example => {
    const frame = calculate(pixelInputs(example.bits));
    const predicted = frame.outputs.Y === 1 ? 5 : 3;
    return { ...example, predicted, correct: predicted === example.digit, sum: frame.readings.get('F')!.sum! };
  });
  return { samples, count: samples.filter(s => s.correct).length };
}
export function step(model: Training) {
  if (model.steps >= maxSteps) throw new Error('已达到本次训练上限。');
  const sample = trainingSet[model.steps % trainingSet.length];
  const cell = model.network.neurons[0];
  const before = cell.threshold;
  const sum = cell.pins.reduce((s,pin,i) => s + Number(sample.bits[i]) * pin.weight, 0);
  const actual = Number(sum >= before);
  const delta = Number(sample.digit === 5) - actual;
  const changed: number[] = [];
  if (delta) {
    cell.pins.forEach((pin,i) => {
      if (model.rows.includes(Math.floor(i / 3) + 1) && sample.bits[i] === '1') {
        pin.weight += delta;
        changed.push(i);
      }
    });
    cell.threshold -= delta;
  }
  model.steps++;
  return { sample, before, sum, predicted: actual ? 5 : 3, delta, changed };
}
// Replaying the small, deterministic sequence keeps saves verifiable and
// reconstructs the trace without persisting derived scores or answer labels.
export function trace(rows: number[], steps: number) {
  const model = freshTraining(rows);
  const history = [observe(model, trainingSet).count];
  let last: ReturnType<typeof step> | undefined;
  for (let i = 0; i < steps; i++) {
    last = step(model);
    if (model.steps % trainingSet.length === 0) history.push(observe(model, trainingSet).count);
  }
  return { model, history, last };
}
export function assessTraining(model: Training) {
  const train = observe(model, trainingSet);
  const test = observe(model, heldOut);
  return { train, test, passed: model.steps >= trainingSet.length &&
    train.count === trainingSet.length && test.count === heldOut.length };
}
export function verifyTraining(d: Diagram, proof: boolean) {
  const model = d as Training;
  const { rows, steps } = model;
  if (!Array.isArray(rows) || !rows.length || rows.length > 5 ||
      rows.some((n,i) => !Number.isInteger(n) || n < 1 || n > 5 || (i > 0 && rows[i-1] >= n)) ||
      !Number.isInteger(steps) || steps < 0 || steps > maxSteps) return false;
  const expected = trace(rows,steps).model;
  if (JSON.stringify(model.network) !== JSON.stringify(expected.network)) return false;
  return !proof || assessTraining(expected).passed;
}
