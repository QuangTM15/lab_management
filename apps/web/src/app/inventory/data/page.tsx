import { Gate } from "@/features/account/session";
import DataWorkspace from "@/features/data/workspace";
import "./data.css";

export const metadata = { title: "Dữ liệu & báo cáo · AI Robotics Lab" };

export default function DataPage() {
  return <Gate><DataWorkspace /></Gate>;
}
