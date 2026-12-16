import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { hasApi } from '@/api/client';
import { api } from '@/api/endpoints';

/**
 * Suggestion events (opened / completed taps, and how often each was shown) wait here until they reach the server.
 * Offline, they are kept on the phone and sent the next time the app comes to the front or sends another event.
 * Shown counts for the same link and place are added together, so the queue stays small. At most 200 items wait;
 * the oldest go first if the phone stays offline for a long time.
 */
type Event = { link: string; surface: string; event: 'opened' | 'completed' };
type Shown = { link: string; surface: string; n: number };
type Queue = { events: Event[]; shown: Shown[] };

const KEY = 'curiomate:recq:v1';
const MAX = 200;
const BATCH = 50;
let queue: Queue | null = null;
let sending = false;
let listening = false;

async function load(): Promise<Queue> {
  if (queue) return queue;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const q = raw ? (JSON.parse(raw) as Queue) : null;
    queue = q && Array.isArray(q.events) && Array.isArray(q.shown) ? q : { events: [], shown: [] };
  } catch {
    queue = { events: [], shown: [] };
  }
  return queue;
}

const save = (q: Queue) => AsyncStorage.setItem(KEY, JSON.stringify(q)).catch(() => {});

async function flush() {
  if (!hasApi || sending) return;
  const q = await load();
  if (!q.events.length && !q.shown.length) return;
  sending = true;
  try {
    while (q.events.length || q.shown.length) {
      const events = q.events.slice(0, BATCH);
      const shown = q.shown.slice(0, BATCH);
      await api.recEvents({ events, shown });
      q.events.splice(0, events.length);
      q.shown.splice(0, shown.length);
      await save(q);
    }
  } catch {
    // Offline or the server said no: keep them for the next try.
  } finally {
    sending = false;
  }
}

/** Add events and try to send them now. Without a server (sample mode) nothing is kept. */
export async function queueRec(add: { events?: Event[]; shown?: Shown[] }) {
  if (!hasApi) return;
  if (!listening) {
    listening = true;
    AppState.addEventListener('change', (s) => s === 'active' && flush());
  }
  const q = await load();
  q.events.push(...(add.events ?? []));
  for (const s of add.shown ?? []) {
    const same = q.shown.find((x) => x.link === s.link && x.surface === s.surface);
    if (same) same.n = Math.min(100, same.n + s.n);
    else q.shown.push({ ...s });
  }
  if (q.events.length > MAX) q.events.splice(0, q.events.length - MAX);
  if (q.shown.length > MAX) q.shown.splice(0, q.shown.length - MAX);
  await save(q);
  flush();
}
