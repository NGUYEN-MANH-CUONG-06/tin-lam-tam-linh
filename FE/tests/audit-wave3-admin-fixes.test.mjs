import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const FE_ROOT = path.resolve(import.meta.dirname, "..");

function readFe(relPath) {
  return fs.readFileSync(path.join(FE_ROOT, relPath), "utf8");
}

test("SignalAdminPanel confirmation dialog sits above detail modal with inline reviewNote textarea and clean copy", () => {
  const source = readFe("src/admin/SignalAdminPanel.tsx");

  assert.match(
    source,
    /className="admin-review-overlay admin-withdraw-overlay"[\s\S]*?role="alertdialog"/,
  );
  const dialogStart = source.indexOf('aria-labelledby="signal-transition-title"');
  assert.ok(dialogStart !== -1, "expected signal-transition-title alertdialog");
  const dialogSlice = source.slice(dialogStart, dialogStart + 1800);
  assert.match(dialogSlice, /<textarea[\s\S]*?value=\{reviewNote\}/);

  assert.equal(source.includes("Tín Lâm"), false);
  assert.equal(source.includes("Nhóm biên soạn Tín Lâm"), false);
  assert.equal(source.includes('color: "#065f46"'), false);
  assert.equal(source.includes("Bản quyền sản phẩm nguyên bản của dự án"), false);
});

test("ContentEditor keeps culture imageCredit/imageSource synced, checks integer dates, and encodes IDs", () => {
  const source = readFe("src/admin/ContentEditor.tsx");

  assert.match(
    source,
    /setImageCredit\(String\(provenance\.imageCredit \?\? provenance\.imageSource \?\? ""\)\)/,
  );
  assert.equal(
    source.includes("imageSource: imageSource.trim() || imageCredit.trim()"),
    false,
  );
  assert.match(
    source,
    /imageSource: imageCredit\.trim\(\) \|\| imageSource\.trim\(\)/,
  );
  assert.match(source, /Number\.isInteger\(day\)/);
  assert.match(source, /Number\.isInteger\(month\)/);
  assert.match(source, /encodeURIComponent\(id\)/);
});

test("TeamAccessPanel maps real Prisma account statuses instead of SUSPENDED/LOCKED", () => {
  const source = readFe("src/admin/TeamAccessPanel.tsx");

  assert.match(source, /status === "BANNED"/);
  assert.match(source, /status === "INACTIVE"/);
  assert.equal(source.includes('"SUSPENDED"'), false);
  assert.equal(source.includes('"LOCKED"'), false);
});

test("AdminPartnerGiftsPanel does not leak backend filename partner-domains.js", () => {
  const source = readFe("src/admin/AdminPartnerGiftsPanel.tsx");

  assert.equal(source.includes("partner-domains.js"), false);
});

test("admin.css enforces z-index layering, Light Mode mobile menu, checkbox sizing, and Dark Mode toggle-show", () => {
  const css = readFe("src/admin/admin.css");

  const reviewMatch = css.match(/\.admin-review-overlay\s*\{[^}]*z-index:\s*(\d+)/);
  assert.ok(reviewMatch, "expected .admin-review-overlay z-index");
  assert.ok(Number(reviewMatch[1]) >= 80);

  assert.match(css, /html:not\(\.dark\)\s+\.admin-mobile-menu\s*\{/);
  assert.match(
    css,
    /\.admin-shell\s+:is\(input:not\(\[type="checkbox"\]\):not\(\[type="radio"\]\),\s*select,\s*textarea\)/,
  );
  assert.match(css, /\.admin-mini-action-btn\.toggle-show\s*\{/);
});
