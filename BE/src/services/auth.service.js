const prisma = require("../config/prisma");
const env = require("../config/env");
const { OAuth2Client } = require("google-auth-library");
const userRepository = require("../repositories/user.repository");
const refreshTokenRepository = require("../repositories/refresh-token.repository");
const { hashPassword, comparePassword } = require("../utils/password");
const { signAccessToken } = require("../utils/jwt");
const { generateRefreshToken, hashToken, durationToMilliseconds } = require("../utils/token");
const { randomBytes, randomInt, createHmac, timingSafeEqual } = require("node:crypto");
const emailService = require("./email.service");
const { createEmailVerificationService } = require("./email-verification.service");
const logger = require("../utils/logger");
const ApiError = require("../utils/api-error");
const { ROLE, ACCOUNT_STATUS } = require("../constants/role.constant");

const emailVerificationService = createEmailVerificationService({
  prisma,
  userRepository,
  emailService,
  secret: env.JWT_ACCESS_SECRET,
});

const googleOAuthClient = new OAuth2Client();

function toPublicUser(user) {
  return {
    id: user.id,
    fullName: user.full_name,
    email: user.email,
    avatarUrl: user.avatar_url,
    role: user.role,
    status: user.status,
    dateOfBirth: user.date_of_birth,
    gender: user.gender,
    phone: user.phone,
    bio: user.bio,
    createdAt: user.created_at,
  };
}

function createRefreshCredentials() {
  const token = generateRefreshToken();
  return {
    token,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + durationToMilliseconds(env.JWT_REFRESH_EXPIRES_IN)),
  };
}

function assertActive(user) {
  if (user.status === ACCOUNT_STATUS.BANNED) throw new ApiError(403, "Account has been banned");
  if (user.status !== ACCOUNT_STATUS.ACTIVE) throw new ApiError(403, "Account is inactive");
}

async function register({ fullName, email, password }) {
  emailVerificationService.ensureDeliveryConfigured();
  if (await userRepository.findByEmail(email)) throw new ApiError(409, "Email already exists");

  const passwordHash = await hashPassword(password);

  try {
    const user = await userRepository.create({
      full_name: fullName,
      email,
      password_hash: passwordHash,
      role: ROLE.USER,
      status: ACCOUNT_STATUS.PENDING_EMAIL_VERIFICATION,
    });
    await emailVerificationService.issue(user);
    return { verificationRequired: true, email: user.email };
  } catch (error) {
    if (error.code === "P2002") throw new ApiError(409, "Email already exists");
    throw error;
  }
}

async function login({ email, password }) {
  const user = await userRepository.findByEmail(email);
  const passwordMatches = user ? await comparePassword(password, user.password_hash) : false;

  if (!user || !passwordMatches) throw new ApiError(401, "Invalid email or password");
  if (user.status === ACCOUNT_STATUS.PENDING_EMAIL_VERIFICATION) {
    throw new ApiError(403, "Email verification is required before signing in", [{ code: "EMAIL_NOT_VERIFIED" }]);
  }
  assertActive(user);

  const refresh = createRefreshCredentials();
  const {updatedUser, sessionId} = await prisma.$transaction(async (transaction) => {
    const currentUser = await userRepository.updateLastLogin(user.id, transaction);
    assertActive(currentUser);
    if (currentUser.password_hash !== user.password_hash) throw new ApiError(401, "Please sign in again");
    const session = await refreshTokenRepository.create(
      { userId: user.id, tokenHash: refresh.tokenHash, expiresAt: refresh.expiresAt },
      transaction,
    );
    return {updatedUser: currentUser, sessionId: session.id};
  });

  return {
    user: toPublicUser(updatedUser),
    accessToken: signAccessToken(updatedUser, sessionId),
    refreshToken: refresh.token,
  };
}

