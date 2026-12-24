import { useEffect, useMemo, useReducer, useState } from 'react';
import { ArrowLeft, Check, CircleAlert, Plus, Redo2, RotateCcw, Undo2, X, Network as NetworkIcon } from 'lucide-react';
import { compileNetwork, MAX_NEURONS } from './network';
import { LAB_KEY, addNeuron, editor, initialDiagram, readDiagram, reduceEditor, samples } from './labModel';
import { NetworkCanvas } from './NetworkCanvas';
import { ParameterPanel } from './ParameterPanel';
import { Calculation } from './Calculation';
import './neural.css';

function load() {
  try { return { diagram: readDiagram(localStorage.getItem(LAB_KEY)), blocked: false }; }
  catch { return { diagram: initialDiagram(), blocked: true }; }
}
export default function NeuronLab() {
  const [initial] = useState(load);
  const [state, dispatch] = useReducer(reduceEditor, initial.diagram, editor);
  const [saved, setSaved] = useState(!initial.blocked);
  const [sample, setSample] = useState(2);
  const [fitKey, setFitKey] = useState(0);
  const { diagram, selected } = state;
  const { network } = diagram;
  const neuron = network.neurons.find(n => n.id === selected);
  const frames = useMemo(() => samples.map(compileNetwork(network)), [network]);
  const frame = frames[sample];
  useEffect(() => {
    document.title = '神经元实验台 | 逻辑工坊';
  }, []);
  useEffect(() => {
    if (initial.blocked) return;
    try { localStorage.setItem(LAB_KEY, JSON.stringify(diagram)); setSaved(true); }
    catch { setSaved(false); }
  }, [diagram, initial]);
  const toggle = (id: string) => setSample(i => i ^ (id === 'A' ? 2 : 1));
  const warning = state.error || (!saved ? '实验草稿无法读写。本次修改仅在当前页面有效。' : '');
  return <main className="nl-lab">
    <header className="nl-header">
      <a href="./"><ArrowLeft size={17}/>返回工坊</a>
      <h1><NetworkIcon size={20}/>神经元实验台</h1>
      <span className="nl-status">{saved && <><Check size={15}/>草稿已保存</>}</span>
    </header>
    <div className="nl-body">
      <section className="nl-board">
        <div className="nl-tools">
          <button className="nl-primary" onClick={() => dispatch({ type: 'change', apply: addNeuron })}
            disabled={network.neurons.length >= MAX_NEURONS}><Plus size={17}/>添加神经元</button>
          <button title="撤销" aria-label="撤销" disabled={!state.past.length} onClick={() => dispatch({ type: 'undo' })}><Undo2 size={17}/></button>
          <button title="重做" aria-label="重做" disabled={!state.future.length} onClick={() => dispatch({ type: 'redo' })}><Redo2 size={17}/></button>
          <button className="nl-reset" title="恢复示例，可撤销" onClick={() => {
            dispatch({ type: 'reset' }); setSample(2); setFitKey(k => k + 1);
          }}><RotateCcw size={15}/>恢复示例</button>
        </div>
        {warning && <div role="alert" className="nl-alert"><CircleAlert size={16}/>{warning}
          {state.error && <button aria-label="关闭提示" onClick={() => dispatch({ type: 'clearError' })}><X size={16}/></button>}
        </div>}
        <NetworkCanvas diagram={diagram} frame={frame} selected={selected} dispatch={dispatch} toggle={toggle} fitKey={fitKey}/>
        <div className="nl-readout">
          <div className="nl-cases">
            <h2>输入与输出 <small>点击切换 A、B</small></h2>
            <div className="nl-cases-list">
              {samples.map(({ A, B }, i) => <button key={i} aria-label={'输入 A=' + A + ' B=' + B}
                aria-pressed={i === sample} onClick={() => setSample(i)}>
                <span>A{A} B{B}</span><b>Y = {frames[i].outputs.Y ?? '—'}</b>
              </button>)}
            </div>
          </div>
          <Calculation neuron={neuron} frame={frame}/>
        </div>
      </section>
      <ParameterPanel network={network} neuron={neuron} dispatch={dispatch}/>
    </div>
  </main>;
}
