const test = require("node:test");
const assert = require("node:assert/strict");
const { schemas } = require("../src/validators/content-editor.validator");
const { hasUsableChecklist } = require("../src/services/ritual-publication");

test("ritual draft accepts source fields and ordered instructions", () => {
  const result = schemas.rituals.safeParse({
    title: "Ritual draft",
    slug: "ritual-draft",
    description: "Draft description",
    occasion: "Home observance",
    calendar: "LUNAR",
    region: "NATIONWIDE",
    source: "",
    editorialStatus: "DRAFT",
    reviewNote: "Initial editorial draft",
    steps: [{ title: "Prepare", description: "Draft step description" }],
    checklists: [{ id: "item-one", label: "Prepare clean water" }],
  });

  assert.equal(result.success, true);
  assert.deepEqual(result.data.checklists, [
    { id: "item-one", label: "Prepare clean water" },
  ]);
  assert.equal(
    schemas.rituals.safeParse({
      ...result.data,
      checklists: [
        { id: "dup", label: "One" },
        { id: "dup", label: "Two" },
      ],
    }).success,
    false,
  );
});

test("a newly slugged ritual can be saved with BE-owned checklist IDs", () => {
  const result = schemas.rituals.safeParse({
    slug: "new-family-ritual",
    title: "New family ritual",
    description: "A new guide",
    occasion: "Family occasion",
    region: "NATIONWIDE",
    source: "",
    editorialStatus: "DRAFT",
    reviewNote: "Initial ritual draft",
    steps: [{ title: "Begin", description: "Start here" }],
    checklists: [{ id: "stable-item", label: "Prepare materials" }],
  });
  assert.equal(result.success, true);
});

test("ritual image profile may be incomplete in drafts but is required for review submission", () => {
  const draft = {
    slug: "ritual-image-draft",
    title: "Ritual with optional image",
    description: "A draft guide",
    occasion: "Family occasion",
    region: "NATIONWIDE",
    source: "",
    image_url: "https://cdn.example.org/ritual.jpg",
    editorialStatus: "DRAFT",
    reviewNote: "Save incomplete image profile",
    steps: [{ title: "Begin", description: "Start here" }],
    checklists: [{ id: "stable-item", label: "Prepare materials" }],
    provenance: {
      contentType: "GROUP_AUTHORED",
      authorOrOrganization: "Editorial team",
      scope: "Family guidance",
      sourceTitle: "",
      sourceAuthor: "",
      bibliography: "",
      sourceLocator: "",
      localCommunity: "",
      contentRightsBasis: "Original writing",
    },
  };
  assert.equal(schemas.rituals.safeParse(draft).success, true);
  const submitted = schemas.rituals.safeParse({
    ...draft,
    editorialStatus: "IN_REVIEW",
    reviewNote: "Ready for review",
  });
  assert.equal(submitted.success, false);
  assert.deepEqual(
    submitted.error.issues.map((issue) => issue.path.join(".")),
    [
      "provenance.imageCaption",
      "provenance.imageCredit",
      "provenance.imageSource",
      "provenance.imageRightsBasis",
    ],
  );
});

test("ritual publication requires at least one non-empty checklist label", () => {
  assert.equal(hasUsableChecklist([]), false);
  assert.equal(hasUsableChecklist([{ id: "empty", label: " " }]), false);
  assert.equal(
    hasUsableChecklist([{ id: "ready", label: "Prepare materials" }]),
    true,
  );
});

test("prayer draft permits an unlinked ritual and requires the content body", () => {
  const result = schemas.prayers.safeParse({
    title: "Prayer draft",
    content: "Draft prayer content",
    language_style: "NOM",
    ritual_id: "",
    region: "NATIONWIDE",
    source: "",
    editorialStatus: "DRAFT",
    reviewNote: "Initial editorial draft",
  });

  assert.equal(result.success, true);
  assert.equal(result.data.ritual_id, null);
  assert.equal(
    schemas.prayers.safeParse({ ...result.data, content: "" }).success,
    false,
  );
});

