import { Gate } from "@/features/account/session";
import ManageWorkspace from "@/features/inventory/manage-workspace";

export const metadata = {
  title: "Quản lý kho · AI Robotics Lab",
};

export default async function ManagePage({
  searchParams,
}: {
  searchParams: Promise<
    Record<string, string | string[] | undefined>
  >;
}) {
  const params = await searchParams;

  const zone =
    typeof params.zone === "string"
      ? params.zone
      : "";

  return (
    <Gate>
      <ManageWorkspace
        key={zone}
        initialZone={zone}
      />
    </Gate>
  );
}