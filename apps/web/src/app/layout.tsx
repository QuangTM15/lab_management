import { Provider } from "@/features/account/session";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import "@fontsource-variable/inter";
import "./globals.css";
import "./account.css";
import "./inventory-manage.css";
import "./borrow.css";
import Workspace from "@/components/layout/workspace";
import "./workspace.css";
export const metadata: Metadata = {
  title: "AI Robotics Lab",
  description:
    "AI Robotics Lab tại Đại học FPT. Khám phá các hướng nghiên cứu và tài nguyên dành cho thành viên.",
};
export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const jar = await cookies();
  const dark = jar.get("lab-theme")?.value === "dark";
  return (
    <html lang="vi" data-theme={dark ? "dark" : "light"}>
      <body>
        <Provider
          signed={jar.has("lab_session") || jar.has("__Host-lab_session")}
        >
          <Workspace>{children}</Workspace>
        </Provider>
      </body>
    </html>
  );
}
