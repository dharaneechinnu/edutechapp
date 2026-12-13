import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/** Set EXPO_PUBLIC_API_URL (e.g. http://192.168.1.20:8000) to use the Django API. Empty = offline demo. */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? '').trim().replace(/\/$/, '');
export const hasApi = API_URL.length > 0;

type Tokens = { access: string; refresh: string };
const TOKEN_KEY = 'curiomate.tokens';
let tokens: Tokens | null = null;

// SecureStore is native-only; the web preview keeps tokens in AsyncStorage.
const store = {
  get: (k: string) => (Platform.OS === 'web' ? AsyncStorage.getItem(k) : SecureStore.getItemAsync(k)),
  set: (k: string, v: string) => (Platform.OS === 'web' ? AsyncStorage.setItem(k, v) : SecureStore.setItemAsync(k, v)),
  del: (k: string) => (Platform.OS === 'web' ? AsyncStorage.removeItem(k) : SecureStore.deleteItemAsync(k)),
};

export async function loadTokens() {
  try {
    const raw = await store.get(TOKEN_KEY);
    tokens = raw ? (JSON.parse(raw) as Tokens) : null;
  } catch {
    tokens = null;
  }
  return tokens;
}

export async function setTokens(t: Tokens | null) {
  tokens = t;
  try {
    if (t) await store.set(TOKEN_KEY, JSON.stringify(t));
    else await store.del(TOKEN_KEY);
  } catch {
    // Keychain unavailable: the session lasts until the app closes.
  }
}

export const isAuthed = () => hasApi && !!tokens;
/** Called when the server ends the session (refresh refused); the app signs out. */
export const session = { onExpired: () => {} };
export const refreshToken = () => tokens?.refresh ?? null;

// Sent with every request so the server can pick the language and evaluate feature flags.
const APP_VERSION = Constants.expoConfig?.version ?? '1.0.0';
let language = 'en';
let deviceId = '';
export const setRequestLanguage = (code: string) => {
  language = code || 'en';
};
export async function loadDeviceId() {
  try {
    deviceId = (await AsyncStorage.getItem('curiomate.device')) ?? '';
    if (!deviceId) {
      deviceId = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
      await AsyncStorage.setItem('curiomate.device', deviceId);
    }
  } catch {
    deviceId = 'unknown';
  }
}

/** Reads the saved sign-in and device id once per launch; every caller shares the same read. */
let sessionLoad: Promise<void> | null = null;
export const loadSession = () => (sessionLoad ??= Promise.all([loadTokens(), loadDeviceId()]).then(() => {}));

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function messageOf(data: unknown, status: number): string {
  if (data && typeof data === 'object') {
    const d = data as Record<string, unknown>;
    if (status >= 500) return typeof d.error_id === 'string' ? `Server problem (reference ${d.error_id}). Try again soon.` : 'Server problem. Try again soon.';
    if (typeof d.detail === 'string') return d.detail;
    const first = Object.values(d)[0];
    if (Array.isArray(first) && typeof first[0] === 'string') return first[0];
  }
  return status >= 500 ? 'Server problem. Try again soon.' : 'Something went wrong.';
}

let refreshing: Promise<boolean> | null = null;
async function refreshTokens(): Promise<boolean> {
  if (!tokens) return false;
  const current = tokens;
  refreshing ??= fetch(`${API_URL}/api/auth/refresh/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh: current.refresh }),
  })
    .then(async (r) => {
      if (!r.ok) return false;
      const d = await r.json();
      await setTokens({ access: d.access, refresh: d.refresh ?? current.refresh });
      return true;
    })
    .catch(() => false)
    .finally(() => setTimeout(() => (refreshing = null), 0));
  return refreshing;
}

type RequestOpts = { method?: string; body?: unknown; auth?: boolean; retry?: boolean };

async function send<T>(path: string, opts: RequestOpts = {}): Promise<T> {
  if (!hasApi) throw new ApiError(0, 'No API configured');
  const { method = 'GET', body, auth = true, retry = true } = opts;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api${path}`, {
      method,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'Accept-Language': language,
        'X-App-Platform': Platform.OS,
        'X-App-Version': APP_VERSION,
        ...(deviceId ? { 'X-Device-Id': deviceId } : {}),
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(auth && tokens ? { Authorization: `Bearer ${tokens.access}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'No internet connection.');
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 401 && auth && tokens && retry) {
    if (await refreshTokens()) return send<T>(path, { ...opts, retry: false });
    await setTokens(null);
    session.onExpired();
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, messageOf(data, res.status));
  return data as T;
}

/**
 * One identical request at a time: while a call
 * with the same method, path and body is in flight, a second one shares its answer instead of
 * hitting the server again. A double tap, two screens asking for the same data, or a retry
 * racing the original all become one request.
 */
const inFlight = new Map<string, Promise<unknown>>();
export function request<T>(path: string, opts: RequestOpts = {}): Promise<T> {
  const key = `${opts.method ?? 'GET'} ${path} ${opts.body === undefined ? '' : JSON.stringify(opts.body)}`;
  const running = inFlight.get(key);
  if (running) return running as Promise<T>;
  const p = send<T>(path, opts).finally(() => inFlight.delete(key));
  inFlight.set(key, p);
  return p;
}
