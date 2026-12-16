import { Router } from 'express';
import { Prisma } from '@prisma/client';
import {
  PREMIUM_DISCOVERY_LIMIT,
  PREMIUM_DISCOVERY_PRICE_PAISE,
  premiumDiscoverySchema,
} from '@syi/shared';
import { randomToken, sha256 } from '../lib/crypto.js';
import { AppError, asyncHandler } from '../lib/errors.js';
import { paymentGateway } from '../lib/payment-gateway.js';
import { prisma } from '../lib/prisma.js';
import { requireAuth, requireVerifiedEmail } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

export const premiumRouter = Router();
premiumRouter.use(requireAuth);

function computeSearchSignature(params: {
  q?: string;
  categorySlug?: string;
  minPricePaise?: number;
  maxPricePaise?: number;
}): string {
  const normalized = {
    q: (params.q || '').trim().toLowerCase(),
    categorySlug: (params.categorySlug || '').trim().toLowerCase(),
    minPricePaise: params.minPricePaise ?? null,
    maxPricePaise: params.maxPricePaise ?? null,
  };
  return sha256(JSON.stringify(normalized));
}

function buildMatchingWhere(params: {
  q?: string;
  categorySlug?: string;
  minPricePaise?: number;
  maxPricePaise?: number;
}): Prisma.IdeaWhereInput {
  return {
    status: 'PUBLISHED',
    deletedAt: null,
    isExclusiveSold: false,
    ...(params.categorySlug ? { category: { slug: params.categorySlug } } : {}),
    ...(params.minPricePaise !== undefined || params.maxPricePaise !== undefined
      ? {
          pricePaise: {
            ...(params.minPricePaise !== undefined ? { gte: params.minPricePaise } : {}),
            ...(params.maxPricePaise !== undefined ? { lte: params.maxPricePaise } : {}),
          },
        }
      : {}),
    ...(params.q
      ? {
          OR: [
            { title: { contains: params.q, mode: 'insensitive' } },
            { shortIntro: { contains: params.q, mode: 'insensitive' } },
            { category: { name: { contains: params.q, mode: 'insensitive' } } },
          ],
        }
      : {}),
  };
}

const unlockedCardSelect = {
  id: true,
  slug: true,
  title: true,
  shortIntro: true,
  coverImageUrl: true,
  pricePaise: true,
  ratingAvg: true,
  ratingCount: true,
  salesCount: true,
  category: { select: { id: true, name: true, slug: true } },
  seller: {
    select: {
      id: true,
      profile: {
        select: { fullName: true, username: true, sellerAvgRating: true },
      },
    },
  },
  license: { select: { licenseType: true, commercialUse: true } },
} satisfies Prisma.IdeaSelect;

premiumRouter.post(
  '/status',
  validateBody(premiumDiscoverySchema),
  asyncHandler(async (req, res) => {
    const params = req.body;
    const signature = computeSearchSignature(params);
    const settings = await prisma.platformSetting.findUnique({ where: { id: 'default' } });
    const unlockPricePaise = settings?.premiumUnlockPricePaise ?? PREMIUM_DISCOVERY_PRICE_PAISE;

    const existingUnlock = await prisma.premiumUnlock.findFirst({
      where: {
        buyerId: req.auth!.id,
        searchSignature: signature,
        status: 'ACTIVE',
      },
      orderBy: { createdAt: 'desc' },
    });

    const totalEligible = await prisma.idea.count({ where: buildMatchingWhere(params) });

    if (existingUnlock && Array.isArray(existingUnlock.unlockedIdeaIds)) {
      const ids = existingUnlock.unlockedIdeaIds as string[];
      const ideas = await prisma.idea.findMany({
        where: { id: { in: ids }, status: 'PUBLISHED', deletedAt: null },
        select: unlockedCardSelect,
        orderBy: [{ ratingAvg: 'desc' }, { ratingCount: 'desc' }],
      });

      res.json({
        success: true,
        data: {
          unlocked: true,
          unlockId: existingUnlock.id,
          pricePaise: unlockPricePaise,
          totalEligible,
          listings: ideas,
        },
      });
      return;
    }

    res.json({
      success: true,
      data: {
        unlocked: false,
        pricePaise: unlockPricePaise,
        totalEligible,
        expectedUnlockCount: Math.min(PREMIUM_DISCOVERY_LIMIT, totalEligible),
        listings: [],
        gatewayStatus: paymentGateway.getStatus(),
      },
    });
  })
);

