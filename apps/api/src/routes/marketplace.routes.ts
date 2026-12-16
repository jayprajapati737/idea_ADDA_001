import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { AppError, asyncHandler } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { stripHtml } from '../lib/sanitize.js';
import { serializeJson } from '../lib/serialize.js';
import { optionalAuth, requireAuth } from '../middleware/auth.js';

export const marketplaceRouter = Router();

const publicIdeaSelect = {
  id: true,
  slug: true,
  title: true,
  shortIntro: true,
  coverImageUrl: true,
  pricePaise: true,
  isExclusiveSold: true,
  featured: true,
  trendingScore: true,
  ratingAvg: true,
  ratingCount: true,
  salesCount: true,
  viewCount: true,
  publishedAt: true,
  createdAt: true,
  category: {
    select: { id: true, name: true, slug: true, iconName: true },
  },
  seller: {
    select: {
      id: true,
      isVerifiedSeller: true,
      profile: {
        select: {
          fullName: true,
          username: true,
          avatarUrl: true,
          country: true,
          sellerAvgRating: true,
          sellerReviewCount: true,
        },
      },
    },
  },
  license: {
    select: {
      licenseType: true,
      commercialUse: true,
      resaleAllowed: true,
      redistributionAllowed: true,
      deliverablesSummary: true,
      version: true,
    },
  },
  _count: {
    select: { files: true, reviews: true },
  },
} satisfies Prisma.IdeaSelect;

marketplaceRouter.get(
  '/homepage',
  asyncHandler(async (_req, res) => {
    const [settings, categories, trending, recent, topRated] = await Promise.all([
      prisma.platformSetting.findUnique({ where: { id: 'default' } }),
      prisma.category.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: 'asc' },
        include: {
          _count: {
            select: {
              ideas: { where: { status: 'PUBLISHED', deletedAt: null } },
            },
          },
        },
      }),
      prisma.idea.findMany({
        where: { status: 'PUBLISHED', deletedAt: null, isExclusiveSold: false },
        select: publicIdeaSelect,
        orderBy: [{ trendingScore: 'desc' }, { salesCount: 'desc' }],
        take: 6,
      }),
      prisma.idea.findMany({
        where: { status: 'PUBLISHED', deletedAt: null, isExclusiveSold: false },
        select: publicIdeaSelect,
        orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
        take: 6,
      }),
      prisma.idea.findMany({
        where: { status: 'PUBLISHED', deletedAt: null, isExclusiveSold: false },
        select: publicIdeaSelect,
        orderBy: [{ ratingAvg: 'desc' }, { ratingCount: 'desc' }],
        take: 6,
      }),
    ]);

    res.json({
      success: true,
      data: serializeJson({
        announcementBanner: settings?.announcementBanner || null,
        premiumUnlockPricePaise: settings?.premiumUnlockPricePaise ?? 2000,
        categories: categories.map((c) => ({
          id: c.id,
          name: c.name,
          slug: c.slug,
          description: c.description,
          iconName: c.iconName,
          publishedCount: c._count.ideas,
        })),
        trending,
        recent,
        topRated,
      }),
    });
  })
);

marketplaceRouter.get(
  '/categories',
  asyncHandler(async (_req, res) => {
    const categories = await prisma.category.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
      include: {
        _count: {
          select: {
            ideas: { where: { status: 'PUBLISHED', deletedAt: null } },
          },
        },
      },
    });
    res.json({
      success: true,
      data: categories.map((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        description: c.description,
        iconName: c.iconName,
        publishedCount: c._count.ideas,
      })),
    });
  })
);

