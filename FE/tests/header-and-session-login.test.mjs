import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const readFe = (rel) => readFileSync(path.join(__dirname, "..", rel), "utf8");

test("AppHeader and index.css enforce single-line balanced desktop layout", () => {
  const header = readFe("src/components/AppHeader.tsx");
  const css = readFe("src/index.css");

  assert.ok(header.includes("header-workspace-link"));
  assert.ok(header.includes('isAdmin ? "Quản trị" : "Biên tập"'));
  assert.ok(header.includes("aria-label={workspaceLabel}"));
  assert.ok(header.includes("brand-copy"));
  assert.ok(header.includes("h-10 max-w-40 shrink-0 whitespace-nowrap"));

  for (const selector of [".brand-name", ".brand-caption", ".nav-link"]) {
    const blockMatch = css.match(new RegExp(`\\${selector}\\s*\\{[^}]*\\}`));
    assert.ok(blockMatch, `expected CSS rule for ${selector}`);
    assert.ok(
      blockMatch[0].includes("white-space: nowrap"),
      `${selector} must enforce white-space: nowrap`,
    );
  }

  assert.ok(css.includes(".header-workspace-link"));
  assert.match(css, /\.site-header \.icon-control\s*\{[^}]*height:\s*2\.5rem/);
});

test("LoginScreen does not auto-enable persistent remember-me session and explains session expiry", () => {
  const login = readFe("src/screens/LoginScreen.tsx");

  assert.ok(login.includes("const [rememberEmail, setRememberEmail] = useState(false);"));
  assert.ok(
    !login.includes("setRememberEmail(true)"),
    "LoginScreen should not auto-check persistent session when restoring saved email",
  );
  assert.ok(login.includes("Duy trì đăng nhập trên thiết bị này"));
  assert.ok(login.includes("Mặc định phiên kết thúc khi bạn đóng hoàn toàn trình duyệt."));
});
