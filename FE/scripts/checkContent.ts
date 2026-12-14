declare const process: { exitCode?: number };
import {
  TRADITIONAL_XAM_COLLECTIONS,
  TRADITIONAL_XAM_STICKS,
} from "../src/data/traditionalXamData";
import { validateTraditionalXam } from "../src/data/validateTraditionalXam";
import { getPublishableTraditionalSticks } from "../src/data/traditionalXamEligibility";
import { existsSync } from "node:fs";
import {
  CHAU_VAN_RECORDINGS,
  canPlayRecording,
} from "../src/data/chauVanAudio";
import { validateReadingMetadata } from "../src/data/validateReadingMetadata";

const errors = validateTraditionalXam(
  TRADITIONAL_XAM_COLLECTIONS,
  TRADITIONAL_XAM_STICKS
);

const recordingIds = new Set<string>();

for (const recording of CHAU_VAN_RECORDINGS) {
  if (
    !recording.id.trim() ||
    recordingIds.has(recording.id)
  ) {
    errors.push("Chầu văn: ID bản thu trống hoặc trùng.");
  }

  recordingIds.add(recording.id);

  errors.push(
    ...validateReadingMetadata(
      recording.id,
      recording.metadata
    )
  );

  if (
    recording.metadata.editorialStatus === "approved" &&
    !canPlayRecording(recording)
  ) {
    errors.push(
      `${recording.id}: bản thu đã duyệt nhưng thiếu thông tin hoặc quyền sử dụng.`
    );
  }

  if (canPlayRecording(recording)) {
    if (!existsSync(`public${recording.src}`)) {
      errors.push(
        `${recording.id}: không tìm thấy file audio — ${recording.src}`
      );
    }
  }
}

if (errors.length > 0) {
  console.error(errors.join("\n"));
  process.exitCode = 1;
} else {
  console.log("Dữ liệu và liên kết nội bộ: hợp lệ.");
  for (const collectionId of [
    "quan-am",
    "quan-thanh",
  ] as const) {
    const title =
      collectionId === "quan-am"
        ? "Quan Âm"
        : "Quan Thánh";

    for (const topic of [
      "Bình an",
      "Học tập",
      "Công việc",
      "Gia đình",
    ] as const) {
      console.log(
        `${title} — ${topic}:`,
        getPublishableTraditionalSticks(
          collectionId,
          topic
        ).length,
        "thẻ đủ điều kiện"
      );
    }
  }
}
