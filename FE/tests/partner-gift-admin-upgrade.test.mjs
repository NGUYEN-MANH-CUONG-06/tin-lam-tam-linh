import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  filterPartnerGifts,
  formatPartnerGiftResultRange,
  parsePartnerHttpsUrl,
  summarizePartnerGifts,
  validatePartnerGiftForm,
} from "../src/admin/partnerGiftAdminHelpers.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const readFe = (rel) => readFileSync(path.join(__dirname, "..", rel), "utf8");

test("partnerGiftAdminHelpers validates HTTPS URLs, forms, summaries, filters, and ranges accurately", () => {
  assert.deepEqual(parsePartnerHttpsUrl("https://shop.langgom.vn/hop-qua"), {
    valid: true,
    hostname: "shop.langgom.vn",
    normalized: "https://shop.langgom.vn/hop-qua",
  });
  assert.equal(parsePartnerHttpsUrl("http://shop.langgom.vn/hop-qua").valid, false);
  assert.equal(parsePartnerHttpsUrl("https://user:pass@shop.vn/a").valid, false);
  assert.equal(parsePartnerHttpsUrl("https://shop.vn:8443/a").valid, false);
  assert.equal(parsePartnerHttpsUrl("not-a-url").valid, false);

  const badForm = validatePartnerGiftForm({
    name: "AB",
    partner_name: "X",
    description: "Quá ngắn",
    purchase_url: "http://bad.vn",
    active: false,
  });
  assert.equal(badForm.valid, false);
  assert.ok(badForm.descRemaining > 0);

  const okForm = validatePartnerGiftForm({
    name: "Hộp quà Trà Sen",
    partner_name: "HTX Trà Việt",
    description:
      "Hộp quà tuyển chọn trà sen thủ công kết hợp ấm chén gốm sứ truyền thống Việt Nam.",
    purchase_url: "https://traviet.vn/hop-qua-sen",
    active: true,
  });
  assert.equal(okForm.valid, true);
  assert.equal(okForm.hostname, "traviet.vn");
  assert.equal(okForm.descRemaining, 0);

  const sample = [
    {
      id: "1",
      name: "Hộp quà Trà Sen",
      partner_name: "HTX Trà Việt",
      description: "Trà sen thủ công từ làng nghề truyền thống.",
      purchase_url: "https://traviet.vn/tra-sen",
      active: true,
      version: 2,
    },
    {
      id: "2",
      name: "Bộ ấm chén Bát Tràng",
      partner_name: "htx trà việt",
      description: "Gốm men rạn cổ truyền.",
      purchase_url: "https://battrang.vn/am-chen",
      active: false,
      version: 1,
    },
    {
      id: "3",
      name: "Hương trầm xứ Huế",
      partner_name: "Trầm Hương Huế",
      description: "Nhang trầm tự nhiên không hóa chất.",
      purchase_url: "https://tramhue.vn/huong",
      active: true,
      version: 1,
    },
  ];

  assert.deepEqual(summarizePartnerGifts(sample), {
    visibleCount: 3,
    activeCount: 2,
    hiddenCount: 1,
    uniquePartnerCount: 2,
  });

  assert.equal(filterPartnerGifts(sample, "ALL", "").length, 3);
  assert.equal(filterPartnerGifts(sample, "ACTIVE", "").length, 2);
  assert.equal(filterPartnerGifts(sample, "HIDDEN", "").length, 1);
  assert.equal(filterPartnerGifts(sample, "ALL", "tramhue.vn").length, 1);
  assert.equal(filterPartnerGifts(sample, "HIDDEN", "trà").length, 1);

  assert.equal(
    formatPartnerGiftResultRange(1, 20, 25, 20),
    "Hiển thị 1–20 / 25 hộp quà",
  );
  assert.equal(formatPartnerGiftResultRange(1, 20, 0, 0), "0 hộp quà");
});

test("Screen 34 AdminPartnerGiftsPanel and admin.css satisfy upgrade contracts", () => {
  const panel = readFe("src/admin/AdminPartnerGiftsPanel.tsx");
  const adminCss = readFe("src/admin/admin.css");

  assert.ok(
    !panel.includes("partner-domains.js"),
    "Panel must not leak backend filename partner-domains.js",
  );
  assert.ok(
    !panel.includes("#d6d3d1"),
    "Panel must not hardcode light-mode border color #d6d3d1",
  );
  assert.ok(!panel.includes("<legend"), "Panel must not use unstyled <legend>");

  for (const required of [
    "admin-partner-gifts-panel",
    "admin-partner-gifts-deck",
    "admin-partner-gift-form-grid",
    "admin-partner-gift-card",
    "validatePartnerGiftForm",
    "summarizePartnerGifts",
    "filterPartnerGifts",
    "formatPartnerGiftResultRange",
    "toggleGiftVisibility",
    "scrollIntoView",
    "toast.",
  ]) {
    assert.ok(
      panel.includes(required),
      `AdminPartnerGiftsPanel.tsx should contain ${required}`,
    );
  }

  for (const requiredCss of [
    ".admin-partner-gifts-panel",
    ".admin-content-deck.admin-partner-gifts-deck",
    ".admin-panel-container .admin-partner-gifts-panel .admin-partner-gifts-section",
    ".admin-partner-gifts-policy",
    ".admin-partner-gift-form-grid",
    ".admin-partner-gift-domain-chip",
    ".admin-partner-gifts-empty",
    ".admin-panel-container .admin-partner-gifts-panel .admin-partner-gift-card",
    "html:not(.dark) .admin-panel-container .admin-partner-gifts-panel .admin-partner-gift-card",
    ".admin-partner-gift-status-pill",
    ".admin-partner-gift-version-pill",
    ".admin-partner-gift-url-link",
    ".admin-partner-gift-desc",
  ]) {
    assert.ok(
      adminCss.includes(requiredCss),
      `admin.css should contain ${requiredCss}`,
    );
  }
});
