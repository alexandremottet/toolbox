import '@xyflow/react/dist/style.css';
import {
  Background,
  BackgroundVariant,
  Controls,
  MarkerType,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  type Connection,
  type Edge,
  type Node,
} from '@xyflow/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { builtinScope, compile, createNode, NODE_SPECS, newId, paramValues, type GraphNode, type NodeType, type Template, type TemplateGraph, type TemplateParam } from '@toolbox/cnc-core';
import { downloadText } from '@toolbox/platform';
import { useData } from '../../shared/data';
import { BlockNode } from './BlockNode';
import { NodeForm } from './NodeForm';
import { GcodeView } from './GcodeView';
import { ParamsPanel } from './ParamsPanel';
import { Preview } from './Preview';
import { summarize } from './summary';

const nodeTypes = Object.fromEntries(Object.keys(NODE_SPECS).map((k) => [k, BlockNode]));
const NODE_TYPES = Object.keys(NODE_SPECS).filter((k) => k !== 'start') as NodeType[];
const edgeOptions = { markerEnd: { type: MarkerType.ArrowClosed, color: '#8b9197' } };
const SAVE_DEBOUNCE_MS = 300;

const toRf = (g: TemplateGraph): { nodes: Node[]; edges: Edge[] } => ({
  nodes: g.nodes.map((n) => ({ id: n.id, type: n.type, position: n.position, data: n.data as Record<string, unknown>, deletable: n.type !== 'start' })),
  edges: g.edges.map((e) => ({ id: e.id, source: e.source, target: e.target })),
});

const toGraph = (nodes: Node[], edges: Edge[]): TemplateGraph => ({
  nodes: nodes.map((n) => ({ id: n.id, type: n.type, position: { x: n.position.x, y: n.position.y }, data: n.data }) as GraphNode),
  edges: edges.map((e) => ({ id: e.id, source: e.source, target: e.target })),
});

/** Ids of the chain from start, in run order. */
function chainOrder(nodes: Node[], edges: Edge[]): string[] {
  const next = new Map(edges.map((e) => [e.source, e.target]));
  const out: string[] = [];
  let cur = nodes.find((n) => n.type === 'start')?.id;
  while (cur && !out.includes(cur)) {
    out.push(cur);
    cur = next.get(cur);
  }
  return out;
}

interface Props {
  scope: string;
  templateId: string;
  onBack: () => void;
}

