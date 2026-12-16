import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import {
  ADMIN_ROLES,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  ROLES,
  RoleCode,
} from '@syi/shared';
import { env } from '../config/env.js';
import { randomToken, sha256 } from '../lib/crypto.js';
import { AppError, asyncHandler } from '../lib/errors.js';
import { sendMail } from '../lib/mailer.js';
import { prisma } from '../lib/prisma.js';
import { authLimiter } from '../middleware/rateLimit.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { notifyUser } from '../services/notification.service.js';
import { z } from 'zod';

export const authRouter = Router();

function signAccessToken(payload: { sub: string; sessionId: string; isAdminSession: boolean }) {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: payload.isAdminSession
      ? `${env.ADMIN_SESSION_TTL_MINUTES}m`
      : (env.JWT_ACCESS_TTL as jwt.SignOptions['expiresIn']),
  });
}

async function createSessionAndTokens(params: {
  userId: string;
  isAdminSession: boolean;
  req: Request;
  res: Response;
}) {
  const refreshSecret = randomToken(48);
  const ttlMs = params.isAdminSession
    ? env.ADMIN_SESSION_TTL_MINUTES * 60 * 1000
    : env.JWT_REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000;
  const expiresAt = new Date(Date.now() + ttlMs);

  const session = await prisma.refreshSession.create({
    data: {
      userId: params.userId,
      tokenHash: sha256(refreshSecret),
      userAgent: params.req.headers['user-agent']?.slice(0, 250) || null,
      ipAddress: params.req.ip || null,
      isAdmin: params.isAdminSession,
      expiresAt,
    },
  });

  const accessToken = signAccessToken({
    sub: params.userId,
    sessionId: session.id,
    isAdminSession: params.isAdminSession,
  });

  params.res.cookie('syi_refresh_token', `${session.id}.${refreshSecret}`, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.COOKIE_SECURE,
    expires: expiresAt,
    path: '/api/v1/auth',
  });

  return { accessToken, sessionId: session.id, expiresAt };
}

async function issueEmailVerification(userId: string, email: string, fullName: string) {
  const rawToken = randomToken(32);
  await prisma.authToken.create({
    data: {
      userId,
      type: 'EMAIL_VERIFICATION',
      tokenHash: sha256(rawToken),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    },
  });

  const verifyUrl = `${env.APP_URL}/verify-email?token=${rawToken}`;
  await sendMail({
    to: email,
    subject: 'Verify your Sell Your Idea account',
    html: `<div style="font-family:sans-serif;max-width:560px">
      <h2 style="color:#142B49">Welcome to Sell Your Idea, ${fullName}!</h2>
      <p>Click the button below to verify your email address and unlock selling & buying.</p>
      <p><a href="${verifyUrl}" style="display:inline-block;padding:12px 20px;background:#16A34A;color:#fff;text-decoration:none;border-radius:8px;font-weight:600">Verify Email</a></p>
      <p style="font-size:12px;color:#64748b">Or copy this link: ${verifyUrl}</p>
    </div>`,
  });

  return rawToken;
}

authRouter.post(
  '/register',
  authLimiter,
  validateBody(registerSchema),
  asyncHandler(async (req, res) => {
    const { email, password, fullName, username, country } = req.body;
    const normalizedEmail = email.toLowerCase();
    const normalizedUsername = username.toLowerCase();

    const existingEmail = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existingEmail) {
      throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists.');
    }

    const existingUsername = await prisma.userProfile.findUnique({
      where: { username: normalizedUsername },
    });
    if (existingUsername) {
      throw new AppError(409, 'USERNAME_EXISTS', 'That username is already taken.');
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const userRole = await prisma.role.findUnique({ where: { code: ROLES.USER } });
    if (!userRole) {
      throw new AppError(500, 'SYSTEM_NOT_SEEDED', 'Default user role is not initialized.');
    }

    const user = await prisma.user.create({
      data: {
        email: normalizedEmail,
        passwordHash,
        status: 'ACTIVE',
        canSell: true,
        profile: {
          create: {
            fullName,
            username: normalizedUsername,
            country,
          },
        },
        sellerBalance: { create: {} },
        roles: {
          create: { roleId: userRole.id },
        },
      },
      include: {
        profile: true,
        roles: { include: { role: true } },
      },
    });

    const devVerifyToken = await issueEmailVerification(user.id, user.email, fullName);
    await notifyUser({
      userId: user.id,
      type: 'REGISTRATION',
      title: 'Welcome to Sell Your Idea',
      message: 'Your account is active. Verify your email to publish ideas and complete purchases.',
      link: '/account',
    });

    const tokens = await createSessionAndTokens({
      userId: user.id,
      isAdminSession: false,
      req,
      res,
    });

    res.status(201).json({
      success: true,
      data: {
        accessToken: tokens.accessToken,
        user: {
          id: user.id,
          email: user.email,
          emailVerified: Boolean(user.emailVerifiedAt),
          canSell: user.canSell,
          roles: user.roles.map((r) => r.role.code),
          profile: user.profile,
        },
        ...(env.NODE_ENV !== 'production' ? { devVerifyToken } : {}),
      },
    });
  })
);

