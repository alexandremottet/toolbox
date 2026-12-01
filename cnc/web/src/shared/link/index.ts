import { isDesktop } from '@toolbox/platform';
import { createDesktopLink } from './desktop';
import { createRemoteLink, readToken } from './remote';
import type { Link } from './types';
import { createWebLink } from './web';
import { createWebSerialLink } from './webserial';
import { createSimLink, simRequested } from './sim';

export { LinkProvider, useLink } from './context';
export { ConflictError, isConflict } from './types';
export type { Link, ServerInfo } from './types';
export { createRemoteLink, createWebLink, createDesktopLink, createWebSerialLink, createSimLink };

/** Picks the adapter once at startup. */
export function createLink(): Link {
  if (import.meta.env.DEV && simRequested()) return createSimLink();
  if (isDesktop()) return createDesktopLink();
  const token = readToken();
  if (token) return createRemoteLink(token);
  return typeof navigator !== 'undefined' && 'serial' in navigator ? createWebSerialLink() : createWebLink();
}
