import { useEffect, useState } from "react";
import { apiRequest } from "../lib/api";

interface Item {
  code: string;
  name: string;
  kind: "CONSUMABLE" | "PERMANENT";
  description: string;
  quantity: number;
}

export function DigitalInventory({ email }: { email?: string }) {
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;

    setItems([]);
    setError("");

    if (!email) {
      setLoading(false);
      return;
    }

    setLoading(true);

    void apiRequest<{ items: Item[] }>("/inventory")
      .then((result) => {
        if (active) setItems(result.items);
      })
      .catch(() => {
        if (active) {
          setError("Chưa tải được kho vật phẩm.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [email, reload]);

  if (!email) return null;

  return (
    <section className="rounded-3xl border border-line bg-surface p-5 sm:p-6 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-xl font-bold text-ink">
          Vật phẩm của tôi
        </h2>

        <button
          type="button"
          disabled={loading}
          onClick={() => setReload((value) => value + 1)}
          className="rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-ink hover:border-accent hover:text-accent transition-colors disabled:opacity-50 cursor-pointer !min-h-0 h-9"
        >
          Tải lại kho
        </button>
      </div>

      {loading && (
        <div
          role="status"
          aria-label="Đang tải vật phẩm"
          className="grid gap-3 md:grid-cols-2 animate-pulse"
        >
          <div className="h-20 rounded-2xl bg-surface-soft/75" />
          <div className="h-20 rounded-2xl bg-surface-soft/75" />
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-sm text-danger"
        >
          {error}
        </p>
      )}

      {!loading && !error && items.length === 0 && (
        <div className="rounded-2xl border border-dashed border-line bg-surface-soft/40 p-5 text-center text-sm text-muted">
          Bạn chưa có vật phẩm.
        </div>
      )}

      {items.length > 0 && (
        <ul className="grid gap-3 md:grid-cols-2">
          {items.map((item) => (
            <li
              key={item.code}
              className="rounded-2xl border border-line bg-surface-soft/45 p-4 space-y-1.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display font-bold text-ink">{item.name}</h3>
                <span
                  className={`membership-badge ${
                    item.kind === "PERMANENT"
                      ? "membership-badge--success"
                      : "membership-badge--gold"
                  }`}
                >
                  {item.kind === "PERMANENT"
                    ? "Đã sở hữu"
                    : `Còn ${item.quantity} lượt`}
                </span>
              </div>
              <p className="text-xs text-muted leading-relaxed">
                {item.description}
              </p>
            </li>
          ))}
        </ul>
      )}

      <p className="text-xs text-muted leading-relaxed">
        Dùng lượt đèn trong trải nghiệm thả hoa đăng. Vật phẩm trang trí có thể
        bật hoặc cất tại không gian thờ và bàn thờ gia tiên. Sau khi mua hoặc
        nhận quà, bấm tải lại kho để cập nhật.
      </p>
    </section>
  );
}
