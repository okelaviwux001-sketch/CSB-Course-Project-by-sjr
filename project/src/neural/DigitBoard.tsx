import { useMemo, useState } from 'react';
import { Check, ChevronRight, Lightbulb } from 'lucide-react';
import { glyphs, initialDigits, layers, testDigits, togglePixel, type Digit, type DigitTask } from './digits';
import type { Diagram } from './labModel';
import { Pixels, Success, Threshold, useDesign, VisionTools, Weight, type TaskProps } from './VisionTools';
import './digits.css';

const hints = {
  digits: [
    '依次点 0、6、8、9，观察上圈和下圈两列。每个数字都有自己的一对特征值。',
    '先做 8。它有两个圈。让两个圈各加 1 分，把阈值设为 2，就只有两个圈都存在时才会亮。',
    '每行只匹配自己的特征。目标位为 1 就给 +1，为 0 就给 −1，阈值取目标中 1 的个数。比如 0 的两列都给 −1，阈值设为 0。',
  ],
  features: [
    '0、3、5 的两个圈都没有亮。轮流点这三个数字，寻找颜色不同的格子。',
    '在大图中选择第 4 和第 10 格。这两格位于第二行和第四行的最左边。看一看 0、3、5 的新特征值。',
    '保留 6、8、9 的旧参数，新列权重都用 0。对 0、3、5，照着各自的特征行，把 1 设成 +1，0 设成 −1，阈值取这一行中 1 的个数。',
  ],
};
function prediction(active: Digit[]) {
  return active.length === 0 ? '没有输出亮起' : active.length > 1 ? active.join('、') + ' 同时亮起' : '识别为 ' + active[0];
}

