import { useState, useEffect } from "react";
export function useRequest<T>(url: string, retry: number, delay: number) {
  const [state, set] = useState<{ url: string; retry: number; data: T | null }>();
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(9000)]);
        const response = await fetch(url, { signal, credentials:"include", cache: "no-store" });
        if(response.status===401)window.location.replace("/login");
        if (!response.ok) throw new Error();
        const data = (await response.json()) as T;
        if (!controller.signal.aborted) set({ url, retry, data });
      } catch {
        if (!controller.signal.aborted) set({ url, retry, data: null });
      }
    }, delay);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [url, retry, delay]);
  const current = state?.url === url && state.retry === retry;
  return { data: state?.data, pending: !!url && !current, error: current && state.data === null };
}
