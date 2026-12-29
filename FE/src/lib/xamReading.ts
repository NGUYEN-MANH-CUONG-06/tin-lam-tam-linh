export function canReadDraw(
  production: boolean,
  signedIn: boolean,
  id: string,
  enabledInProduction = false,
) {
  return (!production || enabledInProduction) && signedIn && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id);
}

export function isReadingAiEnabledInBuild(production: boolean, flag?: string) {
  return !production || flag === "true";
}

export function parseReading(data: unknown, kind: "XAM" | "KEO" = "XAM"): [string, string][] {
  const value = data as Record<string, unknown>;
  if (value?.status === "INSUFFICIENT_EVIDENCE")
    return [["Gợi ý tự suy ngẫm", kind === "KEO" ? "Điều gì bạn có thể kiểm chứng trước khi quyết định?" : "Đọc lại bài thơ và chọn một câu khiến bạn chú ý. Câu ấy gợi cho bạn điều gì về việc đang cân nhắc?"]];
  if (value?.status !== "SUCCESS") throw new Error("Invalid reading");
  const sections: [string, string][] = [];
  const fields = kind === "KEO" || value.overview === undefined
    ? ["summary", "symbolicAnalysis", "contextualInterpretation"]
    : ["overview", "poemAnalysis", "questionContext"];
  const titles = ["Tổng quan", kind === "KEO" ? "Ý nghĩa hai mặt keo" : "Hình ảnh trong thơ", "Liên hệ với tâm nguyện"];
  fields.forEach((key, i) => {
    const text = value[key];
    if (typeof text !== "string" || !text.trim() || text.length > 1800) throw new Error("Invalid text");
    sections.push([titles[i], text.trim()]);
  });
  for (const key of ["practicalAdvice", "cautions"]) {
    const list = value[key];
    if (!Array.isArray(list) || list.length > 6 || list.some(t => typeof t !== "string" || !t.trim() || t.length > 500))
      throw new Error("Invalid list");
    if (list.length) sections.push([key === "cautions" ? "Điều cần lưu ý" : "Việc có thể làm", list.map(t => "• " + t.trim()).join("\n")]);
  }
  return sections;
}

export function readingError(status: number, code?: string) {
  if (status === 503 && code === "READING_BUDGET_LIMIT")
    return {retry:false,message:"Dịch vụ luận giải AI đã đạt giới hạn hôm nay. Bạn có thể thử lại sau 0 giờ ngày mai (giờ Việt Nam). Yêu cầu này không trừ lượt cá nhân."};
  if (status === 503 && code === "READING_BUDGET_DISABLED")
    return {retry:false,message:"Tính năng luận giải AI đang tạm dừng. Yêu cầu này không trừ lượt cá nhân."};
  if (status === 503 && code === "READING_BUDGET_UNAVAILABLE")
    return {retry:true,message:"Dịch vụ luận giải AI đang gián đoạn. Bạn có thể thử lại sau. Yêu cầu này không trừ lượt cá nhân."};
  if (status === 429 && code === "READING_LIMIT")
    return {retry:true,message:"Bạn đã dùng hết lượt cá nhân hoặc có yêu cầu đang xử lý. Bạn vẫn có thể xem lại lời luận đã lưu."};
  const retry = [0,429,500,502,504].includes(status);
  const message = status === 429 ? "Bạn đã đạt giới hạn yêu cầu. Hãy thử lại sau."
    : status === 401 || status === 403 ? "Phiên hiện tại không có quyền luận giải."
    : status === 503 ? "Hiện chưa thể sử dụng tính năng luận giải AI."
    : status === 504 ? "Đã hết thời gian chờ. Bạn có thể thử lại sau."
    : status === 0 ? "Kết nối bị gián đoạn. Hãy kiểm tra mạng rồi thử lại."
    : retry ? "Chưa nhận được lời giải hợp lệ."
    : "Kết quả này chưa hỗ trợ luận giải AI.";
  return { retry, message };
}

export function watchReading(controller: AbortController, slow: () => void, expired: () => void,
  warnMs = 6000, limitMs = 30000) {
  if (controller.signal.aborted) return () => {};
  const warning = setTimeout(slow, warnMs);
  const deadline = setTimeout(() => {
    controller.abort();
    expired();
  }, limitMs);
  function stop() {
    clearTimeout(warning);
    clearTimeout(deadline);
    controller.signal.removeEventListener("abort", stop);
  }
  controller.signal.addEventListener("abort", stop, { once: true });
  return stop;
}
