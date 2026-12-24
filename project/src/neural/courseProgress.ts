import type { Diagram } from './labModel';
import { assess, lessons, validateTask, type Task } from './lessons';
import { testDetector, validateDetector, type Detector } from './detectors';
import { testDigits, validateDigits, type DigitTask } from './digits';
import { verifyTraining } from './training';
import { verifyModel, type ModelState } from './recognition';
import { validPlan, type Plan } from './layers';

export type DiagramTask = Task | Detector | DigitTask | 'train';
export type CourseTask = DiagramTask | 'layers' | 'recognize';
export type Chapter = { title: string; items: CourseTask[]; caption: string };
export const chapters: Chapter[] = [
  { title: lessons.and.title, items: ['and', 'or'], caption: '与门和或门' },
  { title: lessons.xor.title, items: ['xor'], caption: '搭建异或网络' },
  { title: '寻找数字特征', items: ['line', 'ring'], caption: '检测横线和圆圈' },
  { title: '识别四个数字', items: ['digits'], caption: '用两个圆圈特征区分 0、6、8、9' },
  { title: '补充识别特征', items: ['features'], caption: '加入 3 和 5，找出有用的像素' },
  { title: '自动训练', items: ['train'], caption: '让神经元学习区分 3 和 5' },
  { title: '手写数字', items: ['layers','recognize'], caption: '搭建网络、训练并识别手写数字' },
];
export const courseTasks = chapters.flatMap(c => c.items);

export type Entry = 'draft' | 'proof';
export type Course = Record<DiagramTask, Partial<Record<Entry, Diagram>>> & { layers: Partial<Record<Entry, Plan>>; recognize: Partial<Record<Entry, ModelState>> };
export function courseKey(task: CourseTask, entry: Entry) {
  return 'logic-workshop:neural-course:v1:' + task + ':' + entry;
}
export function unlocked(course: Course, task: CourseTask) {
  return courseTasks.slice(0, courseTasks.indexOf(task)).every(t => course[t].proof);
}
export function completed(course: Course) {
  const next = chapters.findIndex(c => c.items.some(t => !course[t].proof));
  return next === -1 ? chapters.length : next;
}
export function entryTask(course: Course, requested: string | null): CourseTask {
  const target = courseTasks.find(t => t === requested);
  if (target && unlocked(course, target)) return target;
  return courseTasks.find(t => !course[t].proof) ?? courseTasks.at(-1)!;
}
export function sectionEntry(course: Course, section: Chapter) {
  return section.items.find(t => !course[t].proof) ?? section.items[0];
}
function verify(task: DiagramTask, d: Diagram, proof: boolean) {
  if (task === 'train') return verifyTraining(d, proof);
  if (task === 'line' || task === 'ring') {
    if (proof) return testDetector(task, d.network).passed;
    validateDetector(d.network);
    return true;
  }
  if (task === 'digits' || task === 'features') {
    validateDigits(task, d.network);
    return !proof || testDigits(task, d.network).passed;
  }
  validateTask(task, d);
  return !proof || assess(task, d).passed;
}

// Separate records let a later edit preserve a tested solution. No input from
// this module is ever written to the v7 circuit save or free-play lab draft.
export function loadCourse(read: (key: string) => string | null = key => localStorage.getItem(key)) {
  const course = Object.fromEntries(courseTasks.map(t => [t, {}])) as Course;
  const invalid: string[] = [];
  for (const task of courseTasks) {
    for (const kind of ['draft', 'proof'] as const) {
      const key = courseKey(task, kind);
      try {
        const raw = read(key);
        if (raw === null) continue;
        const data = JSON.parse(raw);
        if (task === 'recognize') {
          if (!verifyModel(data,kind==='proof')) throw new Error('训练数据无效。');
          course.recognize[kind] = data;
        } else if (task === 'layers') {
          if (!validPlan(data, kind === 'proof')) throw new Error('网络结构记录无效。');
          course.layers[kind] = data;
        } else {
          if (!verify(task, data, kind === 'proof')) throw new Error('通关记录未通过复核。');
          course[task][kind] = data;
        }
      } catch { invalid.push(key); }
    }
  }
  return { course, invalid };
}
