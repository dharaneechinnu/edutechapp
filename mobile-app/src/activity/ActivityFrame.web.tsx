import React, { useEffect, useImperativeHandle, useRef } from 'react';
import { readMessage, type ActivityMessage, type FrameProps } from './bridge';

/** Web build: the same activity in a sandboxed iframe. */
export function ActivityFrame<M = ActivityMessage>({ url, config, onMessage, onLoaded, parse, handle }: FrameProps<M>) {
  const frame = useRef<HTMLIFrameElement>(null);
  const handler = useRef(onMessage);
  const reader = useRef(parse ?? (readMessage as (raw: unknown) => M | null));
  useEffect(() => {
    handler.current = onMessage;
    reader.current = parse ?? (readMessage as (raw: unknown) => M | null);
  });
  useImperativeHandle(handle, () => ({
    send: (msg) => frame.current?.contentWindow?.postMessage(JSON.stringify({ source: 'lms-host', ...msg }), '*'),
  }));
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow) return;
      const m = reader.current(e.data);
      if (m) handler.current(m);
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);
  const hash = `#cm_name=${encodeURIComponent(config.name)}&cm_lang=${config.language}&cm_theme=${config.theme}`;
  return (
    <iframe
      ref={frame}
      title="Activity"
      src={url + hash}
      sandbox="allow-scripts allow-forms allow-modals allow-pointer-lock"
      onLoad={onLoaded}
      style={{ flex: 1, width: '100%', height: '100%', border: 0, background: 'transparent' }}
    />
  );
}
