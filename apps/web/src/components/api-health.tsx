"use client";

import { useEffect, useState } from "react";

type ConnectionStatus = "checking" | "connected" | "unavailable";

const statusLabels: Record<ConnectionStatus, string> = {
  checking: "Checking…",
  connected: "Connected",
  unavailable: "Unavailable",
};

export function ApiHealth() {
  const [status, setStatus] = useState<ConnectionStatus>("checking");

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 5000);
    let active = true;

    async function checkHealth() {
      try {
        const baseUrl =
          process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api";
        const response = await fetch(`${baseUrl.replace(/\/+$/, "")}/health`, {
          cache: "no-store",
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error("The health endpoint returned an error.");
        }

        const data: unknown = await response.json();

        if (
          typeof data !== "object" ||
          data === null ||
          !("status" in data) ||
          data.status !== "ok" ||
          !("service" in data) ||
          data.service !== "lab-management-api"
        ) {
          throw new Error("The health endpoint returned an unexpected response.");
        }

        if (active) setStatus("connected");
      } catch {
        if (active) setStatus("unavailable");
      } finally {
        window.clearTimeout(timeout);
      }
    }

    void checkHealth();

    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, []);

  return (
    <p role="status" className="text-sm text-slate-600">
      Backend connection: {statusLabels[status]}
    </p>
  );
}
