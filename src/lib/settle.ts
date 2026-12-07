import { AppState } from 'react-native';

/**
 * On/off actions (like, save) the way large feeds handle them: the screen flips on every tap,
 * the server hears only the value the learner settles on.
 *
 * Each tap restarts a short timer. When it fires:
 * - if the final value is what the server already has (like, unlike), nothing is sent;
 * - otherwise one request goes out with the final value;
 * - if a request for the same key is still in flight, the next one waits for it, so requests
 *   never race and arrive out of order.
 * `onSaved` runs only when no newer tap has happened since, so a late server answer never
 * overwrites what the learner sees now.
 *
 * Pending values are sent at once when the app goes to the background.
 */
type Entry = {
  server: boolean; // what the server is known to have
  wanted: boolean; // what the learner last chose
  timer: ReturnType<typeof setTimeout> | null;
  inFlight: Promise<void> | null;
  send: (value: boolean) => Promise<unknown>;
  onSaved?: (result: unknown) => void;
};

const DELAY_MS = 600;
const entries = new Map<string, Entry>();

export function settle<T>(key: string, value: boolean, send: (value: boolean) => Promise<T>, onSaved?: (result: T) => void) {
  let e = entries.get(key);
  if (!e) {
    // First tap of a burst: before it, the server had the opposite value.
    e = { server: !value, wanted: value, timer: null, inFlight: null, send, onSaved: onSaved as Entry['onSaved'] };
    entries.set(key, e);
  }
  e.wanted = value;
  e.send = send;
  e.onSaved = onSaved as Entry['onSaved'];
  if (e.timer) clearTimeout(e.timer);
  e.timer = setTimeout(() => flush(key), DELAY_MS);
}

function flush(key: string) {
  const e = entries.get(key);
  if (!e) return;
  if (e.timer) clearTimeout(e.timer);
  e.timer = null;
  if (e.inFlight) {
    e.inFlight.then(() => flush(key));
    return;
  }
  if (e.wanted === e.server) {
    entries.delete(key);
    return;
  }
  const value = e.wanted;
  e.inFlight = e.send(value).then(
    (result) => {
      e.server = value;
      e.inFlight = null;
      if (!e.timer && e.wanted === value) {
        e.onSaved?.(result);
        entries.delete(key);
      }
    },
    () => {
      // Offline or the server said no: keep the learner's choice on the phone; the next sync corrects it.
      e.inFlight = null;
      if (!e.timer) entries.delete(key);
    },
  );
}

export function flushAll() {
  for (const key of [...entries.keys()]) flush(key);
}

AppState.addEventListener?.('change', (s) => {
  if (s !== 'active') flushAll();
});
