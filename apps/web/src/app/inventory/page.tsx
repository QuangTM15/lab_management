import { Gate } from "@/features/account/session";
import InventoryBrowser from "@/features/inventory/inventory-browser";

export const metadata = {
  title: "Kho linh kiện · AI Robotics Lab",
};

export default async function InventoryPage({
  searchParams,
}: {
  searchParams: Promise<
    Record<string, string | string[] | undefined>
  >;
}) {
  const params = await searchParams;

  const zone =
    typeof params.zone === "string" &&
    ["A", "B", "C", "D", "TOOLS"].includes(params.zone)
      ? params.zone
      : "";

  const saved = params.view === "saved";

  return (
    <Gate>
      <InventoryBrowser
        key={zone + String(saved)}
        initialZone={zone}
        favorites={saved}
      />
    </Gate>
  );
}