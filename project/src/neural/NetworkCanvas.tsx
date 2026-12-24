import { useEffect, useRef, type Dispatch } from 'react';
import {
  Background, Controls, Handle, Position, ReactFlow, ReactFlowProvider, useReactFlow, useUpdateNodeInternals,
  type Node, type NodeProps, type Edge,
} from '@xyflow/react';
import { Activity, Power, Sigma } from 'lucide-react';
import { connectPin, type Diagram, type Edit } from './labModel';
import type { Frame, Neuron } from './network';

type LabNode = Node<{
  value: number | null;
  neuron?: Neuron;
  selected: boolean;
  toggle?: () => void;
}, 'signal'>;
const portY = (i: number) => 55 + 32 * i;
const text = (value: number | null) => value ?? '—';
const signal = (value: number | null) => value === null ? 'open' : value ? 'on' : 'off';

function SignalNode({ id, data }: NodeProps<LabNode>) {
  const { neuron, value, toggle } = data;
  const refresh = useUpdateNodeInternals();
  useEffect(() => { refresh(id); }, [id, neuron?.pins.length, refresh]);
  const source = <Handle id="out" type="source" position={Position.Right} aria-label={id + ' 输出端'} />;
  const target = (index: number, top?: number) => <Handle id={String(index)} type="target" position={Position.Left}
    style={{ top }} aria-label={id + ' 输入端 ' + (index + 1)} />;
  if (!neuron) return <div className={'nl-terminal nl-' + signal(value)}>
    {toggle ? source : target(0)}
    <span>{toggle ? '输入' : '输出'} <b>{id}</b></span>
    {toggle ? <button aria-label={'切换输入 ' + id} aria-pressed={!!value} className="nl-bit nodrag nopan" onClick={toggle}>
      <Power size={15}/>{text(value)}
    </button> : <strong key={text(value)} aria-label="输出 Y" className="nl-bit">{text(value)}</strong>}
  </div>;
  return <div className={'nl-cell nl-' + signal(value) + (data.selected ? ' nl-selected' : '')}>
    <div className="nl-cell-head"><Sigma size={16}/><b>{id}</b><span>神经元</span><strong key={text(value)}>{text(value)}</strong></div>
    {neuron.pins.map((pin, i) => <div className="nl-cell-line" key={i}>
      {target(i, portY(i))}<span key={pin.source ?? 'open'}>{pin.source ?? '未接线'}</span><b>× {pin.weight}</b>
    </div>)}
    <div className="nl-cell-foot"><Activity size={14}/>阈值 {neuron.threshold}</div>
    {source}
  </div>;
}

const nodeTypes = { signal: SignalNode };
type Props = {
  diagram: Diagram;
  frame: Frame;
  selected: string;
  dispatch: Dispatch<Edit>;
  toggle: (name: string) => void;
  fitKey: number;
};
const fit = { padding: 0.2, maxZoom: 1.25 };
function Canvas({ diagram: { network, positions }, frame, selected, dispatch, toggle, fitKey }: Props) {
  const flow = useReactFlow<LabNode>();
  const host = useRef<HTMLDivElement>(null);
  const shape = network.neurons.map(n => n.id + ':' + n.pins.length).join(',');
  useEffect(() => {
    const resize = () => { void flow.fitView(fit); };
    const observer = new ResizeObserver(resize);
    if (host.current) observer.observe(host.current);
    const request = requestAnimationFrame(resize);
    return () => { observer.disconnect(); cancelAnimationFrame(request); };
  }, [shape, flow, fitKey]);
  const nodes: LabNode[] = [];
  const edges: Edge[] = [];
  const node = (id: string, data: LabNode['data']) =>
    nodes.push({ id, position: positions[id], type: 'signal', data, ariaLabel: id, selected: data.selected });
  const wire = (source: string | null, target: string, pin: number) => {
    if (!source) return;
    const value = frame.values.get(source);
    edges.push({ id: target + '-' + pin, source, target, sourceHandle: 'out', targetHandle: String(pin),
      style: { stroke: value == null ? '#bb8733' : value ? '#16866c' : '#90a5b0', strokeWidth: 2.5,
        strokeDasharray: value == null ? '5 5' : undefined }, interactionWidth: 16 });
  };
  for (const id of network.inputs) node(id, { value: frame.values.get(id)!, selected: false, toggle: () => toggle(id) });
  for (const neuron of network.neurons) {
    node(neuron.id, { value: frame.values.get(neuron.id)!, neuron, selected: selected === neuron.id });
    neuron.pins.forEach((p, i) => wire(p.source, neuron.id, i));
  }
  for (const { id, source } of network.outputs) {
    node(id, { value: frame.outputs[id], selected: false });
    wire(source, id, 0);
  }
  const select = (id: string) => {
    if (network.neurons.some(n => n.id === id)) dispatch({ type: 'select', id });
  };
  return <div className="nl-canvas" ref={host}>
    <ReactFlow<LabNode> nodes={nodes} edges={edges} nodeTypes={nodeTypes} fitView fitViewOptions={fit}
      minZoom={0.15} maxZoom={2} deleteKeyCode={null} multiSelectionKeyCode={null}
      onNodeClick={(_, n) => select(n.id)} onNodeDragStart={(_, n) => select(n.id)}
      onNodesChange={changes => {
        for (const change of changes) {
          if (change.type !== 'position' || !change.position) continue;
          const { id, position } = change;
          dispatch({ type: 'change', group: 'move-' + id, apply: d => { d.positions[id] = position; } });
        }
      }}
      onNodeDragStop={() => dispatch({ type: 'finish' })}
      onConnect={c => dispatch({ type: 'change', apply: d => {
        connectPin(d, c.target, Number(c.targetHandle), c.source);
        if (c.target !== 'Y') return c.target;
      } })}
      onEdgeDoubleClick={(_, e) => dispatch({ type: 'change', apply: d => connectPin(d, e.target, Number(e.targetHandle), null) })}
      connectionLineStyle={{ stroke: '#16866c', strokeWidth: 2.5 }}>
      <Background color="#c6d3d7" gap={20} size={1.3}/>
      <Controls position="bottom-left" orientation="horizontal" showInteractive={false} fitViewOptions={fit}
        aria-label="画布缩放" />
    </ReactFlow>
  </div>;
}
export function NetworkCanvas(props: Props) {
  return <ReactFlowProvider><Canvas {...props}/></ReactFlowProvider>;
}
