import { Component, StrictMode, Suspense, lazy, type ReactNode } from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

import { beginSessionTransition } from "./lib/api";
import { loadStoredUser } from "./data/authService";

// A marker invalidates older views. No account data crosses tabs.
const markerKey = "tltl:session-revision";
function readMarker() {
  try { return localStorage.getItem(markerKey); } catch { return null; }
}
let seenMarker = readMarker();
let hasProfile = Boolean(loadStoredUser());
let channel: BroadcastChannel | undefined;
try { channel = new BroadcastChannel(markerKey); } catch { /* storage events still work */ }

function invalidatePeer() {
  if (!hasProfile) return;
  hasProfile = false;
  beginSessionTransition();
  // Shared storage may already belong to the new account.
  try {
    sessionStorage.removeItem("tltl-current-user");
    sessionStorage.removeItem("tltl-session-active");
  } catch { /* still unmount the previous user interface */ }
  window.dispatchEvent(new CustomEvent("tltl:session-ended", { detail: "peer" }));
}
function reconcileMarker() {
  const current = readMarker();
  if (!current || current === seenMarker) return;
  seenMarker = current;
  invalidatePeer();
}
window.addEventListener("storage", event => {
  if (event.key === markerKey) reconcileMarker();
});
window.addEventListener("pageshow", reconcileMarker);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) reconcileMarker();
});
if (channel) channel.onmessage = event => {
  if (event.data === "invalidate") invalidatePeer();
};
window.addEventListener("tltl:local-session", event => {
  hasProfile = (event as CustomEvent).detail === "login";
  try {
    const id = Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-");
    localStorage.setItem(markerKey, id);
    seenMarker = id;
  } catch {
    try { channel?.postMessage("invalidate"); } catch { /* local action still completes */ }
  }
});

const AdminApp = lazy(() => import('./admin/AdminApp'));
const EditorApp = lazy(() => import('./admin/EditorApp'));
const currentPath = window.location.pathname;

if (currentPath === '/sanh' || currentPath === '/sanh/') {
  window.location.replace(`/sanh.html${window.location.search}${window.location.hash}`);
}

const isAdminPath = currentPath === '/admin' || currentPath.startsWith('/admin/');
const isEditorPath = currentPath === '/editor' || currentPath.startsWith('/editor/');

const root = createRoot(document.getElementById('root')!);
window.addEventListener("tltl:session-ended", event => {
  const reason = (event as CustomEvent).detail;
  hasProfile = false;
  const message = reason === "peer" ? "Phiên đăng nhập đã thay đổi ở tab khác. Hãy về trang chủ để tiếp tục."
    : reason === "inactive" ? "Tài khoản đang bị hạn chế. Vui lòng liên hệ bộ phận hỗ trợ."
    : reason === "role" ? "Quyền tài khoản đã thay đổi. Hãy tải lại để cập nhật quyền truy cập."
    : reason === "changed" ? "Phiên trên trình duyệt đã thay đổi. Thao tác vừa rồi chưa được gửi lại."
    : "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại để tiếp tục.";
  document.title = "Tin Lắm Tâm Linh";
  root.render(
    <main className="grid min-h-dvh place-items-center bg-surface p-5 text-ink">
      <section role="alert" className="max-w-md rounded-3xl border border-line p-7 text-center shadow-sm">
        <h1 className="font-display text-2xl font-bold">Tin Lắm Tâm Linh</h1>
        <p className="my-5 text-muted">{message}</p>
        <button type="button" className="min-h-11 rounded-xl bg-[#8f202b] px-5 text-white"
          onClick={() => window.location.replace(reason === "expired" ? "/login" : "/")}>
          {reason === "expired" ? "Đăng nhập lại" : "Về trang chủ"}
        </button>
      </section>
    </main>
  );
});
class AppErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="grid min-h-dvh place-items-center bg-surface p-5 text-ink">
          <section role="alert" className="max-w-md rounded-3xl border border-line p-7 text-center shadow-sm">
            <h1 className="font-display text-2xl font-bold">Tin Lắm Tâm Linh</h1>
            <p className="my-5 text-muted">
              Trang vừa gặp sự cố hiển thị ngoài dự kiến. Hãy tải lại trang để tiếp tục.
            </p>
            <button
              type="button"
              className="min-h-11 rounded-xl bg-action px-5 font-semibold text-on-action hover:bg-action-hover cursor-pointer"
              onClick={() => window.location.reload()}
            >
              Tải lại trang
            </button>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}

root.render(
  <StrictMode>
    <AppErrorBoundary>
      {isAdminPath ? <Suspense fallback={<div role="status">Đang tải cổng quản trị…</div>}><AdminApp /></Suspense> : isEditorPath ? <Suspense fallback={<div role="status">Đang tải không gian biên tập…</div>}><EditorApp /></Suspense> : <App />}
    </AppErrorBoundary>
  </StrictMode>,
);

if ("serviceWorker" in navigator && import.meta.env.DEV) {
  // A previously installed PWA worker can serve stale JS/config during local development.
  window.addEventListener("load", () => {
    void navigator.serviceWorker.getRegistrations().then((registrations) =>
      Promise.all(registrations.map((registration) => registration.unregister())),
    );
    void caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key.startsWith("tltl-")).map((key) => caches.delete(key))),
    );
  }, { once: true });
} else if ("serviceWorker" in navigator && !isAdminPath && !isEditorPath) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("/service-worker.js").catch(() => {
      // The app remains usable online when service workers are unavailable.
    });
  }, { once: true });
}
