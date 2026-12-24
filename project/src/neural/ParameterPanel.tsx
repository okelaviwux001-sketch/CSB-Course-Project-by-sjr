import { useState, type Dispatch } from 'react';
import { Minus, Plus, SlidersHorizontal, Trash2, Unplug, X } from 'lucide-react';
import { MAX_PINS, validParameter, type Network, type Neuron } from './network';
import { connectPin, neuronById, removeNeuron, type Edit } from './labModel';

function NumberField({ label, value, change, finish }: {
  label: string; value: number; change: (n: number) => void; finish: () => void;
}) {
  // Partial strings such as "-" stay local until they represent a valid number.
  const [draft, setDraft] = useState<string | null>(null);
  const parse = (s: string) => /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(s) && validParameter(Number(s));
  const invalid = draft !== null && !parse(draft);
  function step(amount: number) {
    const n = Math.round((value + amount) * 10000) / 10000;
    if (validParameter(n)) { change(n); finish(); }
  }
  return <div className="nl-field-block">
    <div className="nl-field">
      <button aria-label={label + ' 减一'} disabled={value - 1 < -10000} onClick={() => step(-1)}><Minus size={14}/></button>
      <input type="text" inputMode="decimal" aria-label={label} value={draft ?? String(value)}
        aria-invalid={invalid} maxLength={18} autoComplete="off" spellCheck={false}
        onFocus={e => e.target.select()}
        onChange={e => {
          const raw = e.target.value;
          setDraft(raw);
          if (parse(raw) && Number(raw) !== value) change(Number(raw));
        }}
        onBlur={() => { setDraft(null); finish(); }}
        onKeyDown={e => {
          if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur();
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault(); setDraft(null); step(e.key === 'ArrowUp' ? 1 : -1);
          }
        }}/>
      <button aria-label={label + ' 加一'} disabled={value + 1 > 10000} onClick={() => step(1)}><Plus size={14}/></button>
    </div>
    {invalid && <small role="alert">请输入 ±10000 以内的数，最多 4 位小数。离开后恢复上次有效值。</small>}
  </div>;
}

type Props = { network: Network; neuron?: Neuron; dispatch: Dispatch<Edit>; singleNeuron?: boolean };
export function ParameterPanel({ network, neuron, dispatch, singleNeuron = false }: Props) {
  const sources = [...network.inputs, ...network.neurons.map(n => n.id)];
  const selector = (target: string, pin: number, value: string | null) => {
    const name = target === 'Y' ? '输出 Y 的来源' : target + ' 输入 ' + (pin + 1) + ' 的来源';
    return <select aria-label={name} value={value ?? ''} onChange={e => {
      const source = e.target.value || null;
      dispatch({ type: 'change', apply: d => connectPin(d, target, pin, source) });
    }}>
      <option value="">未接线</option>
      {sources.filter(id => id !== target).map(id => <option key={id}>{id}</option>)}
    </select>;
  };
  function parameter(node: Neuron, i?: number) {
    const label = i === undefined ? '阈值' : '权重 ' + (i + 1);
    return <NumberField label={label} value={i === undefined ? node.threshold : node.pins[i].weight}
      finish={() => dispatch({ type: 'finish' })}
      change={value => dispatch({ type: 'change', group: node.id + label, apply: d => {
        const n = neuronById(d, node.id);
        if (i === undefined) n.threshold = value;
        else n.pins[i].weight = value;
      } })}/>;
  }
  return <aside className="nl-inspector" aria-label="参数编辑">
    <div className="nl-inspector-heading"><SlidersHorizontal size={17}/><h2>参数设置</h2></div>
    {neuron ? <section className="nl-settings" key={neuron.id}>
      <div className="nl-pick">
        <label htmlFor="nl-select">选中神经元</label>
        <select id="nl-select" value={neuron.id} onChange={e => dispatch({ type: 'select', id: e.target.value })}>
          {network.neurons.map(n => <option key={n.id}>{n.id}</option>)}
        </select>
        {!singleNeuron && <button className="nl-remove" title="删除神经元" aria-label={'删除神经元 ' + neuron.id}
          onClick={() => dispatch({ type: 'change', apply: d => removeNeuron(d, neuron.id) })}><Trash2 size={16}/></button>}
      </div>
      <div className="nl-grid nl-labels"><span>输入来源</span><span>权重 w</span></div>
      {neuron.pins.map((p, i) => <div className="nl-grid" key={i}>
        {selector(neuron.id, i, p.source)}
        {parameter(neuron, i)}
        <button aria-label={'删除输入端 ' + (i + 1)} className="nl-remove" title="删除输入端"
          disabled={neuron.pins.length === 1}
          onClick={() => dispatch({ type: 'change', apply: d => { neuronById(d, neuron.id).pins.splice(i, 1); } })}>
          <X size={15}/></button>
      </div>)}
      <button className="nl-add-pin" disabled={neuron.pins.length >= MAX_PINS}
        onClick={() => dispatch({ type: 'change', apply: d => { neuronById(d, neuron.id).pins.push({ source: null, weight: 1 }); } })}>
        <Plus size={15}/>添加输入端
      </button>
      <div className="nl-grid nl-threshold"><b>阈值 T</b>{parameter(neuron)}</div>
      <p>每个输入乘以权重后相加。加权和达到阈值，神经元就输出 1，否则输出 0。</p>
    </section> : <p className="nl-settings">点击“添加神经元”，再从这里连接输入、设置参数。</p>}
    <section className="nl-routing">
      <div className="nl-pick"><label>输出 Y 的来源</label>{selector('Y', 0, network.outputs[0].source)}</div>
    </section>
    <section className="nl-guide">
      <h3><Unplug size={16}/>如何连线</h3>
      <p>从节点右端拖到另一个节点的左端，或在上方选择来源。双击连线即可断开。</p>
    </section>
  </aside>;
}
