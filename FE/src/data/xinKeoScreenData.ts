import type { XinKeoCast } from "./reflectionService";

export type KeoTopicId = "hoctap" | "congviec" | "giadinh" | "binhan";

export interface KeoTopicOption {
  id: KeoTopicId;
  label: string;
  placeholder: string;
}

export interface KeoTopicPrompt {
  id: string;
  label: string;
  wish: string;
}

// Giữ nguyên 4 label khớp chính xác với TOPIC_GUIDANCE ở BE/src/services/xin-keo.service.js.
export const KEO_TOPICS: ReadonlyArray<KeoTopicOption> = [
  {
    id: "hoctap",
    label: "Học tập & Thi cử",
    placeholder: "Ví dụ: Mong kỳ thi tới làm bài tốt, đạt mục tiêu điểm số.",
  },
  {
    id: "congviec",
    label: "Công việc & Sự nghiệp",
    placeholder: "Ví dụ: Mong công việc ổn định và có cơ hội phát triển.",
  },
  {
    id: "giadinh",
    label: "Gia đình & Người thân",
    placeholder: "Ví dụ: Mong gia đình luôn mạnh khỏe, bình an.",
  },
  {
    id: "binhan",
    label: "Bình an & Tâm trí",
    placeholder: "Ví dụ: Mong lòng bớt lo và tìm được sự bình an.",
  },
];

export const KEO_TOPIC_PROMPTS: Record<
  KeoTopicId,
  ReadonlyArray<KeoTopicPrompt>
> = {
  hoctap: [
    {
      id: "hoctap-tap-trung",
      label: "Giữ nhịp ôn tập",
      wish: "Mong giữ được sự tỉnh táo và tập trung cho đợt học sắp tới.",
    },
    {
      id: "hoctap-tu-tin",
      label: "Vững tâm trước kỳ thi",
      wish: "Mong bình tĩnh làm hết sức mình và biết rõ phần nào cần ôn kỹ hơn.",
    },
  ],
  congviec: [
    {
      id: "congviec-lua-chon",
      label: "Cân nhắc hướng đi",
      wish: "Mong nhìn rõ điều mình nên ưu tiên khi đứng trước lựa chọn công việc mới.",
    },
    {
      id: "congviec-ben-bi",
      label: "Giữ sự bền bỉ",
      wish: "Mong công việc hanh thông, phối hợp ăn ý và đủ kiên nhẫn trước áp lực.",
    },
  ],
  giadinh: [
    {
      id: "giadinh-binh-an",
      label: "Cầu sức khỏe gia đạo",
      wish: "Mong cha mẹ và người thân luôn khỏe mạnh, ấm êm trong những ngày tới.",
    },
    {
      id: "giadinh-thau-hieu",
      label: "Lắng nghe nhau hơn",
      wish: "Mong mọi người trong nhà giữ được sự nhẹ nhàng và thấu hiểu khi trò chuyện.",
    },
  ],
  binhan: [
    {
      id: "binhan-lang-long",
      label: "Bớt lo âu vội vã",
      wish: "Mong lòng chậm lại, buông bớt những lo lắng chưa xảy ra để nghỉ ngơi trọn vẹn.",
    },
    {
      id: "binhan-quyet-tam",
      label: "Tự tin vào bước kế tiếp",
      wish: "Mong tìm thấy sự an định nội tâm để quyết định điều phù hợp nhất với mình.",
    },
  ],
};

export function getKeoTopicOption(topicId: string): KeoTopicOption {
  return (
    KEO_TOPICS.find((topic) => topic.id === topicId) || KEO_TOPICS[3]
  );
}

export function getKeoTopicPrompts(
  topicId: string,
): ReadonlyArray<KeoTopicPrompt> {
  if (topicId in KEO_TOPIC_PROMPTS) {
    return KEO_TOPIC_PROMPTS[topicId as KeoTopicId];
  }
  return KEO_TOPIC_PROMPTS.binhan;
}

export function parseKeoSessionQuestion(question: string): {
  topicId: KeoTopicId;
  topicLabel: string;
  wish: string;
} {
  const safeQuestion = typeof question === "string" ? question : "";
  const topicLine = safeQuestion.split(/\r?\n/, 1)[0]?.trim() || "";
  const topicName = topicLine.replace(/^Chủ đề:\s*/i, "").trim();
  const matchedTopic =
    KEO_TOPICS.find((topic) => topic.label === topicName) || KEO_TOPICS[3];
  const wishMatch = safeQuestion.match(/(?:^|\r?\n)Mong muốn:\s*([\s\S]*)$/i);
  const wish = wishMatch?.[1]?.trim() || "";

  return {
    topicId: matchedTopic.id,
    topicLabel: matchedTopic.label,
    wish,
  };
}

export function formatKeoShareText(input: {
  topicLabel: string;
  wish?: string;
  cast: Pick<
    XinKeoCast,
    "throwNumber" | "title" | "subTitle" | "statusLabel" | "guidance" | "proverb"
  >;
}): string {
  const lines = [
    `Xin keo âm dương — Lượt ${input.cast.throwNumber}/3`,
    `Thế keo: ${input.cast.title}${input.cast.subTitle ? ` (${input.cast.subTitle})` : ""}`,
    `Trạng thái: ${input.cast.statusLabel}`,
    `Chủ đề: ${input.topicLabel}`,
  ];

  const trimmedWish = input.wish?.trim();
  if (trimmedWish) {
    lines.push(`Tâm nguyện: “${trimmedWish}”`);
  }

  if (input.cast.guidance?.trim()) {
    lines.push(`Gợi mở: ${input.cast.guidance.trim()}`);
  }

  if (input.cast.proverb?.content?.trim()) {
    lines.push(`Ca dao: “${input.cast.proverb.content.trim()}”`);
  }

  lines.push(
    "Nguồn: Tin Lắm Tâm Linh — Hoạt động chiêm nghiệm văn hóa dân gian.",
  );

  return lines.join("\n");
}

export function formatKeoSessionDate(iso?: string): string {
  if (!iso) return "";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "";
  try {
    return new Intl.DateTimeFormat("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(parsed);
  } catch {
    return "";
  }
}
