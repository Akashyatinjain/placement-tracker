'use client';

import { useEffect, useRef, useState } from 'react';
import Script from 'next/script';

const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

export function useTurnstile() {
  const container = useRef(null);
  const widgetId = useRef(null);
  const [scriptReady, setScriptReady] = useState(false);
  const [token, setToken] = useState(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    if (!siteKey || !scriptReady || !container.current || !window.turnstile) return;
    const turnstile = window.turnstile;
    const id = turnstile.render(container.current, {
      sitekey: siteKey,
      callback: (value) => { setToken(value); setUnavailable(false); },
      'expired-callback': () => setToken(null),
      'error-callback': () => { setToken(null); setUnavailable(true); },
    });
    widgetId.current = id;
    return () => {
      turnstile.remove(id);
      widgetId.current = null;
    };
  }, [scriptReady]);

  return {
    ready: !siteKey || Boolean(token),
    requestOptions: token ? { headers: { 'x-turnstile-token': token } } : undefined,
    reset() {
      if (widgetId.current !== null) window.turnstile.reset(widgetId.current);
      setToken(null);
      setUnavailable(false);
    },
    widget: siteKey ? (
      <div>
        <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" onReady={() => setScriptReady(true)} onError={() => setUnavailable(true)} />
        <div ref={container} />
        {unavailable ? <p role="alert" className="text-sm text-rose-600">Human verification is unavailable. Reload the page to retry.</p> : null}
      </div>
    ) : null,
  };
}
