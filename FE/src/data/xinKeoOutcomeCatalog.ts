export interface XinKeoOutcomeCatalogItem {
  result: "YES" | "UNCLEAR" | "NO";
  type: "nhat-am-nhat-duong" | "nhi-am" | "nhi-duong";
  title: string;
  subTitle: string;
  statusLabel: string;
  meaning: string;
  guidance: string;
  guidanceBasis?: "OUTCOME" | "TOPIC";
}

export const CANONICAL_XIN_KEO_OUTCOMES: XinKeoOutcomeCatalogItem[] = [
  {
    result: "YES",
    type: "nhat-am-nhat-duong",
    title: "Nhất Âm Nhất Dương",
    subTitle: "Một Ngửa (Âm) • Một Úp (Dương)",
    statusLabel: "Một âm · Một dương",
    meaning: "Lượt gieo này cho kết quả một mặt âm và một mặt dương.",
    guidance: "Một âm, một dương có thể gợi bạn cân nhắc vấn đề từ nhiều phía.",
    guidanceBasis: "OUTCOME",
  },
  {
    result: "UNCLEAR",
    type: "nhi-duong",
    title: "Nhị Dương",
    subTitle: "Cùng Sấp • Hai mặt cong úp xuống",
    statusLabel: "Hai mặt dương",
    meaning: "Lượt gieo này cho kết quả hai mặt dương.",
    guidance: "Hai mặt dương có thể nhắc bạn tập trung vào điều mình chủ động chuẩn bị.",
    guidanceBasis: "OUTCOME",
  },
  {
    result: "NO",
    type: "nhi-am",
    title: "Nhị Âm",
    subTitle: "Cùng Ngửa • Hai mặt phẳng ngửa lên",
    statusLabel: "Hai mặt âm",
    meaning: "Lượt gieo này cho kết quả hai mặt âm.",
    guidance: "Hai mặt âm có thể nhắc bạn chậm lại và xem điều gì còn cần làm rõ.",
    guidanceBasis: "OUTCOME",
  },
];

export function getXinKeoOutcomeCatalog(): XinKeoOutcomeCatalogItem[] {
  return CANONICAL_XIN_KEO_OUTCOMES.map((item) => ({ ...item }));
}
