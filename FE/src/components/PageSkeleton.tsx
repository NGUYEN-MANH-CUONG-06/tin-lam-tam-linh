import React from "react";

export const PageSkeleton: React.FC = () => (
  <div
    className="page-container max-w-6xl py-8"
    role="status"
    aria-busy="true"
  >
    <span className="sr-only">Đang tải nội dung trang…</span>

    <div className="animate-pulse space-y-6 motion-reduce:animate-none">
      <div className="space-y-3">
        <div className="h-4 w-28 rounded-full bg-surface-soft" />
        <div className="h-9 w-2/3 max-w-md rounded-xl bg-surface-soft" />
        <div className="h-4 w-full max-w-xl rounded-lg bg-surface-soft/80" />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((index) => (
          <div
            key={index}
            className="rounded-2xl border border-line bg-surface p-5 space-y-3"
          >
            <div className="h-5 w-2/3 rounded-lg bg-surface-soft" />
            <div className="h-4 w-full rounded bg-surface-soft/80" />
            <div className="h-4 w-4/5 rounded bg-surface-soft/80" />
            <div className="pt-2 h-9 w-28 rounded-full bg-surface-soft" />
          </div>
        ))}
      </div>
    </div>
  </div>
);
