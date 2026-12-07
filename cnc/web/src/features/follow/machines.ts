/** A machine followed from this computer: where its hub is and the monitor code shown there. */
export interface Machine {
  name: string;
  host: string;
  code: string;
}

const KEY = 'cnc-machines';
const HOST = /^[a-z0-9-]+(\.[a-z0-9-]+)*(:\d{1,5})?$/i;
const CODE = /^[A-Z0-9]{8}$/;

export const cleanCode = (raw: string): string => raw.replace(/\s+/g, '').toUpperCase();

/** French message for what is wrong, or null. */
export function machineError(m: Machine): string | null {
  if (!HOST.test(m.host.trim())) return 'Adresse invalide : une adresse IP comme 192.168.1.20.';
  if (!CODE.test(cleanCode(m.code))) return 'Code invalide : les 8 caractères affichés sur l’ordinateur de la machine.';
  return null;
}

export function loadMachines(): Machine[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(list) ? list.filter((m): m is Machine => typeof m?.host === 'string' && typeof m?.code === 'string' && typeof m?.name === 'string') : [];
  } catch {
    return [];
  }
}

export function saveMachines(list: Machine[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {}
}

/** Adds the machine, or replaces the one at the same address. */
export const withMachine = (list: Machine[], m: Machine): Machine[] => [...list.filter((x) => x.host !== m.host), m];