async function loginWithGoogle(credential) {
  if (!env.GOOGLE_CLIENT_ID) {
    throw new ApiError(503, "Google login is not configured on the server");
  }

  let payload;
  try {
    const ticket = await googleOAuthClient.verifyIdToken({
      idToken: credential,
      audience: env.GOOGLE_CLIENT_ID,
    });
    payload = ticket.getPayload();
  } catch {
    throw new ApiError(401, "Google credential is invalid or expired");
  }

  if (!payload?.sub || payload.email_verified !== true || !payload.email) {
    throw new ApiError(401, "Google account must have a verified email address");
  }

  const email = payload.email.trim().toLowerCase();
  let user = await userRepository.findByEmail(email);

  if (!user) {
    const generatedPassword = randomBytes(48).toString("base64url");
    const passwordHash = await hashPassword(generatedPassword);
    const fullName = (payload.name || email.split("@")[0]).trim().slice(0, 120) || email;

    try {
      user = await userRepository.create({
        full_name: fullName,
        email,
        password_hash: passwordHash,
        ...(typeof payload.picture === "string" ? { avatar_url: payload.picture } : {}),
        role: ROLE.USER,
        status: ACCOUNT_STATUS.ACTIVE,
        email_verified_at: new Date(),
      });
    } catch (error) {
      // Handle two first-time Google sign-ins racing to create the same email.
      if (error.code !== "P2002") throw error;
      user = await userRepository.findByEmail(email);
      if (!user) throw error;
    }
  }

  if (user.status === ACCOUNT_STATUS.PENDING_EMAIL_VERIFICATION || !user.email_verified_at) {
    const rotatedPasswordHash = user.status === ACCOUNT_STATUS.PENDING_EMAIL_VERIFICATION
      ? await hashPassword(randomBytes(48).toString("base64url"))
      : null;
    const now = new Date();
    user = await prisma.$transaction(async (transaction) => {
      const [current] = await transaction.$queryRaw`SELECT status, email_verified_at FROM users WHERE id = ${user.id}::uuid FOR UPDATE`;
      if (!current) throw new ApiError(401, "Please sign in again");
      if (current.status === ACCOUNT_STATUS.PENDING_EMAIL_VERIFICATION) {
        const nextHash = rotatedPasswordHash || await hashPassword(randomBytes(48).toString("base64url"));
        await transaction.email_verification_tokens.updateMany({
          where: { user_id: user.id, used_at: null },
          data: { used_at: now },
        });
        await transaction.password_reset_tokens.updateMany({
          where: { user_id: user.id, used_at: null },
          data: { used_at: now },
        });
        return transaction.users.update({
          where: { id: user.id },
          data: {
            email_verified_at: current.email_verified_at || now,
            status: ACCOUNT_STATUS.ACTIVE,
            password_hash: nextHash,
          },
        });
      }
      if (!current.email_verified_at) {
        return transaction.users.update({
          where: { id: user.id },
          data: { email_verified_at: now },
        });
      }
      return transaction.users.findUnique({ where: { id: user.id } });
    });
  }

  assertActive(user);
  const refresh = createRefreshCredentials();
  const {updatedUser, sessionId} = await prisma.$transaction(async (transaction) => {
    const currentUser = await userRepository.updateLastLogin(user.id, transaction);
    assertActive(currentUser);
    if (currentUser.password_hash !== user.password_hash) throw new ApiError(401, "Please sign in again");
    const session = await refreshTokenRepository.create(
      { userId: user.id, tokenHash: refresh.tokenHash, expiresAt: refresh.expiresAt },
      transaction,
    );
    return {updatedUser: currentUser, sessionId: session.id};
  });

  return {
    user: toPublicUser(updatedUser),
    accessToken: signAccessToken(updatedUser, sessionId),
    refreshToken: refresh.token,
  };
}