authRouter.post(
  '/verify-email',
  authLimiter,
  validateBody(z.object({ token: z.string().min(16) })),
  asyncHandler(async (req, res) => {
    const tokenHash = sha256(req.body.token);
    const record = await prisma.authToken.findUnique({ where: { tokenHash } });

    if (!record || record.type !== 'EMAIL_VERIFICATION' || record.usedAt || record.expiresAt < new Date()) {
      throw new AppError(400, 'INVALID_TOKEN', 'Verification link is invalid or has expired.');
    }

    await prisma.$transaction([
      prisma.authToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
      prisma.user.update({ where: { id: record.userId }, data: { emailVerifiedAt: new Date() } }),
    ]);

    await notifyUser({
      userId: record.userId,
      type: 'EMAIL_VERIFIED',
      title: 'Email Verified',
      message: 'Your email address has been verified.',
      link: '/account',
    });

    res.json({ success: true, message: 'Email verified successfully.' });
  })
);

authRouter.post(
  '/resend-verification',
  authLimiter,
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({
      where: { id: req.auth!.id },
      include: { profile: true },
    });
    if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    if (user.emailVerifiedAt) {
      res.json({ success: true, message: 'Email is already verified.' });
      return;
    }

    const devVerifyToken = await issueEmailVerification(
      user.id,
      user.email,
      user.profile?.fullName || 'Creator'
    );
    res.json({
      success: true,
      message: 'Verification email sent.',
      ...(env.NODE_ENV !== 'production' ? { devVerifyToken } : {}),
    });
  })
);

authRouter.post(
  '/login',
  authLimiter,
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      include: {
        profile: true,
        roles: { include: { role: true } },
      },
    });

    if (!user || user.deletedAt) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }
    if (user.status !== 'ACTIVE') {
      throw new AppError(403, 'ACCOUNT_SUSPENDED', 'Your account is suspended. Contact support.');
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const tokens = await createSessionAndTokens({
      userId: user.id,
      isAdminSession: false,
      req,
      res,
    });

    res.json({
      success: true,
      data: {
        accessToken: tokens.accessToken,
        user: {
          id: user.id,
          email: user.email,
          emailVerified: Boolean(user.emailVerifiedAt),
          canSell: user.canSell,
          roles: user.roles.map((r) => r.role.code),
          profile: user.profile,
        },
      },
    });
  })
);

authRouter.post(
  '/admin-login',
  authLimiter,
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      include: {
        profile: true,
        roles: { include: { role: { include: { permissions: true } } } },
        employeeAccount: true,
      },
    });

    if (!user || user.deletedAt || user.status !== 'ACTIVE') {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid administrator credentials.');
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid administrator credentials.');
    }

    const roleCodes = user.roles.map((r) => r.role.code as RoleCode);
    const hasAdminRole = roleCodes.some((r) => ADMIN_ROLES.includes(r));
    if (!hasAdminRole) {
      throw new AppError(403, 'ADMIN_FORBIDDEN', 'This account does not have administrator access.');
    }

    if (user.employeeAccount && user.employeeAccount.revokedAt) {
      throw new AppError(403, 'ACCESS_REVOKED', 'Your employee admin access has been revoked.');
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    await prisma.adminAuditLog.create({
      data: {
        actorId: user.id,
        action: 'ADMIN_LOGIN',
        resourceType: 'AUTH_SESSION',
        ipAddress: req.ip || null,
      },
    });

    const tokens = await createSessionAndTokens({
      userId: user.id,
      isAdminSession: true,
      req,
      res,
    });

    const permissions = new Set<string>();
    for (const ur of user.roles) {
      for (const perm of ur.role.permissions) permissions.add(perm.code);
    }
    if (user.employeeAccount && Array.isArray(user.employeeAccount.permissions)) {
      permissions.clear();
      for (const p of user.employeeAccount.permissions) {
        if (typeof p === 'string') permissions.add(p);
      }
    }

    res.json({
      success: true,
      data: {
        accessToken: tokens.accessToken,
        expiresAt: tokens.expiresAt,
        user: {
          id: user.id,
          email: user.email,
          roles: roleCodes,
          permissions: Array.from(permissions),
          isAdminSession: true,
          profile: user.profile,
        },
      },
    });
  })
);

