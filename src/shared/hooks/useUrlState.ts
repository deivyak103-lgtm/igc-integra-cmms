import { useCallback, useEffect, useState } from 'react';

export function readUrlParam(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get(key);
  } catch {
    return null;
  }
}

export function writeUrlParam(key: string, value: string | null | undefined): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    if (value === null || value === undefined || value === '') {
      url.searchParams.delete(key);
    } else {
      if (url.searchParams.get(key) === value) return;
      url.searchParams.set(key, value);
    }
    const nextRelative = `${url.pathname}${url.search}${url.hash}`;
    window.history.replaceState(window.history.state, document.title, nextRelative);
  } catch {
    // Ignorar entornos sin History API
  }
}

/**
 * Sincroniza una clave de query string (ej. `?module=MOD_1_BI`) con `history.replaceState`
 * preservando intactos otros parámetros existentes (`?catalogo=`, `?modo=`, `?qr=`, etc.).
 */
export function useUrlState<T extends string>(
  key: string,
  defaultValue: T,
  options?: {
    enabled?: boolean;
    sanitize?: (candidate: string | null) => T;
  }
): [T, (next: T) => void] {
  const enabled = options?.enabled ?? true;
  const sanitize = options?.sanitize;

  const [state, setState] = useState<T>(() => {
    const raw = readUrlParam(key);
    if (sanitize) return sanitize(raw);
    return (raw as T) || defaultValue;
  });

  const setUrlAndState = useCallback(
    (next: T) => {
      const clean = sanitize ? sanitize(next) : next;
      setState(clean);
      if (enabled) {
        writeUrlParam(key, clean);
      }
    },
    [enabled, key, sanitize]
  );

  useEffect(() => {
    if (!enabled) return;
    writeUrlParam(key, state);
  }, [enabled, key, state]);

  useEffect(() => {
    if (typeof window === 'undefined' || !enabled) return undefined;
    const onPopState = () => {
      const raw = readUrlParam(key);
      const next = sanitize ? sanitize(raw) : ((raw as T) || defaultValue);
      setState(next);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [defaultValue, enabled, key, sanitize]);

  return [state, setUrlAndState];
}
