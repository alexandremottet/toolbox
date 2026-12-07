import { isDesktop } from '@toolbox/platform';
import { createDesktopLink } from './desktop';
import { createRemoteLink, readAccess } from './remote';
import type { Link } from './types';
import { createWebLink } from './web';
import { createWebSerialLink } from './webserial';
import { createSimLink, simRequested } from './sim';

export { LinkProvider, useLink } from './context';
export { ConflictError, isConflict } from './types';
export type { Discovery, Link, ServerInfo, ServerSettings } from './types';
export { createRemoteLink, createWebLink, createDesktopLink, createWebSerialLink, createSimLink };

/** Picks the adapter once at startup. */
export function createLink(): Link {
  if (import.meta.env.DEV && simRequested()) return createSimLink();
  if (isDesktop()) return createDesktopLink();
  const access = readAccess();
  if (access) return createRemoteLink(access.key, access.role);
  return typeof navigator !== 'undefined' && 'serial' in navigator ? createWebSerialLink() : createWebLink();
}
