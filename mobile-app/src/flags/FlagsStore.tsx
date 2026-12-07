import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { hasApi, loadSession } from '@/api/client';
import { api } from '@/api/endpoints';

/**
 * Feature flags, loaded like this:
 *
 * 1. Launch: read the copy saved last time and use it at once, then ask the
 *    server (GET /api/flags/) behind it. The server's answer replaces the copy
 *    and is saved for the next launch.
 * 2. First install (nothing saved): the splash waits for the server, but never
 *    longer than FIRST_WAIT_MS. A slow network opens the app on fallbacks, and
 *    the late answer is still applied when it lands.
 * 3. Every app open (back to the foreground) asks again, at most once per
 *    RECHECK_MS, so a flag switched off in the CMS reaches open apps quickly.
 *    A failed fetch keeps the flags already in use and tries on the next open.
 * 4. /bootstrap/ also returns flags; ContentStore hands them in through
 *    applyServerFlags, so both answers land in one place.
 */

const CACHE_KEY = 'curiomate:flags:v1';
const FIRST_WAIT_MS = 3000;
const RECHECK_MS = 60_000;

type Flags = Record<string, boolean>;
type Source = 'none' | 'cache' | 'server';

type Ctx = {
  /** Server value, else the saved copy, else `fallback` (on by default, like before). */
  flag: (key: string, fallback?: boolean) => boolean;
  flags: Flags;
  /** Where `flags` came from: nothing yet, last launch's copy, or this launch's server answer. */
  source: Source;
  /** True once the splash may hide: a saved copy, a server answer, or the first-install wait ran out. */
  ready: boolean;
  /** Ask the server now (skips the once-a-minute limit). */
  refresh: () => Promise<void>;
  applyServerFlags: (f: Flags) => void;
};

const FlagsContext = createContext<Ctx | null>(null);

export function FlagsProvider({ children }: { children: React.ReactNode }) {
  const [flags, setFlags] = useState<Flags>({});
  const [source, setSource] = useState<Source>('none');
  const [ready, setReady] = useState(!hasApi);
  const inflight = useRef<Promise<void> | null>(null);
  const lastAsked = useRef(0);
  const fromServer = useRef(false);

  const applyServerFlags = useCallback((f: Flags) => {
    fromServer.current = true;
    setFlags(f);
    setSource('server');
    setReady(true);
    AsyncStorage.setItem(CACHE_KEY, JSON.stringify({ flags: f, at: Date.now() })).catch(() => {});
  }, []);

  // One request at a time: launch, foreground and pull-to-refresh share it.
  const fetchFlags = useCallback(() => {
    if (!hasApi) return Promise.resolve();
    inflight.current ??= (async () => {
      lastAsked.current = Date.now();
      try {
        await loadSession();
        const { flags: f } = await api.flags();
        applyServerFlags(f ?? {});
      } catch {
        // Offline or server down: keep the flags in use; the next app open asks again.
      } finally {
        inflight.current = null;
      }
    })();
    return inflight.current;
  }, [applyServerFlags]);

  // Launch: saved copy first, server behind it.
  useEffect(() => {
    if (!hasApi) return;
    let alive = true;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(CACHE_KEY);
        const saved = raw ? (JSON.parse(raw) as { flags?: Flags }) : null;
        // The server may already have answered; never overwrite it with the older copy.
        if (alive && saved?.flags && !fromServer.current) {
          setFlags(saved.flags);
          setSource('cache');
          setReady(true);
        }
      } catch {
        // A broken copy is ignored; the server answer replaces it.
      }
    })();
    const fetching = fetchFlags();
    const timer = setTimeout(() => alive && setReady(true), FIRST_WAIT_MS);
    fetching.finally(() => clearTimeout(timer));
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [fetchFlags]);

  // Every app open: check again (at most once a minute).
  useEffect(() => {
    if (!hasApi) return;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active' && Date.now() - lastAsked.current > RECHECK_MS) fetchFlags();
    });
    return () => sub.remove();
  }, [fetchFlags]);

  const flag = useCallback((key: string, fallback = true) => flags[key] ?? fallback, [flags]);

  const value = useMemo<Ctx>(
    () => ({ flag, flags, source, ready, refresh: fetchFlags, applyServerFlags }),
    [flag, flags, source, ready, fetchFlags, applyServerFlags],
  );
  return <FlagsContext.Provider value={value}>{children}</FlagsContext.Provider>;
}

export function useFlags() {
  const ctx = useContext(FlagsContext);
  if (!ctx) throw new Error('useFlags must be used inside <FlagsProvider>');
  return ctx;
}
