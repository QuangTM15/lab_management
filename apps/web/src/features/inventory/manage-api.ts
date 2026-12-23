import { root, type Role } from "@/features/account/api";

export type Zone = {
  id: string;
  code: string;
  name: string;
};

export type Category = {
  id: string;
  name: string;
};

export type ManageOptions = {
  role: Role;
  zones: Zone[];
  categories: Category[];
};

export type ComponentData = {
  id: string;
  name: string;
  model: string | null;
  categoryId: string;
  unit: string;
  description: string | null;
  specs: string | null;
  category: Category;
};

export type Stock = {
  id: string;
  componentId: string;
  zoneId: string;
  location: string | null;
  condition: string | null;
  note: string | null;
  available: number | null;
  lastCountedAt: string | null;
  updatedAt: string;
  component: ComponentData;
  zone: Zone;
  active: boolean;
  archivedAt: string | null;
  archivedBy: string | null;
};

export type ManageListing = {
  page: number;
  limit: number;
  total: number;
  items: Stock[];
};

export type Suggestion = {
  componentId: string;
  inventoryId: string | null;
  name: string;
  model: string | null;
  unit: string;
  specs: string | null;
  category: string;
  available: number | null;
  location: string | null;
  inZone: boolean;
  score: number;
  archived: boolean;
  updatedAt: string | null;
};

export type ComponentInput = {
  name: string;
  model: string | null;
  categoryId: string;
  unit: string;
  description: string | null;
  specs: string | null;
};

export type StockInput = {
  zoneId: string;
  location: string | null;
  condition: string | null;
  note: string | null;
  available: number | null;
};

export type StockDetails = Pick<StockInput, "location" | "condition" | "note">;

export class ManageError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = "ManageError";
  }
}

async function request<T>(
  path: string,
  method = "GET",
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch(`${root}/inventory/manage${path}`, {
    method,
    credentials: "include",
    cache: "no-store",
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(15000)])
      : AbortSignal.timeout(15000),
    ...(body === undefined ? {} : {
      headers: {
        "Content-Type": "application/json",
        "X-Lab-Request": "1",
      },
      body: JSON.stringify(body),
    }),
  });

  if (response.status === 401) {
    window.location.replace("/login");
    throw new ManageError(401, "Phiên đăng nhập đã hết hạn.");
  }

  if (!response.ok) {
    const error = await response.json().catch(() => null);
    const detail = Array.isArray(error?.message)
      ? error.message.join(". ")
      : error?.message;

    throw new ManageError(
      response.status,
      response.status >= 500
        ? "Máy chủ đang gặp sự cố. Vui lòng thử lại."
        : typeof detail === "string"
          ? detail
          : "Không thể thực hiện yêu cầu.",
    );
  }

  return response.json() as Promise<T>;
}

export const manageApi = {
  options(signal?: AbortSignal) {
    return request<ManageOptions>("/options", "GET", undefined, signal);
  },

  list(
    zoneId: string,
    q: string,
    page: number,
    limit: number,
    signal?: AbortSignal,
    state: "active" | "archived" = "active",
  ) {
    const params = new URLSearchParams({
      zoneId,
      q,
      page: String(page),
      limit: String(limit),
      state,
    });
    return request<ManageListing>(`?${params}`, "GET", undefined, signal);
  },

  suggest(zoneId: string, q: string, signal?: AbortSignal) {
    const params = new URLSearchParams({ zoneId, q });
    return request<Suggestion[]>(`/suggestions?${params}`, "GET", undefined, signal);
  },

  create(data: StockInput & { component: ComponentInput }) {
    return request<Stock>("/components", "POST", data);
  },

  attach(data: StockInput & { componentId: string }) {
    return request<Stock>("/attach", "POST", data);
  },

  updateComponent(id: string, data: ComponentInput) {
    return request<ComponentData>(`/components/${encodeURIComponent(id)}`, "PATCH", data);
  },

  updateStock(id: string, data: StockDetails) {
    return request<Stock>(`/stock/${encodeURIComponent(id)}`, "PATCH", data);
  },

  receive(id: string, quantity: number, note: string | null) {
    return request<Stock>(`/stock/${encodeURIComponent(id)}/receive`, "POST", {
      quantity,
      note,
    });
  },

  archive(id: string, note: string, expectedUpdatedAt: string) {
    return request<Stock>(`/stock/${encodeURIComponent(id)}/archive`, "POST", {
      note,
      expectedUpdatedAt,
    });
  },

  restore(id: string, note: string, expectedUpdatedAt: string) {
    return request<Stock>(`/stock/${encodeURIComponent(id)}/restore`, "POST", {
      note,
      expectedUpdatedAt,
    });
  },

  restoreAndReceive(id: string, quantity: number, note: string, expectedUpdatedAt: string) {
    return request<Stock>(`/stock/${encodeURIComponent(id)}/restore-and-receive`, "POST", {
      quantity,
      note,
      expectedUpdatedAt,
    });
  },
};

export function errorMessage(error: unknown) {
  if (error instanceof ManageError) return error.message;
  return "Không kết nối được với máy chủ hoặc yêu cầu đã hết thời gian chờ.";
}
