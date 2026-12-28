import { root } from "@/features/account/api";

export type ImportRow = {
  row: number;
  legacyCode: string;
  name: string;
  model: string;
  category: string;
  description: string;
  specs: string;
  location: string;
  quantity: string;
  unit: string;
  condition: string;
  price: string;
  datasheet: string;
  note: string;
};

export type Candidate = {
  componentId: string;
  inventoryId: string | null;
  name: string;
  model: string | null;
  specs: string | null;
  category: string;
  unit: string;
  location: string | null;
  available: number | null;
  archived: boolean;
  active: boolean;
  score: number;
  exact: boolean;
  reason: string | null;
};

export type Reviewed = {
  data: ImportRow;
  issues: string[];
  candidates: Candidate[];
  duplicate: boolean;
  defaultAction: string;
};

export type Preview = {
  draftId: string;
  version: string;
  fileName: string;
  zoneCode: string;
  examples: number;
  rows: Reviewed[];
};

export type Receipt = {
  batchId: string;
  applied: number;
  skipped: number;
  created: number;
  attached: number;
  added: number;
  restored: number;
};

export type SheetStatus = {
  serviceEmail: string | null;
  setting: {
    spreadsheetId: string;
    title: string;
    syncedAt: string | null;
    syncedRows: number | null;
    syncState: string;
  } | null;
};

async function request(path: string, body?: unknown) {
  const response = await fetch(root + "/data" + path, {
    credentials: "include",
    cache: "no-store",
    signal: AbortSignal.timeout(150000),
    ...(body === undefined ? {} : {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Lab-Request": "1" },
      body: JSON.stringify(body),
    }),
  });
  if (!response.ok) {
    if (response.status === 401) window.location.replace("/login");
    const error = await response.json().catch(() => null);
    const detail = Array.isArray(error?.message) ? error.message.join(". ") : error?.message;
    throw new Error(typeof detail === "string" && response.status < 500
      ? detail
      : typeof detail === "string" && response.status === 503
        ? detail
        : "Không thể xử lý yêu cầu. Vui lòng kiểm tra kết nối và thử lại.");
  }
  return response;
}

export async function dataCall<T>(path: string, body?: unknown): Promise<T> {
  return (await request(path, body)).json() as Promise<T>;
}

export async function download(path: string, filename: string, body?: unknown) {
  const response = await request(path, body);
  const url = URL.createObjectURL(await response.blob());
  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
}

export async function readFile(file: File) {
  if (!/\.xlsx$/i.test(file.name) || file.size > 2 * 1024 * 1024 || !file.size)
    throw new Error("Chỉ nhận file .xlsx có dung lượng tối đa 2 MB.");
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Không đọc được file Excel."));
    reader.onload = () => {
      const result = String(reader.result);
      const marker = result.indexOf(",");
      if (marker < 0) reject(new Error("File không hợp lệ."));
      else resolve(result.slice(marker + 1));
    };
    reader.readAsDataURL(file);
  });
}

export function errorMessage(error: unknown) {
  return error instanceof Error && error.name !== "TimeoutError" && !(error instanceof TypeError)
    ? error.message : "Không kết nối được máy chủ hoặc yêu cầu đã hết thời gian chờ.";
}