export function DigitBoard(props: TaskProps<DigitTask>) {
  const { task, course, navigate } = props;
  const extra = task === 'features';
  const design = useDesign(props, () => initialDigits(task, course.ring.proof!, course.digits.proof));
  const network = design.current.network;
  const { hidden, classifiers } = layers(network);
  const result = useMemo(() => testDigits(task, network), [task, network]);
  const { rows, misses, conflicts, count } = result;
  const [digit, select] = useState<Digit>(extra ? 3 : 8);
  const [tested, setTested] = useState<Diagram>();
  const [windowIndex, setWindow] = useState(0);
  const [limit, setLimit] = useState<Diagram>();
  const sample = rows.find(row => row.digit === digit)!;
  const chosen = hidden.slice(2).map(f => Number(f.pins[0].source!.slice(1)) - 1);
  const names = ['上圈', '下圈', ...chosen.map(index => 'P' + (index+1))];
  const checked = tested === design.current;
  function check() {
    setTested(design.current);
    if (result.passed) design.save();
    else select(misses[0].digit);
  }
  function pick(index: number) {
    if (chosen.length === 2 && !chosen.includes(index)) { setLimit(design.current); return; }
    setLimit(undefined);
    design.edit(d => togglePixel(d.network, index));
  }
  const status = conflicts.length
    ? conflicts.map(group => group.join('、')).join(' 和 ') + ' 的特征相同。只调输出权重还无法区分。'
    : '每个数字都有不同的特征组合。' + (result.passed ? '' : '请检查输出层的权重和阈值。');
  const goal = extra ? '加入 3 和 5 后，只看圆圈会认错。点击图中最多两个像素，补充特征，再调整输出层。'
    : '复用你在 8-3 做好的圆圈检测器。调整每行的权重和阈值，让每张图只亮起对应的数字。';
  return <div className="nv-body nd-body">
    <VisionTools design={design} goal={goal} hints={hints[task]} check={check} testLabel={'测试全部 ' + rows.length + ' 个数字'}>
      <h2>{extra ? '区分相似数字' : '从特征到数字'}</h2>
    </VisionTools>
    {design.solved ? <Success reason={rows.length + ' / ' + rows.length + ' 个标准字形都只亮起正确的输出。'}
      next={extra ? '进入 8-6' : '进入 8-5'} onNext={() => navigate(extra ? 'train' : 'features')}/>
    : checked && misses.length > 0 && <div className="nc-result nc-miss" role="status">
      <strong>{count} / {rows.length} 通过</strong>
      <span>输入 {digit}，{prediction(sample.active)}。{sample.correct ? '这一张正确。' : '应该只亮起 ' + digit + '。'}</span>
      <button onClick={() => select(misses[(misses.indexOf(sample)+1) % misses.length].digit)}>下一个错例</button>
    </div>}
    <div className="nd-board">
      <section className="nd-glyph">
        <h2>输入图像 <b>{digit}</b></h2>
        <p>{extra ? '点击格子添加特征，再点一次移除。' : '切换检测区域，观察神经元的输出。'}</p>
        <div className={'nd-image ' + (extra ? '' : windowIndex === 0 ? 'nd-top' : 'nd-bottom')}>
          <Pixels name={'数字 ' + digit + ' 的点阵'} bits={glyphs[digit]} numbered={extra}
            onPixel={extra ? pick : undefined} highlight={chosen}/>
        </div>
        {extra ? <>
          <strong className="nd-counter">已选 {chosen.length} / 2 个像素</strong>
          <p>{limit === design.current && chosen.length === 2 ? '已选满，请先点选中的格子移除。' : 'P4 代表第 4 格。黑格为 1，白格为 0。'}</p>
        </> : <>
          <div className="nv-examples">{names.map((name,i) =>
            <button key={name} aria-pressed={windowIndex === i} onClick={() => setWindow(i)}>{name}</button>)}</div>
          <p className="nd-readout">{sample.frame.readings.get(hidden[windowIndex].id)!.sum}
            {sample.features[windowIndex] ? ' ≥ ' : ' < '}{hidden[windowIndex].threshold}　输出 {sample.features[windowIndex]}</p>
        </>}
      </section>
      <section className="nd-features">
        <h2>特征层</h2><p>选择一个数字，查看它的计算过程。</p>
        <div className="nd-grid" style={{ gridTemplateColumns: 'minmax(52px, 1.3fr) repeat(' + names.length + ', 1fr)' }}>
          <span>数字</span>{names.map(name => <span key={name}>{name}</span>)}
          {rows.map(row => <button key={row.digit} aria-label={'数字 ' + row.digit} aria-pressed={row === sample}
            className={checked && !row.correct ? 'nd-error' : ''} onClick={() => select(row.digit)}>
            <span><Pixels bits={glyphs[row.digit]}/>{row.digit}</span>
            {row.features.map((value,i) => <b key={i} className={value ? 'nd-lit' : ''}>{value}</b>)}
          </button>)}
        </div>
        <p className={conflicts.length ? 'nd-note nd-warning' : 'nd-note'} data-testid="features-status">{status}</p>
      </section>
      <section className="nd-output">
        <h2>输出层</h2><p>点击权重切换 0、+1、−1。加权和达到阈值时，输出为 1。</p>
        <table aria-label="输出层参数">
          <thead><tr><th>数字</th>{names.map(name => <th key={name}>{name}</th>)}<th>阈值</th><th>和</th><th>输出</th></tr></thead>
          <tbody>{classifiers.map((cell,i) => {
            const id = rows[i].digit;
            const reading = sample.frame.readings.get(cell.id)!;
            const label = '数字 ' + id;
            return <tr key={cell.id} className={reading.value ? sample.correct ? 'nd-correct' : 'nd-incorrect' : ''}>
              <th scope="row">{id}</th>
              {cell.pins.map((pin,j) => <td key={j}><Weight label={label + ' 权重 ' + (j+1)} value={pin.weight}
                onChange={v => design.edit(d => { layers(d.network).classifiers[i].pins[j].weight = v; })}/></td>)}
              <td><Threshold label={label + ' 阈值'} value={cell.threshold} max={4}
                onChange={v => design.edit(d => { layers(d.network).classifiers[i].threshold = v; })}/></td>
              <td>{reading.sum}</td><td><b className={reading.value ? 'nd-lit' : ''}>{reading.value}</b></td>
            </tr>;
          })}</tbody>
        </table>
        <div className={'nd-prediction ' + (sample.correct ? '' : 'nd-warning')} role="status">
          {sample.correct ? <Check size={16}/> : <Lightbulb size={16}/>}输入 {digit}<ChevronRight size={14}/>{prediction(sample.active)}
        </div>
      </section>
    </div>
    <div className="nv-how"><b>怎样通过本题</b>
      <p>每张图都要恰好有一个输出为 1，且对应正确的数字。测试只使用上表中的 {rows.length} 张 3×5 标准字形。</p>
    </div>
  </div>;
}
