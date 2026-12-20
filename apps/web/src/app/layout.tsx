import type { Metadata } from "next";
import { cookies } from "next/headers";
import "@fontsource-variable/inter";
import "./globals.css";
import "./portal.css";
import Header from "@/components/layout/header";
export const metadata: Metadata = {
  title: "AI Robotics Lab",
  description:
    "AI Robotics Lab tại Đại học FPT. Khám phá các hướng nghiên cứu và tài nguyên dành cho thành viên.",
};
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const dark = (await cookies()).get("lab-theme")?.value === "dark";
  return (
    <html lang="vi" data-theme={dark ? "dark" : "light"}>
      <body>
        <Header initialDark={dark} />
        {children}
      </body>
    </html>
  );
}
