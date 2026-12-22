import { Gate } from "@/features/account/session";
import CountWorkspace from "@/features/inventory/count-workspace";

export const metadata = {
  title: "Kiểm kê kho · AI Robotics Lab",
};

export default async function CountPage({
  searchParams,
}: {
  searchParams: Promise<
    Record<string, string | string[] | undefined>
  >;
}) {
  const params = await searchParams;
  const zone =
    typeof params.zone === "string" ? params.zone : "";

  return (
    <Gate>
      <CountWorkspace key={zone} initialZone={zone} />
    </Gate>
  );
}