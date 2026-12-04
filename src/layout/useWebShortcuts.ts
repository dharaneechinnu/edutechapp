import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

const typing = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
};

/**
 * Keyboard shortcuts on the web, like most learning sites:
 *   /  or  Ctrl/⌘ K   search
 *   g h · g l · g r   go to Home, Library, Reels
 * Ignored while typing in a field, and never registered on native.
 */
export function useWebShortcuts(enabled: boolean) {
  useEffect(() => {
    if (Platform.OS !== 'web' || !enabled) return;
    let lastG = 0;
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        router.push('/search');
        return;
      }
      if (typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === '/') {
        e.preventDefault();
        router.push('/search');
      } else if (e.key === 'g') {
        lastG = Date.now();
      } else if (Date.now() - lastG < 900) {
        const to = { h: '/home', l: '/library', r: '/reels' }[e.key];
        lastG = 0;
        if (to) router.navigate(to);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled]);
}
