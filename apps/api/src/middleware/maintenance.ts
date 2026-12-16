import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { prisma } from '../lib/prisma.js';

let cachedStatus: {
  maintenanceMode: boolean;
  announcementBanner: string | null;
  fetchedAt: number;
} | null = null;

export function invalidatePlatformStatusCache(): void {
  cachedStatus = null;
}

export async function getPlatformStatus(): Promise<{
  maintenanceMode: boolean;
  announcementBanner: string | null;
}> {
  const now = Date.now();
  if (cachedStatus && now - cachedStatus.fetchedAt < 3000) {
    return {
      maintenanceMode: cachedStatus.maintenanceMode,
      announcementBanner: cachedStatus.announcementBanner,
    };
  }

  try {
    const queryPromise = prisma.platformSetting.findUnique({
      where: { id: 'default' },
      select: { maintenanceMode: true, announcementBanner: true },
    });
    const timeoutPromise = new Promise<null>((resolve) => setTimeout(() => resolve(null), 500));
    const settings = await Promise.race([queryPromise, timeoutPromise]);

    cachedStatus = {
      maintenanceMode: Boolean(settings?.maintenanceMode),
      announcementBanner: settings?.announcementBanner ?? null,
      fetchedAt: now,
    };
  } catch {
    cachedStatus = {
      maintenanceMode: false,
      announcementBanner: null,
      fetchedAt: now,
    };
  }

  return {
    maintenanceMode: cachedStatus.maintenanceMode,
    announcementBanner: cachedStatus.announcementBanner,
  };
}

const BYPASS_PATHS = new Set([
  '/health',
  '/platform-status',
  '/auth/admin-login',
  '/auth/me',
  '/auth/refresh',
  '/auth/logout',
  '/webhooks/razorpay',
]);

function hasValidAdminToken(req: Request): boolean {
  const header = req.headers.authorization;
  const bearer = header && header.startsWith('Bearer ') ? header.slice(7).trim() : null;
  const token = bearer || req.cookies?.syi_access_token;
  if (!token || typeof token !== 'string') return false;
  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as { isAdminSession?: boolean };
    return Boolean(decoded?.isAdminSession);
  } catch {
    return false;
  }
}

export async function maintenanceGuard(req: Request, res: Response, next: NextFunction) {
  try {
    if (req.path.startsWith('/admin') || BYPASS_PATHS.has(req.path)) {
      return next();
    }

    const status = await getPlatformStatus();
    if (!status.maintenanceMode) {
      return next();
    }

    if (hasValidAdminToken(req)) {
      return next();
    }

    res.status(503).json({
      success: false,
      error: {
        code: 'MAINTENANCE_MODE',
        message: 'Sell Your Idea is currently undergoing scheduled maintenance. Please check back shortly.',
      },
    });
  } catch (err) {
    next(err);
  }
}
