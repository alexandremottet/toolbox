import { createContext, useContext, type ReactNode } from 'react';
import type { Link } from './types';

const Ctx = createContext<Link | null>(null);

export function LinkProvider({ link, children }: { link: Link; children: ReactNode }) {
  return <Ctx.Provider value={link}>{children}</Ctx.Provider>;
}

export function useLink(): Link {
  const l = useContext(Ctx);
  if (!l) throw new Error('LinkProvider missing');
  return l;
}
