import { useMemo, useState } from 'react';
import { Check, LockKeyhole } from 'lucide-react';
import { detectorDiagram, detectors, expectedPixel, patterns, pixelInputs, testDetector, validateDetector, type Detector } from './detectors';
import type { Diagram } from './labModel';
import { Pixels, Success, Threshold, useDesign, VisionTools, Weight, type TaskProps } from './VisionTools';

export function DetectorBoard(props: TaskProps<Detector>) {
  const { task, course, navigate } = props;
  const meta = detectors[task];
  const design = useDesign(props, () => detectorDiagram(task));
  const [bits, setBits] = useState<string>(patterns[task]);
  const [attempt, setAttempt] = useState<{ model: Diagram; score: ReturnType<typeof testDetector> }>();
  const [cursor, setCursor] = useState(0);
  const network = design.current.network;
  const cell = network.neurons[0];
  const run = useMemo(() => validateDetector(network), [network]);
  const { sum, value } = run(pixelInputs(bits)).readings.get('F')!;
  const target = expectedPixel(task, bits);
  const score = attempt?.model === design.current ? attempt.score : undefined;
  function chooseMiss(misses: string[], idx: number) {
    setCursor(idx % misses.length); setBits(misses[idx % misses.length]);
  }
  function check() {
    const result = testDetector(task, network);
    setAttempt({ model: design.current, score: result });
    if (result.passed) design.save();
    else chooseMiss(result.misses, 0);
  }
  return <div className="nv-body">
    <VisionTools design={design} goal={meta.goal} hints={meta.hints} testLabel="测试全部 512 种图案" check={check}>
      <div className="nc-steps">
        {(['line', 'ring'] as const).map((s, i) => <button key={s} aria-label={'检测' + detectors[s].name} aria-pressed={s === task}
          disabled={s === 'ring' && !course.line.proof} onClick={() => navigate(s)}>
          {course[s].proof ? <Check size={15}/> : s === 'ring' && !course.line.proof ? <LockKeyhole size={14}/> : <span>{i+1}</span>}
          检测{detectors[s].name}
        </button>)}
      </div>
    </VisionTools>
    {design.solved ? <Success reason={'512 / 512 种图案都判断正确。' + (task === 'line' ? '下一步，试试让中心黑格扣分。' : '这个检测器可以复用到数字的上下两部分。')}
      next={task === 'line' ? '继续检测圆圈' : '进入 8-4'} onNext={() => navigate(task === 'line' ? 'ring' : 'digits')}/>
    : score && !score.passed && <div className="nc-result nc-miss" role="status">
      <strong>{score.count} / 512 通过</strong><span>漏判 {score.misses.length-score.falsePositive} 个，误判 {score.falsePositive} 个。{bits === score.misses[cursor] ? '已选中第 ' + (cursor+1) + ' 个错例。' : ''}</span>
      <button onClick={() => chooseMiss(score.misses, cursor+1)}>下一个错例</button>
    </div>}
    <div className="nv-pipeline">
      <section>
        <h2>输入图案</h2>
        <p>点击格子切换黑白，也可以选择样例。</p>
        <Pixels bits={bits} onPixel={i => setBits(bits.slice(0, i) + (bits[i] === '1' ? '0' : '1') + bits.slice(i+1))}/>
        <div className="nv-examples">{meta.examples.map(([caption, sample]) =>
          <button key={caption} onClick={() => setBits(sample)} aria-pressed={bits === sample}>{caption}</button>)}</div>
      </section>
      <section>
        <h2>神经元权重</h2>
        <p>点击权重，在 0、+1、−1 之间切换。</p>
        <div className="nv-pixels">{cell.pins.map((pin, i) =>
          <Weight key={i} label={'权重 ' + (i+1)} value={pin.weight}
            onChange={value => design.edit(d => { d.network.neurons[0].pins[i].weight = value; })}/>)}</div>
        <div className="nv-t-row">阈值 T <Threshold value={cell.threshold} max={9}
          onChange={v => design.edit(d => { d.network.neurons[0].threshold = v; })}/></div>
      </section>
      <section>
        <h2>识别结果</h2>
        <p>只有黑格对应的权重会计入加权和。</p>
        <div className="nv-meter">
          <small>加权和　{sum! >= cell.threshold ? '≥' : '<'}　阈值</small>
          <strong>{sum} {sum! >= cell.threshold ? '≥' : '<'} {cell.threshold}</strong>
          <div>输出 <b data-testid="pixel-value">{value}</b>　目标 <b>{target}</b></div>
        </div>
        <p className={value === target ? 'nv-good' : 'nv-bad'}>{value === target ? '当前图案判断正确' :
          target === 1 ? '漏判了，黑格的权重之和不够高。' : '误判了，当前图案不应激活神经元。'}</p>
      </section>
    </div>
    <div className="nv-how"><b>怎样通过本题</b>
      <p>9 个像素各有黑白两种状态，一共有 2⁹ = 512 种图案。调好参数后，点击上方测试按钮，检查所有可能的输入。</p>
    </div>
  </div>;
}
