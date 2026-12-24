import type { Frame, Neuron } from './network';

export function Calculation({ neuron, frame }: { neuron?: Neuron; frame: Frame }) {
  if (!neuron) return <section className="nl-math"><h2>当前计算</h2><p>添加神经元后可以观察它的计算过程。</p></section>;
  const result = frame.readings.get(neuron.id)!;
  const terms = neuron.pins.map(({ source, weight }) => {
    const value = source && frame.values.get(source);
    return (value ?? '?') + ' × ' + (weight < 0 ? '(' + weight + ')' : weight);
  });
  return <section className="nl-math" aria-live="polite">
    <h2>{neuron.id} 的计算过程</h2>
    <div className="nl-expression">{terms.join(' + ')} = <b>{result.sum ?? '—'}</b></div>
    {result.value === null ? <p className="nl-warning">输入未接通，请检查本节点和上游连线。</p> :
      <p>加权和 <b>{result.sum}</b> {result.value ? '≥' : '<'} 阈值 <b>{neuron.threshold}</b>，输出 <strong>{result.value}</strong></p>}
  </section>;
}
