import { useEffect, useRef, useState } from 'react';
import { describeResponse } from '@toolbox/cnc-core';
import { useMachine } from '../../shared/machine';

export function Console() {
  const m = useMachine();
  const [text, setText] = useState('');
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.scrollTo?.({ top: box.current.scrollHeight });
  }, [m.lines.length]);
  return (
    <section className="panel flex flex-col gap-2 p-2 pt-0" aria-label="Console">
      <h2 className="panel-header -mx-2">Console</h2>
      <div
        ref={box}
        className="h-48 overflow-auto border border-c-line bg-c-screen p-2 font-mono text-xs text-c-screen-fg"
        data-testid="console"
      >
        {m.lines.map((l) => {
          const hint = l.dir === 'rx' ? describeResponse(l.text) : undefined;
          return (
            <div key={l.id} className={hint ? 'text-c-alarm' : l.dir === 'tx' ? 'text-c-accent' : ''}>
              {l.dir === 'tx' ? '> ' : ''}
              {l.text}
              {hint && <span className="ml-2 font-sans">— {hint}</span>}
            </div>
          );
        })}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) m.sendLines([text.trim()]);
          setText('');
        }}
      >
        <input
          className="tfield min-w-0 flex-1 font-mono"
          aria-label="Commande"
          placeholder="G-code ou $…"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button className="tbtn" type="submit" disabled={!m.up || !m.connected}>
          Envoyer
        </button>
      </form>
    </section>
  );
}
