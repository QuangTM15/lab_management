"use client";

import Link from "next/link";
import { useState } from "react";
import { CheckCircle2, ChevronRight } from "lucide-react";
import { tasks, useDashboard, type Task } from "@/features/dashboard/model";

export function TaskList({ items }: { items: Task[] }) {
  return (
    <div className="jobs">
      {items.map(({ title, href, icon: Icon, count, tone }) => (
        <Link href={href} key={href}>
          <span className={"tile " + tone}><Icon /></span>
          <strong>{title}</strong>
          <b className={tone}>{count}</b>
          <ChevronRight />
        </Link>
      ))}
      {!items.length && <p className="quiet"><CheckCircle2 /> Không có việc cần xử lý ngay.</p>}
    </div>
  );
}

export function WorkItems({ compact }: { compact?: boolean }) {
  const [retry, setRetry] = useState(0);
  const { data, pending, error } = useDashboard(retry);
  if (pending) return <p className="quiet" role="status">Đang tải…</p>;
  if (error || !data) return <button className="quiet" onClick={() => setRetry((n) => n + 1)}>Chưa tải được dữ liệu. Thử lại</button>;
  return <div className={compact ? undefined : "sheet"}><TaskList items={tasks(data)} /></div>;
}
