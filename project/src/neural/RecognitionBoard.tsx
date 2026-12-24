import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { ArrowLeft, Check, ChevronRight, Eraser, Pause, Play, Undo2 } from 'lucide-react';
import type { Course, Entry } from './courseProgress';
import { useHandwriting } from './LayerBoard';
import { forward, type Plan } from './layers';
import { raster, type Stroke } from './ink';
import { evaluate, LIMIT, newModel, PASS, percent, type ModelState } from './recognition';
import './recognition.css';

function ImageGrid({pixels}: {pixels:number[]}) {
  return <div className="nr-grid" aria-label="8×8 灰度图">{pixels.map((v,i)=>
    <span key={i} style={{background:'rgba(22,49,44,'+v+')'}}/>)}</div>;
}

function WritingPad({state,submit,disabled}: {state: ModelState; submit:()=>void; disabled:boolean}) {
  const [strokes,setStrokes]=useState<Stroke[]>([]);
  const pointer=useRef<number|null>(null);
  const [result,setResult]=useState<{model:ModelState['model']; scores:number[]}>();
  const pixels=useMemo(()=>raster(strokes),[strokes]);
  const top = result?.model===state.model
    ? result.scores.map((score,digit)=>({score,digit})).sort((a,b)=>b.score-a.score).slice(0,3) : null;
  function point(e:PointerEvent<SVGSVGElement>) {
    const rect=e.currentTarget.getBoundingClientRect();
    const unit=(n:number)=>Math.max(0,Math.min(240,n*240/rect.width));
    return {x:unit(e.clientX-rect.left),y:unit(e.clientY-rect.top)};
  }
  function draw(e:PointerEvent<SVGSVGElement>) {
    if (e.pointerId!==pointer.current) return;
    const p=point(e);
    setStrokes(old=>old.length ? [...old.slice(0,-1),[...old[old.length-1],p]] : old);
  }
  function edit(next:Stroke[]) {setStrokes(next); setResult(undefined);}
  return <section className="nr-write">
    <h2>3　自由手写</h2>
    <p>用鼠标或手指写一个数字。尽量写高一些，笔画清晰、连贯。</p>
    <svg viewBox="0 0 240 240" className="nr-pad" aria-label="手写输入区" role="img"
      onPointerDown={e=>{
        if (pointer.current!==null || e.button!==0) return;
        pointer.current=e.pointerId; e.currentTarget.setPointerCapture(e.pointerId);
        edit([...strokes,[point(e)]]);
      }} onPointerMove={draw} onPointerUp={e=>{draw(e);if(pointer.current===e.pointerId)pointer.current=null;}}
      onLostPointerCapture={e=>{if(pointer.current===e.pointerId)pointer.current=null;}}>
      <path d="M120 0 V240 M0 120 H240" stroke="#ccdbd7" strokeDasharray="4 5"/>
      {strokes.map((s,i)=><polyline key={i} fill="none" stroke="#163b32" strokeWidth={15} strokeLinecap="round"
        strokeLinejoin="round" points={s.map(p=>p.x+','+p.y).join(' ')}/>)}
    </svg>
    <div className="nr-tools"><button disabled={!strokes.length} onClick={()=>edit(strokes.slice(0,-1))}><Undo2 size={14}/>撤一笔</button>
      <button disabled={!strokes.length} onClick={()=>edit([])}><Eraser size={14}/>清空</button>
      <button className="nr-main" disabled={disabled||!pixels} onClick={()=>{
        if (pixels) {setResult({model:state.model,scores:forward(state.model,pixels).scores}); submit();}
      }}>识别手写</button>
    </div>
    <div className="nr-answer" role="status">
      {pixels && <ImageGrid pixels={pixels}/>}
      {top ? <div><strong>预测为 {top[0].digit}</strong>
        <div>{top.map(x=><span key={x.digit}>{x.digit}　{percent(x.score)}</span>)}</div></div>
        : <p>{!pixels ? '写下数字后，这里会显示网络实际看到的图像。' : disabled ?
          '先训练并完成测试，再识别笔迹。' : '图像已居中并缩放到 8 × 8，可以识别了。'}</p>}
    </div>
  </section>;
}

