
import type { Request, Response } from "express";
import { User } from "../models/index.js";
import { ApiError } from "../utils/ApiError.js";
import { randomToken, sha256 } from "../utils/crypto.js";
import { timingSafeEqual } from "node:crypto";
import { env, isProd } from "../config/env.js";
import { logger } from "../utils/logger.js";

import {
  REFRESH_COOKIE,
  clearAuthCookies,
  hashPassword,
  setAuthCookies,
  verifyPassword,
  verifyRefresh,
} from "../services/auth.service.js";

import {
  sendMail,
  emailConfigured,
} from "../services/email.service.js";

import {
  resetEmail,
  verifyEmail,
} from "../services/email.templates.js";

const publicUser = (u: {
  _id: unknown;
  name: string;
  email: string;
  role: string;
  emailVerified: boolean;
}) => ({
  id: String(u._id),
  name: u.name,
  email: u.email,
  role: u.role,
  emailVerified: u.emailVerified,
});

// Generate and send verification email
async function issueVerification(user: {
  _id: unknown;
  name: string;
  email: string;
}) {
  const token = randomToken(32);

  await User.updateOne(
    { _id: user._id },
    {
      emailVerificationTokenHash: sha256(token),
      emailVerificationExpires: new Date(
        Date.now() + 24 * 3600_000
      ),
    }
  );

  const verificationUrl =
    `${env.CLIENT_URL}/verify-email?token=${token}`;

  const mail = verifyEmail(user.name, verificationUrl);

  if (!emailConfigured() && !isProd) {
    logger.info("DEV EMAIL - Verification link generated", {
      recipient: user.email,
      subject: mail.subject,
    });

    console.log("\n========== CYANTRA VERIFICATION EMAIL ==========");
    console.log("To:", user.email);
    console.log("Subject:", mail.subject);
    console.log("Verification URL:", verificationUrl);
    console.log("================================================\n");

    return;
  }

  const result = await sendMail(
    user.email,
    mail,
    { devConsole: true }
  );

  logger.info("Verification email sent", {
    recipient: user.email,
    emailId: result.id,
  });
}

// Admin signup code validation
function adminCodeValid(
  supplied: string | undefined
): boolean {
  if (!env.ADMIN_SIGNUP_CODE || !supplied) {
    return false;
  }

  return timingSafeEqual(
    Buffer.from(sha256(supplied.trim())),
    Buffer.from(sha256(env.ADMIN_SIGNUP_CODE))
  );
}

// Register
export async function register(
  req: Request,
  res: Response
) {
  const {
    name,
    email,
    password,
    accountType,
    adminCode,
  } = req.body;

  if (accountType === "admin") {
    if (!env.ADMIN_SIGNUP_CODE) {
      throw ApiError.forbidden(
        "Admin sign-up is turned off on this server."
      );
    }

    if (!adminCodeValid(adminCode)) {
      if (!isProd) {
        logger.warn("admin sign-up code mismatch", {
          suppliedLength: (adminCode ?? "").length,
          expectedLength: env.ADMIN_SIGNUP_CODE?.length,
        });
      }

      throw new ApiError(
        403,
        "That admin registration code is not correct."
      );
    }
  }

  const exists = await User.exists({ email });

  if (exists) {
    throw new ApiError(
      409,
      "An account with this email already exists. Please log in or request a new verification email."
    );
  }

  try {
    const user = await User.create({
      name,
      email,
      passwordHash: await hashPassword(password),
      ...(accountType === "admin"
        ? { role: "admin" }
        : {}),
    });

    if (accountType === "admin") {
      logger.warn("ADMIN account created via sign-up code", {
        email,
      });
    }

    await issueVerification(user).catch((error) => {
      logger.error("verification email failed", {
        error: String(error),
      });
    });
  } catch (error) {
    if (
      (error as { code?: number }).code === 11000
    ) {
      throw new ApiError(
        409,
        "An account with this email already exists."
      );
    }

    throw error;
  }

  // IMPORTANT: Do not create an authentication session here.
  res.status(201).json({ ok: true });
}

// Login
const loginAs = (requiredRole?: "admin") =>
  async (req: Request, res: Response) => {
    const { email, password } = req.body;

    const user = await User.findOne({ email }).select(
      "+passwordHash +tokenVersion name email role status emailVerified"
    );

    const ok = await verifyPassword(
      password,
      user?.passwordHash
    );

    if (
      !user ||
      !ok ||
      (requiredRole && user.role !== requiredRole)
    ) {
      throw new ApiError(
        401,
        "Incorrect email or password."
      );
    }

    if (user.status !== "active") {
      throw ApiError.forbidden(
        "This account is suspended. Please contact support."
      );
    }

    // Mandatory email verification
    if (!user.emailVerified) {
      throw new ApiError(
        403,
        "Please verify your email address before logging in. Check your inbox for the verification link."
      );
    }

    await User.updateOne(
      { _id: user._id },
      { lastLoginAt: new Date() }
    );

    setAuthCookies(res, {
      id: String(user._id),
      role: user.role,
      tokenVersion: user.tokenVersion,
    });

    res.json({ user: publicUser(user) });
  };