authRouter.post(
  '/refresh',
  asyncHandler(async (req, res) => {
    const rawCookie = req.cookies?.syi_refresh_token;
    if (!rawCookie || typeof rawCookie !== 'string' || !rawCookie.includes('.')) {
      throw new AppError(401, 'NO_REFRESH_TOKEN', 'Refresh token missing.');
    }

    const [sessionId, secret] = rawCookie.split('.');
    const session = await prisma.refreshSession.findUnique({
      where: { id: sessionId },
      include: { user: { select: { id: true, status: true, deletedAt: true } } },
    });

    if (
      !session ||
      session.revokedAt ||
      session.expiresAt < new Date() ||
      session.tokenHash !== sha256(secret) ||
      session.user.status !== 'ACTIVE' ||
      session.user.deletedAt
    ) {
      res.clearCookie('syi_refresh_token', { path: '/api/v1/auth' });
      throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Session expired or invalid.');
    }

    const newSecret = randomToken(48);
    await prisma.refreshSession.update({
      where: { id: session.id },
      data: { tokenHash: sha256(newSecret) },
    });

    const accessToken = signAccessToken({
      sub: session.userId,
      sessionId: session.id,
      isAdminSession: session.isAdmin,
    });

    res.cookie('syi_refresh_token', `${session.id}.${newSecret}`, {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.COOKIE_SECURE,
      expires: session.expiresAt,
      path: '/api/v1/auth',
    });

    res.json({ success: true, data: { accessToken } });
  })
);

authRouter.post(
  '/logout',
  asyncHandler(async (req, res) => {
    const rawCookie = req.cookies?.syi_refresh_token;
    if (rawCookie && typeof rawCookie === 'string' && rawCookie.includes('.')) {
      const [sessionId] = rawCookie.split('.');
      await prisma.refreshSession
        .update({ where: { id: sessionId }, data: { revokedAt: new Date() } })
        .catch(() => {});
    }
    res.clearCookie('syi_refresh_token', { path: '/api/v1/auth' });
    res.json({ success: true, message: 'Logged out successfully.' });
  })
);

authRouter.post(
  '/forgot-password',
  authLimiter,
  validateBody(forgotPasswordSchema),
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({ where: { email: req.body.email.toLowerCase() } });
    let devResetToken: string | undefined;

    if (user && !user.deletedAt) {
      const rawToken = randomToken(32);
      devResetToken = rawToken;
      await prisma.authToken.create({
        data: {
          userId: user.id,
          type: 'PASSWORD_RESET',
          tokenHash: sha256(rawToken),
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
      });
      const resetUrl = `${env.APP_URL}/reset-password?token=${rawToken}`;
      await sendMail({
        to: user.email,
        subject: 'Reset your Sell Your Idea password',
        html: `<p>Use the link below to reset your password (valid for 1 hour):</p>
               <p><a href="${resetUrl}">${resetUrl}</a></p>`,
      });
    }

    res.json({
      success: true,
      message: 'If an account matches that email, a password reset link has been sent.',
      ...(env.NODE_ENV !== 'production' && devResetToken ? { devResetToken } : {}),
    });
  })
);

authRouter.post(
  '/reset-password',
  authLimiter,
  validateBody(resetPasswordSchema),
  asyncHandler(async (req, res) => {
    const tokenHash = sha256(req.body.token);
    const record = await prisma.authToken.findUnique({ where: { tokenHash } });
    if (!record || record.type !== 'PASSWORD_RESET' || record.usedAt || record.expiresAt < new Date()) {
      throw new AppError(400, 'INVALID_TOKEN', 'Reset link is invalid or expired.');
    }

    const passwordHash = await bcrypt.hash(req.body.newPassword, 12);
    await prisma.$transaction([
      prisma.authToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
      prisma.user.update({ where: { id: record.userId }, data: { passwordHash } }),
      prisma.refreshSession.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    await notifyUser({
      userId: record.userId,
      type: 'SECURITY',
      title: 'Password Reset Completed',
      message: 'Your password was reset and active sessions were signed out.',
      sendEmail: true,
    });

    res.json({ success: true, message: 'Password has been reset. Please log in.' });
  })
);

authRouter.post(
  '/change-password',
  requireAuth,
  validateBody(
    z.object({
      currentPassword: z.string().min(1),
      newPassword: z.string().min(8).max(128),
    })
  ),
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUniqueOrThrow({ where: { id: req.auth!.id } });
    const valid = await bcrypt.compare(req.body.currentPassword, user.passwordHash);
    if (!valid) {
      throw new AppError(400, 'WRONG_PASSWORD', 'Current password is incorrect.');
    }
    const passwordHash = await bcrypt.hash(req.body.newPassword, 12);
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash } });
    await notifyUser({
      userId: user.id,
      type: 'SECURITY',
      title: 'Password Changed',
      message: 'Your account password was changed successfully.',
      sendEmail: true,
    });
    res.json({ success: true, message: 'Password updated.' });
  })
);

authRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: req.auth!.id },
      include: {
        profile: true,
      },
    });
    res.json({
      success: true,
      data: {
        id: user.id,
        email: user.email,
        emailVerified: Boolean(user.emailVerifiedAt),
        canSell: user.canSell,
        roles: req.auth!.roles,
        permissions: Array.from(req.auth!.permissions),
        isAdminSession: req.auth!.isAdminSession,
        createdAt: user.createdAt,
        profile: user.profile,
      },
    });
  })
);