export function RecognitionBoard({plan,record,remember,back,demo=false}:{
  demo?:boolean;
  plan:Plan; record:Course['recognize']; remember:(kind:Entry,data:ModelState)=>void; back:()=>void;
}) {
  const {data,error,retry}=useHandwriting();
  const width=plan.layers[1].width;
  const [state,setState]=useState(()=>[record.draft,record.proof].find(x=>x?.width===width) ?? newModel(plan));
  const [running,setRunning]=useState(false);
  const [failure,setFailure]=useState('');
  const [cursor,setCursor]=useState(0);
  const worker=useRef<Worker|null>(null);
  useEffect(()=>()=>{worker.current?.terminate();worker.current=null;},[]);
  const rounds=state.history.length;
  const score=state.history.at(-1);
  const assessment=useMemo(()=>data&&state.evaluation ? evaluate(state.model,data.test) : null,[state.evaluation,state.model,data]);
  const correct=assessment?.summary.correct;
  const passed=!!data && correct!==undefined && correct/data.test.length>=PASS;
  const miss=assessment?.misses[cursor] ?? assessment?.misses[0];
  const completed=passed && state.tried;
  function save(next:ModelState) {
    setState(next);
    remember('draft',next);
    setCursor(0);
  }
  function stop(){
    worker.current?.terminate();worker.current=null;setRunning(false);
  }
  function train(n:number) {
    if (!data || worker.current || rounds>=LIMIT) return;
    setFailure('');
    function fail() {stop();setFailure('训练中断，上一轮参数已保留。请重试。');}
    try {
      const active = new Worker(new URL('./recognition.worker.ts',import.meta.url),{type:'module'});
      worker.current=active;
      setRunning(true);
      active.onerror=()=>{ if(worker.current===active)fail(); };
      active.onmessage=({data:message})=>{
        if (worker.current!==active) return;
        if (message.error) {fail();return;}
        save(message.state);
        if(message.done) stop();
      };
      active.postMessage({state,samples:data.train,rounds:Math.min(n,LIMIT-rounds)});
    } catch {fail();}
  }
  function check() {
    if (data && rounds && !running) save({...state,evaluation:evaluate(state.model,data.test).summary});
  }
  function submit() {
    if (passed && assessment) {
      const snapshot={...state,tried:true,evaluation:assessment.summary};
      save(snapshot);remember('proof',snapshot);
    }
  }
  const canRestore=record.proof && record.proof.width===width && !completed;
  return <div className="nv-body nr-body">
    <section className="nv-head">
      <div className="nv-row"><div className="nr-tools"><button onClick={back}><ArrowLeft size={15}/>返回搭建</button>
        <h2>手写数字 · 训练与识别</h2></div>
        <div className="nr-tools">
          {canRestore && <button disabled={running} onClick={()=>save(record.proof!)}>恢复通关模型</button>}
          <button disabled={running||!rounds} onClick={()=>{setFailure('');save(newModel(plan));}}>重新初始化</button>
        </div>
      </div>
      <p>先训练模型，再用独立测试集评估。准确率达到 90% 后，亲手写一个数字并点击识别，即可通关。</p>
    </section>
    {error ? <div className="nc-result nc-miss" role="alert">{error}<button onClick={retry}>重新加载样本</button></div>
    : !data ? <div className="nc-result" role="status">正在加载本机手写样本…</div>
    : completed ? <div className="nc-result nc-pass" role="status"><strong><Check size={16}/>{demo?'手写演示完成':'第八章通关'}</strong>
      <span>本次测试认对 {correct} / {data.test.length} 张。{demo?'演示结束后不保留此模型。':'可以继续试写，通关模型已保留。'}</span>
      <a href="./">返回工坊<ChevronRight size={15}/></a></div>
    : failure && <div className="nc-result nc-miss" role="alert">{failure}</div>}
    <div className="nr-board">
      <section><h2>1　训练网络</h2>
        <p>结构为 64 → {width} → 10。每轮学习 3823 张图，先试 10 轮。</p>
        <div className="nr-stat"><span>训练集准确率</span><strong>{score===undefined?'—':percent(score)}</strong></div>
        <div className="nr-chart" aria-label="每轮训练准确率">
          {state.history.map((rate,i)=><i key={i} style={{height:percent(rate)}} title={'第 '+(i+1)+' 轮　'+percent(rate)}/>)}
          {!rounds && <span>完成第一轮后显示训练曲线</span>}
        </div>
        <div className="nr-meta"><b>第 {rounds} 轮</b><span>{running?'训练中…':rounds===LIMIT?'已达训练上限':'最多 40 轮'}</span></div>
        <div className="nr-tools">
          <button className="nr-main" disabled={!data||running||rounds>=LIMIT} onClick={()=>train(10)}>
            <Play size={14}/>训练 {Math.min(10,LIMIT-rounds)||10} 轮</button>
          <button disabled={!data||running||rounds>=LIMIT} onClick={()=>train(1)}>训练 1 轮</button>
          <button disabled={!running} onClick={stop}><Pause size={14}/>暂停</button>
        </div>
        <p className="nr-note">{demo?'演示模型只在本页保留。':'每轮结束自动保存。'}暂停后从最近完成的一轮继续。继续训练会清除旧的测试结果。</p>
      </section>
      <section><h2>2　独立测试</h2>
        <p>用另外 13 人写的 1797 张图检查学习效果。测试期间不会修改权重。</p>
        <div className="nr-stat"><span>测试集准确率</span><strong data-testid="test-score">
          {correct!==undefined&&data ? percent(correct/data.test.length) : '—'}</strong></div>
        <button className="nr-main" disabled={running||!rounds||!data} onClick={check}>评估测试集</button>
        {assessment && data ? <>
          <p className={passed?'nr-good':'nr-bad'}>认对 {correct} 张，认错 {assessment.misses.length} 张。{passed?'已达标，可以试写。':'建议再训练几轮。'}</p>
          {miss && <div className="nr-miss"><ImageGrid pixels={data.test[miss.index].pixels}/>
            <div><small>错例 {cursor+1} / {assessment.misses.length}</small>
              <strong>实际 {data.test[miss.index].label}　预测 {miss.predicted}</strong>
              <button onClick={()=>setCursor((cursor+1)%assessment.misses.length)}>下一个错例<ChevronRight size={14}/></button></div>
          </div>}
          <details><summary>查看各数字的正确率</summary>
            {assessment.summary.byClass.map((n,i)=><div className="nr-meta" key={i}>
              <b>数字 {i}</b><span>{n} / {assessment.summary.attempts[i]}</span>
              <span>{percent(n/assessment.summary.attempts[i])}</span></div>)}
          </details>
        </> : <p className="nr-note">训练完成后点击评估，可以逐张查看认错的图片。</p>}
      </section>
      <WritingPad state={state} disabled={!assessment||running} submit={submit}/>
    </div>
    <div className="nv-how"><b>如何理解预测分数</b>
      <p>显示的前三项是当前模型给出的相对分数。测试集成绩仅代表这批样本。笔迹只在当前页面处理，不写入存档。</p>
      <span>数据来源　E. Alpaydin 与 C. Kaynak，1998　<a href="https://doi.org/10.24432/C50P49" target="_blank" rel="noreferrer">UCI 手写数字</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a></span>
    </div>
  </div>;
}
