import React, { useEffect, useRef, useState } from "react";
import { RefreshCw, Wifi, WifiOff } from "lucide-react";

export type NetworkBannerState = "offline" | "reconnected" | "hidden";

export function deriveNetworkBannerState(
  isOnline: boolean,
  wasOffline: boolean,
): NetworkBannerState {
  if (!isOnline) return "offline";
  if (wasOffline) return "reconnected";
  return "hidden";
}

export const NetworkStatusBanner: React.FC = () => {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === "undefined" ? true : navigator.onLine,
  );
  const [showReconnected, setShowReconnected] = useState(false);
  const wasOfflineRef = useRef(false);
  const timerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    const handleOffline = () => {
      window.clearTimeout(timerRef.current);
      wasOfflineRef.current = true;
      setShowReconnected(false);
      setIsOnline(false);
    };

    const handleOnline = () => {
      setIsOnline(true);
      if (wasOfflineRef.current) {
        setShowReconnected(true);
        window.clearTimeout(timerRef.current);
        timerRef.current = window.setTimeout(() => {
          wasOfflineRef.current = false;
          setShowReconnected(false);
        }, 3500);
      }
    };

    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
    return () => {
      window.clearTimeout(timerRef.current);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
    };
  }, []);

  const state = deriveNetworkBannerState(isOnline, showReconnected);
  if (state === "hidden") return null;

  const handleRetry = () => {
    if (typeof navigator !== "undefined" && navigator.onLine) {
      window.location.reload();
    } else {
      setIsOnline(false);
    }
  };

  if (state === "reconnected") {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex items-center justify-center gap-2 border-b border-emerald-500/30 bg-emerald-500/12 px-4 py-2 text-xs font-medium text-emerald-800 dark:text-emerald-200"
      >
        <Wifi className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Đã kết nối mạng trở lại.</span>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-wrap items-center justify-center gap-3 border-b border-amber-500/40 bg-amber-500/15 px-4 py-2.5 text-xs text-ink"
    >
      <div className="flex items-center gap-2">
        <WifiOff className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" />
        <span>
          Bạn đang mất kết nối mạng — các tính năng cần máy chủ (đăng nhập, lưu lịch sử, AI, thanh toán) sẽ tạm gián đoạn cho đến khi có mạng trở lại.
        </span>
      </div>
      <button
        type="button"
        onClick={handleRetry}
        className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1 text-xs font-semibold text-ink hover:bg-surface-soft"
      >
        <RefreshCw className="h-3 w-3" aria-hidden="true" />
        <span>Thử kiểm tra</span>
      </button>
    </div>
  );
};
