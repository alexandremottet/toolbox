import { Handle, Position, type NodeProps } from '@xyflow/react';
import { NODE_SPECS, type NodeType } from '@toolbox/cnc-core';
import type { CSSProperties } from 'react';
import { summarize } from './summary';

export function BlockNode({ type, data, selected }: NodeProps) {
  const t = type as NodeType;
  const spec = NODE_SPECS[t];
  return (
    <div className="bnode text-sm" data-selected={selected ? 'true' : undefined} style={{ '--band': spec.color } as CSSProperties}>
      {t !== 'start' && <Handle type="target" position={Position.Left} />}
      <div className="px-2.5 py-1.5">
        <div className="text-xs font-semibold uppercase tracking-wide">{spec.label}</div>
        <div className="truncate font-mono text-xs text-c-muted">{summarize({ type: t, data } as never)}</div>
      </div>
      <Handle type="source" position={Position.Right} />
    </div>
  );
}
