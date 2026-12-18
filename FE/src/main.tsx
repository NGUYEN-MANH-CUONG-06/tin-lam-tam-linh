import {StrictMode, Suspense, lazy} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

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
  const message = reason === "inactive" ? "Tài khoản đang bị hạn chế. Vui lòng liên hệ bộ phận hỗ trợ."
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
root.render(
  <StrictMode>
    {isAdminPath ? <Suspense fallback={<div role="status">Đang tải cổng quản trị…</div>}><AdminApp /></Suspense> : isEditorPath ? <Suspense fallback={<div role="status">Đang tải không gian biên tập…</div>}><EditorApp /></Suspense> : <App />}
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
