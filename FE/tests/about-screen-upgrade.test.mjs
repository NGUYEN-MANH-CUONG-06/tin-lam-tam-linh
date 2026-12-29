import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const readFe = (rel) => readFileSync(path.join(__dirname, "..", rel), "utf8");

test("AboutScreen, AboutSourcesSection, LegalDocumentsSection, and AboutScreen.css uphold Screen 18 contracts", () => {
  const aboutSource = readFe("src/screens/AboutScreen.tsx");
  const sourcesSource = readFe("src/components/AboutSourcesSection.tsx");
  const legalSource = readFe("src/components/LegalDocumentsSection.tsx");
  const cssSource = readFe("src/styles/AboutScreen.css");

  for (const banned of [
    "đang kiểm duyệt",
    "amber-",
    "emerald-",
    "purple-",
    "blue-",
    "rose-",
    "orange-",
  ]) {
    assert.equal(
      aboutSource.includes(banned),
      false,
      `AboutScreen.tsx should not contain: ${banned}`,
    );
  }

  for (const banned of ["emerald-", "http://vicas.org.vn"]) {
    assert.equal(
      sourcesSource.includes(banned),
      false,
      `AboutSourcesSection.tsx should not contain: ${banned}`,
    );
  }

  for (const token of [
    "/sanh",
    "/images/temple_bac_bo.jpg",
    "UnverifiedImage",
    "about-anchor-nav",
    "loadCultureArticles",
    "onNavigate={onNavigate}",
    "Trang chủ",
  ]) {
    assert.equal(
      aboutSource.includes(token),
      true,
      `AboutScreen.tsx missing required token: ${token}`,
    );
  }

  for (const token of [
    "https://vicas.org.vn/",
    'rel="noopener noreferrer"',
    "text-success",
    "about-credit-band",
    "about-sources-heading",
  ]) {
    assert.equal(
      sourcesSource.includes(token),
      true,
      `AboutSourcesSection.tsx missing required token: ${token}`,
    );
  }

  for (const token of [
    'id="privacy-policy"',
    'id="terms-of-use"',
    "hotro@tinlamtamlinh.vn",
    "about-support-bar",
    'onNavigate("settings")',
    'onNavigate("membership")',
  ]) {
    assert.equal(
      legalSource.includes(token),
      true,
      `LegalDocumentsSection.tsx missing required token: ${token}`,
    );
  }

  for (const token of [
    ".about-hero",
    ".about-anchor-pill",
    ".about-manifesto-card",
    ".about-support-bar",
  ]) {
    assert.equal(
      cssSource.includes(token),
      true,
      `AboutScreen.css missing required token: ${token}`,
    );
  }
});
