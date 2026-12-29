const express = require("express");
const prisma = require("../config/prisma");
const authenticate = require("../middleware/auth.middleware");
const { getMembership } = require("../services/payment.service");
const ApiError = require("../utils/api-error");
const { sendSuccess } = require("../utils/response");
const { isCultureArticlePublished } = require("../services/culture-publication");

const router = express.Router();

router.use(authenticate);
router.use((_req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  next();
});

router.use(async (req, _res, next) => {
  try {
    const membership = await getMembership(req.user.id);

    if (!membership.subscription) {
      throw new ApiError(
        403,
        "Cần hội viên Tâm An đang hoạt động để đọc thư viện này."
      );
    }

    next();
  } catch (error) {
    next(error);
  }
});

router.get("/", async (req, res) => {
  const offset = Number(req.query.offset ?? 0);

  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 5000) {
    throw new ApiError(422, "Vị trí phân trang không hợp lệ.");
  }

  const PAGE_SIZE = 20;
  const MAX_SCAN_ROUNDS = 5;
  const items = [];
  let cursor = offset;
  let hasMore = false;

  for (let round = 0; round < MAX_SCAN_ROUNDS; round++) {
    const rows = await prisma.culture_articles.findMany({
      where: {
        members_only: true,
        active: true,
        verified: true,
        editorial_status: "PUBLISHED",
      },
      orderBy: [
        { created_at: "desc" },
        { id: "asc" },
      ],
      skip: cursor,
      take: PAGE_SIZE + 1,
      select: {
        slug: true,
        title: true,
        excerpt: true,
        image_url: true,
        content: true,
        members_only: true,
        active: true,
        verified: true,
        editorial_status: true,
      },
    });

    if (!rows.length) {
      hasMore = false;
      break;
    }

    const batch = rows.slice(0, PAGE_SIZE);
    let consumed = 0;
    for (const row of batch) {
      consumed++;
      if (isCultureArticlePublished(row, { membersOnly: true })) {
        items.push({ slug: row.slug, title: row.title, excerpt: row.excerpt });
        if (items.length === PAGE_SIZE) break;
      }
    }
    cursor += consumed;

    if (items.length === PAGE_SIZE) {
      hasMore = consumed < batch.length || rows.length > PAGE_SIZE;
      break;
    }

    if (rows.length <= PAGE_SIZE) {
      hasMore = false;
      break;
    }

    hasMore = cursor <= 5000;
    if (!hasMore) break;
  }

  return sendSuccess(res, {
    data: {
      items,
      nextOffset: hasMore ? cursor : null,
    },
  });
});

router.get("/:slug", async (req, res) => {
  const row = await prisma.culture_articles.findFirst({
    where: {
      slug: req.params.slug,
      members_only: true,
      active: true,
      verified: true,
      editorial_status: "PUBLISHED",
    },
    select: {
      slug: true,
      title: true,
      excerpt: true,
      source: true,
      content: true,
      image_url: true,
      members_only: true,
      active: true,
      verified: true,
      editorial_status: true,
    },
  });

  if (!row || !isCultureArticlePublished(row, { membersOnly: true })) {
    throw new ApiError(
      404,
      "Bài không tồn tại hoặc hiện không được phát hành."
    );
  }

  return sendSuccess(res, {
    data: {
      slug: row.slug,
      title: row.title,
      excerpt: row.excerpt,
      source: row.source,
      sections: Array.isArray(row.content?.sections)
        ? row.content.sections
        : [],
      provenance: row.content?.provenance ?? null,
    },
  });
});

module.exports = router;
