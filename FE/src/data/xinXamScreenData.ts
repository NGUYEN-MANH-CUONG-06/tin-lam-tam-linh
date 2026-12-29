import type { XinXamResult } from "./xinXamData";

export interface XamQuestionPrompt {
  id: string;
  label: string;
  question: string;
}

export const XIN_XAM_TOPIC_PROMPTS: Record<string, ReadonlyArray<XamQuestionPrompt>> = {
  "Bình an": [
    {
      id: "peace-mind",
      label: "Giữ lòng tĩnh tại",
      question: "Mình nên buông bớt điều gì để tâm trí nhẹ nhàng hơn trong thời gian này?",
    },
    {
      id: "peace-balance",
      label: "Cân bằng nhịp sống",
      question: "Mình nên ưu tiên thói quen nào để giữ được sự cân bằng cho bản thân?",
    },
  ],
  "Gia đình": [
    {
      id: "family-listen",
      label: "Lắng nghe & sẻ chia",
      question: "Mình nên điều chỉnh cách trò chuyện ra sao để gia đình thêm hòa thuận?",
    },
    {
      id: "family-care",
      label: "Quan tâm người thân",
      question: "Có điều gì mình cần lưu ý khi đồng hành cùng người thân lúc này?",
    },
  ],
  "Học tập": [
    {
      id: "study-focus",
      label: "Tập trung bền bỉ",
      question: "Mình nên sắp xếp kế hoạch học tập như thế nào để vững vàng hơn?",
    },
    {
      id: "study-direction",
      label: "Định hướng sắp tới",
      question: "Mình cần cân nhắc điều gì trước khi chọn hướng đi mới trong học tập?",
    },
  ],
  "Công việc": [
    {
      id: "work-decision",
      label: "Cân nhắc quyết định",
      question: "Mình nên lưu tâm điều gì trước khi đưa ra quyết định quan trọng trong công việc?",
    },
    {
      id: "work-growth",
      label: "Phát triển đường dài",
      question: "Lúc này mình nên giữ vững nhịp làm việc hay chủ động tìm bước chuyển mới?",
    },
  ],
};

export function getTopicQuestionPrompts(topic: string): ReadonlyArray<XamQuestionPrompt> {
  return XIN_XAM_TOPIC_PROMPTS[topic] ?? XIN_XAM_TOPIC_PROMPTS["Bình an"];
}

export interface XamStepPrinciple {
  id: string;
  title: string;
  desc: string;
  iconKey: "flame" | "compass" | "sun";
}

export const XIN_XAM_STEP2_PRINCIPLES: ReadonlyArray<XamStepPrinciple> = [
  {
    id: "calm-intent",
    title: "Tâm thành ý tịnh",
    desc: "Trước khi rút thẻ, tạm gác băn khoăn được mất và giữ nhịp thở chậm để đón nhận lời gợi mở sáng tỏ.",
    iconKey: "flame",
  },
  {
    id: "self-reflect",
    title: "Tự soi chiếu tâm tư",
    desc: "Lời quẻ dân gian tựa tấm gương phản chiếu nỗi lòng, giúp bạn nhìn rõ điều cần giữ và điều nên buông.",
    iconKey: "compass",
  },
  {
    id: "natural-pace",
    title: "Thuận lẽ tự nhiên",
    desc: "Dù quẻ thuận hay khuyên thận trọng, cốt lõi vẫn là giữ tâm an và cân nhắc kỹ trên hoàn cảnh thực tế.",
    iconKey: "sun",
  },
];

export interface XamAvailabilitySummaryInput {
  loading: boolean;
  error: boolean;
  count: number | null | undefined;
  available: boolean | undefined;
  topic: string;
}

export interface XamAvailabilitySummary {
  tone: "loading" | "error" | "ready" | "empty";
  title: string;
  detail: string;
}

export function formatXamAvailabilitySummary(
  input: XamAvailabilitySummaryInput,
): XamAvailabilitySummary {
  if (input.loading) {
    return {
      tone: "loading",
      title: "Đang kiểm tra kho thẻ xăm…",
      detail: "Kết nối thư viện nội dung đã kiểm duyệt.",
    };
  }
  if (input.error) {
    return {
      tone: "error",
      title: "Chưa kết nối được máy chủ",
      detail: "Kiểm tra kết nối hoặc máy chủ API rồi bấm Thử lại.",
    };
  }
  if (input.available && (input.count ?? 0) > 0) {
    return {
      tone: "ready",
      title: `${input.count} thẻ đã kiểm duyệt sẵn sàng`,
      detail: `Kho thẻ văn hóa cho chủ đề ${input.topic || "đã chọn"} đang mở.`,
    };
  }
  return {
    tone: "empty",
    title: "Chủ đề này đang tạm đóng",
    detail: "Hãy chọn một chủ đề khác để tiếp tục rút thẻ.",
  };
}

export function formatXamShareText(
  result: Pick<
    XinXamResult,
    "stickNumber" | "topic" | "sealText" | "poem" | "reflectionParagraphs"
  >,
): string {
  const poemLines = [
    result.poem.line1,
    result.poem.line2,
    result.poem.line3,
    result.poem.line4,
  ].filter(Boolean);
  const firstReflection = result.reflectionParagraphs[0]?.trim() ?? "";

  return [
    `Thẻ xăm số ${result.stickNumber} (${result.sealText}) · Chủ đề: ${result.topic}`,
    "",
    ...poemLines,
    ...(firstReflection ? ["", firstReflection] : []),
    "",
    "Gợi ý chiêm nghiệm văn hóa từ Tin Lắm Tâm Linh — không mang tính dự báo tương lai.",
  ].join("\n");
}