test("culture submission persists structured provenance and requires a content type", () => {
  const result = schemas.culture.safeParse({
    region: "NATIONWIDE",
    source: "",
    editorialStatus: "IN_REVIEW",
    reviewNote: "Submit article for review",
    provenance: {
      contentType: "GROUP_AUTHORED",
      sourceTitle: "",
      sourceAuthor: "",
      bibliography: "",
      sourceLocator: "",
      localCommunity: "",
      contentRightsBasis: "Original group authored article",
      imageCaption: "A family offering table",
      imageSource: "Photographed by the project team",
      imageRightsBasis: "Original project photograph",
    },
    slug: "group-authored-article",
    title: "Group authored article",
    category: "Culture",
    excerpt: "An editorial summary",
    image_url: "/images/example.jpg",
    sections: [
      { heading: "Context", body: "This article describes traditional family ceremonies, their cultural significance, and the ways in which different generations preserve these practices in daily life." },
    ],
  });
  assert.equal(result.success, true);
  assert.equal(result.data.provenance.contentType, "GROUP_AUTHORED");
  assert.equal(
    schemas.culture.safeParse({ ...result.data, provenance: undefined })
      .success,
    false,
  );
});

test("calendar editing uses updated_at as a compare-and-set version", async (context) => {
  const prisma = require("../src/config/prisma");
  const repository = require("../src/repositories/content-editor.repository");
  const originalTransaction = prisma.$transaction;
  const updatedAt = new Date("2026-10-19T10:00:00.000Z");
  let where;
  prisma.$transaction = async (callback) =>
    callback({
      calendar_events: {
        findUnique: async () => ({ id: "event-1", updated_at: updatedAt }),
        updateMany: async (args) => {
          where = args.where;
          return { count: 1 };
        },
      },
      admin_audit_logs: { create: async () => ({ id: "audit-1" }) },
    });
  context.after(() => {
    prisma.$transaction = originalTransaction;
  });

  await repository.save("calendar", "event-1", "admin-1", {
    expectedUpdatedAt: updatedAt.toISOString(),
    editorialStatus: "DRAFT",
    reviewNote: "Edit calendar event",
    title: "Event",
    description: "Description",
    category: "Culture",
    calendar: "LUNAR",
    day: 1,
    month: 1,
    region: "NATIONWIDE",
    source: "",
  });
  assert.deepEqual(where.updated_at, {
    gte: updatedAt,
    lt: new Date(updatedAt.getTime() + 1),
  });
});
// ============================================================
// Prayer editorial validation
// ============================================================
const prayerProvenance = {
  sourceTitle: "Tài liệu kiểm thử văn khấn",
  sourceAuthor: "",
  bibliography: "",
  sourceLocator: "Trang 15, mục II",
  localCommunity: "",
  contentRightsBasis: "",
  imageCaption: "",
  imageSource: "",
  imageRightsBasis: "",
};
const prayerBase = {
  title: "Văn khấn gia tiên",
  content: "Nội dung văn khấn dùng cho kiểm thử.",
  language_style: "NOM",
  ritual_id: "550e8400-e29b-41d4-a716-446655440000",
  region: "NATIONWIDE",
  source: "https://example.org/prayer-source",
  provenance: prayerProvenance,
  reviewNote: "Đã kiểm tra nội dung văn khấn.",
};

const prayerValidationCases = [
  ["empty title", { title: "" }, "title"],

  ["whitespace title", { title: "   " }, "title"],

  ["title over 255 characters", { title: "a".repeat(256) }, "title"],

  ["empty content", { content: "" }, "content"],

  ["whitespace content", { content: "   " }, "content"],

  ["content over 50000 characters", { content: "a".repeat(50001) }, "content"],

  ["invalid ritual UUID", { ritual_id: "invalid-id" }, "ritual_id"],
];

