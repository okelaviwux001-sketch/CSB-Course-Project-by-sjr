import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, ChevronLeft, ChevronRight, Plus, X } from 'lucide-react';
import type { Course, Entry } from './courseProgress';
import { loadSamples, sizes, type HandSample, type Split } from './handwriting';
import { forward, initialize, kinds, layerNames, makeLayer, newPlan, parameters, shapeError, widths, type Plan } from './layers';
import { useHistory, VisionTools } from './VisionTools';
import './layers.css';

const hints = [
  '一张图有 8 行，每行 8 个灰度值。输入层需要给每个像素留一个位置。',
  '隐藏层把像素组合成特征。增加神经元会增加需要学习的权重和偏置。',
  '按输入层、隐藏层、输出层的顺序添加。可选 64 → 16 → 10，再点“检查并试算”。',
];
type Data = Record<Split, HandSample[]>;
export function useHandwriting() {
  const [attempt,setAttempt] = useState(0);
  const [data,setData] = useState<Data>();
  const [error,setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    Promise.all([loadSamples('train', signal), loadSamples('test', signal)])
      .then(([train,test]) => { if (!signal.aborted) setData({train,test}); })
      .catch(reason => {
        if (!signal.aborted) setError('无法加载本机样本。' + (reason instanceof Error ? reason.message : '请重试。'));
      });
    return () => controller.abort();
  }, [attempt]);
  return { data,error,retry: () => {setError('');setAttempt(attempt+1);} };
}

