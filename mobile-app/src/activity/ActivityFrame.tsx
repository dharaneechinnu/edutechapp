import * as Linking from 'expo-linking';
import React, { useImperativeHandle, useMemo, useRef } from 'react';
import { Platform } from 'react-native';
import { WebView } from 'react-native-webview';
import { readMessage, type ActivityMessage, type FrameProps } from './bridge';

/**
 * Android and iOS: the activity in a WebView. It stays on its own files; any other link opens in the browser.
 * The server sends the files with a sandbox policy, so the page can't reach this app's data either.
 */
export function ActivityFrame<M = ActivityMessage>({ url, config, onMessage, onLoaded, onFailed, parse, handle }: FrameProps<M>) {
  const base = useMemo(() => url.slice(0, url.lastIndexOf('/') + 1), [url]);
  const boot = `window.__CURIOMATE__ = ${JSON.stringify(config)}; true;`;
  // react-native-webview 14 defaults WebView's extra-props parameter to `undefined`, which turns its
  // props into `never`; an empty object type keeps the real props.
  const view = useRef<WebView<object>>(null);
  // JSON is valid JavaScript, so the message goes into the page as a literal.
  useImperativeHandle(handle, () => ({
    send: (msg) => view.current?.injectJavaScript(`window.__lmsReceive && window.__lmsReceive(${JSON.stringify(msg)}); true;`),
  }));
  const read = parse ?? (readMessage as (raw: unknown) => M | null);
  return (
    <WebView<object>
      ref={view}
      source={{ uri: url }}
      style={{ flex: 1, backgroundColor: 'transparent' }}
      originWhitelist={['https://*', 'http://*']}
      injectedJavaScriptBeforeContentLoaded={boot}
      onMessage={(e) => {
        const m = read(e.nativeEvent.data);
        if (m) onMessage(m);
      }}
      onShouldStartLoadWithRequest={(req) => {
        if (req.url.startsWith(base) || req.url.startsWith('about:') || req.url.startsWith('data:') || req.url.startsWith('blob:')) return true;
        if (req.isTopFrame === false) return true; // embeds inside the activity (iOS asks for these too)
        if (/^https?:\/\//.test(req.url)) Linking.openURL(req.url).catch(() => {});
        return false;
      }}
      onLoadEnd={onLoaded}
      onError={onFailed}
      onHttpError={(e) => e.nativeEvent.statusCode >= 400 && onFailed()}
      javaScriptEnabled
      domStorageEnabled
      allowsInlineMediaPlayback
      allowsBackForwardNavigationGestures={false}
      setSupportMultipleWindows={false}
      allowFileAccess={false}
      allowFileAccessFromFileURLs={false}
      allowUniversalAccessFromFileURLs={false}
      mixedContentMode="never"
      sharedCookiesEnabled={false}
      thirdPartyCookiesEnabled={false}
      textZoom={100}
      bounces={false}
      overScrollMode="never"
      pullToRefreshEnabled={false}
      keyboardDisplayRequiresUserAction={false}
      hideKeyboardAccessoryView={Platform.OS === 'ios'}
      webviewDebuggingEnabled={__DEV__}
    />
  );
}