async function refresh(rawToken) {
  if (!rawToken) throw new ApiError(401, "Refresh token is required");

  const oldHash = hashToken(rawToken);
  const storedToken = await refreshTokenRepository.findActiveByHash(oldHash);
  if (!storedToken) throw new ApiError(401, "Invalid or expired refresh token");

  try {
    assertActive(storedToken.users);
  } catch (error) {
    await refreshTokenRepository.revokeByHash(oldHash);
    throw error;
  }

  const nextRefresh = createRefreshCredentials();

  await prisma.$transaction(async (transaction) => {
    // Rotate the secret atomically while retaining the session ID across tabs.
    const now = new Date();
    const rotated = await transaction.refresh_tokens.updateMany({
      where: { id: storedToken.id, token_hash: oldHash, revoked_at: null, expires_at: { gt: now } },
      data: { token_hash: nextRefresh.tokenHash, expires_at: nextRefresh.expiresAt },
    });
    if (rotated.count !== 1) throw new ApiError(401, "Invalid or expired refresh token");
    await transaction.refresh_tokens.create({
      data: { user_id: storedToken.user_id, token_hash: oldHash,
        expires_at: storedToken.expires_at, created_at: storedToken.created_at, revoked_at: now },
    });
  });

  return {
    accessToken: signAccessToken(storedToken.users, storedToken.id),
    refreshToken: nextRefresh.token,
  };
}

async function logout(rawToken) {
  if (rawToken) await refreshTokenRepository.revokeByHash(hashToken(rawToken));
}

async function logoutAll(userId) {
  await refreshTokenRepository.revokeAllForUser(userId);
}

async function getCurrentUser(userId) {
  const user = await userRepository.findPublicById(userId);
  if (!user) throw new ApiError(404, "User not found");
  return toPublicUser(user);
}

async function changePassword(userId, { currentPassword, newPassword }) {
  const user = await userRepository.findById(userId);
  if (!user) throw new ApiError(404, "User not found");

  if (!(await comparePassword(currentPassword, user.password_hash))) {
    throw new ApiError(400, "Current password is incorrect");
  }
  if (await comparePassword(newPassword, user.password_hash)) {
    throw new ApiError(400, "New password must be different from current password");
  }

  const passwordHash = await hashPassword(newPassword);
  await prisma.$transaction(async (transaction) => {
    if (!(await lockResetAccount(transaction, user))) throw new ApiError(409, "Please sign in again");
    await userRepository.updatePassword(userId, passwordHash, transaction);
    await transaction.password_reset_tokens.updateMany({
      where: { user_id: userId, used_at: null }, data: { used_at: new Date() },
    });
    await refreshTokenRepository.revokeAllForUser(userId, transaction);
  });
}

// Serialize issuance, verification and password changes, even before the first OTP exists.
async function lockResetAccount(tx, user) {
  const [current] = await tx.$queryRaw`SELECT status, email, password_hash FROM users
    WHERE id = ${user.id}::uuid FOR UPDATE`;
  return current?.status === ACCOUNT_STATUS.ACTIVE && current.email === user.email &&
    current.password_hash === user.password_hash;
}

async function requestPasswordReset(email) {
  const deliveryConfigured = emailService.isConfigured();
  if (!deliveryConfigured) return { deliveryConfigured: false, deliveryStatus: "request_received" };

  const user = await userRepository.findByEmail(email);
  if (!user || user.status !== ACCOUNT_STATUS.ACTIVE) return { deliveryConfigured: true, deliveryStatus: "request_received" };

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 10 * 60 * 1000);
  const tokenHash = createHmac("sha256", env.JWT_ACCESS_SECRET)
    .update(`${user.id}:${code}:${expiresAt.toISOString()}`)
    .digest("hex");
  const issued = await prisma.$transaction(async (transaction) => {
    if (!(await lockResetAccount(transaction, user))) return false;
    const recent = await transaction.password_reset_tokens.findFirst({
      where: { user_id: user.id, created_at: { gt: new Date(Date.now() - 60_000) } },
    });
    if (recent) return false;
    await transaction.password_reset_tokens.updateMany({
      where: { user_id: user.id, used_at: null },
      data: { used_at: now },
    });
    await transaction.password_reset_tokens.create({
      data: { user_id: user.id, token_hash: tokenHash, expires_at: expiresAt },
    });
    return true;
  });
  if (!issued) return { deliveryConfigured: true, deliveryStatus: "request_received" };

  try {
    if (!await emailService.sendPasswordResetCodeEmail(user.email, code)) throw new Error("Delivery unavailable");
  } catch {
    // Do not reveal provider or account status through this public endpoint.
    logger.warn("Password reset email delivery failed");
    await prisma.password_reset_tokens.updateMany({
      where: { token_hash: tokenHash, used_at: null },
      data: { used_at: new Date() },
    }).catch(() => {});
  }
  return { deliveryConfigured: true, deliveryStatus: "request_received" };
}

