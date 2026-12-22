import { root } from "@/features/account/api";
import { ManageError, type Zone } from "./manage-api";

export type CountItem = {
  inventoryId: string;
  expectedAvailable: number | null;
  expectedUpdatedAt: string;
  actualAvailable: number;
  note?: string;
};

export type CountInput = {
  zoneId: string;
  note?: string;
  items: CountItem[];
};

export type CountResult = {
  batchId: string;
  zone: Zone;
  countedAt: string;
  total: number;
  matched: number;
  adjusted: number;
  initialized: number;
  items: {
    inventoryId: string;
    componentId: string;
    name: string;
    unit: string;
    before: number | null;
    after: number;
    difference: number | null;
    countedAt: string;
    updatedAt: string;
  }[];
};

export async function submitCount(
  data: CountInput,
): Promise<CountResult> {
  const response = await fetch(
    `${root}/inventory/manage/count`,
    {
      method: "POST",
      credentials: "include",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        "X-Lab-Request": "1",
      },
      body: JSON.stringify(data),
      signal: AbortSignal.timeout(40000),
    },
  );

  if (response.status === 401) {
    window.location.replace("/login");

    throw new ManageError(
      401,
      "Phiên đăng nhập đã hết hạn.",
    );
  }

  if (!response.ok) {
    const error = await response.json().catch(() => null);

    throw new ManageError(
      response.status,
      typeof error?.message === "string"
        ? error.message
        : "Không thể lưu kết quả kiểm kê.",
    );
  }
return response.json() as Promise<CountResult>;
}