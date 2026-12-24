import { useEffect, useMemo, useRef, useState } from 'react';
import type { Workspace } from './storage';
import { solutionDirty } from './solutions';
import { backgroundTask } from './workerClient';
import { comparisonSourceKey, type ComparisonResult, type ComparedSolution } from './comparison';
import { EFFICIENCY_MODEL } from './efficiency';
import { PUBLIC_TEST_VERSION } from './efficiencyCycles';

const columns = [
  ['gateInstances', '逻辑门实例'], ['bitGateCount', '单比特门'], ['dffBits', 'DFF位'],
  ['ramBits', 'RAM位'], ['romBits', 'ROM位'], ['logicDepth', '逻辑深度'], ['estimatedDelay', '模型延迟'],
] as const;
const delta = (value: number) => value > 0 ? `+${value}` : String(value);
export function ComparisonPanel({ workspace, disabled }: { workspace: Workspace; disabled: boolean }) {
  const levelId = workspace.currentLevel, group = workspace.solutions[levelId];
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(() => group.items.slice(0, 2).map(item => item.id));
  const chosen = useMemo(() => group.items.filter(item => selected.includes(item.id)), [group.items, selected]);
  const sourceKey = useMemo(() => comparisonSourceKey(levelId, chosen, workspace.library), [levelId, chosen, workspace.library]);
  const [result, setResult] = useState<{ sourceKey: string; data: ComparisonResult } | null>(null);
  const [phase, setPhase] = useState<'idle' | 'running' | 'cancelled' | 'error'>('idle');
  const [error, setError] = useState('');
  const sequence = useRef(0), task = useRef<AbortController | null>(null);
  const latest = useRef({ sourceKey, open, disabled }); latest.current = { sourceKey, open, disabled };
  const cancel = () => { sequence.current++; task.current?.abort(); task.current = null; setPhase('cancelled'); };
  useEffect(() => {
    if (task.current) { sequence.current++; task.current.abort(); task.current = null; setPhase('cancelled'); }
  }, [sourceKey, disabled]);
  useEffect(() => () => { sequence.current++; task.current?.abort(); }, []);
  const run = async () => {
    if (disabled || chosen.length < 2) return;
    task.current?.abort(); const controller = new AbortController(); task.current = controller;
    const requestId = ++sequence.current;
    setPhase('running'); setError(''); setResult(null);
    try {
      const data = await backgroundTask<ComparisonResult>('compare', { comparison: { requestId, levelId,
        solutions: chosen, library: workspace.library, modelVersion: EFFICIENCY_MODEL, testSetVersion: PUBLIC_TEST_VERSION } }, controller.signal);
      if (sequence.current !== requestId) return;
      if (latest.current.sourceKey !== sourceKey || !latest.current.open || latest.current.disabled) { setPhase('cancelled'); return; }
      if (data.requestId !== requestId || data.levelId !== levelId || data.modelVersion !== EFFICIENCY_MODEL || data.testSetVersion !== PUBLIC_TEST_VERSION) throw new Error('比较结果版本或请求不匹配，请重新比较。');
      setResult({ sourceKey, data }); setPhase('idle');
    } catch (caught) {
      if (sequence.current !== requestId) return;
      if ((caught as Error).name === 'AbortError') setPhase('cancelled');
      else { setError((caught as Error).message); setPhase('error'); }
    } finally { if (sequence.current === requestId) task.current = null; }
  };
  const stale = result !== null && result.sourceKey !== sourceKey;
  const data = stale ? null : result?.data;
  const valid = data?.rows.filter(row => row.status === 'valid' && row.metrics) ?? [];
  const baseline = valid[0];
  const names = new Map(group.items.map(item => [item.id, item.name]));
  const cycleRows = valid.filter(row => row.metrics!.cycles !== null);
  const cycleCases = [...new Set(cycleRows.flatMap(row => row.metrics!.cycles!.caseIds))];
  function metricCell(row: ComparedSolution, key: typeof columns[number][0]) {
    const value = row.metrics![key], base = baseline!.metrics![key];
    const values = valid.map(item => item.metrics![key]);
    const best = Math.min(...values), identical = values.every(item => item === value);
    return <td key={key}><strong>{value}</strong>{valid.length > 1 && <small>Δ {delta(value - base)}{identical ? ' · 相同' : value === best ? ' · 最小' : ''}</small>}</td>;
  }
  return <section className="comparison-panel" aria-label="方案效率比较">
    <button className="comparison-toggle" aria-expanded={open} onClick={() => { if (open && task.current) cancel(); setOpen(!open); }}> {open ? '收起方案比较' : '比较已保存方案'} </button>
    {open && <div className="comparison-body">
      <p>比较同关已保存快照，使用相同公开输入、零初始状态、时钟序列及指定ROM程序。比较不修改草稿或通关进度。</p>
      {solutionDirty(workspace, levelId) && <p className="comparison-notice">当前草稿有未存入方案的改动，本次比较不包含这些改动；需要时请先保存当前方案。</p>}
      <fieldset className="comparison-choices"><legend>选择至少两个方案</legend>{group.items.map((item, index) => <label key={item.id}><input type="checkbox" checked={selected.includes(item.id)} onChange={event => setSelected(ids => event.target.checked ? [...ids, item.id] : ids.filter(id => id !== item.id))} />{item.name}<small>（{index + 1}）</small></label>)}</fieldset>
      <div className="comparison-actions"><button className="test-button" disabled={disabled || chosen.length < 2 || phase === 'running'} onClick={() => void run()}>开始比较</button>
        {phase === 'running' && <button className="secondary-button" onClick={cancel}>取消比较</button>}
        <span role="status" data-testid="comparison-status">{disabled ? '工作区正在执行其他任务' : phase === 'running' ? '正在后台验证和分析，可继续编辑草稿…' : stale ? '所选方案或依赖已变化，结果已过期，请重新比较。' : phase === 'cancelled' ? '比较已取消；未完成结果不会显示。' : data ? `比较完成：${valid.length} / ${data.rows.length} 个方案可比较` : chosen.length < 2 ? '请先保存并选择至少两个方案。' : '准备比较'}</span>
      </div>
      {error && phase === 'error' && <p role="alert">比较失败：{error}</p>}
      {data && <>
        <p>{valid.length >= 2 ? `差值Δ以“${names.get(baseline.solutionId)}”为基准。逐项看取舍，不计算综合总分；较少的门不一定有更短的路径。` : '有效方案不足两个，不能形成有效差异比较。'}</p>
        <div className="comparison-table-wrap" role="region" aria-label="方案比较结果，可横向滚动" tabIndex={0}><table className="comparison-table"><thead><tr><th>方案</th><th>正确性 / 状态</th>{columns.map(([key, label]) => <th key={key}>{label}</th>)}</tr></thead>
          <tbody>{data.rows.map(row => <tr key={row.solutionId} data-solution-id={row.solutionId}><th scope="row">{names.get(row.solutionId)}{row === baseline && valid.length > 1 && <small>基准方案</small>}</th>
            <td>{row.correctness.passed ? `${row.correctness.passedCases} / ${row.correctness.totalCases} 通过` : '未通过'}{row.status !== 'valid' && <small>{row.status === 'unsupported' ? '不支持分析' : '不参与比较'}</small>}</td>
            {row.status === 'valid' && row.metrics ? columns.map(([key]) => metricCell(row, key)) : <td colSpan={columns.length} className="comparison-failure">{row.reason}</td>}</tr>)}</tbody></table></div>
        {!cycleRows.length && <p>周期数：{valid.length ? '不适用（组合电路）。' : '无有效结果。'}</p>}
        {!!cycleRows.length && <details className="comparison-cycles"><summary>周期明细（{cycleRows[0].metrics!.cycles!.kind === 'completion' ? '正常停机的有效周期' : '固定测试序列，不作速度排名'}）</summary>
          <div className="comparison-table-wrap"><table className="comparison-table"><thead><tr><th>测试场景</th>{cycleRows.map(row => <th key={row.solutionId}>{names.get(row.solutionId)}</th>)}</tr></thead><tbody>{cycleCases.map(id => {
            const first = cycleRows[0].metrics!.cycles!, base = first.perCase[first.caseIds.indexOf(id)];
            return <tr key={id}><th scope="row">{data.caseLabels[id] ?? id}</th>{cycleRows.map(row => { const metric = row.metrics!.cycles!, index = metric.caseIds.indexOf(id), value = metric.perCase[index];
              return <td key={row.solutionId}>{index < 0 ? '不参与' : value}{metric.kind === 'completion' && index >= 0 && base !== undefined && cycleRows.length > 1 && <small>Δ {delta(value - base)}</small>}</td>; })}</tr>;
          })}</tbody></table></div>
          {cycleRows[0].metrics!.cycles!.excluded.map(item => <p key={item.caseId}>{data.caseLabels[item.caseId] ?? item.caseId}：{item.reason}</p>)}
        </details>}
        <details className="comparison-explanation"><summary>指标说明与模型假设</summary>
          <p>逻辑门实例按元件计数；单比特门为门位宽之和。存储位分别统计DFF、RAM、ROM。组件已展开，未使用的硬件仍计入资源。</p>
          <p>模型延迟不是纳秒：NOT/NAND/AND/OR为1，XOR/XNOR为2，RAM/ROM读为4；DFF时钟到输出及同步端点建立各为1。按位计算最长路径，支持合法时序反馈。</p>
          {[...new Set(valid.flatMap(row => row.warnings))].map(warning => <p key={warning}>{warning}</p>)}
        </details>
      </>}
      <p className="comparison-version">模型：{EFFICIENCY_MODEL} · 测试：{PUBLIC_TEST_VERSION} · 刷新或切关后需重新比较</p>
    </div>}
  </section>;
}
