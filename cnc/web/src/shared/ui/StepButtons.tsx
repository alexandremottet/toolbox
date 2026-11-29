import { useEffect, useRef } from 'react';

const decimals = (n: number) => {
  const s = String(n);
  const i = s.indexOf('.');
  return i < 0 ? 0 : s.length - i - 1;
};

/** `value` moved by `dir` steps, rounded to the step's precision (no 0.30000000000000004), clamped to min / max. */
export function stepValue(value: number, dir: number, step = 1, min?: number, max?: number): number {
  const d = Math.min(6, Math.max(decimals(value), decimals(step)));
  let n = Number((value + dir * step).toFixed(d));
  if (min !== undefined && n < min) n = min;
  if (max !== undefined && n > max) n = max;
  return n;
}

/** ArrowUp / ArrowDown direction of a key event (Shift = ×10), else 0. */
export function arrowDir(e: { key: string; shiftKey: boolean }): number {
  const k = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0;
  return e.shiftKey ? k * 10 : k;
}

const REPEAT_DELAY = 400;
const REPEAT_EVERY = 80;

/** ▲ / ▼ buttons beside a number field; held down, they repeat. */
export function StepButtons({ label, onStep, disabled }: { label?: string; onStep: (dir: 1 | -1) => void; disabled?: boolean }) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const step = useRef(onStep);
  step.current = onStep;
  const stop = () => clearTimeout(timer.current);
  useEffect(() => stop, []);
  const start = (dir: 1 | -1) => {
    stop();
    step.current(dir);
    const again = () => {
      step.current(dir);
      timer.current = setTimeout(again, REPEAT_EVERY);
    };
    timer.current = setTimeout(again, REPEAT_DELAY);
  };
  const btn = (dir: 1 | -1) => (
    <button
      type="button"
      tabIndex={-1}
      disabled={disabled}
      aria-label={`${dir > 0 ? 'Augmenter' : 'Diminuer'}${label ? ` ${label}` : ''}`}
      className="flex flex-1 items-center justify-center border border-c-line bg-c-raised px-1 text-[9px] leading-none text-c-muted hover:bg-c-hover hover:text-c-fg disabled:opacity-40"
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        start(dir);
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && step.current(dir)}
    >
      {dir > 0 ? '▲' : '▼'}
    </button>
  );
  return (
    <span className="flex w-5 shrink-0 flex-col self-stretch">
      {btn(1)}
      {btn(-1)}
    </span>
  );
}
