import { useEffect, useMemo, useState } from 'react';
import { Pause, Play, StepForward } from 'lucide-react';
import { assessTraining, freshTraining, heldOut, maxSteps, observe, trace, trainingSet, type Training } from './training';
import { Pixels, Success, useDesign, VisionTools, type TaskProps } from './VisionTools';
import './training.css';

const hints = [
  '第 3 行在两类图案里都是横线。看到的信息完全相同时，神经元只能给出同一个答案。',
  '对照两张样图。3 在第二行靠右有一笔，5 靠左有一笔。把这一行也勾上。',
  '只勾第 2 行，点击“训练一轮”，再测试 8 张新图。也可以保留第 3 行。',
];
const perRound = trainingSet.length;
const signed = (value: number) => value > 0 ? '+' + value : String(value).replace('-', '−');

export function TrainingBoard(props: TaskProps<'train'>) {
  const design = useDesign(props, () => freshTraining());
  const model = design.current as Training;
  const [running, setRunning] = useState(false);
  const [checked, setChecked] = useState<Training>();
  const detail = useMemo(() => trace(model.rows, model.steps), [model]);
  const train = useMemo(() => observe(model, trainingSet), [model]);
  const result = checked === model || design.solved ? assessTraining(model) : null;
  const { last, history } = detail;
  const rounds = Math.floor(model.steps / perRound);
  const cell = model.network.neurons[0];
  const selected = model.rows;
  const done = model.steps === maxSteps;
  const learned = rounds > 0 && model.steps % perRound === 0 && train.count === perRound;
  const sample = last?.sample ?? trainingSet[0];
  const stop = () => setRunning(false);
  useEffect(() => {
    if (!running || done || learned) { setRunning(false); return; }
    const id = window.setTimeout(() => design.change(trace(selected, model.steps + 1).model), 220);
    return () => window.clearTimeout(id);
  }, [model, running, done, learned]);
  function advance(n: number) {
    stop();
    design.change(trace(selected, Math.min(maxSteps, model.steps+n)).model);
  }
  function choose(row: number) {
    stop();
    const rows = selected.includes(row) ? selected.filter(r => r !== row) : [...selected,row].sort();
    if (rows.length) design.change(freshTraining(rows));
  }
  function check() {
    stop();
    setChecked(model);
    if (assessTraining(model).passed) design.save();
  }
  return <div className="nv-body nt-body">
    <div onClickCapture={stop}>
      <VisionTools design={design} hints={hints} check={check} testLabel="测试 8 张新图"
        goal="选择神经元能看到的行，让它自动学习区分 3 和 5。至少训练一轮，训练图和新图全部认对就能过关。">
        <h2>从错误中学习</h2>
      </VisionTools>
    </div>
    {design.solved ? <Success reason="12 张训练图和 8 张新图全部正确，测试图没有参与调参。"
      next="进入 8-7" onNext={() => props.navigate('layers')}/>
    : result && <div className="nc-result nc-miss" role="status">
      <strong>新图 {result.test.count} / {heldOut.length}</strong>
      <span>{rounds === 0 ? '先完成一轮训练，再测试。' : !selected.includes(2)
        ? '这两类图在所选行里看起来一样。比较第二行的笔画。' : '还有图片识别错误，试着缩小观察范围或继续训练。'}</span>
    </div>}
    <div className="nt-controls">
      <button onClick={() => advance(1)} disabled={done || running}><StepForward size={15}/>训练一步</button>
      <button onClick={() => advance(perRound - model.steps % perRound)} disabled={done || running}>训练一轮</button>
      <button className="nt-primary" disabled={!running && (done || learned)} onClick={() => setRunning(!running)}>
        {running ? <Pause size={15}/> : <Play size={15}/>}{running ? '暂停训练' : '连续训练'}
      </button>
      <span data-testid="steps">已训练 {rounds} 轮 · {model.steps} 步</span>
      <small>{learned ? '训练图已全部认对，试试新图。' : done ? '已到 12 轮上限，请重新选行。' : '每轮 12 张，自动训练最多 12 轮。'}</small>
    </div>
    <div className="nt-panels">
      <section>
        <h2>选择输入行</h2>
        <p>勾选有用的笔画。换行会从头训练，可撤销。</p>
        <div className="nt-pair">
          <span/><b>数字 3</b><b>数字 5</b>
          {[1,2,3,4,5].map(row => <div key={row} className={selected.includes(row) ? 'nt-on' : ''}>
            <label><input type="checkbox" checked={selected.includes(row)} disabled={selected.length === 1 && selected[0] === row}
              onChange={() => choose(row)}/>第 {row} 行</label>
            {trainingSet.slice(0,2).map(s => <Pixels key={s.digit} bits={s.bits.slice(row*3-3, row*3)}/>)}
          </div>)}
        </div>
        <p className="nt-note">输出 0 代表数字 3，输出 1 代表数字 5。</p>
      </section>
      <section>
        <h2>{last ? '最近一步' : '第一张训练图'}</h2>
        <p>选中行的黑格参与计算。彩色格显示非零权重。</p>
        <div className="nt-update">
          <div><b>输入 {sample.digit}</b><Pixels bits={sample.bits}/></div>
          <div><b>更新后的权重</b><div className="nv-pixels">
            {cell.pins.map(({weight},i) => <span key={i} className={(!selected.includes(Math.floor(i/3)+1) ? 'nt-hidden'
              : weight > 0 ? 'nt-positive' : weight < 0 ? 'nt-negative' : '') + (last?.changed.includes(i) ? ' nt-changed' : '')}>
              {selected.includes(Math.floor(i/3)+1) ? signed(weight) : '·'}
            </span>)}
          </div></div>
        </div>
        <div className="nt-note" data-testid="update">
          {last ? <><b>猜成 {last.predicted}，答案是 {last.sample.digit}</b>
            <div>原加权和 {last.sum} {last.sum >= last.before ? '≥' : '<'} 原阈值 {last.before}</div>
            <div>{last.delta === 0 ? '猜对了，参数不变。' :
              '选中行的黑格权重各 ' + signed(last.delta) + '，阈值从 ' + last.before + ' 变为 ' + cell.threshold + '。'}</div>
          </> : '权重和阈值都从 0 开始。点击“训练一步”看看发生了什么。'}
        </div>
      </section>
      <section>
        <h2>训练表现</h2><p>每轮结束后，用当前参数重新判断训练图。</p>
        <div className="nt-count"><strong>{train.count} / {perRound}</strong><span>当前认对的训练图</span></div>
        <div className="nt-plot" aria-label="每轮训练正确数">
          {history.map((n,i) => <div key={i}><b>{n}</b><i style={{height: (n / perRound * 112) + 'px'}}/><small>{i || '初始'}</small></div>)}
        </div>
        <p className="nt-note">{selected.includes(2) ? '观察左右两笔的权重。正数让结果偏向 5，负数让结果偏向 3。' :
          '试想一下，仅凭勾选的行，你能分清这两个数字吗？'}</p>
      </section>
    </div>
    {result && <section className="nt-results">
      <h2>新图测试　{result.test.count} / {heldOut.length}</h2>
      <div>{result.test.samples.map((s,i) => <div key={i} className={s.correct ? 'nt-positive' : 'nt-negative'}>
        <Pixels bits={s.bits}/><b>{s.digit} → {s.predicted}</b><small>{s.correct ? '正确' : '误判'}</small>
      </div>)}</div>
    </section>}
    <div className="nv-how"><b>神经元怎么学习</b>
      <p>把 3 错认成 5 时，减小参与计算的黑格权重并提高阈值。反过来就增加权重并降低阈值。猜对时保持不变。</p>
    </div>
  </div>;
}
