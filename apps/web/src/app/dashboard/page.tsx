import { Gate } from "@/features/account/session";
import { Dashboard } from "@/components/layout/work-items";
export const metadata = { title: "Tổng quan · AI Robotics Lab" };
export default function Page() {
  return (
    <Gate>
      <Dashboard />
    </Gate>
  );
}
