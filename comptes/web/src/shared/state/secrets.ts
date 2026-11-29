import type { LogoSearchConfig } from '@toolbox/merchant-lookup';
import { useCallback, useState } from 'react';

const KEY = 'comptes-secrets';

/** API keys kept in this browser only, never part of the exported app data. */
export function useSecrets(): [LogoSearchConfig, (patch: LogoSearchConfig) => void] {
  const [secrets, setSecrets] = useState<LogoSearchConfig>(() => {
    try {
      return JSON.parse(localStorage.getItem(KEY) ?? '{}') as LogoSearchConfig;
    } catch {
      return {};
    }
  });
  const update = useCallback((patch: LogoSearchConfig) => {
    setSecrets((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);
  return [secrets, update];
}
