import { useState } from 'react';
import type { Workspace } from './storage';
import { MAX_SOLUTIONS, solutionDirty, type SolutionAction } from './solutions';

export function SolutionBar({ workspace, disabled, onAction }: {
  workspace: Workspace; disabled: boolean; onAction: (action: SolutionAction) => string | null;
}) {
  const group = workspace.solutions[workspace.currentLevel];
  const active = group.items.find(item => item.id === group.activeId)!;
  const dirty = solutionDirty(workspace, workspace.currentLevel);
  const [dialog, setDialog] = useState<'copy' | 'rename' | null>(null);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [target, setTarget] = useState<string | null>(null);
  const close = () => { setDialog(null); setTarget(null); setError(''); };
  const finish = (action: SolutionAction) => { const message = onAction(action); if (message) setError(message); else close(); };
  return <section className="solution-bar" aria-label="本关方案">
    <label>方案 <select aria-label="当前方案" value={group.activeId} disabled={disabled} onChange={event => {
      if (dirty) setTarget(event.target.value); else finish({ type: 'switch', id: event.target.value });
    }}>{group.items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
    <span className={dirty ? 'solution-dirty' : ''} data-testid="solution-status">{dirty ? '草稿有改动，尚未存入方案' : '草稿与方案一致'}</span>
    <button disabled={disabled} onClick={() => finish({ type: 'save' })}>保存当前方案</button>
    <button disabled={disabled || group.items.length >= MAX_SOLUTIONS} onClick={() => { setDialog('copy'); setName(`${active.name} 副本`.slice(0, 60)); }}>另存为新方案</button>
    <button disabled={disabled} onClick={() => { setDialog('rename'); setName(active.name); }}>重命名方案</button>
    <small>{group.items.length} / {MAX_SOLUTIONS}</small>
    {(dialog || target) && <div className="modal-backdrop" onKeyDown={event => { event.stopPropagation(); if (event.key === 'Escape') close(); }}>
      <section className="reset-dialog solution-dialog" role="dialog" aria-modal="true" aria-labelledby="solution-dialog-title">
        <h2 id="solution-dialog-title">{target ? '切换前处理草稿' : dialog === 'copy' ? '另存为新方案' : '重命名方案'}</h2>
        {target ? <><p>当前草稿尚未保存到“{active.name}”。保存后切换会更新这个方案；放弃后切换会恢复目标方案。通关证明保持独立。</p>
          <div><button disabled={disabled} onClick={() => finish({ type: 'switch', id: target, saveCurrent: true })}>保存当前方案后切换</button>
          <button disabled={disabled} onClick={() => finish({ type: 'switch', id: target })}>放弃改动并切换</button></div></>
          : <><p>{dialog === 'copy' ? '将当前草稿保存为独立快照，原方案保留。' : '名称仅用于区分方案，不代表已经通过测试。'}</p>
            <label className="property-input">方案名称<input autoFocus aria-label="方案名称" value={name} maxLength={60} onChange={event => setName(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && name.trim() && !disabled) finish({ type: dialog!, name }); }} /></label>
            <button disabled={disabled || !name.trim()} onClick={() => finish({ type: dialog!, name })}>确认保存方案名称</button></>}
        {error && <p role="alert">{error}</p>}
        <button className="secondary-button" onClick={close}>取消</button>
      </section>
    </div>}
  </section>;
}