async function requestEmailVerification(email) {
  return emailVerificationService.request(email);
}

async function verifyEmail(email, code) {
  const user = await emailVerificationService.verify(email, code);
  return { email: user.email, verified: true };
}

async function getValidResetToken(transaction, user, code) {
  if (!(await lockResetAccount(transaction, user))) return null;
  const userId = user.id;
  const now = new Date();
  const reset = await transaction.password_reset_tokens.findFirst({
    where: { user_id: userId, used_at: null, expires_at: { gt: now } },
    orderBy: { created_at: "desc" },
  });
  if (!reset || reset.attempt_count >= 5) return null;

  const expectedHash = createHmac("sha256", env.JWT_ACCESS_SECRET)
    .update(`${userId}:${code}:${reset.expires_at.toISOString()}`)
    .digest();
  const storedHash = Buffer.from(reset.token_hash, "hex");
  const isValid = storedHash.length === expectedHash.length && timingSafeEqual(storedHash, expectedHash);
  if (!isValid) {
    const attemptCount = reset.attempt_count + 1;
    await transaction.password_reset_tokens.updateMany({
      where: { id: reset.id, used_at: null, attempt_count: reset.attempt_count },
      data: {
        attempt_count: attemptCount,
        ...(attemptCount >= 5 ? { used_at: now } : {}),
      },
    });
    return null;
  }

  return reset;
}

async function verifyResetCode(email, code) {
  const user = await userRepository.findByEmail(email);
  if (!user) throw new ApiError(400, "Mã xác minh không hợp lệ hoặc đã hết hạn.");

  const reset = await prisma.$transaction((transaction) =>
    getValidResetToken(transaction, user, code),
  );
  if (!reset) throw new ApiError(400, "Mã xác minh không hợp lệ hoặc đã hết hạn.");
  return { valid: true };
}

async function resetPassword(email, code, newPassword) {
  const user = await userRepository.findByEmail(email);
  if (!user) throw new ApiError(400, "Mã xác minh không hợp lệ hoặc đã hết hạn.");

  const reset = await prisma.$transaction(async (transaction) => {
    const validToken = await getValidResetToken(transaction, user, code);
    if (!validToken) return false;
    if (await comparePassword(newPassword, user.password_hash)) {
      throw new ApiError(409, "Mật khẩu mới phải khác mật khẩu hiện tại.");
    }
    const passwordHash = await hashPassword(newPassword);
    const consumed = await transaction.password_reset_tokens.updateMany({
      where: { id: validToken.id, used_at: null, expires_at: { gt: new Date() }, attempt_count: { lt: 5 } },
      data: { used_at: new Date() },
    });
    if (consumed.count !== 1) return false;
    await transaction.password_reset_tokens.updateMany({
      where: { user_id: user.id, used_at: null }, data: { used_at: new Date() },
    });
    await userRepository.updatePassword(validToken.user_id, passwordHash, transaction);
    await refreshTokenRepository.revokeAllForUser(validToken.user_id, transaction);
    return true;
  });
  if (!reset) throw new ApiError(400, "Mã xác minh không hợp lệ hoặc đã hết hạn.");
}

module.exports = { register, login, loginWithGoogle, refresh, logout, logoutAll, getCurrentUser, changePassword, requestPasswordReset, verifyResetCode, resetPassword, requestEmailVerification, verifyEmail };
