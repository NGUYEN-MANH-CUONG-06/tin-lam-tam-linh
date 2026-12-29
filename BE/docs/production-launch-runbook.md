# Runbook Triển Khai Production — Tin Lắm Tâm Linh

Tài liệu vận hành chính thức trước và sau khi phát hành bản thương mại (V27).

## 1. Ma trận Biến môi trường

### Backend (`BE/`, Node 24 + PostgreSQL)
| Nhóm | Biến bắt buộc / quan trọng | Ghi chú |
| --- | --- | --- |
| Core | `NODE_ENV=production`, `PORT`, `LOG_LEVEL=info` | `trust proxy = 1` tự bật ở production. |
| Database | `DATABASE_URL`, `DATABASE_SSL_ROOT_CERT` | URL PostgreSQL remote (không localhost), kèm chứng chỉ CA tin cậy. |
| Security | `JWT_ACCESS_SECRET` (>= 32 ký tự), `PRIVATE_DATA_KEY` (64 ký tự hex) | Không bao giờ dùng giá trị mẫu hoặc commit vào Git. |
| Origins | `APP_BASE_URL`, `CORS_ORIGINS` | Origin HTTPS công khai, không dấu path cuối, không wildcard `*`. |
| Email OTP | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM_EMAIL` | Bắt buộc để gửi OTP đăng ký & đặt lại mật khẩu thật. |
| AI | `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-3.8-flash`, `GEMINI_FALLBACK_MODEL=gemini-3.5-flash-lite`, `GROQ_API_KEY`, `GROQ_MODEL=openai/gpt-oss-20b`, `READING_AI_ENABLED`, `READING_AI_DAILY_ATTEMPTS` | Fail-closed: mặc định tắt cho tới khi đặt cả flag và ngân sách lượt/ngày. |
| Thanh toán | `SEPAY_ENV=production`, `SEPAY_MERCHANT_ID`, `SEPAY_SECRET_KEY`, `SEPAY_IPN_SECRET` (>= 32 ký tự), `MEMBERSHIP_SALES_ENABLED`, `DIGITAL_SALES_ENABLED` | Tách biệt hoàn toàn credential sandbox và production. |
| Web Push & Cron | `WEB_PUSH_ENABLED`, `VAPID_SUBJECT`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `LUNAR_REMINDERS_ENABLED`, `MEMORIAL_REMINDERS_ENABLED` | Job `commerce-housekeeping` tự chạy mỗi 5 phút để hết hạn đơn/hội viên quá hạn. |

### Frontend (`FE/`, Vercel)
- `VITE_API_URL`: URL HTTPS của Backend API (ví dụ `https://api.yourdomain.com/api/v1`).
- `VITE_GOOGLE_CLIENT_ID`: Google OAuth Client ID (nếu bật đăng nhập Google).
- `VITE_READING_AI_ENABLED`: `true` chỉ khi Backend cũng đã bật `READING_AI_ENABLED=true` và cấu hình ngân sách.
- File [vercel.json](file:///d:/SEMESTERS_FPTU/SEMESTER7/EXE101/Startup/tin-lam-tam-linh/FE/vercel.json) đã gắn Security Headers, cache bất biến cho `/assets/*`, `no-cache` cho `index.html`/`sanh.html`, và rewrite `/sanh` → `/sanh.html`.

---

## 2. Kiểm tra Preflight Trước Khi Lên Production

```bash
cd BE
npm run prisma:validate
npm run check:production
```

Chỉ triển khai khi `check:production` trả `"ok": true` (exit code `0`) và đã rà soát toàn bộ `warnings`.

---

## 3. Migrate, Backup & Restore PostgreSQL

1. **Backup trước mỗi lần migrate:**
   ```bash
   pg_dump "$DATABASE_URL" --format=custom --no-owner --file="backup_$(date +%Y%m%d_%H%M%S).dump"
   ```
2. **Triển khai migration (chỉ dùng `migrate deploy` ở production):**
   ```bash
   npm run prisma:deploy
   ```
3. **Kiểm tra khôi phục định kỳ (trên DB staging riêng, tuyệt đối không thử trên DB production):**
   ```bash
   pg_restore --dbname="$STAGING_DATABASE_URL" --clean --if-exists backup_YYYYMMDD_HHMMSS.dump
   ```

---

## 4. Chuyển Thanh toán SePay từ Sandbox → Production

1. Xác nhận **toàn bộ đơn test** nằm ở `payment_environment='sandbox'`.
2. Trên dashboard SePay production, cấu hình IPN URL:
   `https://<api-domain>/api/v1/payments/sepay/ipn`
3. Đặt `SEPAY_ENV=production` cùng `SEPAY_MERCHANT_ID`, `SEPAY_SECRET_KEY`, `SEPAY_IPN_SECRET` production.
4. Chạy `npm run check:production`, sau đó thực hiện 1 giao dịch thật mệnh giá nhỏ để kiểm tra end-to-end: Checkout → IPN → Cấp hội viên/vật phẩm → Hiển thị ở `/admin?section=payments` (tab `production`).
5. Rà soát `/admin?section=payment-alerts` hàng ngày.

---

## 5. Monitoring & Logging

- **Health check endpoint:** `GET /api/health` (kiểm tra cả process Node và truy vấn `SELECT 1` PostgreSQL). Khuyến nghị đặt uptime alert mỗi 1–5 phút.
- **Structured JSON logs:** [logger.js](file:///d:/SEMESTERS_FPTU/SEMESTER7/EXE101/Startup/tin-lam-tam-linh/BE/src/utils/logger.js) tự động che mật khẩu, token, cookie, header authorization, API key và query string nhạy cảm trước khi xuất log.
- **Cảnh báo cần theo dõi:** HTTP 5xx, lỗi `READING_BUDGET_LIMIT` / `READING_BUDGET_UNAVAILABLE`, `payment_alerts` đang `OPEN`, và tỷ lệ `429` bất thường.

---

## 6. Kill-switch & Rollback Khẩn cấp

Khi gặp sự cố không cần redeploy toàn bộ code:
- **Tạm dừng AI để cắt chi phí / tránh lỗi provider:** đặt `READING_AI_ENABLED=false` (hoặc `READING_AI_DAILY_ATTEMPTS=0`) và restart BE.
- **Tạm dừng nhận đơn mới (vẫn cho phép IPN/đối soát đơn cũ chạy bình thường):** đặt `MEMBERSHIP_SALES_ENABLED=false` và/hoặc `DIGITAL_SALES_ENABLED=false`.
- **Rollback bản deploy:**
  - FE (Vercel): Promote lại deployment ổn định gần nhất.
  - BE: Trỏ container/service về image/tag ổn định trước đó; nếu migration có thay đổi schema không tương thích ngược, khôi phục từ bản `pg_dump` ngay trước khi deploy.