marketplaceRouter.get(
  '/ideas',
  asyncHandler(async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const categorySlug =
      typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const minPricePaise = req.query.minPricePaise ? Number(req.query.minPricePaise) : undefined;
    const maxPricePaise = req.query.maxPricePaise ? Number(req.query.maxPricePaise) : undefined;
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'trending';
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(40, Math.max(1, Number(req.query.limit || 12)));

    const where: Prisma.IdeaWhereInput = {
      status: 'PUBLISHED',
      deletedAt: null,
      ...(categorySlug ? { category: { slug: categorySlug } } : {}),
      ...(minPricePaise !== undefined || maxPricePaise !== undefined
        ? {
            pricePaise: {
              ...(minPricePaise !== undefined && Number.isFinite(minPricePaise)
                ? { gte: minPricePaise }
                : {}),
              ...(maxPricePaise !== undefined && Number.isFinite(maxPricePaise)
                ? { lte: maxPricePaise }
                : {}),
            },
          }
        : {}),
      ...(q
        ? {
            OR: [
              { title: { contains: q, mode: 'insensitive' } },
              { shortIntro: { contains: q, mode: 'insensitive' } },
              { category: { name: { contains: q, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    let orderBy: Prisma.IdeaOrderByWithRelationInput[] = [
      { trendingScore: 'desc' },
      { salesCount: 'desc' },
    ];
    if (sort === 'top_rated') orderBy = [{ ratingAvg: 'desc' }, { ratingCount: 'desc' }];
    else if (sort === 'recent') orderBy = [{ publishedAt: 'desc' }, { createdAt: 'desc' }];
    else if (sort === 'popular') orderBy = [{ salesCount: 'desc' }, { viewCount: 'desc' }];
    else if (sort === 'price_asc') orderBy = [{ pricePaise: 'asc' }];
    else if (sort === 'price_desc') orderBy = [{ pricePaise: 'desc' }];

    const [total, items] = await Promise.all([
      prisma.idea.count({ where }),
      prisma.idea.findMany({
        where,
        select: publicIdeaSelect,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    res.json({
      success: true,
      data: {
        items,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        },
      },
    });
  })
);

marketplaceRouter.get(
  '/ideas/:slugOrId',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const key = String(req.params.slugOrId);
    const idea = await prisma.idea.findFirst({
      where: {
        OR: [{ slug: key }, { id: key }],
        deletedAt: null,
      },
      include: {
        category: true,
        seller: {
          select: {
            id: true,
            isVerifiedSeller: true,
            createdAt: true,
            profile: true,
          },
        },
        license: true,
        files: {
          select: {
            id: true,
            originalName: true,
            mimeType: true,
            sizeBytes: true,
            isPreviewable: true,
          },
        },
        reviews: {
          where: { isHidden: false },
          orderBy: { createdAt: 'desc' },
          include: {
            buyer: {
              select: {
                id: true,
                profile: { select: { fullName: true, username: true, avatarUrl: true } },
              },
            },
          },
        },
      },
    });

    if (!idea) {
      throw new AppError(404, 'IDEA_NOT_FOUND', 'Idea listing not found.');
    }

    const viewerId = req.auth?.id;
    const isSeller = Boolean(viewerId && viewerId === idea.sellerId);
    const entitlement = viewerId
      ? await prisma.purchaseEntitlement.findUnique({
          where: { buyerId_ideaId: { buyerId: viewerId, ideaId: idea.id } },
        })
      : null;
    const isPurchased = Boolean(entitlement && entitlement.status === 'ACTIVE');

    if (idea.status !== 'PUBLISHED' && !isSeller && !isPurchased) {
      throw new AppError(404, 'IDEA_NOT_FOUND', 'This idea is not publicly available.');
    }

    // Increment view counter asynchronously
    prisma.idea
      .update({ where: { id: idea.id }, data: { viewCount: { increment: 1 } } })
      .catch(() => {});

    const saved = viewerId
      ? await prisma.savedIdea.findUnique({
          where: { userId_ideaId: { userId: viewerId, ideaId: idea.id } },
        })
      : null;

    const plainDesc = stripHtml(idea.descriptionHtml);
    const protectedPreview =
      plainDesc.length > 220 ? `${plainDesc.slice(0, 220).trim()}...` : plainDesc;

    const hasFullAccess = isSeller || isPurchased;

    res.json({
      success: true,
      data: {
        id: idea.id,
        slug: idea.slug,
        title: idea.title,
        shortIntro: idea.shortIntro,
        coverImageUrl: idea.coverImageUrl,
        pricePaise: idea.pricePaise,
        status: idea.status,
        isExclusiveSold: idea.isExclusiveSold,
        featured: idea.featured,
        ratingAvg: idea.ratingAvg,
        ratingCount: idea.ratingCount,
        salesCount: idea.salesCount,
        viewCount: idea.viewCount,
        publishedAt: idea.publishedAt,
        category: idea.category,
        seller: {
          id: idea.seller.id,
          isVerifiedSeller: idea.seller.isVerifiedSeller,
          memberSince: idea.seller.createdAt,
          profile: idea.seller.profile,
        },
        license: idea.license,
        reviews: idea.reviews,
        isSaved: Boolean(saved),
        isSeller,
        isPurchased,
        entitlementId: entitlement?.id || null,
        protectedPreview,
        deliverableFilesSummary: idea.files.map((f) => ({
          id: f.id,
          originalName: f.originalName,
          mimeType: f.mimeType,
          sizeBytes: f.sizeBytes,
        })),
        // Full paid content is strictly withheld unless buyer has ACTIVE entitlement or is seller
        protectedContent: hasFullAccess
          ? {
              descriptionHtml: idea.descriptionHtml,
              problemSolved: idea.problemSolved,
              howItWorks: idea.howItWorks,
              potentialApps: idea.potentialApps,
              benefits: idea.benefits,
            }
          : null,
      },
    });
  })
);

marketplaceRouter.get(
  '/saved',
  requireAuth,
  asyncHandler(async (req, res) => {
    const saved = await prisma.savedIdea.findMany({
      where: { userId: req.auth!.id },
      include: {
        idea: { select: publicIdeaSelect },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({
      success: true,
      data: saved.map((s) => s.idea),
    });
  })
);

marketplaceRouter.post(
  '/saved/:ideaId',
  requireAuth,
  asyncHandler(async (req, res) => {
    const ideaId = String(req.params.ideaId);
    await prisma.savedIdea.upsert({
      where: { userId_ideaId: { userId: req.auth!.id, ideaId } },
      update: {},
      create: { userId: req.auth!.id, ideaId },
    });
    res.json({ success: true, saved: true });
  })
);

marketplaceRouter.delete(
  '/saved/:ideaId',
  requireAuth,
  asyncHandler(async (req, res) => {
    await prisma.savedIdea
      .delete({
        where: { userId_ideaId: { userId: req.auth!.id, ideaId: String(req.params.ideaId) } },
      })
      .catch(() => {});
    res.json({ success: true, saved: false });
  })
);
