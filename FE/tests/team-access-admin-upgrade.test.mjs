import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  filterTeamMembers,
  formatTeamResultRange,
  summarizeTeamMembers,
  validateTeamInviteEmail,
} from "../src/admin/teamAccessHelpers.ts";
import { summarizeAuditDetails } from "../src/admin/auditLogAdminHelpers.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const readFe = (rel) => readFileSync(path.join(__dirname, "..", rel), "utf8");

test("teamAccessHelpers validates invite emails, summarizes, filters, and formats ranges accurately", () => {
  const members = [
    {
      id: "11111111-1111-1111-1111-111111111111",
      full_name: "Mạnh Cường",
      email: "admin@example.vn",
      role: "ADMIN",
      status: "ACTIVE",
    },
    {
      id: "22222222-2222-2222-2222-222222222222",
      full_name: "Cường Tâm Linh",
      email: "editor@example.vn",
      role: "EDITOR",
      status: "ACTIVE",
    },
    {
      id: "33333333-3333-3333-3333-333333333333",
      full_name: "Lan Anh",
      email: "lan@example.vn",
      role: "EDITOR",
      status: "INACTIVE",
    },
  ];

  assert.equal(validateTeamInviteEmail("", members).valid, false);
  assert.equal(validateTeamInviteEmail("not-an-email", members).valid, false);
  assert.equal(
    validateTeamInviteEmail("ADMIN@example.vn", members).alreadyInTeam,
    true,
  );
  assert.equal(
    validateTeamInviteEmail("editor@example.vn", members).alreadyInTeam,
    true,
  );
  assert.deepEqual(validateTeamInviteEmail("new.user@example.vn", members), {
    valid: true,
    alreadyInTeam: false,
    message: "",
  });

  assert.deepEqual(summarizeTeamMembers(members), {
    total: 3,
    admins: 1,
    editors: 2,
    activeCount: 2,
  });

  assert.equal(filterTeamMembers(members, "ALL", "").length, 3);
  assert.equal(filterTeamMembers(members, "ADMIN", "").length, 1);
  assert.equal(filterTeamMembers(members, "EDITOR", "lan").length, 1);
  assert.equal(filterTeamMembers(members, "EDITOR", "admin@").length, 0);

  assert.equal(formatTeamResultRange(0, 0), "0 nhân sự nội bộ");
  assert.equal(
    formatTeamResultRange(3, 3),
    "Hiển thị toàn bộ 3 nhân sự nội bộ",
  );
  assert.equal(
    formatTeamResultRange(3, 1),
    "Đang hiển thị 1 / 3 nhân sự nội bộ",
  );
});

test("auditLogAdminHelpers translates TEAM_ROLE_CHANGED before/after role cleanly", () => {
  const summary = summarizeAuditDetails({
    before: { role: "USER" },
    after: { role: "EDITOR" },
  });
  assert.ok(
    summary.lines.includes("Vai trò: Người dùng → Biên tập viên"),
    `Expected role transition summary, got: ${JSON.stringify(summary.lines)}`,
  );
});

test("Screen 39 TeamAccessPanel and admin.css satisfy upgrade and regression contracts", () => {
  const panel = readFe("src/admin/TeamAccessPanel.tsx");
  const adminCss = readFe("src/admin/admin.css");

  assert.match(panel, /status === "BANNED"/);
  assert.match(panel, /status === "INACTIVE"/);
  assert.equal(panel.includes('"SUSPENDED"'), false);
  assert.equal(panel.includes('"LOCKED"'), false);

  for (const required of [
    "revokeError",
    "Escape",
    "validateTeamInviteEmail",
    "formatTeamResultRange",
    "admin-team-stat-card is-clickable",
    "admin-team-refresh-btn",
    "admin-team-modal-error",
    "toast.",
  ]) {
    assert.ok(
      panel.includes(required),
      `TeamAccessPanel.tsx should contain ${required}`,
    );
  }

  for (const requiredCss of [
    ".admin-team-stat-card.is-clickable",
    "html:not(.dark) .admin-team-stat-card.is-clickable:hover",
    ".admin-team-invite-hint",
    ".admin-team-table-card.is-refreshing",
    ".admin-team-refresh-btn",
    "html:not(.dark) .admin-team-refresh-btn",
    ".admin-team-modal-error",
  ]) {
    assert.ok(
      adminCss.includes(requiredCss),
      `admin.css should contain ${requiredCss}`,
    );
  }
});
