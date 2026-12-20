"use client";
import { useState, type ReactNode } from "react";
import { call, message, root } from "./api";
import { useRequest } from "@/hooks/use-request";
export function Data<T>({
  path,
  children,
}: {
  path: string;
  children: (data: T) => ReactNode;
}) {
  const [retry, setRetry] = useState(0);
  const { data, error, pending } = useRequest<T>(
    root + (path.startsWith("/") ? path : "/accounts/" + path),
    retry,
    0,
  );
  if (error)
    return (
      <button className="btn" onClick={() => setRetry(retry + 1)}>
        Không tải được dữ liệu. Thử lại
      </button>
    );
  if (pending || !data) return <p>Đang tải…</p>;
  return children(data);
}
export async function run(path: string, body: unknown = {}, to?: string) {
  try {
    await call(path, body);
    if (to) window.location.replace(to);
    else window.location.reload();
  } catch (e) {
    window.alert(message(e));
  }
}
