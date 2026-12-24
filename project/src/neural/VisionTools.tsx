import { useEffect, useState, type ReactNode } from 'react';
import { Check, ChevronRight, Lightbulb, Play, Redo2, RotateCcw, Undo2 } from 'lucide-react';
import type { Course, CourseTask, DiagramTask, Entry } from './courseProgress';
import type { Diagram } from './labModel';
import './vision.css';

export interface TaskProps<T extends CourseTask> {
  task: T;
  course: Course;
  navigate: (task: CourseTask) => void;
  remember: (task: CourseTask, kind: Entry, diagram: Diagram) => void;
}
export function useDesign({ task, course, remember }: TaskProps<DiagramTask>, create: () => Diagram) {
  return useHistory(course[task], create, (kind, data) => remember(task, kind, data));
}
export function useHistory<T extends object>({ draft, proof }: Partial<Record<Entry,T>>, create: () => T,
  remember: (kind: Entry, data: T) => void) {
  const [current, setCurrent] = useState<T>(() => draft ?? proof ?? create());
  const [past, setPast] = useState<T[]>([]);
  const [future, setFuture] = useState<T[]>([]);
  useEffect(() => { if (current !== draft) remember('draft', current); }, [current, draft, remember]);
  function change(next: T) {
    setPast([...past.slice(-49), current]);
    setFuture([]);
    setCurrent(next);
  }
  return {
    current, proof, solved: proof && JSON.stringify(proof) === JSON.stringify(current),
    change, save: () => remember('proof', current),
    edit: (apply: (next: T) => void) => {
      const next = structuredClone(current);
      apply(next);
      change(next);
    },
    reset: () => change(create()),
    restore: () => { if (proof) change(proof); },
    undo: past.length ? () => {
      setCurrent(past.at(-1)!); setPast(past.slice(0, -1)); setFuture([...future, current]);
    } : undefined,
    redo: future.length ? () => {
      setCurrent(future.at(-1)!); setFuture(future.slice(0, -1)); setPast([...past, current]);
    } : undefined,
  };
}

export function VisionTools({ design, hints, goal, children, check, testLabel }: {
  design: Pick<ReturnType<typeof useHistory>, 'proof' | 'solved' | 'reset' | 'restore' | 'undo' | 'redo'>;
  hints: readonly string[]; goal: string; children: ReactNode;
  check: () => void; testLabel: string;
}) {
  const [hint, setHint] = useState(-1);
  return <section className="nv-head">
    <div className="nv-row">
      {children}
      <div className="nv-actions">
        <button className="nc-hint-toggle" onClick={() => setHint(hint < 0 ? 0 : -1)} aria-expanded={hint >= 0}>
          <Lightbulb size={15}/>{hint < 0 ? '提示' : '收起提示'}
        </button>
        <button aria-label="撤销" title="撤销" disabled={!design.undo} onClick={design.undo}><Undo2 size={16}/></button>
        <button aria-label="重做" title="重做" disabled={!design.redo} onClick={design.redo}><Redo2 size={16}/></button>
        <button onClick={design.reset}><RotateCcw size={15}/>重置本题</button>
        {design.proof && !design.solved && <button onClick={design.restore}>恢复通关设计</button>}
        <button className="nv-test" onClick={() => { check(); setHint(-1); }}><Play size={15}/>{testLabel}</button>
      </div>
    </div>
    <p>{goal}</p>
    {hint >= 0 && <div className="nc-hint"><span>提示 {hint+1} / {hints.length}</span><p>{hints[hint]}</p>
      <button onClick={() => setHint((hint+1) % hints.length)}>{hint+1 === hints.length ? '从头看' : '下一条'}</button>
    </div>}
  </section>;
}
export function Success({ reason, next, onNext }: { reason: string; next: string; onNext: () => void }) {
  return <div className="nc-result nc-pass" role="status">
    <strong><Check size={16}/>全部通过</strong>
    <span>{reason}</span><button onClick={onNext}>{next}<ChevronRight size={16}/></button>
  </div>;
}

export function Pixels({ bits, onPixel, highlight = [], name = '图像', numbered }: {
  bits: string; onPixel?: (i: number) => void; highlight?: number[]; name?: string; numbered?: boolean;
}) {
  return <div className="nv-pixels" aria-label={name}>
    {Array.from(bits, (v, i) => {
      const className = (v === '1' ? 'nv-black' : '') + (highlight.includes(i) ? ' nv-highlight' : '');
      return onPixel ? <button key={i} className={className} aria-pressed={v === '1'}
        aria-label={'像素 ' + (i+1)} onClick={() => onPixel(i)}>{numbered && (i+1)}</button> : <span key={i} className={className}/>;
    })}
  </div>;
}

export function Weight({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  return <button className={'nv-weight nv-w' + value} aria-label={label} title="点击切换 0、+1、−1，右键反向切换"
    onClick={() => onChange(value === 1 ? -1 : value+1)}
    onContextMenu={e => { e.preventDefault(); onChange(value === -1 ? 1 : value-1); }}>
    {value === 1 ? '+1' : value === -1 ? '−1' : '0'}
  </button>;
}
export function Threshold({ label = '阈值', value, max, onChange }: {
  label?: string; value: number; max: number; onChange: (n: number) => void;
}) {
  return <div className="nv-threshold">
    <button disabled={value <= -max} aria-label={label + ' 减一'} onClick={() => onChange(value-1)}>−</button>
    <output aria-label={label}>{value}</output>
    <button disabled={value >= max} aria-label={label + ' 加一'} onClick={() => onChange(value+1)}>+</button>
  </div>;
}
