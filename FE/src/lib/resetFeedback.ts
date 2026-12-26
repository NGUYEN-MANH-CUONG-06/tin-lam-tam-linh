import { ApiError } from "./sessionApiClient.ts";

// A partial digit string uses native insertion. Reject malformed paste without truncating it.
export function parseResetPaste(text: string): string | null | undefined {
  if (/^\d{1,5}$/.test(text)) return undefined;
  const digits = text.replace(/[\s-]/g, "");
  return /^\d{6}$/.test(digits) ? digits : null;
}

export function validPassword(password: string) {
  return password.length >= 8 && /[A-Z]/.test(password) && /[a-z]/.test(password) && /[0-9]/.test(password);
}

export function resetError(error: unknown, step: "send" | "verify" | "save") {
  const status = error instanceof ApiError ? error.status : 0;
  const invalidCode = status === 400 && step !== "send";
  let message = step === "save"
    ? "Chưa xác nhận được kết quả. Kiểm tra kết nối và thử đăng nhập bằng mật khẩu mới trước khi yêu cầu mã khác."
    : "Chưa nhận được phản hồi. Kiểm tra kết nối và thử lại.";
  if (invalidCode) message = "Mã không đúng hoặc hết hạn. Hãy dùng mã mới nhất hoặc yêu cầu gửi lại.";
  else if (status === 409 && step === "save") message = "Mật khẩu mới phải khác mật khẩu hiện tại.";
  else if (status === 429) message = "Bạn đã thử quá nhiều lần. Vui lòng đợi rồi thử lại.";
  else if (status === 422) message = "Vui lòng kiểm tra lại thông tin đã nhập.";
  return { message, invalidCode };
}
