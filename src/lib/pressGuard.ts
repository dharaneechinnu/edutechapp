import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Wraps a press handler so a burst of taps runs it once.
 *
 * - A handler that returns nothing is locked for `cooldown` ms after it runs.
 * - A handler that returns a promise is locked until the promise settles, and `pending`
 *   is true meanwhile, so the button can show its spinner. Submitting a form twice, sending
 *   an OTP twice or posting an answer twice is not possible.
 *
 * The lock is a ref, not state, so the second tap is dropped even before React re-renders.
 */
export function usePressGuard<A extends unknown[]>(handler: ((...a: A) => unknown) | undefined | null, cooldown = 450) {
  const busy = useRef(false);
  const latest = useRef(handler);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    latest.current = handler;
  });

  const guarded = useCallback(
    (...a: A) => {
      const run = latest.current;
      if (busy.current || !run) return;
      busy.current = true;
      let result: unknown;
      try {
        result = run(...a);
      } catch (e) {
        busy.current = false;
        throw e;
      }
      if (result && typeof (result as Promise<unknown>).then === 'function') {
        setPending(true);
        (result as Promise<unknown>)
          .catch(() => {})
          .finally(() => {
            setPending(false);
            busy.current = false;
          });
      } else {
        setTimeout(() => (busy.current = false), cooldown);
      }
    },
    [cooldown],
  );

  return { onPress: handler ? guarded : undefined, pending };
}