export function LayerBoard({record,remember,next,demo=false}: {
  demo?:boolean;
  next: () => void;
  record: Course['layers']; remember: (kind: Entry, plan: Plan) => void;
}) {
  const design = useHistory(record,newPlan,remember);
  const plan = design.current;
  const {layers} = plan;
  const {data,error,retry} = useHandwriting();
  const [split,setSplit] = useState<Split>('train');
  const [digit,setDigit] = useState(-1);
  const [index,setIndex] = useState(0);
  const [values,setValues] = useState(false);
  const [attempt,setAttempt] = useState<Plan>();
  const pool = useMemo(() => {
    const all = data?.[split] ?? [];
    return digit < 0 ? all : all.filter(sample => sample.label === digit);
  },[data,split,digit]);
  const sample = pool[index];
  const issue = shapeError(plan);
  const model = useMemo(() => issue ? null : initialize(plan),[plan,issue]);
  const frame = model && sample ? forward(model, sample.pixels) : null;
  const checked = attempt === plan;
  function check() {
    setAttempt(plan);
    if (frame && !issue) design.save();
  }
  function move(i: number, by: number) {
    design.edit(({layers}) => {
      const [layer] = layers.splice(i,1);
      layers.splice(i+by,0,layer);
    });
  }
  const sampleError = error || '正在读取本机样本，请稍后再试。';
  return <div className="nv-body nb-body">
    <VisionTools design={design} hints={hints} check={check} testLabel="检查并试算"
      goal="从一张 8×8 手写图出发，搭出输入层、隐藏层和输出层，让网络为 0 到 9 各算出一个分数。">
      <h2>手写数字 · 搭建网络</h2>
    </VisionTools>
    {design.solved && frame ? <div className="nc-result nc-pass" role="status">
      <strong><Check size={16}/>搭建通过</strong>
      <span>{demo ? '演示结构已就绪。' : '三层结构已经保存。'}接下来，用真实样本训练这张网络。</span>
      <button onClick={next}>进入训练与手写<ChevronRight size={16}/></button>
    </div> : checked && (!frame || issue) && <div className="nc-result nc-miss" role="status">
      <strong>尚未通过</strong><span>{issue || sampleError}</span>
    </div>}
    <div className="nb-board">
      <section className="nb-dataset">
        <h2>手写样本</h2>
        <div className="nb-tabs">{(['train','test'] as const).map(key =>
          <button key={key} aria-pressed={key === split} onClick={() => { setSplit(key); setIndex(0); }}>
            {key === 'train' ? '训练集' : '测试集'} {sizes[key]}
          </button>)}</div>
        {sample ? <>
          <div className="nb-filter">
            <select aria-label="选择数字" value={digit} onChange={e => {setDigit(Number(e.target.value));setIndex(0);}}>
              <option value={-1}>全部数字</option>
              {Array.from({length:10},(_,i) => <option value={i} key={i}>数字 {i}</option>)}
            </select>
            <label><input type="checkbox" checked={values} onChange={e => setValues(e.target.checked)}/>显示灰度值</label>
          </div>
          <div className="nb-pixels" role="img" aria-label={'手写数字 ' + sample.label}>
            {sample.pixels.map((v,i) => <span key={i} title={'第 ' + (i+1) + ' 格，输入 ' + v}
              style={{ backgroundColor:'rgba(20, 45, 41, ' + v + ')', color:v > .52 ? 'white' : '#25443c' }}>
              {values ? v*16 : ''}
            </span>)}
          </div>
          <div className="nb-stepper">
            <button aria-label="上一张" onClick={() => setIndex((index+pool.length-1)%pool.length)}><ChevronLeft size={18}/></button>
            <strong>标签 {sample.label}</strong><span>{index+1} / {pool.length}</span>
            <button aria-label="下一张" onClick={() => setIndex((index+1)%pool.length)}><ChevronRight size={18}/></button>
          </div>
          <p>每格灰度为 0 至 16，除以 16 后输入网络。数字标签只用来核对答案。</p>
        </> : error ? <div className="nb-load" role="alert">{error}<button onClick={retry}>重新加载样本</button></div>
          : <p role="status">正在读取本机样本…</p>}
      </section>
      <section className="nb-builder">
        <h2>逐层搭建</h2>
        <p>点击添加一整层，用箭头调整先后顺序。相邻两层自动全连接。</p>
        <div className="nb-add">{kinds.map(kind => <button key={kind} aria-label={'添加' + layerNames[kind]}
          disabled={layers.some(l => l.kind === kind)} onClick={() => design.edit(d => d.layers.push(makeLayer(kind)))}>
          <Plus size={15}/>{layerNames[kind]}</button>)}</div>
        <div className="nb-slots">{kinds.map((_,i) => {
          const l = layers[i];
          return l ? <div className="nb-cell" key={l.kind}>
            <div><small>第 {i+1} 层</small><button aria-label={'删除' + layerNames[l.kind]}
              onClick={() => design.edit(d => d.layers.splice(i,1))}><X size={15}/></button></div>
            <strong>{layerNames[l.kind]}</strong>
            <select aria-label={layerNames[l.kind] + '大小'} value={l.width}
              onChange={e => design.edit(d => {d.layers[i].width = Number(e.target.value);})}>
              {widths[l.kind].map(n => <option key={n} value={n}>{n} {l.kind === 'input' ? '格' : '个'}</option>)}
            </select>
            <small>{{input:'像素输入',hidden:'ReLU 激活',output:'Softmax 评分'}[l.kind]}</small>
            <div className="nb-arrows">
              <button disabled={i===0} aria-label={'左移' + layerNames[l.kind]} onClick={() => move(i,-1)}><ArrowLeft size={16}/></button>
              <button disabled={i===layers.length-1} aria-label={'右移' + layerNames[l.kind]} onClick={() => move(i,1)}><ArrowRight size={16}/></button>
            </div>
          </div> : <div className="nb-empty" key={'empty'+i}>第 {i+1} 层</div>;
        })}</div>
        {model ? <div className="nb-size"><strong>{layers.map(l => l.width).join(' → ')}</strong>
          <span data-testid="param-count">共 {parameters(model)} 个参数</span>
          <p>每个神经元有一组权重和一个偏置。试试改变隐藏层大小，观察参数总数。</p>
        </div> : <div className="nb-size"><strong>搭建提示</strong><p>{issue}</p></div>}
      </section>
      <section className="nb-preview">
        <h2>试算结果</h2><p>初始权重还没有训练。分数只展示计算过程。</p>
        {frame ? <>
          <div className="nb-hidden"><span>隐藏层亮起</span><strong>{frame.hidden.filter(v => v > 0).length} / {frame.hidden.length}</strong></div>
          <div className="nb-bars" aria-label="十个输出分数">{frame.scores.map((v,i) =>
            <div key={i}><strong>{i}</strong><span><i style={{width: (v*100)+'%'}}/></span><b>{(v*100).toFixed(1)}%</b></div>)}</div>
          <p>分数经 Softmax 换算，合计约 100%。网络只读取像素。</p>
        </> : <div className="nb-wait">准备好样本和三层网络后，这里会显示每个数字的分数。</div>}
      </section>
    </div>
    <div className="nv-how nb-source">
      <span>数据来自 <a href="https://doi.org/10.24432/C50P49" target="_blank" rel="noreferrer">UCI 手写数字数据集</a>，E. Alpaydin 与 C. Kaynak，1998，
        <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>。沿用原始划分，像素仅在计算时归一化。</span>
      <span>训练集和测试集来自不同书写者。所有样本已保存在本机。</span>
    </div>
  </div>;
}
