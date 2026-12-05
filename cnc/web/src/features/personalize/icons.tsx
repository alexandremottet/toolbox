import type { ReactNode } from 'react';
import { KEY_ACTIONS, type Axis, type KeyAction } from '@toolbox/cnc-core';

// Axis letters drawn as strokes (no <text>) so screen and print match.
const LETTER: Record<Axis, (x: number, y: number) => string> = {
  x: (x, y) => `M${x} ${y}l6 6M${x + 6} ${y}l-6 6`,
  y: (x, y) => `M${x} ${y}l3 3.5l3 -3.5M${x + 3} ${y + 3.5}v2.5`,
  z: (x, y) => `M${x} ${y}h6l-6 6h6`,
};

function jog(axis: Axis, dir: 1 | -1): ReactNode {
  if (axis === 'z') {
    return dir > 0 ? (
      <>
        <path d="M3 4h12M9 20V8M5 12l4-4 4 4" />
        <path d={LETTER.z(15.5, 13)} />
      </>
    ) : (
      <>
        <path d="M3 20h12M9 4v12M5 12l4 4 4-4" />
        <path d={LETTER.z(15.5, 5)} />
      </>
    );
  }
  if (axis === 'x')
    return (
      <>
        <path d={dir > 0 ? 'M3 9h16M14 4l5 5-5 5' : 'M21 9H5M10 4L5 9l5 5'} />
        <path d={LETTER.x(14, 15.5)} />
      </>
    );
  return (
    <>
      <path d={dir > 0 ? 'M8 21V5M3 10l5-5 5 5' : 'M8 3v16M3 14l5 5 5-5'} />
      <path d={LETTER.y(15, 9)} />
    </>
  );
}

