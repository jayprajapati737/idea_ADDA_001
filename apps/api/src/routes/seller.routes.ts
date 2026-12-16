import { Router, NextFunction, Request, Response } from 'express';
import multer from 'multer';
import path from 'node:path';
import {
  ALLOWED_COVER_MIME_TYPES,
  ALLOWED_MATERIAL_EXTENSIONS,
  ALLOWED_MATERIAL_MIME_TYPES,
  calculateCommission,
  createIdeaSchema,
  DEFAULT_COMMISSION_BPS,
  draftIdeaSchema,
  MAX_COVER_IMAGE_BYTES,
  MAX_FILES_PER_IDEA,
  MAX_MATERIAL_FILE_BYTES,
  updateIdeaSchema,
} from '@syi/shared';
import { randomToken } from '../lib/crypto.js';
import { AppError, asyncHandler } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { sanitizeRichHtml } from '../lib/sanitize.js';
import { serializeJson } from '../lib/serialize.js';
import {
  deletePrivateMaterial,
  scanFileBuffer,
  uploadPrivateMaterial,
  uploadPublicCover,
} from '../lib/storage.js';
import { requireAuth, requireVerifiedEmail } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { notifyUser } from '../services/notification.service.js';

export const sellerRouter = Router();
sellerRouter.use(requireAuth);

const coverUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_COVER_IMAGE_BYTES },
});

const materialUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_MATERIAL_FILE_BYTES },
});

function runMulter(
  middleware: (req: Request, res: Response, cb: (err?: unknown) => void) => void
) {
  return (req: Request, res: Response, next: NextFunction) => {
    middleware(req, res, (err: unknown) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return next(
            new AppError(400, 'FILE_TOO_LARGE', 'Uploaded file exceeds the maximum allowed size.')
          );
        }
        return next(new AppError(400, 'UPLOAD_ERROR', err.message));
      }
      if (err) return next(err);
      next();
    });
  };
}

function slugifyTitle(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return `${base || 'idea'}-${randomToken(3)}`;
}

async function getEffectiveCommissionBps(sellerId: string): Promise<number> {
  const [balance, settings] = await Promise.all([
    prisma.sellerBalance.findUnique({ where: { sellerId } }),
    prisma.platformSetting.findUnique({ where: { id: 'default' } }),
  ]);
  return balance?.customCommissionBps ?? settings?.defaultCommissionBps ?? DEFAULT_COMMISSION_BPS;
}

