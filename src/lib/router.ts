import { router as base } from 'expo-router';

/**
 * expo-router's `router`, with a lock on moves that open or close a screen.
 *
 * A fast double tap on a card, a list row or the back arrow would otherwise push the same
 * screen twice (or pop two screens). While a screen change is in flight, further push,
 * navigate, back and dismiss calls are dropped. `replace` and everything else pass through:
 * they are redirects the app makes itself, not taps.
 *
 * Import `router` from here, not from 'expo-router'.
 */
const LOCK_MS = 450;
let lockedUntil = 0;

function locked<A extends unknown[], R>(move: (...a: A) => R) {
  return (...a: A): R | undefined => {
    const now = Date.now();
    if (now < lockedUntil) return undefined;
    lockedUntil = now + LOCK_MS;
    return move(...a);
  };
}

export const router: typeof base = {
  ...base,
  push: locked((...a: Parameters<typeof base.push>) => base.push(...a)),
  navigate: locked((...a: Parameters<typeof base.navigate>) => base.navigate(...a)),
  back: locked(() => base.back()),
  dismiss: locked((...a: Parameters<typeof base.dismiss>) => base.dismiss(...a)),
  dismissTo: locked((...a: Parameters<typeof base.dismissTo>) => base.dismissTo(...a)),
  canGoBack: () => base.canGoBack(),
  replace: (...a: Parameters<typeof base.replace>) => base.replace(...a),
} as typeof base;
