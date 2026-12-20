import Link from "next/link";
import { ArrowDown, ArrowRight, Boxes } from "lucide-react";
import { Vision, Motion, Chip } from "@/components/research-art";
import "./home.css";

const fields = [
  {
    title: "Trí tuệ nhân tạo",
    Art: Vision,
    description: "Dạy máy nhận biết vật thể và xác định vị trí của chúng qua hình ảnh từ camera.",
  },
  {
    title: "Robotics",
    Art: Motion,
    description: "Tính quỹ đạo và điều khiển các khớp để cánh tay robot gắp vật chính xác.",
  },
  {
    title: "Hệ thống nhúng",
    Art: Chip,
    description: "Lập trình vi điều khiển để đọc cảm biến và điều khiển động cơ theo thời gian thực.",
  },
];
export default function HomePage() {
  return (
    <main className="frame home">
      <section className="welcome" aria-labelledby="lab">
        <div className="blueprint" />
        <div className="hero-art" />
        <div className="intro">
          <div className="eyebrow">Đại học FPT</div>
          <h1 id="lab">AI Robotics Lab</h1>
          <p>
            Tại Lab, sinh viên cùng nghiên cứu cách robot nhận biết môi trường, xử lý thông tin và chuyển động
            trong thế giới thực.
          </p>
          <a className="go" href="#nghien-cuu">
            Khám phá phòng Lab <ArrowDown size={18} />
          </a>
        </div>
      </section>
      <section id="nghien-cuu" aria-labelledby="topics">
        <h2 id="topics">Lĩnh vực nghiên cứu</h2>
        <div className="fields">
          {fields.map(({ title, description, Art }) => (
            <article key={title}>
              <div className="figure" aria-hidden="true">
                <svg viewBox="0 0 400 124" fill="none" stroke="currentColor">
                  <Art />
                </svg>
              </div>
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </section>
      <section id="tai-nguyen" aria-labelledby="resources">
        <h2 id="resources">Tài nguyên dành cho thành viên</h2>
        <Link href="/inventory" className="resource">
          <span>
            <Boxes />
          </span>
          <div>
            <h3>Kho linh kiện</h3>
            <p>Tra cứu linh kiện, dụng cụ và vị trí lưu trữ trong Lab.</p>
          </div>
          <ArrowRight size={20} />
        </Link>
      </section>
    </main>
  );
}
