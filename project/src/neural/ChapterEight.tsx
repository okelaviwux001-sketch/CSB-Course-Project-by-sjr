import { useCallback, useEffect, useMemo, useReducer, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, CircleAlert, Lightbulb, LockKeyhole, Play, Plus, Redo2, RotateCcw, Undo2, X } from 'lucide-react';
import { Calculation } from './Calculation';
import { NetworkCanvas } from './NetworkCanvas';
import { ParameterPanel } from './ParameterPanel';
import { addNeuron, editor, reduceEditor, type Diagram } from './labModel';
import { MAX_NEURONS } from './network';
import { assess, initialTask, lessons, outcomes, type Task } from './lessons';
import { RecognitionBoard } from './RecognitionBoard';
import type { ModelState } from './recognition';
import { LayerBoard } from './LayerBoard';
import type { Plan } from './layers';
import { TrainingBoard } from './TrainingBoard';
import { DigitBoard } from './DigitBoard';
import { DetectorBoard } from './DetectorBoard';
import { chapters, completed, courseKey, entryTask, loadCourse, sectionEntry, unlocked, type Course, type CourseTask, type Entry } from './courseProgress';
import './neural.css';
import './chapter.css';

type BoardProps = {
  task: Task;
  course: Course;
  navigate: (task: CourseTask) => void;
  remember: (task: Task, kind: Entry, diagram: Diagram) => void;
};

