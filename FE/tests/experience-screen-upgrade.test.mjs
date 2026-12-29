import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  formatPersonalSavedHint,
  formatXamAvailabilityBadge,
} from "../src/data/experienceHomeData.ts";

const FE_ROOT = path.resolve(import.meta.dirname, "..");
const readFe = (rel) => fs.readFileSync(path.join(FE_ROOT, rel), "utf8");

test("formatXamAvailabilityBadge reflects real BE availability honestly", () => {
  assert.equal(formatXamAvailabilityBadge(null), null);
  assert.deepEqual(
    formatXamAvailabilityBadge({ region: "Toàn quốc", topic: "Bình an", count: 100, available: true }),
    { tone: "ready", label: "Sẵn sàng · 100 thẻ" },
  );
  assert.deepEqual(
    formatXamAvailabilityBadge({ region: "Toàn quốc", topic: "Bình an", count: 0, available: false }),
    { tone: "pending", label: "Đang cập nhật kho thẻ" },
  );
});

test("formatPersonalSavedHint formats counts cleanly and hides zero", () => {
  assert.equal(formatPersonalSavedHint("wish", 0), null);
  assert.equal(formatPersonalSavedHint("xam", -2), null);
  assert.equal(formatPersonalSavedHint("wish", 3), "Đã lưu 3 lời nguyện");
  assert.equal(formatPersonalSavedHint("xam", 5), "Đã lưu 5 quẻ xăm");
});

test("ExperienceScreen, Sidebar, and Sanh3DGatewayBanner uphold Screen 2 contracts", () => {
  const css = readFe("src/styles/ExperienceScreen.css");
  assert.match(css, /aspect-ratio:\s*16\s*\/\s*10/);
  assert.equal(css.includes("height: 165px"), false);

  const screen = readFe("src/screens/ExperienceScreen.tsx");
  assert.equal(screen.includes("pottery_artisan.jpg"), false);
  assert.equal(screen.includes("ancestor_portrait.jpg"), false);
  assert.equal(screen.includes("Tính năng này sẽ mở sau"), false);
  assert.match(screen, /loadXinXamAvailability/);
  assert.match(screen, /\/membership\/status/);
  assert.match(screen, /experience-xin-keo\.jpg/);
  assert.match(screen, /experience-hoa-dang\.jpg/);

  const sidebar = readFe("src/components/AppSectionSidebar.tsx");
  assert.match(sidebar, /Tổng quan trải nghiệm/);
  assert.match(sidebar, /Sảnh Chùa 3D/);
  assert.equal(sidebar.includes("Xem tử vi"), false);

  const banner = readFe("src/components/Sanh3DGatewayBanner.tsx");
  assert.match(banner, /lg:grid-cols-12/);
  assert.match(banner, /object-\[56%_22%\]/);
});