function body(action: KeyAction): ReactNode {
  switch (action.kind) {
    case 'jog':
      return jog(action.axis, action.dir);
    case 'step':
      return (
        <>
          <rect x="2" y="3" width="20" height="9" rx="1" />
          <path d="M6 3v4M10 3v5.5M14 3v4M18 3v5.5" />
          <path d={action.dir > 0 ? 'M8.5 18.5h7M12 15v7' : 'M8.5 18.5h7'} />
        </>
      );
    case 'jogMode':
      return (
        <>
          <path d="M3 8h4M9 8h4M15 8h2" />
          <path d="M3 16h14M15 13.5l3 2.5-3 2.5" />
        </>
      );
    case 'home':
      return (
        <>
          <path d="M2.5 11.5L12 3l9.5 8.5M5 9.5V21h14V9.5" />
          <circle cx="12" cy="15.5" r="2.5" />
          <path d="M12 11.5v2M12 17.5v2M8 15.5h2M14 15.5h2" />
        </>
      );
    case 'unlock':
      return (
        <>
          <rect x="3" y="11" width="18" height="11" rx="2" />
          <path d="M7 11V7a5 5 0 0 1 9.9-1M12 15.5v2.5" />
        </>
      );
    case 'probe':
      return (
        <>
          <path d="M3 20.5h18M9 2v10l3 8.5 3-8.5V2M9 7h6" />
          <path d="M5 13l2.5 2M19 13l-2.5 2" />
        </>
      );
    case 'holdResume':
      return (
        <>
          <path d="M4.5 5v14M9.5 5v14" />
          <path d="M14.5 5l7 7-7 7z" />
        </>
      );
    case 'stop':
      return (
        <>
          <path d="M7.9 2h8.2L22 7.9v8.2L16.1 22H7.9L2 16.1V7.9z" fill="currentColor" fillOpacity="0.15" />
          <path d="M7 12h10" />
        </>
      );
    case 'zero':
      return (
        <>
          <circle cx="12" cy="12" r="7.5" />
          <circle cx="12" cy="12" r="1.8" />
          <path d="M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4" />
        </>
      );
    case 'jogCancel':
      return (
        <>
          <path d="M7.9 2h8.2L22 7.9v8.2L16.1 22H7.9L2 16.1V7.9z" />
          <path d="M8.5 12h7M12.5 9l3 3-3 3" />
          <path d="M8.5 8.5l7 7" />
        </>
      );
    case 'setWork':
      return (
        <>
          <circle cx="9" cy="12" r="6" />
          <path d="M9 3v3M9 18v3M0.5 12H3M15 12h0.5" />
          <path d="M17.5 9.5h5M17.5 14.5h5" />
        </>
      );
    case 'gotoZero':
      return (
        <>
          <circle cx="16" cy="12" r="5.5" />
          <circle cx="16" cy="12" r="1.5" />
          <path d="M1.5 12h7M6 9l3 3-3 3" />
        </>
      );
    case 'goto':
      return (
        <>
          <path d="M3 21L17 7M10 7h7v7" />
          <circle cx="19.5" cy="4.5" r="2" fill="currentColor" stroke="none" />
        </>
      );
    case 'gridHole':
      return (
        <>
          <g fill="currentColor" stroke="none">
            <circle cx="4" cy="4" r="1.5" />
            <circle cx="12" cy="4" r="1.5" />
            <circle cx="20" cy="4" r="1.5" />
            <circle cx="4" cy="12" r="1.5" />
            <circle cx="20" cy="12" r="1.5" />
            <circle cx="4" cy="20" r="1.5" />
            <circle cx="12" cy="20" r="1.5" />
            <circle cx="20" cy="20" r="1.5" />
          </g>
          <circle cx="12" cy="12" r="3.5" />
        </>
      );
    case 'runProgram':
      return (
        <>
          <path d="M4 2h10l5 5v15H4z" />
          <path d="M14 2v5h5" />
          <path d="M9 11l5 3.5L9 18z" fill="currentColor" fillOpacity="0.15" />
        </>
      );
    case 'pickProgram':
      return (
        <>
          <path d="M9 3h9l4 4v14H9z" />
          <path d="M12.5 10h6M12.5 14h6M12.5 18h6" />
          <path d="M2 9V3l4 3z" fill="currentColor" />
        </>
      );
    case 'pickAny':
      return (
        <>
          <path d="M9 3h9l4 4v14H9z" />
          <path d="M12.5 10h6M12.5 14h6" />
          <path d="M2.5 9V3l4 3z" fill="currentColor" />
          <g fill="currentColor" stroke="none">
            <circle cx="4.5" cy="12" r="1.3" />
            <circle cx="4.5" cy="18" r="1.3" />
          </g>
        </>
      );
    case 'pickTemplate':
      return (
        <>
          <path d="M9 6h12M9 12h12M9 18h12" />
          <path d="M2.5 9V3l4 3z" fill="currentColor" />
          <g fill="currentColor" stroke="none">
            <circle cx="4.5" cy="12" r="1.3" />
            <circle cx="4.5" cy="18" r="1.3" />
          </g>
        </>
      );
    case 'stepProject':
      return (
        <>
          <path d="M3 4h7v7H3zM14 13h7v7h-7z" />
          <path d="M10 7.5h4.5a2 2 0 0 1 2 2V13" />
          <path d="M14.5 11l2 2 2-2" />
        </>
      );
    case 'gridOrigin':
      return (
        <>
          <g fill="currentColor" stroke="none">
            <circle cx="5" cy="5" r="1.5" />
            <circle cx="12" cy="5" r="1.5" />
            <circle cx="19" cy="5" r="1.5" />
            <circle cx="19" cy="12" r="1.5" />
            <circle cx="19" cy="19" r="1.5" />
          </g>
          <path d="M5 11v8h8" />
          <path d="M5 15h4v4" />
        </>
      );
    case 'runTemplate':
      return (
        <>
          <path d="M2.5 5l9 7-9 7z" />
          <g fill="currentColor" stroke="none">
            <circle cx="16.5" cy="8" r="1.8" />
            <circle cx="21" cy="8" r="1.8" />
            <circle cx="16.5" cy="16" r="1.8" />
            <circle cx="21" cy="16" r="1.8" />
          </g>
        </>
      );
  }
}

/** Icon of a key action; colour follows currentColor. */
export function ActionIcon({ action, className, size }: { action: KeyAction; className?: string; size?: number | string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      data-icon={action.kind}
      className={className}
      style={{ display: 'block', flex: 'none', ...(size === undefined ? {} : { width: typeof size === 'number' ? `${size}cqw` : size, height: typeof size === 'number' ? `${size}cqw` : size }) }}
    >
      {body(action)}
    </svg>
  );
}

/** One of each icon, for the picker gallery and tests; labels and samples come from the action registry. */
export const ICON_GALLERY: { label: string; action: KeyAction }[] = [
  ...(['x', 'y', 'z'] as const).flatMap((axis) => ([1, -1] as const).map((dir) => ({ label: `${axis.toUpperCase()}${dir > 0 ? '+' : '−'}`, action: { kind: 'jog', axis, dir } as KeyAction }))),
  { label: 'Pas suivant', action: { kind: 'step', dir: 1 } },
  { label: 'Pas précédent', action: { kind: 'step', dir: -1 } },
  ...KEY_ACTIONS.filter((a) => a.kind !== 'jog' && a.kind !== 'step').map((a) => ({ label: a.label, action: a.sample })),
];
