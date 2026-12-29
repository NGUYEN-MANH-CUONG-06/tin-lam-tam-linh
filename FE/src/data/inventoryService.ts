import { apiRequest } from "../lib/api";

export interface DigitalInventoryItem {
  code: string;
  name?: string;
  kind?: string;
  quantity: number;
  equipped?: boolean;
}

export interface LanternUseReceipt {
  id: string;
  itemCode: "ROYAL_LANTERN";
  replayed: boolean;
}

export async function loadInventory(): Promise<DigitalInventoryItem[]> {
  const result = await apiRequest<{ items: DigitalInventoryItem[] }>("/inventory");
  return Array.isArray(result.items) ? result.items : [];
}

export async function loadRoyalLanternCount(): Promise<number> {
  const items = await loadInventory();
  const entry = items.find((item) => item.code === "ROYAL_LANTERN");
  return typeof entry?.quantity === "number" && entry.quantity > 0
    ? entry.quantity
    : 0;
}

export function useRoyalLantern(requestId: string) {
  return apiRequest<LanternUseReceipt>(
    "/inventory/royal-lantern/use",
    {
      method: "POST",
      body: JSON.stringify({ requestId }),
    }
  );
}
