const { createHmac, randomInt, timingSafeEqual } = require("node:crypto");
const ApiError = require("../utils/api-error");
const { ACCOUNT_STATUS } = require("../constants/role.constant");

function createEmailVerificationService({ prisma, userRepository, emailService, secret, now = () => new Date(), generateCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0") }) {
  function ensureDeliveryConfigured() {
    if (!emailService.isConfigured()) throw new ApiError(503, "Email verification is temporarily unavailable");
  }

  function invalidCode() {
    return new ApiError(400, "Verification code is invalid or expired");
  }

  function hashCode(userId, code, expiresAt) {
    return createHmac("sha256", secret)
      .update(`${userId}:${code}:${expiresAt.toISOString()}`)
      .digest("hex");
  }

  async function issue(user) {
    ensureDeliveryConfigured();
    const code = generateCode();
    const createdAt = now();
    const expiresAt = new Date(createdAt.getTime() + 10 * 60 * 1000);
    const tokenHash = hashCode(user.id, code, expiresAt);

    await prisma.$transaction(async (transaction) => {
      await transaction.email_verification_tokens.updateMany({
        where: { user_id: user.id, used_at: null },
        data: { used_at: createdAt },
      });
      await transaction.email_verification_tokens.create({
        data: { user_id: user.id, token_hash: tokenHash, expires_at: expiresAt, attempt_count: 0 },
      });
    });

    try {
      await emailService.sendEmailVerificationCodeEmail(user.email, code);
    } catch {
      await prisma.email_verification_tokens.updateMany({
        where: { token_hash: tokenHash, used_at: null },
        data: { used_at: now() },
      }).catch(() => {});
      throw new ApiError(503, "Unable to send verification email right now", [{ code: "VERIFICATION_DELIVERY_FAILED" }]);
    }
    return { email: user.email, expiresAt };
  }

  async function request(email) {
    ensureDeliveryConfigured();
    const user = await userRepository.findByEmail(email);
    if (user && !user.email_verified_at && [ACCOUNT_STATUS.ACTIVE, ACCOUNT_STATUS.PENDING_EMAIL_VERIFICATION].includes(user.status)) {
      const currentTime = now();
      const recent = await prisma.email_verification_tokens.findFirst({
        where: {
          user_id: user.id,
          used_at: null,
          expires_at: { gt: currentTime },
          created_at: { gt: new Date(currentTime.getTime() - 60_000) },
        },
        select: { id: true },
      });
      if (recent) return { requestReceived: true };
      await issue(user);
    }
    return { requestReceived: true };
  }

  async function verify(email, code) {
    const user = await userRepository.findByEmail(email);
    if (!user || user.status === ACCOUNT_STATUS.BANNED || user.status === ACCOUNT_STATUS.INACTIVE) {
      throw invalidCode();
    }

    const currentTime = now();
    const outcome = await prisma.$transaction(async (transaction) => {
      let lockedStatus = user.status;
      if (typeof transaction.$queryRaw === "function") {
        const [locked] = await transaction.$queryRaw`
          SELECT id, status, email_verified_at
          FROM users
          WHERE id = ${user.id}::uuid
          FOR UPDATE
        `;
        if (!locked) return { ok: false };
        lockedStatus = locked.status;
      } else if (typeof transaction.users?.findUnique === "function") {
        const fresh = await transaction.users.findUnique({
          where: { id: user.id },
          select: { status: true },
        });
        if (!fresh) return { ok: false };
        lockedStatus = fresh.status;
      }

      if (lockedStatus === ACCOUNT_STATUS.BANNED || lockedStatus === ACCOUNT_STATUS.INACTIVE) {
        return { ok: false };
      }

      const token = await transaction.email_verification_tokens.findFirst({
        where: { user_id: user.id, used_at: null, expires_at: { gt: currentTime }, attempt_count: { lt: 5 } },
        orderBy: { created_at: "desc" },
      });
      if (!token) return { ok: false };

      const expectedHash = Buffer.from(hashCode(user.id, code, token.expires_at), "hex");
      const storedHash = Buffer.from(token.token_hash, "hex");
      if (storedHash.length !== expectedHash.length || !timingSafeEqual(storedHash, expectedHash)) {
        const nextAttempt = token.attempt_count + 1;
        await transaction.email_verification_tokens.updateMany({
          where: { id: token.id, used_at: null, expires_at: { gt: currentTime }, attempt_count: token.attempt_count },
          data: {
            attempt_count: nextAttempt,
            ...(nextAttempt >= 5 ? { used_at: currentTime } : {}),
          },
        });
        // Return instead of throwing so the incremented attempt_count commits.
        return { ok: false };
      }

      const consumed = await transaction.email_verification_tokens.updateMany({
        where: { id: token.id, used_at: null, expires_at: { gt: currentTime }, attempt_count: { lt: 5 } },
        data: { used_at: currentTime },
      });
      if (consumed.count !== 1) return { ok: false };

      const updatedUser = await transaction.users.update({
        where: { id: user.id },
        data: {
          email_verified_at: currentTime,
          ...(lockedStatus === ACCOUNT_STATUS.PENDING_EMAIL_VERIFICATION ? { status: ACCOUNT_STATUS.ACTIVE } : {}),
        },
      });
      return { ok: true, user: updatedUser };
    });

    if (!outcome.ok) throw invalidCode();
    return outcome.user;
  }

  return { ensureDeliveryConfigured, issue, request, verify };
}

module.exports = { createEmailVerificationService };
