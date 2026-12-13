"use client";

import { useEffect, useId, useRef, useState } from "react";

type TurnstileWindow = Window & {
  turnstile?: {
    render: (
      container: HTMLElement,
      options: {
        sitekey: string;
        theme?: "light" | "dark" | "auto";
        callback?: (token: string) => void;
        "expired-callback"?: () => void;
        "error-callback"?: () => void;
      },
    ) => string;
    reset: (widgetId?: string) => void;
  };
};

export function TurnstileField({ siteKey }: { siteKey?: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetRef = useRef<string | null>(null);
  const id = useId();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!siteKey) return;
    const key = siteKey;
    let cancelled = false;

    function render() {
      const turnstile = (window as TurnstileWindow).turnstile;
      if (cancelled || !turnstile || !containerRef.current || widgetRef.current) return;
      widgetRef.current = turnstile.render(containerRef.current, {
        sitekey: key,
        theme: "auto",
        callback: (token) => {
          const input = document.getElementById(`turnstile-${id}`) as HTMLInputElement | null;
          if (input) input.value = token;
        },
        "expired-callback": () => {
          const input = document.getElementById(`turnstile-${id}`) as HTMLInputElement | null;
          if (input) input.value = "";
        },
        "error-callback": () => setFailed(true),
      });
    }

    const existing = document.querySelector<HTMLScriptElement>('script[data-turnstile="true"]');
    if (existing) {
      if ((window as TurnstileWindow).turnstile) render();
      else existing.addEventListener("load", render, { once: true });
    } else {
      const script = document.createElement("script");
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.defer = true;
      script.dataset.turnstile = "true";
      script.addEventListener("load", render, { once: true });
      document.head.appendChild(script);
    }

    return () => {
      cancelled = true;
    };
  }, [id, siteKey]);

  if (!siteKey) return null;

  return (
    <div>
      <input type="hidden" name="turnstileToken" id={`turnstile-${id}`} />
      <div ref={containerRef} />
      {failed ? (
        <p className="mt-1 text-xs text-danger">Verification could not load. Refresh and try again.</p>
      ) : null}
    </div>
  );
}