sellerRouter.get(
  '/dashboard',
  asyncHandler(async (req, res) => {
    const sellerId = req.auth!.id;
    const [ideas, balance, commissionBps, recentSales, reviews, sellerUser, completedSalesCount] = await Promise.all([
      prisma.idea.findMany({
        where: { sellerId, deletedAt: null },
        select: { id: true, status: true, salesCount: true, viewCount: true },
      }),
      prisma.sellerBalance.upsert({
        where: { sellerId },
        update: {},
        create: { sellerId },
      }),
      getEffectiveCommissionBps(sellerId),
      prisma.orderItem.findMany({
        where: { sellerId, order: { status: 'COMPLETED' } },
        include: {
          order: { select: { orderNumber: true, completedAt: true, status: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
      prisma.review.findMany({
        where: { idea: { sellerId } },
        include: {
          idea: { select: { id: true, title: true, slug: true } },
          buyer: { select: { profile: { select: { fullName: true, username: true } } } },
        },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
      prisma.user.findUnique({
        where: { id: sellerId },
        select: {
          isVerifiedSeller: true,
          verifiedSellerAt: true,
          autoListStatus: true,
          autoListApprovedAt: true,
        },
      }),
      prisma.orderItem.count({
        where: { sellerId, order: { status: 'COMPLETED' } },
      }),
    ]);

    const statusCounts = ideas.reduce<Record<string, number>>((acc, i) => {
      acc[i.status] = (acc[i.status] || 0) + 1;
      return acc;
    }, {});

    res.json({
      success: true,
      data: serializeJson({
        commissionBps,
        totalIdeas: ideas.length,
        statusCounts,
        totalSalesCount: ideas.reduce((sum, i) => sum + i.salesCount, 0),
        totalViews: ideas.reduce((sum, i) => sum + i.viewCount, 0),
        sellerTrust: {
          completedSales: completedSalesCount,
          threshold: 25,
          isVerifiedSeller: sellerUser?.isVerifiedSeller ?? false,
          verifiedSellerAt: sellerUser?.verifiedSellerAt ?? null,
          autoListStatus: sellerUser?.autoListStatus ?? 'NONE',
          autoListApprovedAt: sellerUser?.autoListApprovedAt ?? null,
        },
        wallet: balance,
        recentSales,
        recentReviews: reviews,
      }),
    });
  })
);

sellerRouter.get(
  '/ideas',
  asyncHandler(async (req, res) => {
    const ideas = await prisma.idea.findMany({
      where: { sellerId: req.auth!.id, deletedAt: null },
      include: {
        category: true,
        license: true,
        files: {
          select: { id: true, originalName: true, mimeType: true, sizeBytes: true, scanStatus: true },
        },
        _count: { select: { orderItems: true, reviews: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });
    res.json({ success: true, data: serializeJson(ideas) });
  })
);

sellerRouter.get(
  '/ideas/:id',
  asyncHandler(async (req, res) => {
    const idea = await prisma.idea.findFirst({
      where: { id: String(req.params.id), sellerId: req.auth!.id, deletedAt: null },
      include: {
        category: true,
        license: true,
        files: true,
      },
    });
    if (!idea) throw new AppError(404, 'IDEA_NOT_FOUND', 'Idea not found.');
    const commissionBps = await getEffectiveCommissionBps(req.auth!.id);
    res.json({
      success: true,
      data: {
        ...idea,
        earningsPreview: calculateCommission(idea.pricePaise, commissionBps),
      },
    });
  })
);

sellerRouter.post(
  '/ideas',
  requireVerifiedEmail,
  validateBody(draftIdeaSchema),
  asyncHandler(async (req, res) => {
    if (!req.auth!.canSell) {
      throw new AppError(403, 'SELLING_DISABLED', 'Seller permissions are restricted for this account.');
    }

    const body = req.body;
    const category = await prisma.category.findUnique({ where: { id: body.categoryId } });
    if (!category || !category.isActive) {
      throw new AppError(400, 'INVALID_CATEGORY', 'Selected category is invalid or inactive.');
    }

    const commissionBps = await getEffectiveCommissionBps(req.auth!.id);
    const idea = await prisma.idea.create({
      data: {
        sellerId: req.auth!.id,
        categoryId: body.categoryId,
        slug: slugifyTitle(body.title),
        title: body.title,
        shortIntro: body.shortIntro || '',
        coverImageUrl: body.coverImageUrl || null,
        descriptionHtml: sanitizeRichHtml(body.descriptionHtml || ''),
        problemSolved: body.problemSolved || '',
        howItWorks: body.howItWorks || '',
        potentialApps: body.potentialApps || '',
        benefits: body.benefits || '',
        pricePaise: body.pricePaise,
        textDeliverableComplete: Boolean(body.textDeliverableComplete),
        status: 'DRAFT',
        license: {
          create: {
            licenseType: body.license?.licenseType || 'NON_EXCLUSIVE',
            commercialUse: body.license?.commercialUse ?? true,
            resaleAllowed: body.license?.resaleAllowed ?? false,
            redistributionAllowed: body.license?.redistributionAllowed ?? false,
            deliverablesSummary: body.license?.deliverablesSummary || '',
            additionalTerms: body.license?.additionalTerms || null,
            rightsConfirmed: Boolean(body.license?.rightsConfirmed),
            version: 1,
          },
        },
      },
      include: { category: true, license: true, files: true },
    });

    res.status(201).json({
      success: true,
      data: {
        ...idea,
        earningsPreview: calculateCommission(idea.pricePaise, commissionBps),
      },
    });
  })
);

sellerRouter.patch(
  '/ideas/:id',
  requireVerifiedEmail,
  validateBody(updateIdeaSchema),
  asyncHandler(async (req, res) => {
    const existing = await prisma.idea.findFirst({
      where: { id: String(req.params.id), sellerId: req.auth!.id, deletedAt: null },
      include: { license: true },
    });
    if (!existing) throw new AppError(404, 'IDEA_NOT_FOUND', 'Idea not found.');
    if (existing.isExclusiveSold) {
      throw new AppError(
        409,
        'EXCLUSIVE_SOLD_LOCKED',
        'This idea was sold with Exclusive Rights and cannot be altered.'
      );
    }

    const body = req.body;
    const updated = await prisma.idea.update({
      where: { id: existing.id },
      data: {
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(body.categoryId !== undefined ? { categoryId: body.categoryId } : {}),
        ...(body.shortIntro !== undefined ? { shortIntro: body.shortIntro } : {}),
        ...(body.coverImageUrl !== undefined ? { coverImageUrl: body.coverImageUrl || null } : {}),
        ...(body.descriptionHtml !== undefined
          ? { descriptionHtml: sanitizeRichHtml(body.descriptionHtml) }
          : {}),
        ...(body.problemSolved !== undefined ? { problemSolved: body.problemSolved } : {}),
        ...(body.howItWorks !== undefined ? { howItWorks: body.howItWorks } : {}),
        ...(body.potentialApps !== undefined ? { potentialApps: body.potentialApps } : {}),
        ...(body.benefits !== undefined ? { benefits: body.benefits } : {}),
        ...(body.pricePaise !== undefined ? { pricePaise: body.pricePaise } : {}),
        ...(body.textDeliverableComplete !== undefined
          ? { textDeliverableComplete: body.textDeliverableComplete }
          : {}),
        ...(body.status === 'ARCHIVED' || body.status === 'DRAFT' ? { status: body.status } : {}),
      },
      include: { category: true, license: true, files: true },
    });

    if (body.license && existing.license) {
      await prisma.ideaLicense.update({
        where: { id: existing.license.id },
        data: {
          ...(body.license.licenseType ? { licenseType: body.license.licenseType } : {}),
          ...(body.license.commercialUse !== undefined
            ? { commercialUse: body.license.commercialUse }
            : {}),
          ...(body.license.resaleAllowed !== undefined
            ? { resaleAllowed: body.license.resaleAllowed }
            : {}),
          ...(body.license.redistributionAllowed !== undefined
            ? { redistributionAllowed: body.license.redistributionAllowed }
            : {}),
          ...(body.license.deliverablesSummary !== undefined
            ? { deliverablesSummary: body.license.deliverablesSummary }
            : {}),
          ...(body.license.additionalTerms !== undefined
            ? { additionalTerms: body.license.additionalTerms }
            : {}),
          ...(body.license.rightsConfirmed !== undefined
            ? { rightsConfirmed: body.license.rightsConfirmed }
            : {}),
          // Bump license version; completed purchases preserve their own PurchaseAgreement snapshot
          version: { increment: 1 },
        },
      });
    }

    res.json({ success: true, data: updated });
  })
);

sellerRouter.post(
  '/ideas/:id/cover',
  requireVerifiedEmail,
  runMulter(coverUpload.single('cover')),
  asyncHandler(async (req, res) => {
    const idea = await prisma.idea.findFirst({
      where: { id: String(req.params.id), sellerId: req.auth!.id, deletedAt: null },
    });
    if (!idea) throw new AppError(404, 'IDEA_NOT_FOUND', 'Idea not found.');
    if (!req.file) throw new AppError(400, 'FILE_REQUIRED', 'Cover image file is required.');
    if (!ALLOWED_COVER_MIME_TYPES.has(req.file.mimetype)) {
      throw new AppError(400, 'INVALID_IMAGE_TYPE', 'Cover image must be JPEG, PNG, or WebP.');
    }

    const scan = scanFileBuffer(req.file.buffer, req.file.mimetype);
    if (!scan.clean) {
      throw new AppError(400, 'MALWARE_BLOCKED', scan.reason || 'File failed security scan.');
    }

    const ext = path.extname(req.file.originalname).toLowerCase() || '.jpg';
    const key = `covers/${idea.id}/${Date.now()}-${randomToken(6)}${ext}`;
    const coverImageUrl = await uploadPublicCover(key, req.file.buffer, req.file.mimetype);

    const updated = await prisma.idea.update({
      where: { id: idea.id },
      data: { coverImageUrl },
    });

    res.json({ success: true, data: { coverImageUrl: updated.coverImageUrl } });
  })
);

sellerRouter.post(
  '/ideas/:id/files',
  requireVerifiedEmail,
  runMulter(materialUpload.single('file')),
  asyncHandler(async (req, res) => {
    const idea = await prisma.idea.findFirst({
      where: { id: String(req.params.id), sellerId: req.auth!.id, deletedAt: null },
      include: { files: true },
    });
    if (!idea) throw new AppError(404, 'IDEA_NOT_FOUND', 'Idea not found.');
    if (idea.files.length >= MAX_FILES_PER_IDEA) {
      throw new AppError(400, 'MAX_FILES_REACHED', `Maximum ${MAX_FILES_PER_IDEA} files allowed per listing.`);
    }
    if (!req.file) throw new AppError(400, 'FILE_REQUIRED', 'No file uploaded.');

    const ext = path.extname(req.file.originalname).toLowerCase();
    if (
      !ALLOWED_MATERIAL_EXTENSIONS.has(ext) ||
      !ALLOWED_MATERIAL_MIME_TYPES.has(req.file.mimetype)
    ) {
      throw new AppError(
        400,
        'UNSUPPORTED_FILE_TYPE',
        'Unsupported file type. Allowed: PDF, DOC, DOCX, PPT, PPTX, XLS, XLSX, TXT, MD, JPG, PNG, WebP, ZIP.'
      );
    }

    const scan = scanFileBuffer(req.file.buffer, req.file.mimetype);
    if (!scan.clean) {
      throw new AppError(400, 'SECURITY_SCAN_FAILED', scan.reason || 'File blocked by security policy.');
    }

    const safeName = req.file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
    const storageKey = `ideas/${idea.id}/${Date.now()}-${randomToken(8)}-${safeName}`;
    await uploadPrivateMaterial(storageKey, req.file.buffer, req.file.mimetype);

    const fileRecord = await prisma.ideaFile.create({
      data: {
        ideaId: idea.id,
        originalName: req.file.originalname.slice(0, 180),
        storageKey,
        mimeType: req.file.mimetype,
        sizeBytes: req.file.size,
        checksumSha256: scan.checksumSha256,
        scanStatus: 'CLEAN',
        isPreviewable: req.file.mimetype.startsWith('image/') || req.file.mimetype === 'application/pdf',
      },
    });

    res.status(201).json({ success: true, data: fileRecord });
  })
);

sellerRouter.delete(
  '/ideas/:id/files/:fileId',
  requireVerifiedEmail,
  asyncHandler(async (req, res) => {
    const idea = await prisma.idea.findFirst({
      where: { id: String(req.params.id), sellerId: req.auth!.id, deletedAt: null },
      include: { _count: { select: { entitlements: true } } },
    });
    if (!idea) throw new AppError(404, 'IDEA_NOT_FOUND', 'Idea not found.');
    if (idea._count.entitlements > 0 && idea.status === 'PUBLISHED') {
      throw new AppError(
        409,
        'FILES_LOCKED_BY_PURCHASES',
        'Cannot delete existing deliverable files after buyers have purchased this idea. You may upload supplementary files or archive the listing.'
      );
    }

    const file = await prisma.ideaFile.findFirst({
      where: { id: String(req.params.fileId), ideaId: idea.id },
    });
    if (!file) throw new AppError(404, 'FILE_NOT_FOUND', 'File not found.');

    await deletePrivateMaterial(file.storageKey);
    await prisma.ideaFile.delete({ where: { id: file.id } });

    res.json({ success: true, message: 'File removed.' });
  })
);

sellerRouter.post(
  '/ideas/:id/submit',
  requireVerifiedEmail,
  asyncHandler(async (req, res) => {
    const idea = await prisma.idea.findFirst({
      where: { id: String(req.params.id), sellerId: req.auth!.id, deletedAt: null },
      include: { files: true, license: true },
    });
    if (!idea) throw new AppError(404, 'IDEA_NOT_FOUND', 'Idea not found.');

    // Enforce complete 5-step listing validation before submitting for moderation
    createIdeaSchema.parse({
      title: idea.title,
      categoryId: idea.categoryId,
      shortIntro: idea.shortIntro,
      coverImageUrl: idea.coverImageUrl || '',
      descriptionHtml: idea.descriptionHtml,
      problemSolved: idea.problemSolved,
      howItWorks: idea.howItWorks,
      potentialApps: idea.potentialApps,
      benefits: idea.benefits,
      pricePaise: idea.pricePaise,
      textDeliverableComplete: idea.textDeliverableComplete,
      license: {
        licenseType: idea.license?.licenseType || 'NON_EXCLUSIVE',
        commercialUse: idea.license?.commercialUse ?? true,
        resaleAllowed: idea.license?.resaleAllowed ?? false,
        redistributionAllowed: idea.license?.redistributionAllowed ?? false,
        deliverablesSummary: idea.license?.deliverablesSummary || '',
        additionalTerms: idea.license?.additionalTerms || '',
        rightsConfirmed: idea.license?.rightsConfirmed === true,
      },
    });

    const hasFiles = idea.files.length > 0;
    const hasCompleteText =
      idea.textDeliverableComplete &&
      idea.descriptionHtml.length >= 100 &&
      idea.howItWorks.length >= 40;

    if (!hasFiles && !hasCompleteText) {
      throw new AppError(
        400,
        'MISSING_DELIVERABLE',
        'Upload at least one supporting material file in Step 4 or check the complete text deliverable option before submitting.'
      );
    }

    const [settings, sellerAccount] = await Promise.all([
      prisma.platformSetting.findUnique({ where: { id: 'default' } }),
      prisma.user.findUnique({
        where: { id: req.auth!.id },
        select: { autoListStatus: true },
      }),
    ]);
    const shouldAutoPublish =
      Boolean(settings?.autoPublishIdeas) || sellerAccount?.autoListStatus === 'APPROVED';

    const updated = await prisma.idea.update({
      where: { id: idea.id },
      data: {
        status: shouldAutoPublish ? 'PUBLISHED' : 'PENDING_REVIEW',
        moderationNote: null,
        ...(shouldAutoPublish && !idea.publishedAt ? { publishedAt: new Date() } : {}),
      },
    });

    await notifyUser({
      userId: req.auth!.id,
      type: shouldAutoPublish ? 'LISTING_PUBLISHED' : 'LISTING_SUBMITTED',
      title: shouldAutoPublish ? 'Idea Published Live!' : 'Idea Submitted for Review',
      message: shouldAutoPublish
        ? `"${idea.title}" is now live on the public marketplace!`
        : `"${idea.title}" has been submitted for marketplace moderation.`,
      link: shouldAutoPublish ? `/ideas/${updated.slug}` : '/seller/ideas',
    });

    res.json({ success: true, data: updated });
  })
);

sellerRouter.post(
  '/ideas/:id/archive',
  asyncHandler(async (req, res) => {
    const idea = await prisma.idea.findFirst({
      where: { id: String(req.params.id), sellerId: req.auth!.id, deletedAt: null },
    });
    if (!idea) throw new AppError(404, 'IDEA_NOT_FOUND', 'Idea not found.');

    const updated = await prisma.idea.update({
      where: { id: idea.id },
      data: { status: 'ARCHIVED' },
    });
    res.json({ success: true, data: updated });
  })
);

sellerRouter.get(
  '/sales',
  asyncHandler(async (req, res) => {
    const sales = await prisma.orderItem.findMany({
      where: { sellerId: req.auth!.id },
      include: {
        order: {
          select: {
            id: true,
            orderNumber: true,
            status: true,
            completedAt: true,
            createdAt: true,
            buyer: {
              select: {
                profile: { select: { fullName: true, username: true } },
              },
            },
          },
        },
        agreement: {
          select: { licenseType: true, licenseVersion: true, acceptedAt: true },
        },
        entitlement: {
          select: { id: true, deliveredAt: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ success: true, data: serializeJson(sales) });
  })
);
