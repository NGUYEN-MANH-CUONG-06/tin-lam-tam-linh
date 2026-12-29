import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  getMembershipAvailabilityMeta,
  getOrderStatusBadgeMeta,
  resolveInitialMembershipTab,
} from "../src/data/membershipScreenHelpers.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const readFe = (rel) => readFileSync(path.join(__dirname, "..", rel), "utf8");

test("membershipScreenHelpers routes SePay return URLs and maps status tones accurately", () => {
  assert.equal(resolveInitialMembershipTab(""), "membership");
  assert.equal(
    resolveInitialMembershipTab("?orderId=DI0123456789abcdef0123456789abcd"),
    "shop",
  );
  assert.equal(
    resolveInitialMembershipTab("?orderId=0123456789abcdef0123456789abcdef"),
    "membership",
  );
  assert.equal(resolveInitialMembershipTab("?tab=library"), "library");
  assert.equal(resolveInitialMembershipTab("?tab=partners"), "partners");
  assert.equal(resolveInitialMembershipTab("?tab=invalid"), "membership");

  assert.equal(getMembershipAvailabilityMeta(null).tone, "muted");
  assert.equal(
    getMembershipAvailabilityMeta({
      salesEnabled: false,
      checkoutAvailable: false,
      paymentEnvironment: "sandbox",
    }).tone,
    "muted",
  );
  assert.equal(
    getMembershipAvailabilityMeta({
      salesEnabled: true,
      checkoutAvailable: true,
      paymentEnvironment: "sandbox",
    }).tone,
    "gold",
  );
  assert.equal(
    getMembershipAvailabilityMeta({
      salesEnabled: true,
      checkoutAvailable: true,
      paymentEnvironment: "production",
    }).tone,
    "success",
  );

  assert.equal(getOrderStatusBadgeMeta("PAID").tone, "success");
  assert.equal(getOrderStatusBadgeMeta("PENDING").tone, "gold");
  assert.equal(getOrderStatusBadgeMeta("CANCELLED").tone, "danger");
  assert.equal(getOrderStatusBadgeMeta("EXPIRED").tone, "muted");
});

test("MembershipScreen and commerce components uphold Screen 20 contracts", () => {
  const screenSource = readFe("src/screens/MembershipScreen.tsx");
  const checkoutSource = readFe("src/components/MembershipCheckout.tsx");
  const shopSource = readFe("src/components/DigitalShop.tsx");
  const historySource = readFe("src/components/PaymentHistory.tsx");
  const cssSource = readFe("src/styles/MembershipScreen.css");
  const appSource = readFe("src/App.tsx");

  for (const banned of [
    "amber-",
    "stone-",
    "emerald-",
    "rose-",
    "🚫",
    "📖",
    "🔒",
    "Luận giải ngày sinh chưa được phát hành",
  ]) {
    assert.equal(
      screenSource.includes(banned),
      false,
      `MembershipScreen.tsx should not contain: ${banned}`,
    );
  }

  for (const banned of ["window.confirm", "rose-"]) {
    assert.equal(
      historySource.includes(banned),
      false,
      `PaymentHistory.tsx should not contain: ${banned}`,
    );
  }

  for (const token of [
    "resolveInitialMembershipTab",
    "getMembershipAvailabilityMeta",
    "membership-tabs",
    "Cửa hàng & Kho vật phẩm",
    "Thư viện & Lịch sử đơn",
  ]) {
    assert.equal(
      screenSource.includes(token),
      true,
      `MembershipScreen.tsx missing required token: ${token}`,
    );
  }

  for (const token of [
    "confirmCloseId",
    "getOrderStatusBadgeMeta",
    "animate-pulse",
  ]) {
    assert.equal(
      historySource.includes(token),
      true,
      `PaymentHistory.tsx missing required token: ${token}`,
    );
  }

  for (const token of ["membership-shop-card", "bg-action", "onLogin"]) {
    assert.equal(
      shopSource.includes(token),
      true,
      `DigitalShop.tsx missing required token: ${token}`,
    );
  }

  for (const token of ["membership-sandbox-banner", "animate-pulse"]) {
    assert.equal(
      checkoutSource.includes(token),
      true,
      `MembershipCheckout.tsx missing required token: ${token}`,
    );
  }

  assert.equal(cssSource.includes(".membership-tabs"), true);
  assert.equal(
    appSource.includes('onGoToAccount={() => navigateTo("account")}'),
    true,
  );
});