premiumRouter.post(
  '/unlock',
  requireVerifiedEmail,
  validateBody(premiumDiscoverySchema),
  asyncHandler(async (req, res) => {
    const params = req.body;
    const signature = computeSearchSignature(params);
    const settings = await prisma.platformSetting.findUnique({ where: { id: 'default' } });
    const unlockPricePaise = settings?.premiumUnlockPricePaise ?? PREMIUM_DISCOVERY_PRICE_PAISE;

    // Never charge again if active unlock already exists for the same criteria
    const existingUnlock = await prisma.premiumUnlock.findFirst({
      where: {
        buyerId: req.auth!.id,
        searchSignature: signature,
        status: 'ACTIVE',
      },
    });

    if (existingUnlock) {
      const ids = (existingUnlock.unlockedIdeaIds as string[]) || [];
      const listings = await prisma.idea.findMany({
        where: { id: { in: ids } },
        select: unlockedCardSelect,
        orderBy: [{ ratingAvg: 'desc' }, { ratingCount: 'desc' }],
      });
      res.json({
        success: true,
        data: {
          alreadyUnlocked: true,
          unlockId: existingUnlock.id,
          listings,
        },
      });
      return;
    }

    const topIdeas = await prisma.idea.findMany({
      where: buildMatchingWhere(params),
      select: { id: true },
      orderBy: [{ ratingAvg: 'desc' }, { ratingCount: 'desc' }, { salesCount: 'desc' }],
      take: PREMIUM_DISCOVERY_LIMIT,
    });

    if (topIdeas.length === 0) {
      throw new AppError(
        404,
        'NO_MATCHING_IDEAS',
        'No published ideas match your criteria for Premium Discovery.'
      );
    }

    const receipt = `SYI-PD-${Date.now().toString().slice(-6)}-${randomToken(2).toUpperCase()}`;
    const gwOrder = await paymentGateway.createGatewayOrder({
      amountPaise: unlockPricePaise,
      receipt,
      notes: {
        type: 'PREMIUM_DISCOVERY',
        buyerId: req.auth!.id,
        searchSignature: signature,
      },
    });

    const unlock = await prisma.premiumUnlock.create({
      data: {
        buyerId: req.auth!.id,
        searchSignature: signature,
        queryParams: params,
        amountPaise: unlockPricePaise,
        unlockedIdeaIds: topIdeas.map((i) => i.id),
        status: 'PENDING',
        payment: {
          create: {
            gateway: gwOrder.gateway,
            gatewayOrderId: gwOrder.gatewayOrderId,
            amountPaise: gwOrder.amountPaise,
            currency: gwOrder.currency,
            status: 'PENDING',
            idempotencyKey: `pd-${req.auth!.id}-${signature}-${randomToken(6)}`,
          },
        },
      },
    });

    res.status(201).json({
      success: true,
      data: {
        alreadyUnlocked: false,
        premiumUnlockId: unlock.id,
        gateway: gwOrder.gateway,
        gatewayOrderId: gwOrder.gatewayOrderId,
        amountPaise: gwOrder.amountPaise,
        currency: gwOrder.currency,
        keyId: gwOrder.keyId,
      },
    });
  })
);

premiumRouter.get(
  '/history',
  asyncHandler(async (req, res) => {
    const unlocks = await prisma.premiumUnlock.findMany({
      where: { buyerId: req.auth!.id, status: 'ACTIVE' },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, data: unlocks });
  })
);
