"use client";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Vision, Motion, Chip } from "@/components/research-art";
import { useIdentity } from "@/features/account/session";
import "./home.css";

const fields = [
  {
    title: "Trí tuệ nhân tạo",
    Art: Vision,
    description:
      "Dạy máy nhận biết vật thể và xác định vị trí của chúng qua hình ảnh từ camera.",
  },
  {
    title: "Robotics",
    Art: Motion,
    description:
      "Tính quỹ đạo và điều khiển các khớp để cánh tay robot gắp vật chính xác.",
  },
  {
    title: "Hệ thống nhúng",
    Art: Chip,
    description:
      "Lập trình vi điều khiển để đọc cảm biến và điều khiển động cơ theo thời gian thực.",
  },
];
export default function Home() {
  const user = useIdentity();
  return (
    <main className="landing">
      <section className="lab-intro">
        <div>
          <p className="kicker">Đại học FPT</p>
          <h1>AI Robotics Lab</h1>
          <p>
            Từ tín hiệu cảm biến đến chuyển động của robot, sinh viên cùng thiết
            kế mạch, lập trình và thử nghiệm các hệ thống tự động.
          </p>
          <Link href={user ? "/dashboard" : "/login"}>
            {user ? "Vào không gian làm việc" : "Đăng nhập vào Lab"}
            <ArrowRight size={17} />
          </Link>
        </div>
        <div className="arm" aria-hidden="true" />
      </section>
      <h2>Hướng nghiên cứu</h2>
      <section className="fields">
        {fields.map(({ title, description, Art }) => (
          <article key={title}>
            <svg
              aria-hidden="true"
              viewBox="0 0 400 124"
              fill="none"
              stroke="currentColor"
            >
              <Art />
            </svg>
            <h3>{title}</h3>
            <p>{description}</p>
          </article>
        ))}
      </section>
    </main>
  );
}
