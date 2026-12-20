import { BrainCircuit, Cpu, CircuitBoard } from "lucide-react";
export const metadata = { title: "Giới thiệu · AI Robotics Lab" };
const fields = [
  { title: "AI & Robotics", Icon: BrainCircuit, text: "Tìm hiểu trí tuệ nhân tạo, robot và tự động hóa." },
  { title: "Embedded Systems", Icon: Cpu, text: "Phát triển firmware, vi điều khiển và hệ thống nhúng." },
  { title: "Electronics Design", Icon: CircuitBoard, text: "Thiết kế mạch điện tử và phát triển phần cứng." },
];
export default function AboutPage() {
  return <main className="lab-about">
    <section className="lab-about-hero"><p>AI ROBOTICS LAB</p><h1>Explore. Create. Innovate.</h1><p>Không gian học tập, nghiên cứu và sáng tạo công nghệ dành cho sinh viên đam mê kỹ thuật.</p></section>
    <section><h2>Về chúng tôi</h2><p>AI Robotics Lab hướng tới xây dựng môi trường học tập thực tiễn, kết nối kiến thức với công nghệ thông qua các dự án kỹ thuật.</p></section>
    <section><h2>Lĩnh vực hoạt động</h2><div className="lab-about-grid">{fields.map(({ title, Icon, text }) => <article key={title}><Icon size={30}/><h3>{title}</h3><p>{text}</p></article>)}</div></section>
    <section><h2>Tầm nhìn và sứ mệnh</h2><p>Phát triển năng lực kỹ thuật, tư duy nghiên cứu, khả năng làm việc nhóm và tinh thần sáng tạo thông qua các dự án thực tế.</p></section>
    <section><h2>Hoạt động của Lab</h2><p>Nghiên cứu khoa học · Phát triển dự án · Học tập và đào tạo · Kết nối cộng đồng.</p></section>
  </main>;
}
