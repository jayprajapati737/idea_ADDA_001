import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { ADMIN_ROLES, PermissionCode, RoleCode, ROLES } from '@syi/shared';
import { env } from '../config/env.js';
import { AppError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';

export interface AuthUserContext {
  id: string;
  email: string;
  emailVerified: boolean;
  canSell: boolean;
  roles: RoleCode[];
  permissions: Set<string>;
  isAdminSession: boolean;
  sessionId: string;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthUserContext;
    }
  }
}

export interface JwtAccessPayload {
  sub: string;
  sessionId: string;
  isAdminSession?: boolean;
}

async function resolveUserContext(payload: JwtAccessPayload): Promise<AuthUserContext> {
  const session = await prisma.refreshSession.findUnique({
    where: { id: payload.sessionId },
    select: { id: true, revokedAt: true, expiresAt: true, isAdmin: true },
  });

  if (!session || session.revokedAt || session.expiresAt < new Date()) {
    throw new AppError(401, 'SESSION_EXPIRED', 'Your session has expired. Please sign in again.');
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    include: {
      roles: {
        include: {
          role: {
            include: { permissions: true },
          },
        },
      },
      employeeAccount: true,
    },
  });

  if (!user || user.deletedAt || user.status !== 'ACTIVE') {
    throw new AppError(403, 'ACCOUNT_INACTIVE', 'Account is suspended or inactive.');
  }

  const roles = user.roles.map((ur) => ur.role.code as RoleCode);
  const permissions = new Set<string>();

  for (const ur of user.roles) {
    for (const perm of ur.role.permissions) {
      permissions.add(perm.code);
    }
  }

  // If employee record exists and is revoked, strip non-USER permissions
  if (user.employeeAccount) {
    if (user.employeeAccount.revokedAt) {
      permissions.clear();
    } else if (Array.isArray(user.employeeAccount.permissions)) {
      permissions.clear();
      for (const p of user.employeeAccount.permissions) {
        if (typeof p === 'string') permissions.add(p);
      }
    }
  }

  return {
    id: user.id,
    email: user.email,
    emailVerified: Boolean(user.emailVerifiedAt),
    canSell: user.canSell,
    roles,
    permissions,
    isAdminSession: Boolean(payload.isAdminSession && session.isAdmin),
    sessionId: session.id,
  };
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  const cookieToken = req.cookies?.syi_access_token;
  return typeof cookieToken === 'string' && cookieToken.length > 0 ? cookieToken : null;
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
    }
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as JwtAccessPayload;
    req.auth = await resolveUserContext(decoded);
    next();
  } catch (err) {
    if (err instanceof AppError) return next(err);
    next(new AppError(401, 'INVALID_TOKEN', 'Invalid or expired authentication token.'));
  }
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const token = extractBearerToken(req);
    if (token) {
      const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as JwtAccessPayload;
      req.auth = await resolveUserContext(decoded);
    }
  } catch {
    // Ignore invalid optional tokens on public routes
  }
  next();
}

export function requireVerifiedEmail(req: Request, _res: Response, next: NextFunction) {
  if (!req.auth) {
    return next(new AppError(401, 'UNAUTHORIZED', 'Authentication required.'));
  }
  if (!req.auth.emailVerified) {
    return next(
      new AppError(403, 'EMAIL_NOT_VERIFIED', 'Please verify your email address to continue.')
    );
  }
  next();
}

export function requireAdminAccess(requiredPermission?: PermissionCode) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Admin authentication required.'));
    }

    const hasAdminRole = req.auth.roles.some((r) => ADMIN_ROLES.includes(r));
    if (!hasAdminRole || !req.auth.isAdminSession) {
      return next(
        new AppError(403, 'ADMIN_FORBIDDEN', 'Restricted administrator session required.')
      );
    }

    const isOwner = req.auth.roles.includes(ROLES.OWNER);
    if (requiredPermission && !isOwner && !req.auth.permissions.has(requiredPermission)) {
      return next(
        new AppError(
          403,
          'INSUFFICIENT_PERMISSIONS',
          `Missing required permission: ${requiredPermission}`
        )
      );
    }

    next();
  };
}

export function requireOwnerRole(req: Request, _res: Response, next: NextFunction) {
  if (!req.auth || !req.auth.isAdminSession || !req.auth.roles.includes(ROLES.OWNER)) {
    return next(new AppError(403, 'OWNER_ONLY', 'Only the platform owner can perform this action.'));
  }
  next();
}
