import { Router } from 'express';
import {
  createReviewSchema,
  reportSubmissionSchema,
  sellerResponseSchema,
} from '@syi/shared';
import { AppError, asyncHandler } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { notifyUser } from '../services/notification.service.js';
import { z } from 'zod';

export const communityRouter = Router();
communityRouter.use(requireAuth);

communityRouter.post(
  '/reviews',
  validateBody(createReviewSchema),
  asyncHandler(async (req, res) => {
    const { ideaId, rating, comment } = req.body;
    const buyerId = req.auth!.id;

    const entitlement = await prisma.purchaseEntitlement.findUnique({
      where: { buyerId_ideaId: { buyerId, ideaId } },
      include: { idea: true, review: true },
    });

    if (!entitlement || entitlement.status !== 'ACTIVE') {
      throw new AppError(
        403,
        'VERIFIED_PURCHASE_REQUIRED',
        'Only verified buyers who purchased this idea can leave a review.'
      );
    }

    if (entitlement.review) {
      throw new AppError(409, 'DUPLICATE_REVIEW', 'You have already reviewed this purchase.');
    }

    const review = await prisma.review.create({
      data: {
        ideaId,
        buyerId,
        entitlementId: entitlement.id,
        rating,
        comment,
      },
    });

    // Recompute Idea and Seller aggregate ratings
    const [ideaStats, sellerStats] = await Promise.all([
      prisma.review.aggregate({
        where: { ideaId, isHidden: false },
        _avg: { rating: true },
        _count: { rating: true },
      }),
      prisma.review.aggregate({
        where: { idea: { sellerId: entitlement.idea.sellerId }, isHidden: false },
        _avg: { rating: true },
        _count: { rating: true },
      }),
    ]);

    await Promise.all([
      prisma.idea.update({
        where: { id: ideaId },
        data: {
          ratingAvg: Number((ideaStats._avg.rating || 0).toFixed(2)),
          ratingCount: ideaStats._count.rating,
        },
      }),
      prisma.userProfile.update({
        where: { userId: entitlement.idea.sellerId },
        data: {
          sellerAvgRating: Number((sellerStats._avg.rating || 0).toFixed(2)),
          sellerReviewCount: sellerStats._count.rating,
        },
      }),
    ]);

    await notifyUser({
      userId: entitlement.idea.sellerId,
      type: 'NEW_REVIEW',
      title: 'New Verified Buyer Review',
      message: `Your idea "${entitlement.idea.title}" received a ${rating}-star review.`,
      link: `/ideas/${entitlement.idea.slug}`,
      sendEmail: true,
    });

    res.status(201).json({ success: true, data: review });
  })
);

communityRouter.post(
  '/reviews/:id/respond',
  validateBody(sellerResponseSchema),
  asyncHandler(async (req, res) => {
    const review = await prisma.review.findUnique({
      where: { id: String(req.params.id) },
      include: { idea: true },
    });
    if (!review) throw new AppError(404, 'REVIEW_NOT_FOUND', 'Review not found.');
    if (review.idea.sellerId !== req.auth!.id) {
      throw new AppError(403, 'FORBIDDEN', 'Only the idea seller can respond to this review.');
    }

    const updated = await prisma.review.update({
      where: { id: review.id },
      data: {
        sellerResponse: req.body.response,
        sellerRespondedAt: new Date(),
      },
    });

    res.json({ success: true, data: updated });
  })
);

communityRouter.get(
  '/my-reviews',
  asyncHandler(async (req, res) => {
    const reviews = await prisma.review.findMany({
      where: { buyerId: req.auth!.id },
      include: {
        idea: { select: { id: true, title: true, slug: true, coverImageUrl: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, data: reviews });
  })
);

communityRouter.post(
  '/reports',
  validateBody(reportSubmissionSchema),
  asyncHandler(async (req, res) => {
    const report = await prisma.report.create({
      data: {
        reporterId: req.auth!.id,
        targetType: req.body.targetType,
        targetId: req.body.targetId,
        reason: req.body.reason,
        details: req.body.details,
      },
    });
    res.status(201).json({ success: true, data: report });
  })
);

communityRouter.post(
  '/disputes',
  validateBody(
    z.object({
      orderId: z.string().min(1),
      reason: z.string().trim().min(5).max(120),
      description: z.string().trim().min(10).max(2000),
    })
  ),
  asyncHandler(async (req, res) => {
    const order = await prisma.order.findFirst({
      where: { id: req.body.orderId, buyerId: req.auth!.id },
    });
    if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found.');

    const dispute = await prisma.$transaction(async (tx) => {
      const d = await tx.dispute.create({
        data: {
          orderId: order.id,
          openedById: req.auth!.id,
          reason: req.body.reason,
          description: req.body.description,
        },
      });
      await tx.order.update({
        where: { id: order.id },
        data: { status: 'DISPUTED' },
      });
      return d;
    });

    res.status(201).json({ success: true, data: dispute });
  })
);

communityRouter.get(
  '/notifications',
  asyncHandler(async (req, res) => {
    const [items, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: { userId: req.auth!.id },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      prisma.notification.count({
        where: { userId: req.auth!.id, readAt: null },
      }),
    ]);
    res.json({ success: true, data: { items, unreadCount } });
  })
);

communityRouter.post(
  '/notifications/:id/read',
  asyncHandler(async (req, res) => {
    await prisma.notification.updateMany({
      where: { id: String(req.params.id), userId: req.auth!.id },
      data: { readAt: new Date() },
    });
    res.json({ success: true });
  })
);

communityRouter.post(
  '/notifications/read-all',
  asyncHandler(async (req, res) => {
    await prisma.notification.updateMany({
      where: { userId: req.auth!.id, readAt: null },
      data: { readAt: new Date() },
    });
    res.json({ success: true });
  })
);