function TaskBoard({ task, course, navigate, remember }: BoardProps) {
  const lesson = lessons[task];
  const single = task !== 'xor';
  const { draft, proof } = course[task];
  const [state, dispatch] = useReducer(reduceEditor, null, () => {
    const initial = editor(draft ?? proof ?? initialTask(task, course.and.proof));
    if (!single && initial.diagram.network.neurons.some(n => n.id === 'N3')) initial.selected = 'N3';
    return initial;
  });
  const { diagram, selected, error } = state;
  const { network } = diagram;
  const neuron = network.neurons.find(n => n.id === selected);
  const rows = useMemo(() => outcomes(task, network), [task, network]);
  const [sample, setSample] = useState(task === 'and' ? 3 : 2);
  const [hint, setHint] = useState(-1);
  const [fitKey, setFitKey] = useState(0);
  const [attempt, setAttempt] = useState<{ signature: string; result: ReturnType<typeof assess> }>();
  const signature = JSON.stringify(network);
  const sameAsProof = proof && signature === JSON.stringify(proof.network);
  const result = attempt?.signature === signature ? attempt.result : undefined;
  const passed = result?.passed || sameAsProof;
  const current = rows[sample];
  const next = task === 'and' ? 'or' : 'xor';
  useEffect(() => {
    if (diagram !== draft) remember(task, 'draft', diagram);
  }, [diagram, draft, task, remember]);

  function check() {
    const result = assess(task, diagram);
    dispatch({ type: 'clearError' });
    setHint(-1);
    setAttempt({ signature, result });
    if (result.passed) remember(task, 'proof', diagram);
    else {
      setSample(result.index);
      if (result.focus) dispatch({ type: 'select', id: result.focus });
    }
  }
  function restore(target: Diagram) {
    dispatch({ type: 'reset', diagram: target });
    if (!single && target.network.neurons.some(n => n.id === 'N3')) dispatch({ type: 'select', id: 'N3' });
    setAttempt(undefined);
    setFitKey(k => k + 1);
  }

  return <div className="nl-body">
    <section className="nl-board">
      <section className="nc-goal" aria-label="任务">
        <div className="nc-objective">
          {single ? <div className="nc-steps">
            {(['and', 'or'] as const).map((step, i) => <button key={step} disabled={!unlocked(course, step)}
              onClick={() => navigate(step)} aria-pressed={task === step} aria-label={lessons[step].label}
              title={unlocked(course, step) ? lessons[step].label : '先通过与门测试'}>
              {course[step].proof ? <Check size={14}/> : !unlocked(course, step) ? <LockKeyhole size={13}/> : <span>{i+1}</span>}
              {lessons[step].label}
            </button>)}
          </div> : <h2>异或门 XOR</h2>}
          <button className="nc-hint-toggle" aria-expanded={hint >= 0} onClick={() => setHint(hint < 0 ? 0 : -1)}>
            <Lightbulb size={16}/>{hint < 0 ? '提示' : '收起提示'}
          </button>
        </div>
        <p>{lesson.goal}</p>
        {hint >= 0 && <div className="nc-hint">
          <span>提示 {hint + 1} / {lesson.hints.length}</span>
          <p>{lesson.hints[hint]}</p>
          <button onClick={() => setHint((hint + 1) % lesson.hints.length)}>
            {hint + 1 === lesson.hints.length ? '从头看' : '下一条'}
          </button>
        </div>}
      </section>
      <div className="nl-tools">
        {!single && <button aria-label="添加神经元" onClick={() => dispatch({ type: 'change', apply: addNeuron })}
          disabled={network.neurons.length >= MAX_NEURONS}><Plus size={16}/>添加神经元</button>}
        <button title="撤销" aria-label="撤销" disabled={!state.past.length} onClick={() => dispatch({ type: 'undo' })}><Undo2 size={17}/></button>
        <button title="重做" aria-label="重做" disabled={!state.future.length} onClick={() => dispatch({ type: 'redo' })}><Redo2 size={17}/></button>
        <button className="nc-reset" onClick={() => restore(initialTask(task, course.and.proof))}><RotateCcw size={15}/>重置本题</button>
        {proof && !sameAsProof && <button onClick={() => restore(proof)}>恢复通关设计</button>}
        <button className="nl-primary" onClick={check}><Play size={15}/>测试网络</button>
      </div>
      {error && <div role="alert" className="nl-alert"><CircleAlert size={16}/>{error}
        <button aria-label="关闭提示" onClick={() => dispatch({ type: 'clearError' })}><X size={16}/></button>
      </div>}
      {(passed || result) && <div role="status" className={'nc-result ' + (passed ? 'nc-pass' : 'nc-miss')}>
        <strong>{passed ? <Check size={16}/> : <CircleAlert size={16}/>}{passed ? '4 / 4 通过' : result!.count + ' / 4 通过'}</strong>
        <span>{passed ? lesson.insight : result!.message}</span>
        {passed && (task === 'xor'
          ? <button onClick={() => navigate('line')}>进入 8-3<ArrowRight size={15}/></button>
          : <button onClick={() => navigate(next)}>{task === 'and' ? '继续做或门' : '进入 8-2'}<ArrowRight size={15}/></button>)}
      </div>}
      <NetworkCanvas diagram={diagram} frame={current.frame} selected={selected} dispatch={dispatch}
        toggle={id => setSample(i => i ^ (id === 'A' ? 2 : 1))} fitKey={fitKey}/>
      <div className="nl-readout">
        <div className="nl-cases">
          <h2>四组输入 <small>点击查看计算</small></h2>
          <div className="nl-cases-list">
            {rows.map(({ A, B, expected, actual, correct }, i) =>
              <button key={i} aria-label={'输入 A=' + A + ' B=' + B} aria-pressed={i === sample}
                className={result && !correct ? 'nc-wrong' : ''} onClick={() => setSample(i)}>
                <span>A{A} B{B}</span><b>Y = {actual ?? '—'}</b>
                <small>目标 {expected}</small>
              </button>)}
          </div>
        </div>
        <Calculation neuron={neuron} frame={current.frame}/>
      </div>
    </section>
    <ParameterPanel network={network} neuron={neuron} dispatch={dispatch} singleNeuron={single}/>
  </div>;
}

