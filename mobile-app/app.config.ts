import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * app.json holds the app's settings; this adds what depends on the build's environment.
 *
 * A build pointed at a plain-HTTP API (a local Django server, e.g. http://192.168.1.20:8000)
 * must allow cleartext traffic, which Android blocks by default. Offline builds (no
 * EXPO_PUBLIC_API_URL) and HTTPS builds keep it blocked.
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const api = (process.env.EXPO_PUBLIC_API_URL ?? '').trim();
  const cleartext = api.startsWith('http://');
  return {
    ...config,
    name: config.name ?? 'Curiomate',
    slug: config.slug ?? 'curiomate',
    plugins: [...(config.plugins ?? []), ['expo-build-properties', { android: { usesCleartextTraffic: cleartext } }]],
  };
};
