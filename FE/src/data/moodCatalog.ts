import checkInCatalog from "../../../shared/checkin-catalog.json";
import type { MoodKey } from "./moodTypes";

const MOOD_PRESENTATION: Record<MoodKey, { desc: string; iconType: string }> = {
  "An yên": { desc: "Trái tim bình lặng, sẵn sàng đón nhận điều lành", iconType: "lotus" },
  "Chênh vênh": { desc: "Cảm giác mất thăng bằng, cần một neo đậu an lành", iconType: "waves" },
  "Băn khoăn": { desc: "Đứng trước ngã rẽ, cần góc nhìn sáng suốt và thấu đạt", iconType: "question" },
  "Nôn nóng": { desc: "Tâm trí hối hả, cần hạ nhịp thở và chậm lại từng giây", iconType: "wind" },
  "Biết ơn": { desc: "Tràn đầy cảm kích với những duyên lành nhỏ bé quanh mình", iconType: "heart" },
  "Cần điểm tựa": { desc: "Cần một lời động viên và một khoảng được lắng nghe", iconType: "moon" },
  "Áp lực": { desc: "Nhiều việc dồn lại, muốn nhẹ gánh hơn một chút", iconType: "wind" },
  "Cô đơn": { desc: "Muốn có một người lắng nghe và kết nối", iconType: "moon" },
  "Vui vẻ": { desc: "Có một niềm vui muốn tận hưởng hoặc chia sẻ", iconType: "lotus" },
  "Mông lung": { desc: "Chưa rõ hướng đi, muốn tìm một bước nhỏ tiếp theo", iconType: "question" },
};

export const MOODS_LIST: {
  key: MoodKey;
  name: string;
  desc: string;
  iconType: string;
}[] = checkInCatalog.moods.map(({ label }) => ({
  key: label,
  name: label,
  ...MOOD_PRESENTATION[label],
}));

