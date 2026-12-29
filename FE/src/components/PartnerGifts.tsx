import { useEffect, useState } from "react";
import { apiRequest } from "../lib/api";

interface Gift {
  id: string;
  name: string;
  description: string;
  partner_name: string;
  purchase_url: string;
}

function readDestination(value: string): URL | null {
  try {
    const url = new URL(value);

    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.port
    ) {
      return null;
    }

    return url;
  } catch {
    return null;
  }
}

export function PartnerGifts() {
  const [items, setItems] = useState<Gift[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;

    setLoading(true);
    setError("");
    setItems([]);

    void apiRequest<{ items: Gift[] }>("/partner-gifts")
      .then((result) => {
        if (active) setItems(result.items);
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(
            cause instanceof Error
              ? cause.message
              : "Chưa tải được danh sách hộp quà.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reload]);

  return (
    <section
      aria-labelledby="partner-gifts-title"
      className="rounded-3xl border border-line bg-surface p-5 sm:p-6 shadow-xs space-y-4"
    >
      <div>
        <h2
          id="partner-gifts-title"
          className="font-display text-xl font-bold text-ink"
        >
          Hộp quà văn hóa
        </h2>
        <p className="mt-1 text-sm text-muted leading-relaxed">
          Khám phá sản phẩm từ các đối tác được giới thiệu. Bạn sẽ xem giá, đặt
          mua và thanh toán trực tiếp trên website đối tác.
        </p>
      </div>

      {loading && (
        <div
          role="status"
          aria-label="Đang tải hộp quà"
          className="grid gap-4 md:grid-cols-2 animate-pulse"
        >
          <div className="h-36 rounded-2xl bg-surface-soft/75" />
          <div className="h-36 rounded-2xl bg-surface-soft/60" />
        </div>
      )}

      {error && (
        <div className="rounded-2xl border border-danger/30 bg-danger-soft p-4 space-y-2.5">
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
          <button
            type="button"
            disabled={loading}
            onClick={() => setReload((current) => current + 1)}
            className="min-h-9 rounded-xl border border-line bg-surface px-4 py-1.5 text-xs font-semibold text-ink hover:border-accent transition-colors cursor-pointer !min-h-0"
          >
            Thử lại
          </button>
        </div>
      )}

      {!loading && !error && items.length === 0 && (
        <div className="rounded-2xl border border-dashed border-line bg-surface-soft/40 p-6 text-center text-sm text-muted">
          Hiện chưa có hộp quà được giới thiệu. Bạn có thể quay lại sau.
        </div>
      )}

      {!loading && !error && items.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((gift) => {
            const destination = readDestination(gift.purchase_url);

            // BE đã kiểm tra danh sách tên miền được phép.
            // FE kiểm tra thêm giao thức trước khi tạo liên kết.
            if (!destination) return null;

            return (
              <article
                key={gift.id}
                className="min-w-0 rounded-2xl border border-line bg-surface-soft/40 p-5 flex flex-col justify-between gap-4 hover:border-accent/40 transition-colors"
              >
                <div className="space-y-2">
                  <span className="membership-badge membership-badge--gold">
                    Cung cấp bởi {gift.partner_name}
                  </span>

                  <h3 className="font-display text-lg font-bold text-ink">
                    {gift.name}
                  </h3>

                  <p
                    className="whitespace-pre-wrap text-sm text-ink/85 leading-relaxed"
                    style={{ overflowWrap: "anywhere" }}
                  >
                    {gift.description}
                  </p>
                </div>

                <div className="space-y-2 border-t border-line/60 pt-3">
                  <p className="text-xs text-muted leading-relaxed">
                    Giá, tình trạng hàng, giao nhận và đổi trả: xem thông tin
                    của đối tác trước khi đặt mua.
                  </p>

                  <a
                    href={destination.href}
                    target="_blank"
                    rel="noopener noreferrer sponsored"
                    referrerPolicy="no-referrer"
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-accent/30 bg-accent-soft px-4 py-2 text-xs font-semibold text-accent hover:border-accent transition-colors"
                    aria-label={`Xem ${gift.name} tại ${gift.partner_name}, mở website đối tác trong tab mới`}
                  >
                    Xem tại đối tác ↗
                  </a>

                  <p
                    className="text-xs text-muted"
                    style={{ overflowWrap: "anywhere" }}
                  >
                    Mở tab mới: {destination.hostname}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
