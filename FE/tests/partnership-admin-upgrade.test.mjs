import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  buildPartnershipReplyMailto,
  countPartnershipStatuses,
  filterPartnershipEntries,
  formatPartnershipResultRange,
  formatPartnershipStatusInfo,
} from "../src/admin/partnershipAdminHelpers.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const readFe = (rel) => readFileSync(path.join(__dirname, "..", rel), "utf8");

test("partnershipAdminHelpers formats statuses, counts, filters, mailto, and ranges accurately", () => {
  assert.deepEqual(formatPartnershipStatusInfo("NEW"), {
    label: "Đã tiếp nhận",
    tone: "new",
  });
  assert.deepEqual(formatPartnershipStatusInfo("REVIEWING"), {
    label: "Đang xem xét",
    tone: "reviewing",
  });
  assert.deepEqual(formatPartnershipStatusInfo("CLOSED"), {
    label: "Đã đóng",
    tone: "closed",
  });
  assert.deepEqual(formatPartnershipStatusInfo("OTHER"), {
    label: "OTHER",
    tone: "closed",
  });

  const sample = [
    {
      id: "11111111-1111-1111-1111-111111111111",
      organization: "Ban Quản lý Di tích Cổ Loa",
      message: "Đề xuất số hóa tư liệu lễ hội mùa xuân.",
      status: "NEW",
      users: { email: "coloa@example.vn" },
    },
    {
      id: "22222222-2222-2222-2222-222222222222",
      organization: "Làng gốm Bát Tràng",
      message: "Hợp tác hộp quà văn hóa truyền thống.",
      status: "REVIEWING",
      users: { email: "battrang@example.vn" },
    },
    {
      id: "33333333-3333-3333-3333-333333333333",
      organization: "CLB Trà Việt",
      message: "Đã hoàn tất trao đổi đợt 1.",
      status: "CLOSED",
    },
  ];

  assert.deepEqual(countPartnershipStatuses(sample), {
    totalVisible: 3,
    NEW: 1,
    REVIEWING: 1,
    CLOSED: 1,
  });

  assert.equal(filterPartnershipEntries(sample, "ALL", "").length, 3);
  assert.equal(filterPartnershipEntries(sample, "REVIEWING", "").length, 1);
  assert.equal(filterPartnershipEntries(sample, "ALL", "bát tràng").length, 1);
  assert.equal(filterPartnershipEntries(sample, "ALL", "coloa@").length, 1);
  assert.equal(filterPartnershipEntries(sample, "NEW", "trà").length, 0);

  const mailto = buildPartnershipReplyMailto(
    "contact@example.vn",
    "Làng gốm Bát Tràng",
  );
  assert.ok(mailto);
  assert.ok(mailto.startsWith("mailto:contact%40example.vn?subject="));
  assert.ok(mailto.includes(encodeURIComponent("Làng gốm Bát Tràng")));
  assert.equal(buildPartnershipReplyMailto("", "Org"), null);
  assert.equal(buildPartnershipReplyMailto("not-an-email", "Org"), null);

  assert.equal(
    formatPartnershipResultRange(1, 20, 42, 20),
    "Hiển thị 1–20 / 42 đề xuất",
  );
  assert.equal(formatPartnershipResultRange(1, 20, 0, 0), "0 đề xuất");
});

test("Screen 33 AdminPartnershipsPanel, AdminApp, and admin.css satisfy upgrade contracts", () => {
  const adminApp = readFe("src/admin/AdminApp.tsx");
  const panel = readFe("src/admin/AdminPartnershipsPanel.tsx");
  const adminCss = readFe("src/admin/admin.css");

  assert.ok(
    !adminApp.includes('from "../components/PartnershipPanel"'),
    "AdminApp should no longer import user-facing PartnershipPanel",
  );
  assert.ok(
    adminApp.includes('from "./AdminPartnershipsPanel"') &&
      adminApp.includes("<AdminPartnershipsPanel key={panelRefreshKey} />"),
    "AdminApp should import and render AdminPartnershipsPanel",
  );

  assert.ok(
    !panel.includes("membership-badge"),
    "AdminPartnershipsPanel must not depend on MembershipScreen.css badges",
  );

  for (const required of [
    "admin-partnerships-panel",
    "admin-partnerships-deck",
    "admin-partnership-card",
    "admin-partnership-status-pill",
    "created_at",
    "buildPartnershipReplyMailto",
    "formatPartnershipResultRange",
    "toast.",
  ]) {
    assert.ok(
      panel.includes(required),
      `AdminPartnershipsPanel.tsx should contain ${required}`,
    );
  }

  for (const requiredCss of [
    ".admin-partnerships-panel",
    ".admin-content-deck.admin-partnerships-deck",
    ".admin-panel-container .admin-partnerships-panel .admin-partnerships-section",
    ".admin-partnerships-empty",
    ".admin-partnerships-workflow-steps",
    ".admin-panel-container .admin-partnerships-panel .admin-partnership-card",
    "html:not(.dark) .admin-panel-container .admin-partnerships-panel .admin-partnership-card",
    ".admin-partnership-status-pill",
    ".admin-partnership-mailto-link",
    ".admin-partnership-card-body",
  ]) {
    assert.ok(
      adminCss.includes(requiredCss),
      `admin.css should contain ${requiredCss}`,
    );
  }
});
