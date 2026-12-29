export const GRATITUDE_CATEGORY = "Tri ân & Tưởng niệm" as const;
export const GRATITUDE_MAX_CHARS = 500;

export interface GratitudePrompt {
  id: string;
  label: string;
  text: string;
}

export const GRATITUDE_PROMPTS: ReadonlyArray<GratitudePrompt> = [
  {
    id: "parents",
    label: "Cha mẹ & gia đình",
    text: "Cảm ơn cha mẹ và gia đình đã luôn âm thầm chở che, kiên nhẫn lắng nghe và là chốn bình yên để con quay về.",
  },
  {
    id: "ancestors",
    label: "Tiền nhân & cội nguồn",
    text: "Xin thành tâm tưởng nhớ công ơn tổ tiên, tiền nhân đã gây dựng nếp nhà và truyền lại những giá trị tốt đẹp cho hôm nay.",
  },
  {
    id: "mentors",
    label: "Người từng nâng đỡ",
    text: "Biết ơn những người thầy, người bạn và đồng nghiệp đã trao cho mình sự tin tưởng, lời khuyên chân thành đúng lúc cần thiết.",
  },
  {
    id: "self",
    label: "Biết ơn chính mình",
    text: "Cảm ơn bản thân vì đã kiên nhẫn đi qua những ngày nhiều thử thách, vẫn giữ lòng tử tế và biết chậm lại để lắng nghe.",
  },
];

export function countSavedGratitudeWishes(
  wishes: ReadonlyArray<{ category?: string }>,
): number {
  return wishes.filter((item) => item.category === GRATITUDE_CATEGORY).length;
}

export function getGratitudeLampCaption(isLampLit: boolean): string {
  return isLampLit ? "Tâm đăng đang tỏa ấm" : "Một nén hương lòng · Tĩnh tâm";
}
