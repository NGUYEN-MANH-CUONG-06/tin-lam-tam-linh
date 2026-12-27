import React from "react";
import { LoaderCircle, Star, Trash2 } from "lucide-react";

interface SavedItemActionsProps {
  label: string;
  starred: boolean;
  onToggleStar?: () => void | Promise<void>;
  onDelete: () => void;
}

export const SavedItemActions: React.FC<
  SavedItemActionsProps
> = ({
  label,
  starred,
  onToggleStar,
  onDelete,
}) => {
  const pending = React.useRef(false);
  const [saving, setSaving] = React.useState(false);
  const toggle = async () => {
    if (!onToggleStar || pending.current) return;
    pending.current = true;
    setSaving(true);
    try {
      await onToggleStar();
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };
  return (
    <div className="flex shrink-0 items-center gap-1">
      <span role="status" className="sr-only">
        {saving ? `Đang cập nhật yêu thích cho ${label}` : ""}
      </span>
      {onToggleStar && (
        <button
          type="button"
          aria-label={`${
            starred
              ? "Bỏ đánh dấu yêu thích"
              : "Đánh dấu yêu thích"
          }: ${label}`}
          aria-pressed={starred}
          title={
            starred
              ? "Bỏ yêu thích"
              : "Đánh dấu yêu thích"
          }
          disabled={saving}
          aria-busy={saving}
          onClick={toggle}
          className={[
            "inline-flex h-11 w-11 items-center",
            "justify-center rounded-xl",
            "hover:bg-accent-soft",
            "focus-visible:outline-none",
            "focus-visible:ring-2 focus-visible:ring-accent",
            starred ? "text-accent" : "text-muted",
          ].join(" ")}
        >
          {saving ? (
            <LoaderCircle aria-hidden="true" className="h-5 w-5 motion-safe:animate-spin" />
          ) : <Star
            className={`h-5 w-5 ${
              starred ? "fill-current" : ""
            }`}
            aria-hidden="true"
          />}
        </button>
      )}

      <button
        type="button"
        aria-label={`Xóa: ${label}`}
        title="Xóa mục đã lưu"
        disabled={saving}
        onClick={() => { if (!pending.current) onDelete(); }}
        className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-muted disabled:opacity-40 hover:bg-danger-soft hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <Trash2
          className="h-5 w-5"
          aria-hidden="true"
        />
      </button>
    </div>
  );
};
