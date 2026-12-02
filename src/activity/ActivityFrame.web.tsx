import React, { useEffect, useRef } from 'react';
import { readMessage, type FrameProps } from './bridge';

/** Web build: the same activity in a sandboxed iframe. */
export function ActivityFrame({ url, config, onMessage, onLoaded }: FrameProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const handler = useRef(onMessage);
  useEffect(() => {
    handler.current = onMessage;
  });
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow) return;
      const m = readMessage(e.data);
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