for (const editorialStatus of ["DRAFT", "IN_REVIEW"]) {
  for (const [name, overrides, field] of prayerValidationCases) {
    test(`prayer ${editorialStatus} rejects ${name}`, () => {
      const result = schemas.prayers.safeParse({
        ...prayerBase,
        ...overrides,
        editorialStatus,
      });

      assert.equal(result.success, false);

      assert.ok(
        result.error.issues.some((issue) => issue.path[0] === field),
        `Expected validation error for ${field}`,
      );
    });
  }
}
// ============================================================
// Prayer and ritual relationship
// ============================================================

test("prayer draft accepts a missing ritual", () => {
  const result = schemas.prayers.safeParse({
    ...prayerBase,
    editorialStatus: "DRAFT",
    ritual_id: null,
  });

  assert.equal(result.success, true);
  assert.equal(result.data.ritual_id, null);
});

test("prayer review rejects a missing ritual", () => {
  const result = schemas.prayers.safeParse({
    ...prayerBase,
    editorialStatus: "IN_REVIEW",
    ritual_id: null,
  });

  assert.equal(result.success, false);

  assert.ok(result.error.issues.some((issue) => issue.path[0] === "ritual_id"));
});
// ============================================================
// Prayer source and citation validation
// ============================================================

const invalidPrayerSources = [
  ["empty source", ""],
  ["whitespace source", "   "],
  ["HTTP source", "http://example.org/source"],
  ["missing hostname", "https://"],
  ["invalid source", "invalid-url"],
];

for (const [name, source] of invalidPrayerSources) {
  test(`prayer review rejects ${name}`, () => {
    const result = schemas.prayers.safeParse({
      ...prayerBase,
      editorialStatus: "IN_REVIEW",
      source,
    });

    assert.equal(result.success, false);

    assert.ok(result.error.issues.some((issue) => issue.path[0] === "source"));
  });
}

const invalidPrayerLocators = [
  ["empty locator", ""],
  ["whitespace locator", "   "],
  ["single character locator", "1"],
  ["single character with surrounding spaces", " 1 "],
];

for (const [name, sourceLocator] of invalidPrayerLocators) {
  test(`prayer review rejects ${name}`, () => {
    const result = schemas.prayers.safeParse({
      ...prayerBase,
      editorialStatus: "IN_REVIEW",
      provenance: {
        ...prayerProvenance,
        sourceLocator,
      },
    });

    assert.equal(result.success, false);

    assert.ok(
      result.error.issues.some(
        (issue) => issue.path.join(".") === "provenance.sourceLocator",
      ),
    );
  });
}

test("prayer review rejects missing provenance", () => {
  const result = schemas.prayers.safeParse({
    ...prayerBase,
    editorialStatus: "IN_REVIEW",
    provenance: undefined,
  });

  assert.equal(result.success, false);

  assert.ok(
    result.error.issues.some(
      (issue) => issue.path.join(".") === "provenance.sourceLocator",
    ),
  );
});
// ============================================================
// Valid prayer source and draft scenarios
// ============================================================

test("prayer review accepts complete provenance", () => {
  const result = schemas.prayers.safeParse({
    ...prayerBase,
    editorialStatus: "IN_REVIEW",
  });

  assert.equal(result.success, true);
  assert.equal(
    result.data.provenance.sourceLocator,
    prayerProvenance.sourceLocator,
  );
});

test("prayer review accepts two character locator", () => {
  const result = schemas.prayers.safeParse({
    ...prayerBase,
    editorialStatus: "IN_REVIEW",
    provenance: {
      ...prayerProvenance,
      sourceLocator: "15",
    },
  });

  assert.equal(result.success, true);
});

test("prayer draft accepts empty source", () => {
  const result = schemas.prayers.safeParse({
    ...prayerBase,
    editorialStatus: "DRAFT",
    source: "",
  });

  assert.equal(result.success, true);
});

test("prayer draft accepts missing provenance and ritual", () => {
  const result = schemas.prayers.safeParse({
    ...prayerBase,
    editorialStatus: "DRAFT",
    source: "",
    provenance: undefined,
    ritual_id: null,
  });

  assert.equal(result.success, true);
});
