import { Router } from 'express';
import { updateProfileSchema } from '@syi/shared';
import { AppError, asyncHandler } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { serializeJson } from '../lib/serialize.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

export const usersRouter = Router();

usersRouter.get(
  '/me/profile',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: req.auth!.id },
      include: {
        profile: true,
        _count: {
          select: {
            ideas: true,
            entitlements: true,
            savedIdeas: true,
          },
        },
      },
    });

    const [listedIdeas, purchasedIdeas] = await Promise.all([
      prisma.idea.findMany({
        where: { sellerId: user.id, deletedAt: null },
        include: { category: true },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
      prisma.purchaseEntitlement.findMany({
        where: { buyerId: user.id, status: 'ACTIVE' },
        include: {
          idea: {
            include: { category: true },
          },
        },
        orderBy: { deliveredAt: 'desc' },
        take: 20,
      }),
    ]);

    res.json({
      success: true,
      data: serializeJson({
        id: user.id,
        email: user.email,
        emailVerified: Boolean(user.emailVerifiedAt),
        canSell: user.canSell,
        createdAt: user.createdAt,
        profile: user.profile,
        counts: user._count,
        listedIdeas,
        purchasedIdeas,
      }),
    });
  })
);

usersRouter.patch(
  '/me/profile',
  requireAuth,
  validateBody(updateProfileSchema),
  asyncHandler(async (req, res) => {
    const { fullName, bio, country, avatarUrl } = req.body;
    const profile = await prisma.userProfile.update({
      where: { userId: req.auth!.id },
      data: {
        ...(fullName !== undefined ? { fullName } : {}),
        ...(bio !== undefined ? { bio } : {}),
        ...(country !== undefined ? { country } : {}),
        ...(avatarUrl !== undefined ? { avatarUrl: avatarUrl || null } : {}),
      },
    });

    res.json({ success: true, data: profile });
  })
);

usersRouter.get(
  '/public/:username',
  asyncHandler(async (req, res) => {
    const profile = await prisma.userProfile.findUnique({
      where: { username: String(req.params.username).toLowerCase() },
      include: {
        user: {
          select: {
            id: true,
            isVerifiedSeller: true,
            createdAt: true,
            status: true,
            deletedAt: true,
          },
        },
      },
    });

    if (!profile || profile.user.deletedAt || profile.user.status !== 'ACTIVE') {
      throw new AppError(404, 'PROFILE_NOT_FOUND', 'User profile not found.');
    }

    const publishedIdeas = await prisma.idea.findMany({
      where: {
        sellerId: profile.user.id,
        status: 'PUBLISHED',
        deletedAt: null,
      },
      include: {
        category: true,
        license: {
          select: { licenseType: true, commercialUse: true },
        },
      },
      orderBy: { publishedAt: 'desc' },
    });

    res.json({
      success: true,
      data: {
        username: profile.username,
        fullName: profile.fullName,
        avatarUrl: profile.avatarUrl,
        bio: profile.bio,
        country: profile.country,
        isVerifiedSeller: profile.user.isVerifiedSeller,
        memberSince: profile.user.createdAt,
        sellerAvgRating: profile.sellerAvgRating,
        sellerReviewCount: profile.sellerReviewCount,
        publishedIdeas,
      },
    });
  })
);
