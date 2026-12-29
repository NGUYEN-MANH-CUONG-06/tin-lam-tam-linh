import test from "node:test";
import assert from "node:assert/strict";
import { adaptRemoteRitual } from "../src/data/ritualData.ts";
import { canShowArticleImage, toCultureArticle } from "../src/data/cultureAdapter.ts";
import { mayNeedImmediateSupport } from "../src/data/supportSignal.ts";
import { getMapProvinceName } from "../src/data/heritageSites.ts";
import { clearPersonalStorage } from "../src/lib/clearPersonalStorage.ts";

test("adaptRemoteRitual maps BE Toàn quốc region to Thích ứng đa vùng instead of all", () => {
  const ritual = adaptRemoteRitual({
    id: "r-1",
    slug: "ram-hang-thang",
    title: "Chuẩn bị Ngày Rằm",
    region: "Toàn quốc",
    occasion: "Rằm",
    verified: true,
    checklists: [{ id: "c1", label: "Chuẩn bị hoa tươi" }],
    steps: [],
    offerings: [],
    prayers: [],
  });

  assert.equal(ritual.region, "Thích ứng đa vùng");
  assert.notEqual(ritual.region, "all");
});

test("toCultureArticle preserves group-authored usageRights so approved images render", () => {
  const article = toCultureArticle({
    id: "a-1",
    slug: "bai-tu-bien-soan",
    title: "Bài biên soạn",
    contentKind: "article",
    verified: true,
    image: "/images/temple_bac_bo.jpg",
    sections: [{ heading: "Mở đầu", body: "Nội dung bài viết." }],
    provenance: {
      contentType: "GROUP_AUTHORED",
      contentRightsBasis: "Nhóm biên soạn",
      imageSource: "https://example.org/photo",
      imageRightsBasis: "CC BY 4.0",
    },
    review: {
      reviewerName: "Reviewer",
      reviewedOn: "2026-12-28",
      rightsConfirmed: true,
      usageRights: "group-authored",
    },
  });

  assert.equal(article.metadata?.usageRights?.status, "group-authored");
  assert.equal(canShowArticleImage(article), true);
});

test("mayNeedImmediateSupport distinguishes từ từ from tự tử", () => {
  assert.equal(mayNeedImmediateSupport("Mình sẽ từ từ ổn lại thôi."), false);
  assert.equal(mayNeedImmediateSupport("Cứ từ từ suy nghĩ kỹ nhé."), false);
  assert.equal(mayNeedImmediateSupport("Tôi muốn tự tử"), true);
  assert.equal(mayNeedImmediateSupport("không muốn sống nữa"), true);
});

test("getMapProvinceName resolves Bắc Kạn, Hưng Yên, Đồng Tháp, Đồng Nai, and TP. Hồ Chí Minh", () => {
  assert.equal(getMapProvinceName("Bắc Kạn"), "Bắc Kạn");
  assert.equal(getMapProvinceName("Hưng Yên"), "Hưng Yên");
  assert.equal(getMapProvinceName("Đồng Tháp"), "Đồng Tháp");
  assert.equal(getMapProvinceName("Đồng Nai"), "Đồng Nai");
  assert.equal(getMapProvinceName("TP. Hồ Chí Minh"), "TP. Hồ Chí Minh");
});

test("clearPersonalStorage clears newly covered localStorage and sessionStorage keys", () => {
  const makeStorage = () => {
    const map = new Map();
    return {
      map,
      get length() { return map.size; },
      key: (i) => Array.from(map.keys())[i] ?? null,
      getItem: (k) => (map.has(k) ? map.get(k) : null),
      setItem: (k, v) => { map.set(k, String(v)); },
      removeItem: (k) => { map.delete(k); },
      clear: () => { map.clear(); },
    };
  };

  const origLocal = globalThis.localStorage;
  const origSession = globalThis.sessionStorage;
  const origWindow = globalThis.window;
  const origObjectKeys = Object.keys;
  const ls = makeStorage();
  const ss = makeStorage();
  const dispatched = [];

  Object.defineProperty(globalThis, "localStorage", { value: ls, configurable: true });
  Object.defineProperty(globalThis, "sessionStorage", { value: ss, configurable: true });
  Object.defineProperty(globalThis, "window", {
    value: { dispatchEvent: (e) => dispatched.push(e) },
    configurable: true,
  });
  // Make Object.keys(localStorage) / Object.keys(sessionStorage) reflect mock keys
  Object.keys = (obj) => {
    if (obj === ls) return Array.from(ls.map.keys());
    if (obj === ss) return Array.from(ss.map.keys());
    return origObjectKeys(obj);
  };

  try {
    ls.setItem("tltl-selected-topics_u@x.vn", "[]");
    ls.setItem("tltl-calendar-bookmark-u@x.vn-ev1", "1");
    ls.setItem("tltl-avatar-v1:u@x.vn", "{}");
    ls.setItem("tltl_remembered_email", "U@x.vn");
    ls.setItem("tltl-selected-topics_other@x.vn", "keep");

    ss.setItem("tltl-ephemeral-wish-release", "secret");
    ss.setItem("tltl-membership-intent", "yearly");
    ss.setItem("tltl-shop-attempt:u@x.vn", "{}");
    ss.setItem("tltl-membership-attempt:u@x.vn", "{}");
    ss.setItem("tltl-royal-lantern-request:u@x.vn", "{}");
    ss.setItem("tltl-regional-note-u@x.vn-north", "note");

    clearPersonalStorage("U@x.vn");

    assert.equal(ls.getItem("tltl-selected-topics_u@x.vn"), null);
    assert.equal(ls.getItem("tltl-calendar-bookmark-u@x.vn-ev1"), null);
    assert.equal(ls.getItem("tltl-avatar-v1:u@x.vn"), null);
    assert.equal(ls.getItem("tltl_remembered_email"), null);
    assert.equal(ls.getItem("tltl-selected-topics_other@x.vn"), "keep");

    assert.equal(ss.getItem("tltl-ephemeral-wish-release"), null);
    assert.equal(ss.getItem("tltl-membership-intent"), null);
    assert.equal(ss.getItem("tltl-shop-attempt:u@x.vn"), null);
    assert.equal(ss.getItem("tltl-membership-attempt:u@x.vn"), null);
    assert.equal(ss.getItem("tltl-royal-lantern-request:u@x.vn"), null);
    assert.equal(ss.getItem("tltl-regional-note-u@x.vn-north"), null);
    assert.equal(dispatched.length, 1);
  } finally {
    Object.keys = origObjectKeys;
    if (origLocal === undefined) delete globalThis.localStorage;
    else Object.defineProperty(globalThis, "localStorage", { value: origLocal, configurable: true });
    if (origSession === undefined) delete globalThis.sessionStorage;
    else Object.defineProperty(globalThis, "sessionStorage", { value: origSession, configurable: true });
    if (origWindow === undefined) delete globalThis.window;
    else Object.defineProperty(globalThis, "window", { value: origWindow, configurable: true });
  }
});