export const login = loginAs();
export const adminLogin = loginAs("admin");

// Refresh session
export async function refresh(
  req: Request,
  res: Response
) {
  const token = req.cookies?.[REFRESH_COOKIE];

  const claims =
    typeof token === "string"
      ? verifyRefresh(token)
      : null;

  if (!claims) {
    clearAuthCookies(res);
    throw ApiError.unauthorized();
  }

  const user = await User.findById(claims.sub).select(
    "+tokenVersion name email role status emailVerified"
  );

  // Do not restore sessions for unverified accounts
  if (
    !user ||
    user.status !== "active" ||
    !user.emailVerified ||
    user.tokenVersion !== claims.v
  ) {
    clearAuthCookies(res);
    throw ApiError.unauthorized();
  }

  setAuthCookies(res, {
    id: String(user._id),
    role: user.role,
    tokenVersion: user.tokenVersion,
  });

  res.json({ user: publicUser(user) });
}

// Logout
export async function logout(
  req: Request,
  res: Response
) {
  const token = req.cookies?.[REFRESH_COOKIE];

  const claims =
    typeof token === "string"
      ? verifyRefresh(token)
      : null;

  if (
    claims &&
    req.body?.everywhere === true
  ) {
    await User.updateOne(
      { _id: claims.sub },
      { $inc: { tokenVersion: 1 } }
    );
  }

  clearAuthCookies(res);
  res.json({ ok: true });
}

// Current user
export async function me(
  req: Request,
  res: Response
) {
  res.json({
    user: req.user
      ? {
          id: req.user.id,
          name: req.user.name,
          email: req.user.email,
          role: req.user.role,
          emailVerified: req.user.emailVerified,
        }
      : null,
  });
}

// Verify email token
export async function verifyEmailToken(
  req: Request,
  res: Response
) {
  const hash = sha256(req.body.token);

  const user = await User.findOneAndUpdate(
    {
      emailVerificationTokenHash: hash,
      emailVerificationExpires: {
        $gt: new Date(),
      },
    },
    {
      emailVerified: true,
      $unset: {
        emailVerificationTokenHash: 1,
        emailVerificationExpires: 1,
      },
    }
  );

  if (!user) {
    throw ApiError.badRequest(
      "This verification link is invalid or has expired."
    );
  }

  res.json({ ok: true });
}

// Resend verification
export async function resendVerification(
  req: Request,
  res: Response
) {
  const user = await User.findById(req.user!.id);

  if (user && !user.emailVerified) {
    await issueVerification(user);
  }

  res.json({ ok: true });
}

// Forgot password
export async function forgotPassword(
  req: Request,
  res: Response
) {
  const user = await User.findOne({
    email: req.body.email,
    status: "active",
  });

  if (user) {
    const token = randomToken(32);

    await User.updateOne(
      { _id: user._id },
      {
        passwordResetTokenHash: sha256(token),
        passwordResetExpires: new Date(
          Date.now() + 3600_000
        ),
      }
    );

    await sendMail(
      user.email,
      resetEmail(
        user.name,
        `${env.CLIENT_URL}/reset-password?token=${token}`
      ),
      { devConsole: true }
    ).catch((error) => {
      logger.error("reset email failed", {
        error: String(error),
      });
    });
  }

  res.json({ ok: true });
}

// Reset password
export async function resetPassword(
  req: Request,
  res: Response
) {
  const user = await User.findOneAndUpdate(
    {
      passwordResetTokenHash: sha256(req.body.token),
      passwordResetExpires: {
        $gt: new Date(),
      },
    },
    {
      passwordHash: await hashPassword(req.body.password),
      $unset: {
        passwordResetTokenHash: 1,
        passwordResetExpires: 1,
      },
      $inc: { tokenVersion: 1 },
    }
  );

  if (!user) {
    throw ApiError.badRequest(
      "This reset link is invalid or has expired."
    );
  }

  clearAuthCookies(res);
  res.json({ ok: true });
}

// Change password
export async function changePassword(
  req: Request,
  res: Response
) {
  const user = await User.findById(
    req.user!.id
  ).select("+passwordHash +tokenVersion");

  if (
    !user ||
    !(await verifyPassword(
      req.body.currentPassword,
      user.passwordHash
    ))
  ) {
    throw new ApiError(
      400,
      "Your current password is incorrect."
    );
  }

  user.passwordHash = await hashPassword(
    req.body.newPassword
  );

  user.tokenVersion += 1;

  await user.save();

  setAuthCookies(res, {
    id: String(user._id),
    role: user.role,
    tokenVersion: user.tokenVersion,
  });

  res.json({ ok: true });
}
