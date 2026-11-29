import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

type Push = (message: string) => void;
const Ctx = createContext<Push>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<{ id: number; message: string }[]>([]);
  const push = useCallback<Push>((message) => {
    const id = Date.now() + Math.random();
    setItems((l) => [...l, { id, message }]);
    setTimeout(() => setItems((l) => l.filter((x) => x.id !== id)), 4000);
  }, []);
  return (
    <Ctx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-10 z-50 flex flex-col items-center gap-2 px-4" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className="panel pointer-events-auto border-c-accent px-4 py-2 text-sm">
            {t.message}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export const useToast = (): Push => useContext(Ctx);
