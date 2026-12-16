import { Router } from 'express';
import fs from 'node:fs';
import { AppError, asyncHandler } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { serializeJson } from '../lib/serialize.js';
import { getSignedMaterialDownloadUrl, verifyLocalSignedDownload } from '../lib/storage.js';
import { requireAuth } from '../middleware/auth.js';

export const deliveryRouter = Router();

deliveryRouter.get(
  '/purchases',
  requireAuth,
  asyncHandler(async (req, res) => {
    const entitlements = await prisma.purchaseEntitlement.findMany({
      where: { buyerId: req.auth!.id, status: 'ACTIVE' },
      include: {
        idea: {
          include: {
            category: true,
            seller: {
              select: {
                id: true,
                profile: { select: { fullName: true, username: true, avatarUrl: true } },
              },
            },
            files: {
              select: { id: true, originalName: true, mimeType: true, sizeBytes: true },
            },
          },
        },
        orderItem: {
          include: {
            order: {
              select: {
                id: true,
                orderNumber: true,
                completedAt: true,
                status: true,
              },
            },
            agreement: true,
          },
        },
        review: true,
      },
      orderBy: { deliveredAt: 'desc' },
    });

    res.json({ success: true, data: serializeJson(entitlements) });
  })
);

deliveryRouter.get(
  '/purchases/:entitlementId',
  requireAuth,
  asyncHandler(async (req, res) => {
    const entitlement = await prisma.purchaseEntitlement.findFirst({
      where: {
        id: String(req.params.entitlementId),
        buyerId: req.auth!.id,
        status: 'ACTIVE',
      },
      include: {
        idea: {
          include: {
            category: true,
            seller: {
              select: {
                id: true,
                profile: { select: { fullName: true, username: true, avatarUrl: true, country: true } },
              },
            },
            files: {
              select: { id: true, originalName: true, mimeType: true, sizeBytes: true, checksumSha256: true },
            },
          },
        },
        orderItem: {
          include: {
            order: {
              include: {
                payments: {
                  where: { status: 'SUCCESSFUL' },
                  select: { gatewayOrderId: true, gatewayPaymentId: true, method: true, paidAt: true },
                },
              },
            },
            agreement: true,
          },
        },
        downloadLogs: {
          orderBy: { downloadedAt: 'desc' },
          take: 20,
        },
        review: true,
      },
    });

    if (!entitlement) {
      throw new AppError(404, 'PURCHASE_NOT_FOUND', 'Purchased idea entitlement not found.');
    }

    res.json({ success: true, data: serializeJson(entitlement) });
  })
);

deliveryRouter.post(
  '/files/:fileId/signed-url',
  requireAuth,
  asyncHandler(async (req, res) => {
    const file = await prisma.ideaFile.findUnique({
      where: { id: String(req.params.fileId) },
      include: { idea: { select: { id: true, sellerId: true } } },
    });
    if (!file) throw new AppError(404, 'FILE_NOT_FOUND', 'Material file not found.');

    const isSeller = file.idea.sellerId === req.auth!.id;
    const entitlement = await prisma.purchaseEntitlement.findUnique({
      where: {
        buyerId_ideaId: {
          buyerId: req.auth!.id,
          ideaId: file.ideaId,
        },
      },
    });

    if (!isSeller && (!entitlement || entitlement.status !== 'ACTIVE')) {
      throw new AppError(
        403,
        'ENTITLEMENT_REQUIRED',
        'You must purchase this idea before accessing its protected files.'
      );
    }

    const signed = await getSignedMaterialDownloadUrl({
      storageKey: file.storageKey,
      originalName: file.originalName,
      buyerId: req.auth!.id,
    });

    if (entitlement) {
      await prisma.downloadLog.create({
        data: {
          entitlementId: entitlement.id,
          ideaFileId: file.id,
          buyerId: req.auth!.id,
          ipAddress: req.ip || null,
          userAgent: req.headers['user-agent']?.slice(0, 250) || null,
        },
      });
    }

    res.json({
      success: true,
      data: {
        fileId: file.id,
        originalName: file.originalName,
        url: signed.url,
        expiresAt: signed.expiresAt,
      },
    });
  })
);

deliveryRouter.get(
  '/signed-download',
  asyncHandler(async (req, res) => {
    const key = String(req.query.key || '');
    const buyerId = String(req.query.buyerId || '');
    const exp = String(req.query.exp || '');
    const sig = String(req.query.sig || '');
    const name = String(req.query.name || 'material');

    const localPath = verifyLocalSignedDownload({
      storageKey: key,
      buyerId,
      exp,
      sig,
    });

    // Re-verify purchase entitlement or ownership at download time
    const file = await prisma.ideaFile.findUnique({
      where: { storageKey: key },
      include: { idea: { select: { sellerId: true } } },
    });
    if (!file) throw new AppError(404, 'FILE_NOT_FOUND', 'File does not exist.');

    if (file.idea.sellerId !== buyerId) {
      const entitlement = await prisma.purchaseEntitlement.findUnique({
        where: { buyerId_ideaId: { buyerId, ideaId: file.ideaId } },
      });
      if (!entitlement || entitlement.status !== 'ACTIVE') {
        throw new AppError(403, 'ENTITLEMENT_REVOKED', 'Purchase entitlement is not active.');
      }
    }

    if (!fs.existsSync(localPath)) {
      throw new AppError(404, 'FILE_MISSING', 'Stored file could not be located.');
    }

    res.download(localPath, name);
  })
);
