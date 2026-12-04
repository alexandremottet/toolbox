export function Hud({ hud }: { hud: { text: string; n: number } }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-12 z-40 flex justify-center" aria-live="polite">
      <div key={hud.n} className="cnc-hud border border-c-line bg-c-screen px-4 py-2 font-mono text-lg text-c-screen-fg" data-testid="hud">
        {hud.text}
      </div>
    </div>
  );
}
