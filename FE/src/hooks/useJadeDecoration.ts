import { useEffect, useRef, useState } from "react";
import { apiRequest } from "../lib/api";
import type {
  DecorationId,
} from "../components/createDigitalDecoration";

type ItemCode =
  | "JADE_LOTUS"
  | "GOLDEN_LOTUS"
  | "INCENSE_BURNER"
  | "BOILED_CHICKEN";

interface InventoryItem {
  code: string;
  name: string;
  quantity: number;
  equipped: boolean;
}

const sceneIds: Record<ItemCode, DecorationId> = {
  JADE_LOTUS: "jade-lotus",
  GOLDEN_LOTUS: "golden-lotus",
  INCENSE_BURNER: "incense-burner",
  BOILED_CHICKEN: "boiled-chicken",
};

function isDecorationCode(value: string): value is ItemCode {
  return Object.hasOwn(sceneIds, value);
}

async function inventoryRequest<T>(scope: AbortController, path: string, init: RequestInit = {}) {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  if (scope.signal.aborted) throw new Error("Phiên đã kết thúc.");
  scope.signal.addEventListener("abort", cancel);
  const timer = window.setTimeout(cancel, 20_000);
  try {
    const stopped = new Promise<never>((_, reject) => {
      controller.signal.addEventListener("abort", () =>
        reject(new Error("Chưa nhận được xác nhận. Hãy tải lại kho để kiểm tra.")), { once: true });
    });
    return await Promise.race([stopped, apiRequest<T>(path, { ...init, signal: controller.signal })]);
  } finally {
    window.clearTimeout(timer);
    scope.signal.removeEventListener("abort", cancel);
  }
}

// Giữ tên hook để giảm số vị trí cần đổi import.
export function useJadeDecoration(email?: string) {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [selected, setSelected] = useState<ItemCode | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  const scopeRef = useRef<AbortController | null>(null);
  const versionRef = useRef(0);
  const lockRef = useRef(false);

  useEffect(() => {
    if (!email) return;
    const handleCommerceUpdated = () => setReload((value) => value + 1);
    window.addEventListener("tltl:commerce-updated", handleCommerceUpdated);
    return () => {
      window.removeEventListener("tltl:commerce-updated", handleCommerceUpdated);
    };
  }, [email]);

  useEffect(() => {
    const version = ++versionRef.current;

    const scope = new AbortController();
    scopeRef.current = scope;
    setItems([]);
    setSelected(null);
    setError("");
    setBusy(false);
    lockRef.current = false;
    setLoading(Boolean(email));

    if (email) {
      void inventoryRequest<{ items: InventoryItem[] }>(scope, "/inventory")
        .then((result) => {
          if (version !== versionRef.current) return;

          const owned = result.items.filter(
            (item) =>
              isDecorationCode(item.code) &&
              item.quantity > 0
          );

          setItems(owned);

          const equipped = owned.find((item) => item.equipped);

          setSelected(
            equipped && isDecorationCode(equipped.code)
              ? equipped.code
              : null
          );
        })
        .catch(() => {
          if (version === versionRef.current) {
            setError("Chưa tải được vật phẩm trang trí.");
          }
        })
        .finally(() => {
          if (version === versionRef.current) {
            setLoading(false);
          }
        });
    }

    return () => {
      versionRef.current += 1;
      scopeRef.current = null;
      scope.abort();
    };
  }, [email, reload]);

  const change = async (itemCode: string) => {
    const scope = scopeRef.current;
    if (!scope || !email || loading || lockRef.current) return false;
    if (itemCode && !isDecorationCode(itemCode)) return false;

    const version = versionRef.current;

    lockRef.current = true;
    setBusy(true);
    setError("");

    try {
      const result = await inventoryRequest<{
        itemCode: ItemCode | null;
      }>(scope, "/inventory/decoration", {
        method: "POST",
        body: JSON.stringify({
          itemCode: itemCode || null,
        }),
      });

      if (version !== versionRef.current) return false;
      if (result?.itemCode !== (itemCode || null)) {
        throw new Error("Chưa xác nhận được vật phẩm đã chọn.");
      }
      setSelected(result.itemCode);
      return true;
    } catch (cause) {
      if (version === versionRef.current) {
        setError(
          cause instanceof Error
            ? cause.message
            : "Chưa lưu được trang trí."
        );
      }
      return false;
    } finally {
      if (version === versionRef.current) {
        lockRef.current = false;
        setBusy(false);
      }
    }
  };

  return {
    items,
    selected,
    decoration: selected ? sceneIds[selected] : null,
    loading,
    busy,
    error,
    change,
    retry: () => setReload((value) => value + 1),
  };
}
