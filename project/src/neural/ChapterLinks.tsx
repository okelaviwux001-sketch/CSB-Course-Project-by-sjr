import { useEffect, useState } from 'react';
import { Check, ChevronRight, LockKeyhole, Network } from 'lucide-react';
import { chapters, completed, loadCourse, sectionEntry, unlocked, type Course } from './courseProgress';

export function useCourseSummary() {
  const read = () => loadCourse().course;
  const [course, setCourse] = useState(read);
  useEffect(() => {
    const update = () => setCourse(read());
    window.addEventListener('pageshow', update);
    window.addEventListener('storage', update);
    return () => {
      window.removeEventListener('pageshow', update);
      window.removeEventListener('storage', update);
    };
  }, []);
  return course;
}

export function ChapterLinks({ course, shortcut }: { course: Course; shortcut?: boolean }) {
  const n = completed(course);
  if (shortcut) return <a className="nc-shortcut" href="?chapter=8"><Network size={14}/>
    <span>第 8 章 · 神经网络</span><b>{n} / {chapters.length}</b><ChevronRight size={14}/>
  </a>;
  const item = (id: string, name: string, detail: string, done: boolean, href?: string) => {
    const label = id + ' ' + name;
    const body = <>
      <span className={'lesson-number' + (done ? ' completed' : '')}>{!href ? <LockKeyhole size={12}/> : done ? <Check size={14}/> : id}</span>
      <span className="lesson-copy"><strong>{name}</strong><small>{detail}</small></span>
    </>;
    return href ? <a key={id} className="lesson nc-link" aria-label={label} href={href}>{body}</a>
      : <button key={id} className="lesson" disabled aria-label={label}>{body}</button>;
  };
  return <>
    <div className="lesson-chapter"><span>第 8 章</span><strong>神经网络</strong><small>{n} / {chapters.length}</small></div>
    {chapters.map((section, i) => {
      const open = unlocked(course, section.items[0]);
      return item('8-' + (i + 1), section.title, open ? section.caption : '通过 8-' + i + ' 后解锁',
        n > i, open ? '?chapter=8&task=' + sectionEntry(course, section) : undefined);
    })}
  </>;
}
