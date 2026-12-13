"use client";

import { useEffect, useState } from "react";

export function ServiceWorkerRegister() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Registration is best-effort; the app works without offline shell caching.
      });
    }

    function update() {
      setOffline(!navigator.onLine);
    }
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  if (!offline) return null;

  return (
    <div
      role="status"
      className="fixed inset-x-0 bottom-20 z-50 mx-auto w-fit rounded-full bg-ink px-4 py-2 text-xs font-medium text-surface shadow-pop sm:bottom-6"
    >
      You are offline. Changes are disabled until the connection returns.
    </div>
  );
}