// Presentation mode keeps its own state and never opens the player's progress.
function Showcase() {
  const [editing,setEditing]=useState(false);
  const [layout,setLayout]=useState<Course['layers']>(()=>({proof:{layers:[
    {kind:'input',width:64},{kind:'hidden',width:16},{kind:'output',width:10},
  ]}}));
  const [session,setSession]=useState<Course['recognize']>({});
  return <main className="nl-lab nc-course">
    <header className="nl-header">
      <a href="./"><ArrowLeft size={16}/>返回工坊</a>
      <h1>手写识别演示</h1>
      <span className="nc-progress">独立演示 · 不计入正式进度</span>
      <a href="?chapter=8">进入正式关卡<ArrowRight size={16}/></a>
    </header>
    {editing ? <LayerBoard demo record={layout} next={()=>setEditing(false)}
      remember={(kind,data)=>setLayout(old=>({...old,[kind]:data}))}/>
      : <RecognitionBoard demo plan={layout.proof!} record={session} back={()=>setEditing(true)}
        remember={(kind,data)=>setSession(old=>({...old,[kind]:data}))}/>}
  </main>;
}
export default function ChapterEight() {
  if (new URLSearchParams(location.search).get('demo')==='1') return <Showcase/>;
  return <CoursePlayer/>;
}

function CoursePlayer() {
  const [initial] = useState(() => loadCourse());
  const [course, setCourse] = useState(initial.course);
  const [task, setTask] = useState(() => entryTask(initial.course, new URLSearchParams(location.search).get('task')));
  const [failed, setFailed] = useState(false);
  const remember = useCallback((step: CourseTask, kind: Entry, diagram: Diagram | Plan | ModelState) => {
    setCourse(c => ({ ...c, [step]: { ...c[step], [kind]: diagram } }));
    const key = courseKey(step, kind);
    if (initial.invalid.includes(key)) return;
    try { localStorage.setItem(key, JSON.stringify(diagram)); }
    catch { setFailed(true); }
  }, [initial]);
  function navigate(target: CourseTask) {
    if (!unlocked(course, target)) return;
    setTask(target);
  }
  useEffect(() => {
    const url = new URL(location.href);
    url.searchParams.set('task', task);
    history.replaceState(null, '', url);
    const index = chapters.findIndex(c => c.items.includes(task));
    document.title = '8-' + (index+1) + ' ' + chapters[index].title + ' | 逻辑工坊';
  }, [task]);
  const warn = failed || initial.invalid.length > 0;
  return <main className="nl-lab nc-course">
    <header>
      <div className="nl-header">
        <a href="./"><ArrowLeft size={17}/>返回工坊</a>
        <h1>第 8 章　神经网络</h1>
        <nav className="nc-nav" aria-label="第八章关卡">
          {chapters.map((section, i) => {
            const current = section.items.includes(task);
            const open = unlocked(course, section.items[0]);
            const name = '8-' + (i + 1) + ' ' + section.title;
            return <button key={section.title} aria-label={name} aria-current={current ? 'step' : undefined}
              disabled={!open} title={open ? name : '通过 8-' + i + ' 后解锁'}
              onClick={() => !current && navigate(sectionEntry(course, section))}>
              {!open ? <LockKeyhole size={14}/> : completed(course) > i && <Check size={15}/>}
              {name}
            </button>;
          })}
        </nav>
        <span className="nc-progress">{completed(course)} / {chapters.length} 关</span>
        <span className="nl-status">{!warn && <><Check size={14}/>本机已保存</>}</span>
      </div>
      {warn && <div className="nl-alert" role="alert"><CircleAlert size={16}/>
        {failed ? '本地保存失败，离开页面可能丢失本次修改。' : '部分记录无法读取，已保留原数据。对应修改仅在当前页面有效。'}
      </div>}
    </header>
    {task === 'recognize'
      ? <RecognitionBoard plan={course.layers.proof!} record={course.recognize}
          back={() => navigate('layers')} remember={(kind, data) => remember('recognize',kind,data)}/>
      : task === 'layers'
      ? <LayerBoard next={() => navigate('recognize')} record={course.layers} remember={(kind, data) => remember('layers', kind, data)}/>
      : task === 'train'
      ? <TrainingBoard key={task} task={task} course={course} navigate={navigate} remember={remember}/>
      : task === 'digits' || task === 'features'
      ? <DigitBoard key={task} task={task} course={course} navigate={navigate} remember={remember}/>
      : task === 'line' || task === 'ring'
      ? <DetectorBoard key={task} task={task} course={course} navigate={navigate} remember={remember}/>
      : <TaskBoard key={task} task={task} course={course} navigate={navigate} remember={remember}/>}
  </main>;
}
