import { useEffect, useRef, useState } from "react";
import { ApiError, apiRequest } from "../lib/api";

type Entry = {
  slug: string;
  title: string;
  excerpt: string | null;
};

type Article = Entry & {
  source: string | null;
  sections: Array<{
    heading?: string;
    title?: string;
    body?: string | string[];
  }>;
  provenance: {
    sourceTitle?: string;
    sourceAuthor?: string;
    sourceLocator?: string;
    bibliography?: string;
  } | null;
};

export function MemberLibrary({
  email,
  onLogin,
}: {
  email?: string;
  onLogin?: () => void;
}) {
  const [items, setItems] = useState<Entry[]>([]);
  const [article, setArticle] = useState<Article | null>(null);
  const [offset, setOffset] = useState(0);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(false);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState("");

  const openVersion = useRef(0);

  useEffect(() => {
    let active = true;

    setArticle(null);
    setItems([]);
    setError("");
    setNextOffset(null);
    openVersion.current += 1;

    if (!email) {
      setLoading(false);
      return;
    }

    setLoading(true);

    void apiRequest<{
      items: Entry[];
      nextOffset: number | null;
    }>(`/membership/library?offset=${offset}`)
      .then((result) => {
        if (!active) return;
        setItems(result.items);
        setNextOffset(result.nextOffset);
      })
      .catch((reason) => {
        if (!active) return;
        setError(
          reason instanceof ApiError && reason.status === 403
            ? "Thư viện dành cho hội viên Tâm An đang hoạt động."
            : "Chưa tải được thư viện. Bạn hãy thử lại.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      openVersion.current += 1;
    };
  }, [email, offset, reload]);

  const open = async (slug: string) => {
    const version = ++openVersion.current;

    setOpening(true);
    setError("");
    setArticle(null);

    try {
      const result = await apiRequest<Article>(
        `/membership/library/${encodeURIComponent(slug)}`,
      );

      if (version === openVersion.current) {
        setArticle(result);
      }
    } catch (reason) {
      if (version !== openVersion.current) return;
      setError(
        reason instanceof Error ? reason.message : "Chưa mở được bài.",
      );
    } finally {
      if (version === openVersion.current) {
        setOpening(false);
      }
    }
  };

  const buttonClass =
    "min-h-10 rounded-xl border border-line bg-surface px-4 py-2 text-sm font-semibold text-ink hover:border-accent hover:text-accent transition-colors disabled:opacity-50 cursor-pointer";

  return (
    <section
      className="rounded-3xl border border-line bg-surface p-5 sm:p-6 shadow-xs space-y-4"
      aria-labelledby="member-library-title"
    >
      <h2
        id="member-library-title"
        className="font-display text-xl font-bold text-ink"
      >
        Thư viện hội viên
      </h2>

      {!email && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent/20 bg-accent-soft/50 px-4 py-3">
          <p className="text-sm text-ink">
            Đăng nhập để kiểm tra quyền truy cập thư viện hội viên Tâm An.
          </p>
          {onLogin && (
            <button
              type="button"
              onClick={onLogin}
              className="min-h-10 rounded-xl bg-action px-4 py-2 text-xs font-semibold text-on-action hover:bg-action-hover transition-colors cursor-pointer"
            >
              Đăng nhập để kiểm tra quyền truy cập
            </button>
          )}
        </div>
      )}

      {(loading || opening) && (
        <div
          role="status"
          aria-label={loading ? "Đang tải thư viện" : "Đang mở bài"}
          className="space-y-2.5 animate-pulse"
        >
          <div className="h-14 rounded-2xl bg-surface-soft/75" />
          <div className="h-14 rounded-2xl bg-surface-soft/60" />
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-line bg-surface-soft/60 p-4 space-y-3"
        >
          <p className="text-sm text-muted">{error}</p>
          <button
            type="button"
            disabled={loading || opening}
            className={buttonClass}
            onClick={() => setReload((value) => value + 1)}
          >
            Kiểm tra lại thư viện
          </button>
        </div>
      )}

      {email && !loading && !error && items.length === 0 && (
        <div className="rounded-2xl border border-dashed border-line bg-surface-soft/40 p-5 text-center text-sm text-muted">
          Chưa có bài hội viên được xuất bản.
        </div>
      )}

      {items.length > 0 && (
        <ul className="grid gap-3 md:grid-cols-2">
          {items.map((item) => (
            <li
              key={item.slug}
              className="rounded-2xl border border-line bg-surface-soft/40 p-4 hover:border-accent/40 transition-colors"
            >
              <button
                type="button"
                disabled={loading || opening}
                className="w-full text-left font-display font-bold text-ink hover:text-accent transition-colors disabled:opacity-50 cursor-pointer !min-h-0"
                onClick={() => void open(item.slug)}
              >
                {item.title}
              </button>
              {item.excerpt && (
                <p className="mt-1.5 text-xs text-muted leading-relaxed">
                  {item.excerpt}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}

      {(offset > 0 || nextOffset !== null) && (
        <div className="flex gap-3">
          {offset > 0 && (
            <button
              type="button"
              disabled={loading || opening}
              className={buttonClass}
              onClick={() => setOffset((value) => Math.max(0, value - 20))}
            >
              Trang trước
            </button>
          )}

          {nextOffset !== null && (
            <button
              type="button"
              disabled={loading || opening}
              className={buttonClass}
              onClick={() => setOffset(nextOffset)}
            >
              Trang sau
            </button>
          )}
        </div>
      )}

      {article && (
        <article className="mt-4 space-y-4 rounded-2xl border border-gold/25 bg-surface-soft/45 p-5 sm:p-6">
          <h3 className="font-display text-xl font-bold text-ink">
            {article.title}
          </h3>

          {article.sections.map((section, index) => (
            <section key={index} className="space-y-1.5">
              {(section.heading || section.title) && (
                <h4 className="font-semibold text-ink">
                  {section.heading || section.title}
                </h4>
              )}
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink/90">
                {Array.isArray(section.body)
                  ? section.body.join("\n\n")
                  : section.body}
              </p>
            </section>
          ))}
        </article>
      )}
    </section>
  );
}
