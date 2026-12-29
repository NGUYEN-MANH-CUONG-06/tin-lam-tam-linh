import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  buildInterestReplyMailto,
  escapeInterestCsvCell,
  formatInterestEmailsForCopy,
  formatInterestResultRange,
  summarizeMembershipInterests,
} from "../src/admin/membershipInterestAdminHelpers.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const readFe = (rel) => readFileSync(path.join(__dirname, "..", rel), "utf8");

test("membershipInterestAdminHelpers summarizes, formats mailto/copy/CSV, and computes ranges accurately", () => {
  const now = new Date("2026-12-30T00:00:00.000Z");
  const sample = [
    {
      id: "1",
      email: "An@Example.vn",
      created_at: "2026-12-28T10:00:00.000Z",
    },
    {
      id: "2",
      email: "binh@gmail.com",
      created_at: "2026-12-25T10:00:00.000Z",
    },
    {
      id: "3",
      email: "an@example.vn",
      created_at: "2026-12-10T10:00:00.000Z",
    },
  ];

  assert.deepEqual(summarizeMembershipInterests(sample, now), {
    recent7dCount: 2,
    uniqueDomains: 2,
    latestCreatedAt: "2026-12-28T10:00:00.000Z",
  });

  assert.deepEqual(summarizeMembershipInterests([], now), {
    recent7dCount: 0,
    uniqueDomains: 0,
    latestCreatedAt: null,
  });

  const mailto = buildInterestReplyMailto("an@example.vn");
  assert.ok(mailto);
  assert.ok(mailto.startsWith("mailto:an%40example.vn?subject="));
  assert.equal(buildInterestReplyMailto(""), null);
  assert.equal(buildInterestReplyMailto("bad-email"), null);

  assert.equal(
    formatInterestEmailsForCopy(sample),
    "An@Example.vn, binh@gmail.com",
  );

  assert.equal(escapeInterestCsvCell("=cmd()"), "\"'=cmd()\"");
  assert.equal(escapeInterestCsvCell("a\"b"), "\"a\"\"b\"");

  assert.equal(
    formatInterestResultRange(1, 25, 30, 25),
    "Hiển thị 1–25 / 30 lượt đăng ký",
  );
  assert.equal(formatInterestResultRange(1, 25, 0, 0), "0 lượt đăng ký");
});

test("Screen 35 AdminMembershipInterestsPanel, AdminApp, and admin.css satisfy upgrade contracts", () => {
  const adminApp = readFe("src/admin/AdminApp.tsx");
  const panel = readFe("src/admin/AdminMembershipInterestsPanel.tsx");
  const adminCss = readFe("src/admin/admin.css");

  assert.ok(
    adminApp.includes('from "./AdminMembershipInterestsPanel"') &&
      adminApp.includes("<AdminMembershipInterestsPanel key={panelRefreshKey} />") &&
      adminApp.includes('section === "membership-interests" ||'),
    "AdminApp should wire AdminMembershipInterestsPanel cleanly",
  );

  for (const required of [
    "admin-interests-panel",
    "admin-interests-deck",
    "admin-interests-privacy-bar",
    "admin-interests-view-toggle",
    "admin-interests-empty",
    "admin-interests-grid",
    "admin-interest-card",
    "summarizeMembershipInterests",
    "buildInterestReplyMailto",
    "formatInterestEmailsForCopy",
    "escapeInterestCsvCell",
    "formatInterestResultRange",
    "toast.",
  ]) {
    assert.ok(
      panel.includes(required),
      `AdminMembershipInterestsPanel.tsx should contain ${required}`,
    );
  }

  for (const requiredCss of [
    ".admin-interests-panel",
    ".admin-content-deck.admin-interests-deck",
    ".admin-interests-privacy-bar",
    "html:not(.dark) .admin-interests-privacy-bar",
    ".admin-panel-container .admin-interests-panel .admin-interests-section",
    ".admin-interests-view-toggle",
    ".admin-interests-empty",
    ".admin-interests-grid",
    ".admin-panel-container .admin-interests-panel .admin-interest-card",
    "html:not(.dark) .admin-panel-container .admin-interests-panel .admin-interest-card",
    ".admin-interest-badge",
    ".admin-interest-mailto-link",
  ]) {
    assert.ok(
      adminCss.includes(requiredCss),
      `admin.css should contain ${requiredCss}`,
    );
  }
});