function Editor({ template, scope, onBack }: { template: Template; scope: string; onBack: () => void }) {
  const { data, update } = useData();
  const initial = useMemo(() => toRf(template.graph), [template.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>(initial.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(initial.edges);
  const [hover, setHover] = useState<string>();
  const first = useRef(true);
  const [params, setParams] = useState<TemplateParam[]>(template.params);
  const written = useRef({ graph: template.graph, params: template.params });

  // Template replaced from outside (remote save, conflict reload): adopt it, drop local pending edit.
  useEffect(() => {
    if (template.graph === written.current.graph && template.params === written.current.params) return;
    written.current = { graph: template.graph, params: template.params };
    const rf = toRf(template.graph);
    first.current = true;
    setNodes(rf.nodes);
    setEdges(rf.edges);
    setParams(template.params);
  }, [template.graph, template.params]); // eslint-disable-line react-hooks/exhaustive-deps

  const graph = useMemo(() => toGraph(nodes, edges), [nodes, edges]);
  const result = useMemo(() => compile(graph, data.settings, { params }), [graph, data.settings, params]);
  const vars = useMemo(() => ({ ...builtinScope(data.settings), ...paramValues(params) }), [data.settings, params]);
  const selected = nodes.find((n) => n.selected);
  const order = chainOrder(nodes, edges);
  const activeId = hover ?? selected?.id;

  // Persist graph (debounced); skip the initial mount.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => {
      written.current = { graph, params };
      const apply = (list: Template[]) => list.map((x) => (x.id === template.id ? { ...x, graph, params, updatedAt: Date.now() } : x));
      update((d) =>
        scope === 'library'
          ? { ...d, library: apply(d.library) }
          : { ...d, projects: d.projects.map((p) => (p.id === scope ? { ...p, templates: apply(p.templates), updatedAt: Date.now() } : p)) },
      );
    }, SAVE_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [graph, params]); // eslint-disable-line react-hooks/exhaustive-deps

  const select = (id: string) => setNodes((ns) => ns.map((n) => ({ ...n, selected: n.id === id })));

  const addNode = (type: NodeType) => {
    const tail = order.length ? nodes.find((n) => n.id === order[order.length - 1]) : undefined;
    const pos = tail ? { x: tail.position.x + 260, y: tail.position.y } : { x: 0, y: 0 };
    const node = createNode(type, pos);
    setNodes((ns) => [...ns.map((n) => ({ ...n, selected: false })), { id: node.id, type, position: pos, data: node.data as Record<string, unknown>, selected: true, deletable: true }]);
    if (tail) setEdges((es) => [...es, { id: newId(), source: tail.id, target: node.id }]);
  };

  const onConnect = (c: Connection) =>
    setEdges((es) => [...es.filter((e) => e.source !== c.source && e.target !== c.target), { id: newId(), source: c.source, target: c.target }]);

  const patchNode = (id: string, patch: Record<string, unknown>) =>
    setNodes((ns) => ns.map((n) => (n.id === id ? { ...n, data: { ...n.data, ...patch } } : n)));

  const deleteNode = (id: string) => {
    setNodes((ns) => ns.filter((n) => n.id !== id));
    setEdges((es) => es.filter((e) => e.source !== id && e.target !== id));
  };

  const nameOf = (id?: string) => {
    const n = nodes.find((x) => x.id === id);
    return n ? NODE_SPECS[n.type as NodeType].label : '';
  };

  return (
    <div className="flex min-h-full flex-col lg:h-full">
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-c-line bg-c-panel px-3">
        <button className="tbtn" onClick={onBack}>
          ← Retour
        </button>
        <h2 className="min-w-0 truncate text-sm font-semibold">{template.name}</h2>
        <button className="tbtn-accent ml-auto" disabled={result.errors.length > 0} onClick={() => downloadText(`${template.name}.nc`, result.gcode)}>
          Exporter .nc
        </button>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-px bg-c-line lg:grid-cols-[200px_minmax(0,1fr)_300px]">
        <div className="flex min-h-0 flex-col gap-px bg-c-line">
          <section className="flex shrink-0 flex-col bg-c-panel" aria-label="Palette de blocs">
            <h3 className="panel-header">Blocs</h3>
            <div className="flex flex-col py-1">
              {NODE_TYPES.map((t) => (
                <button key={t} className="row flex h-7 cursor-pointer items-center gap-2 px-2 text-left text-sm" onClick={() => addNode(t)}>
                  <span className="h-2.5 w-2.5 shrink-0" style={{ background: NODE_SPECS[t].color }} aria-hidden />
                  {NODE_SPECS[t].label}
                </button>
              ))}
            </div>
          </section>
          <section className="flex max-h-72 min-h-40 flex-col bg-c-panel lg:max-h-none lg:flex-1" aria-label="Séquence">
            <h3 className="panel-header">Séquence</h3>
            <div className="min-h-0 flex-1 overflow-auto">
              {order.map((id, k) => {
                const n = nodes.find((x) => x.id === id)!;
                const on = selected?.id === id;
                return (
                  <button
                    key={id}
                    onClick={() => select(id)}
                    onMouseEnter={() => setHover(id)}
                    onMouseLeave={() => setHover(undefined)}
                    aria-current={on}
                    className={`row flex w-full cursor-pointer flex-col border-l-[3px] px-2 py-1 text-left text-sm ${on ? 'border-l-c-hl bg-c-hl-soft' : 'border-l-transparent'}`}
                  >
                    <span className="flex items-center gap-1.5">
                      <span className="w-4 font-mono text-xs text-c-muted">{k + 1}.</span>
                      <span className="h-2 w-2 shrink-0" style={{ background: NODE_SPECS[n.type as NodeType].color }} aria-hidden />
                      {nameOf(id)}
                    </span>
                    <span className="truncate pl-5 font-mono text-xs text-c-muted">{summarize({ type: n.type as NodeType, data: n.data } as never)}</span>
                  </button>
                );
              })}
              {nodes.length > order.length && <p className="p-2 text-xs text-c-warn">{nodes.length - order.length} bloc(s) non reliés au départ.</p>}
            </div>
          </section>
        </div>

        <div className="flex min-h-0 min-w-0 flex-col gap-px bg-c-line">
          <section className="flex h-80 min-h-0 flex-col bg-c-panel lg:h-auto lg:flex-[55]">
            <h3 className="panel-header">Graphe</h3>
            <div className="min-h-0 flex-1" data-testid="flow">
              <ReactFlow
                nodes={nodes}
                edges={edges}
                nodeTypes={nodeTypes}
                defaultEdgeOptions={edgeOptions}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                onConnect={onConnect}
                isValidConnection={(c) => c.source !== c.target}
                fitView
                deleteKeyCode={['Delete', 'Backspace']}
                proOptions={{ hideAttribution: true }}
              >
                <Background variant={BackgroundVariant.Dots} gap={16} size={1} color="var(--c-dot)" />
                <Controls showInteractive={false} />
              </ReactFlow>
            </div>
          </section>
          <section className="flex min-h-0 flex-col bg-c-panel lg:flex-[45]" aria-label="Aperçu">
            <h3 className="panel-header">Aperçu</h3>
            <div className="grid min-h-0 flex-1 grid-cols-1 gap-px bg-c-line lg:grid-cols-[minmax(0,1fr)_340px]">
              <div className="h-72 min-h-0 min-w-0 lg:h-auto">
                <Preview result={result} activeId={activeId} onSelect={select} />
              </div>
              <div className="flex h-56 min-h-0 flex-col bg-c-screen lg:h-auto">
                <h3 className="panel-header">G-code · {result.lineNodes.length} lignes</h3>
                <div className="min-h-0 flex-1">
                  <GcodeView gcode={result.gcode} lineNodes={result.lineNodes} activeId={activeId} scrollKey={selected?.id} />
                </div>
              </div>
            </div>
          </section>
        </div>

        <div className="flex min-h-0 flex-col gap-px bg-c-line">
          <ParamsPanel params={params} onChange={setParams} />
          <section className="flex min-h-40 flex-col bg-c-panel lg:flex-1" aria-label="Propriétés">
            <h3 className="panel-header">Propriétés</h3>
            <div className="min-h-0 flex-1 overflow-auto">
              {selected ? (
                <NodeForm node={{ id: selected.id, type: selected.type as NodeType, data: selected.data } as never} onChange={patchNode} onDelete={deleteNode} scope={vars} />
              ) : (
                <p className="p-3 text-sm text-c-muted">Sélectionner un bloc pour modifier ses paramètres.</p>
              )}
            </div>
          </section>
          <section className="flex max-h-56 shrink-0 flex-col bg-c-panel" aria-label="Diagnostics">
            <h3 className="panel-header">
              Diagnostics
              {result.errors.length + result.warnings.length > 0 && <span className="ml-auto font-mono">{result.errors.length} err · {result.warnings.length} avert.</span>}
            </h3>
            <ul className="min-h-0 flex-1 overflow-auto text-sm">
              {result.errors.length === 0 && result.warnings.length === 0 && <li className="p-2 text-c-idle">Aucun problème.</li>}
              {result.errors.map((i, k) => (
                <li key={`e${k}`} className="row border-l-[3px] border-l-c-alarm">
                  <button className="w-full cursor-pointer px-2 py-1 text-left text-c-alarm" onClick={() => i.nodeId && select(i.nodeId)}>
                    Erreur : {i.message}
                  </button>
                </li>
              ))}
              {result.warnings.map((i, k) => (
                <li key={`w${k}`} className="row border-l-[3px] border-l-c-warn">
                  <button className="w-full cursor-pointer px-2 py-1 text-left text-c-warn" onClick={() => i.nodeId && select(i.nodeId)}>
                    Avertissement : {i.message}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}

export function TemplateEditor({ scope, templateId, onBack }: Props) {
  const { data } = useData();
  const list = scope === 'library' ? data.library : (data.projects.find((p) => p.id === scope)?.templates ?? []);
  const template = list.find((t) => t.id === templateId);
  if (!template) {
    return (
      <div className="flex flex-col items-start gap-3 p-3">
        <p className="text-c-muted">Modèle introuvable.</p>
        <button className="tbtn" onClick={onBack}>
          ← Retour
        </button>
      </div>
    );
  }
  return (
    <ReactFlowProvider>
      <Editor key={template.id} template={template} scope={scope} onBack={onBack} />
    </ReactFlowProvider>
  );
}
