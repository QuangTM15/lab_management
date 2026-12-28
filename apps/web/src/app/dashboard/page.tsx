import { Gate } from "@/features/account/session";
import Dashboard from "@/features/dashboard/dashboard";
import "./dashboard.css";

export const metadata = { title: "Tổng quan · AI Robotics Lab" };

export default function Page() {
  return <Gate><Dashboard /></Gate>;
}
