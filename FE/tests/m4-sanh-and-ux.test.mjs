import test from "node:test";
import assert from "node:assert/strict";
import {
  getTempleRenderProfile,
  createAdaptiveQualityGovernor,
} from "../src/prototypes/sanh-goc/temple-render-quality.js";
import {
  getScopedAppearanceKey,
  formatSanhInventorySummary,
} from "../src/prototypes/sanh-goc/sanh-account-sync.js";
import { deriveNetworkBannerState } from "../src/components/NetworkStatusBanner.tsx";
import {
  FIRST_VISIT_STORAGE_KEY,
  shouldShowFirstVisitGuide,
  dismissFirstVisitGuide,
} from "../src/components/FirstVisitGuide.tsx";

test("getTempleRenderProfile scales antialias, dust, shadow and saver budgets properly", () => {
  const low = getTempleRenderProfile({ devicePixelRatio: 2, deviceMemory: 4, hardwareConcurrency: 4 });
  assert.equal(low.tier, "low");
  assert.equal(low.antialias, false);
  assert.equal(low.dustCount, 70);
  assert.equal(low.dustUpdateStride, 2);
  assert.equal(low.shadowMapSize, 512);
  assert.equal(low.pixelRatio, 1);

  const medium = getTempleRenderProfile({ devicePixelRatio: 2, deviceMemory: 6, hardwareConcurrency: 6 });
  assert.equal(medium.tier, "medium");
  assert.equal(medium.antialias, true);
  assert.equal(medium.dustCount, 140);
  assert.equal(medium.dustUpdateStride, 1);
  assert.equal(medium.shadowMapSize, 1024);

  const high = getTempleRenderProfile({ devicePixelRatio: 2, deviceMemory: 16, hardwareConcurrency: 12 });
  assert.equal(high.tier, "high");
  assert.equal(high.antialias, true);
  assert.equal(high.dustCount, 220);
  assert.equal(high.pixelRatio, 1.05);

  const saver = getTempleRenderProfile({
    devicePixelRatio: 3,
    deviceMemory: 16,
    hardwareConcurrency: 12,
    performanceMode: "saver",
  });
  assert.equal(saver.tier, "low");
  assert.equal(saver.performanceMode, "saver");
  assert.equal(saver.antialias, false);
  assert.equal(saver.pixelRatio, 0.85);
  assert.equal(saver.dustCount, 70);
  assert.equal(saver.shadowMapSize, 512);
});

test("createAdaptiveQualityGovernor keeps DPR at 60 FPS and steps down when sustained FPS is low", () => {
  const gov = createAdaptiveQualityGovernor({
    initialPixelRatio: 1.05,
    minPixelRatio: 0.75,
    lowFpsThreshold: 24,
    windowMs: 3000,
  });

  // Simulate smooth 60 FPS for 3.2 seconds
  let t = 0;
  let lastResult = null;
  for (let i = 0; i < 200; i += 1) {
    t += 16.6;
    lastResult = gov.recordFrame(t);
  }
  assert.equal(lastResult.changed, false);
  assert.equal(gov.getState().pixelRatio, 1.05);

  // Simulate tab sleep gap (> 1500ms) — must NOT trigger false degradation
  const afterGap = gov.recordFrame(t + 5000);
  assert.equal(afterGap.changed, false);
  assert.equal(gov.getState().pixelRatio, 1.05);

  // Simulate sustained ~10 FPS (100ms per frame) for > 3 seconds
  let now = t + 5000;
  let stepped = null;
  for (let i = 0; i < 35; i += 1) {
    now += 100;
    const res = gov.recordFrame(now);
    if (res.changed) stepped = res;
  }
  assert.ok(stepped);
  assert.equal(stepped.degraded, true);
  assert.equal(stepped.pixelRatio, 0.9);

  // Continue dropping until floor (0.75)
  for (let i = 0; i < 80; i += 1) {
    now += 100;
    gov.recordFrame(now);
  }
  assert.equal(gov.getState().pixelRatio, 0.75);

  gov.reset();
  assert.equal(gov.getState().frameCount, 0);
});

test("sanh account sync helpers scope appearance keys and format inventory badges", () => {
  assert.equal(getScopedAppearanceKey("  An@Example.VN "), "tltl-avatar-v1:an@example.vn");
  assert.equal(getScopedAppearanceKey(""), "tltl-avatar-v1");
  assert.equal(getScopedAppearanceKey(null), "tltl-avatar-v1");

  const empty = formatSanhInventorySummary([]);
  assert.deepEqual(empty, { totalCount: 0, badges: [] });

  const summary = formatSanhInventorySummary([
    { code: "ROYAL_LANTERN", name: "Đèn hoa đăng trang trí", kind: "CONSUMABLE", quantity: 2 },
    { code: "ROYAL_LANTERN", name: "Đèn hoa đăng trang trí", kind: "CONSUMABLE", quantity: 0 },
    { code: "JADE_LOTUS", kind: "PERMANENT", quantity: 1 },
  ]);
  assert.equal(summary.totalCount, 2);
  assert.equal(summary.badges[0].label, "Đèn hoa đăng trang trí (2 lượt)");
  assert.equal(summary.badges[1].label, "Bình sen ngọc");
});

test("deriveNetworkBannerState returns expected visibility states", () => {
  assert.equal(deriveNetworkBannerState(false, false), "offline");
  assert.equal(deriveNetworkBannerState(false, true), "offline");
  assert.equal(deriveNetworkBannerState(true, true), "reconnected");
  assert.equal(deriveNetworkBannerState(true, false), "hidden");
});

test("FirstVisitGuide helpers respect storage and survive blocked storage", () => {
  const map = new Map();
  const mockStorage = {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, val) => map.set(key, val),
  };

  assert.equal(shouldShowFirstVisitGuide(mockStorage), true);
  assert.equal(dismissFirstVisitGuide(mockStorage), true);
  assert.equal(map.get(FIRST_VISIT_STORAGE_KEY), "1");
  assert.equal(shouldShowFirstVisitGuide(mockStorage), false);

  const brokenStorage = {
    getItem: () => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("blocked");
    },
  };
  assert.equal(shouldShowFirstVisitGuide(brokenStorage), false);
  assert.equal(dismissFirstVisitGuide(brokenStorage), false);
});
