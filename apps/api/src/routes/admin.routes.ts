import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { categorySchema, PERMISSIONS, ROLES } from '@syi/shared';
import { AppError, asyncHandler } from '../lib/errors.js';
import { paymentGateway } from '../lib/payment-gateway.js';
import { prisma } from '../lib/prisma.js';
import { serializeJson } from '../lib/serialize.js';
import { requireAdminAccess, requireAuth, requireOwnerRole } from '../middleware/auth.js';
import { invalidatePlatformStatusCache } from '../middleware/maintenance.js';
import { validateBody } from '../middleware/validate.js';
import { notifyUser } from '../services/notification.service.js';
import { z } from 'zod';

export const adminRouter = Router();
adminRouter.use(requireAuth);
adminRouter.use(requireAdminAccess());

async function logAudit(params: {
  actorId: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  details?: Record<string, unknown>;
  ipAddress?: string;
}) {
  await prisma.adminAuditLog.create({
    data: {
      actorId: params.actorId,
      action: params.action,
      resourceType: params.resourceType,
      resourceId: params.resourceId,
      details: params.details as Prisma.InputJsonValue | undefined,
      ipAddress: params.ipAddress,
    },
  });
}

adminRouter.get(
  '/dashboard',
  asyncHandler(async (_req, res) => {
    const [
      totalUsers,
      totalSellers,
      totalBuyers,
      totalIdeas,
      pendingIdeas,
      publishedIdeas,
      salesAgg,
      commissionAgg,
      discoveryAgg,
      pendingPayoutsAgg,
      completedPayoutsAgg,
      refundsCount,
      disputesCount,
      eligibleAutoListCount,
    ] = await Promise.all([
      prisma.user.count({ where: { deletedAt: null } }),
      prisma.user.count({ where: { deletedAt: null, ideas: { some: {} } } }),
      prisma.user.count({ where: { deletedAt: null, entitlements: { some: {} } } }),
      prisma.idea.count({ where: { deletedAt: null } }),
      prisma.idea.count({ where: { deletedAt: null, status: 'PENDING_REVIEW' } }),
      prisma.idea.count({ where: { deletedAt: null, status: 'PUBLISHED' } }),
      prisma.order.aggregate({
        where: { status: 'COMPLETED' },
        _sum: { subtotalPaise: true },
        _count: { id: true },
      }),
      prisma.order.aggregate({
        where: { status: 'COMPLETED' },
        _sum: { commissionPaise: true },
      }),
      prisma.premiumUnlock.aggregate({
        where: { status: 'ACTIVE' },
        _sum: { amountPaise: true },
        _count: { id: true },
      }),
      prisma.sellerPayout.aggregate({
        where: { status: { in: ['PENDING', 'PROCESSING'] } },
        _sum: { amountPaise: true },
        _count: { id: true },
      }),
      prisma.sellerPayout.aggregate({
        where: { status: 'COMPLETED' },
        _sum: { amountPaise: true },
      }),
      prisma.refund.count(),
      prisma.dispute.count({ where: { status: { in: ['OPEN', 'UNDER_REVIEW'] } } }),
      prisma.user.count({ where: { deletedAt: null, autoListStatus: 'ELIGIBLE' } }),
    ]);

    const commissionRevenuePaise = commissionAgg._sum.commissionPaise || 0;
    const discoveryRevenuePaise = discoveryAgg._sum.amountPaise || 0;

    res.json({
      success: true,
      data: serializeJson({
        totalUsers,
        totalSellers,
        totalBuyers,
        totalIdeas,
        pendingIdeas,
        publishedIdeas,
        totalSalesCount: salesAgg._count.id,
        totalGrossSalesPaise: salesAgg._sum.subtotalPaise || 0,
        commissionRevenuePaise,
        discoveryRevenuePaise,
        discoveryUnlocksCount: discoveryAgg._count.id,
        totalPlatformRevenuePaise: commissionRevenuePaise + discoveryRevenuePaise,
        pendingPayoutsCount: pendingPayoutsAgg._count.id,
        pendingPayoutsPaise: pendingPayoutsAgg._sum.amountPaise || 0,
        totalWithdrawalsPaise: completedPayoutsAgg._sum.amountPaise || 0,
        refundsCount,
        openDisputesCount: disputesCount,
        eligibleAutoListCount,
      }),
    });
  })
);

// A. USER MANAGEMENT
adminRouter.get(
  '/users',
  requireAdminAccess(PERMISSIONS.USERS_READ),
  asyncHandler(async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const users = await prisma.user.findMany({
      where: {
        deletedAt: null,
        ...(q
          ? {
              OR: [
                { email: { contains: q, mode: 'insensitive' } },
                { profile: { fullName: { contains: q, mode: 'insensitive' } } },
                { profile: { username: { contains: q, mode: 'insensitive' } } },
              ],
            }
          : {}),
      },
      include: {
        profile: true,
        roles: { include: { role: true } },
        sellerBalance: true,
        _count: { select: { ideas: true, entitlements: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json({ success: true, data: serializeJson(users) });
  })
);

adminRouter.patch(
  '/users/:id/status',
  requireAdminAccess(PERMISSIONS.USERS_MANAGE),
  validateBody(z.object({ status: z.enum(['ACTIVE', 'SUSPENDED']) })),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    if (id === req.auth!.id) {
      throw new AppError(400, 'SELF_ACTION_BLOCKED', 'Cannot suspend your own administrator account.');
    }
    const target = await prisma.user.findUnique({
      where: { id },
      include: { roles: { include: { role: true } } },
    });
    if (!target) throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
    if (target.roles.some((r) => r.role.code === ROLES.OWNER)) {
      throw new AppError(403, 'OWNER_PROTECTED', 'Platform owner cannot be suspended.');
    }

    const updated = await prisma.user.update({
      where: { id: target.id },
      data: { status: req.body.status },
    });
    await logAudit({
      actorId: req.auth!.id,
      action: `USER_STATUS_${req.body.status}`,
      resourceType: 'USER',
      resourceId: target.id,
      ipAddress: req.ip,
    });
    res.json({ success: true, data: updated });
  })
);

adminRouter.patch(
  '/users/:id/seller-permission',
  requireAdminAccess(PERMISSIONS.USERS_MANAGE),
  validateBody(z.object({ canSell: z.boolean() })),
  asyncHandler(async (req, res) => {
    const updated = await prisma.user.update({
      where: { id: String(req.params.id) },
      data: { canSell: req.body.canSell },
    });
    await logAudit({
      actorId: req.auth!.id,
      action: req.body.canSell ? 'ENABLE_SELLER' : 'DISABLE_SELLER',
      resourceType: 'USER',
      resourceId: updated.id,
      ipAddress: req.ip,
    });
    res.json({ success: true, data: updated });
  })
);

// B. IDEA & CATEGORY MANAGEMENT
adminRouter.get(
  '/ideas',
  requireAdminAccess(PERMISSIONS.IDEAS_MODERATE),
  asyncHandler(async (req, res) => {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const ideas = await prisma.idea.findMany({
      where: {
        deletedAt: null,
        ...(status ? { status: status as never } : {}),
      },
      include: {
        category: true,
        license: true,
        files: { select: { id: true, originalName: true, mimeType: true, sizeBytes: true } },
        seller: { select: { id: true, email: true, profile: { select: { fullName: true, username: true } } } },
      },
      orderBy: { updatedAt: 'desc' },
      take: 100,
    });
    res.json({ success: true, data: serializeJson(ideas) });
  })
);

adminRouter.post(
  '/ideas/:id/moderate',
  requireAdminAccess(PERMISSIONS.IDEAS_MODERATE),
  validateBody(
    z.object({
      action: z.enum(['APPROVE', 'REJECT', 'SUSPEND', 'ARCHIVE']),
      note: z.string().trim().max(500).optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const idea = await prisma.idea.findUnique({ where: { id: String(req.params.id) } });
    if (!idea) throw new AppError(404, 'IDEA_NOT_FOUND', 'Idea not found.');

    const statusMap = {
      APPROVE: 'PUBLISHED',
      REJECT: 'REJECTED',
      SUSPEND: 'SUSPENDED',
      ARCHIVE: 'ARCHIVED',
    } as const;

    const newStatus = statusMap[req.body.action as keyof typeof statusMap];
    const updated = await prisma.idea.update({
      where: { id: idea.id },
      data: {
        status: newStatus,
        moderationNote: req.body.note || null,
        ...(newStatus === 'PUBLISHED' && !idea.publishedAt ? { publishedAt: new Date() } : {}),
      },
    });

    await logAudit({
      actorId: req.auth!.id,
      action: `IDEA_${req.body.action}`,
      resourceType: 'IDEA',
      resourceId: idea.id,
      details: { note: req.body.note },
      ipAddress: req.ip,
    });

    await notifyUser({
      userId: idea.sellerId,
      type: `LISTING_${newStatus}`,
      title: `Idea Listing ${newStatus.replace('_', ' ')}`,
      message:
        newStatus === 'PUBLISHED'
          ? `Your idea "${idea.title}" is now live on the marketplace!`
          : `Your idea "${idea.title}" was marked ${newStatus}. ${req.body.note || ''}`,
      link: '/seller/ideas',
      sendEmail: true,
    });

    res.json({ success: true, data: updated });
  })
);

adminRouter.post(
  '/categories',
  requireAdminAccess(PERMISSIONS.CATEGORIES_MANAGE),
  validateBody(categorySchema),
  asyncHandler(async (req, res) => {
    const category = await prisma.category.create({ data: req.body });
    await logAudit({
      actorId: req.auth!.id,
      action: 'CREATE_CATEGORY',
      resourceType: 'CATEGORY',
      resourceId: category.id,
      details: req.body,
      ipAddress: req.ip,
    });
    res.status(201).json({ success: true, data: category });
  })
);

adminRouter.patch(
  '/categories/:id',
  requireAdminAccess(PERMISSIONS.CATEGORIES_MANAGE),
  validateBody(categorySchema.partial().extend({ isActive: z.boolean().optional() })),
  asyncHandler(async (req, res) => {
    const category = await prisma.category.update({
      where: { id: String(req.params.id) },
      data: req.body,
    });
    await logAudit({
      actorId: req.auth!.id,
      action: 'UPDATE_CATEGORY',
      resourceType: 'CATEGORY',
      resourceId: category.id,
      details: req.body,
      ipAddress: req.ip,
    });
    res.json({ success: true, data: category });
  })
);

adminRouter.delete(
  '/categories/:id',
  requireAdminAccess(PERMISSIONS.CATEGORIES_MANAGE),
  asyncHandler(async (req, res) => {
    const catId = String(req.params.id);
    const ideasCount = await prisma.idea.count({
      where: { categoryId: catId, deletedAt: null },
    });
    if (ideasCount > 0) {
      throw new AppError(
        409,
        'CATEGORY_IN_USE',
        `Cannot delete category with ${ideasCount} active idea listings. Deactivate it instead.`
      );
    }
    await prisma.category.delete({ where: { id: catId } });
    await logAudit({
      actorId: req.auth!.id,
      action: 'DELETE_CATEGORY',
      resourceType: 'CATEGORY',
      resourceId: catId,
      ipAddress: req.ip,
    });
    res.json({ success: true });
  })
);

// C. FINANCIAL MANAGEMENT
adminRouter.get(
  '/transactions',
  requireAdminAccess(PERMISSIONS.FINANCE_READ),
  asyncHandler(async (_req, res) => {
    const [orders, ledger] = await Promise.all([
      prisma.order.findMany({
        include: {
          buyer: { select: { email: true, profile: { select: { fullName: true } } } },
          items: { select: { ideaTitleSnapshot: true, sellerId: true, unitPricePaise: true, commissionBps: true } },
          payments: { select: { gateway: true, gatewayPaymentId: true, status: true, paidAt: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      prisma.transaction.findMany({
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    ]);
    res.json({ success: true, data: serializeJson({ orders, ledger }) });
  })
);

adminRouter.get(
  '/payouts',
  requireAdminAccess(PERMISSIONS.PAYOUTS_MANAGE),
  asyncHandler(async (_req, res) => {
    const [payouts, pendingBanks] = await Promise.all([
      prisma.sellerPayout.findMany({
        include: {
          seller: { select: { id: true, email: true, profile: { select: { fullName: true, username: true } } } },
          bankAccount: {
            select: {
              id: true,
              payoutMethod: true,
              accountHolderName: true,
              bankName: true,
              accountNumberLast4: true,
              ifscCode: true,
              upiId: true,
              kycStatus: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      prisma.sellerBankAccount.findMany({
        where: { kycStatus: 'PENDING' },
        include: {
          seller: { select: { id: true, email: true, profile: { select: { fullName: true } } } },
        },
      }),
    ]);
    res.json({ success: true, data: serializeJson({ payouts, pendingBanks }) });
  })
);

adminRouter.post(
  '/bank-accounts/:id/verify-kyc',
  requireAdminAccess(PERMISSIONS.PAYOUTS_MANAGE),
  validateBody(z.object({ status: z.enum(['VERIFIED', 'REJECTED']) })),
  asyncHandler(async (req, res) => {
    const bank = await prisma.sellerBankAccount.update({
      where: { id: String(req.params.id) },
      data: { kycStatus: req.body.status },
    });
    await logAudit({
      actorId: req.auth!.id,
      action: `BANK_KYC_${req.body.status}`,
      resourceType: 'SELLER_BANK_ACCOUNT',
      resourceId: bank.id,
      ipAddress: req.ip,
    });
    res.json({ success: true, data: bank });
  })
);

adminRouter.post(
  '/payouts/:id/process',
  requireAdminAccess(PERMISSIONS.PAYOUTS_MANAGE),
  validateBody(
    z.object({
      action: z.enum(['COMPLETE', 'FAIL']),
      providerReference: z.string().trim().max(120).optional(),
      failureReason: z.string().trim().max(300).optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const payout = await prisma.sellerPayout.findUnique({ where: { id: String(req.params.id) } });
    if (!payout) throw new AppError(404, 'PAYOUT_NOT_FOUND', 'Payout record not found.');
    if (payout.status === 'COMPLETED' || payout.status === 'FAILED') {
      throw new AppError(409, 'PAYOUT_FINALIZED', 'This payout has already been finalized.');
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (req.body.action === 'COMPLETE') {
        await tx.sellerBalance.update({
          where: { sellerId: payout.sellerId },
          data: {
            pendingPaise: { decrement: payout.amountPaise },
            totalWithdrawnPaise: { increment: payout.amountPaise },
          },
        });
        return tx.sellerPayout.update({
          where: { id: payout.id },
          data: {
            status: 'COMPLETED',
            providerReference: req.body.providerReference || `MANUAL-${Date.now()}`,
            approvedById: req.auth!.id,
            processedAt: new Date(),
          },
        });
      } else {
        // Restore funds to seller available balance on failure
        const bal = await tx.sellerBalance.update({
          where: { sellerId: payout.sellerId },
          data: {
            pendingPaise: { decrement: payout.amountPaise },
            availablePaise: { increment: payout.amountPaise },
          },
        });
        await tx.transaction.create({
          data: {
            userId: payout.sellerId,
            type: 'ADJUSTMENT',
            amountPaise: payout.amountPaise,
            balanceAfterPaise: bal.availablePaise,
            referenceType: 'SELLER_PAYOUT_REVERSAL',
            referenceId: payout.id,
            description: `Payout failed & reversed: ${req.body.failureReason || 'Bank rejected'}`,
          },
        });
        return tx.sellerPayout.update({
          where: { id: payout.id },
          data: {
            status: 'FAILED',
            failureReason: req.body.failureReason || 'Payout failed',
            approvedById: req.auth!.id,
            processedAt: new Date(),
          },
        });
      }
    });

    await logAudit({
      actorId: req.auth!.id,
      action: `PAYOUT_${req.body.action}`,
      resourceType: 'SELLER_PAYOUT',
      resourceId: payout.id,
      details: req.body,
      ipAddress: req.ip,
    });

    await notifyUser({
      userId: payout.sellerId,
      type: `PAYOUT_${updated.status}`,
      title: `Payout ${updated.status}`,
      message:
        updated.status === 'COMPLETED'
          ? `Your payout has been processed (Ref: ${updated.providerReference}).`
          : `Your payout failed (${updated.failureReason}) and funds were returned to your available balance.`,
      link: '/seller/withdrawals',
      sendEmail: true,
    });

    res.json({ success: true, data: serializeJson(updated) });
  })
);

adminRouter.post(
  '/refunds',
  requireAdminAccess(PERMISSIONS.REFUNDS_MANAGE),
  validateBody(
    z.object({
      orderId: z.string().min(1),
      reason: z.string().trim().min(5).max(300),
    })
  ),
  asyncHandler(async (req, res) => {
    const order = await prisma.order.findUnique({
      where: { id: req.body.orderId },
      include: {
        items: true,
        payments: { where: { status: 'SUCCESSFUL' } },
      },
    });
    if (!order || order.status !== 'COMPLETED' || order.payments.length === 0) {
      throw new AppError(400, 'ORDER_NOT_REFUNDABLE', 'Order is not eligible for refund.');
    }

    const payment = order.payments[0];
    if (!payment.gatewayPaymentId) {
      throw new AppError(400, 'MISSING_GATEWAY_PAYMENT', 'Gateway payment ID is missing.');
    }

    const gwRefund = await paymentGateway.issueRefund({
      gatewayPaymentId: payment.gatewayPaymentId,
      amountPaise: payment.amountPaise,
      reason: req.body.reason,
    });

    const refund = await prisma.$transaction(async (tx) => {
      const createdRefund = await tx.refund.create({
        data: {
          orderId: order.id,
          paymentId: payment.id,
          requestedById: req.auth!.id,
          amountPaise: payment.amountPaise,
          reason: req.body.reason,
          status: 'COMPLETED',
          gatewayRefundId: gwRefund.gatewayRefundId,
          processedAt: new Date(),
        },
      });

      await tx.order.update({ where: { id: order.id }, data: { status: 'REFUNDED' } });
      await tx.payment.update({ where: { id: payment.id }, data: { status: 'REFUNDED' } });

      for (const item of order.items) {
        await tx.purchaseEntitlement.updateMany({
          where: { orderItemId: item.id },
          data: { status: 'REVOKED' },
        });
        await tx.sellerBalance.update({
          where: { sellerId: item.sellerId },
          data: {
            availablePaise: { decrement: BigInt(item.sellerProceedsPaise) },
          },
        });
        await tx.transaction.create({
          data: {
            userId: item.sellerId,
            type: 'DEBIT_REFUND',
            amountPaise: BigInt(-item.sellerProceedsPaise),
            referenceType: 'REFUND',
            referenceId: createdRefund.id,
            description: `Refund debit for Order ${order.orderNumber}`,
          },
        });
      }

      return createdRefund;
    });

    await logAudit({
      actorId: req.auth!.id,
      action: 'ISSUE_REFUND',
      resourceType: 'ORDER',
      resourceId: order.id,
      details: { refundId: refund.id, reason: req.body.reason },
      ipAddress: req.ip,
    });

    await notifyUser({
      userId: order.buyerId,
      type: 'REFUND_COMPLETED',
      title: 'Refund Issued',
      message: `Your refund for Order ${order.orderNumber} has been initiated.`,
      link: '/buyer/payments',
      sendEmail: true,
    });

    res.status(201).json({ success: true, data: serializeJson(refund) });
  })
);

// D. COMMISSION MANAGEMENT (OWNER ONLY)
adminRouter.patch(
  '/commission/default',
  requireOwnerRole,
  validateBody(z.object({ defaultCommissionBps: z.number().int().min(0).max(5000) })),
  asyncHandler(async (req, res) => {
    const updated = await prisma.platformSetting.update({
      where: { id: 'default' },
      data: { defaultCommissionBps: req.body.defaultCommissionBps },
    });
    await logAudit({
      actorId: req.auth!.id,
      action: 'UPDATE_DEFAULT_COMMISSION',
      resourceType: 'PLATFORM_SETTING',
      resourceId: 'default',
      details: { defaultCommissionBps: req.body.defaultCommissionBps },
      ipAddress: req.ip,
    });
    res.json({ success: true, data: updated });
  })
);

adminRouter.patch(
  '/commission/seller/:sellerId',
  requireOwnerRole,
  validateBody(z.object({ customCommissionBps: z.number().int().min(0).max(5000).nullable() })),
  asyncHandler(async (req, res) => {
    const sellerId = String(req.params.sellerId);
    const balance = await prisma.sellerBalance.upsert({
      where: { sellerId },
      update: { customCommissionBps: req.body.customCommissionBps },
      create: {
        sellerId,
        customCommissionBps: req.body.customCommissionBps,
      },
    });
    await logAudit({
      actorId: req.auth!.id,
      action: 'UPDATE_SELLER_COMMISSION_OVERRIDE',
      resourceType: 'SELLER_BALANCE',
      resourceId: sellerId,
      details: { customCommissionBps: req.body.customCommissionBps },
      ipAddress: req.ip,
    });
    res.json({ success: true, data: serializeJson(balance) });
  })
);

// E. PLATFORM SETTINGS
adminRouter.get(
  '/settings',
  requireAdminAccess(PERMISSIONS.SETTINGS_MANAGE),
  asyncHandler(async (_req, res) => {
    const settings = await prisma.platformSetting.findUnique({ where: { id: 'default' } });
    res.json({ success: true, data: settings });
  })
);

adminRouter.patch(
  '/settings',
  requireAdminAccess(PERMISSIONS.SETTINGS_MANAGE),
  validateBody(
    z.object({
      announcementBanner: z.string().trim().max(300).nullable().optional(),
      autoPublishIdeas: z.boolean().optional(),
      maintenanceMode: z.boolean().optional(),
      premiumUnlockPricePaise: z.number().int().min(100).max(50000).optional(),
      featuredIdeaIds: z.array(z.string()).optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const settings = await prisma.platformSetting.update({
      where: { id: 'default' },
      data: req.body,
    });
    invalidatePlatformStatusCache();
    await logAudit({
      actorId: req.auth!.id,
      action: 'UPDATE_PLATFORM_SETTINGS',
      resourceType: 'PLATFORM_SETTING',
      resourceId: 'default',
      details: req.body,
      ipAddress: req.ip,
    });
    res.json({ success: true, data: settings });
  })
);

// F. EMPLOYEE MANAGEMENT (OWNER ONLY)
adminRouter.get(
  '/auto-list-sellers',
  requireOwnerRole,
  asyncHandler(async (_req, res) => {
    const sellers = await prisma.user.findMany({
      where: {
        deletedAt: null,
        OR: [
          { isVerifiedSeller: true },
          { autoListStatus: { in: ['ELIGIBLE', 'APPROVED', 'REVOKED'] } },
          { ideas: { some: {} } },
        ],
      },
      include: {
        profile: true,
        _count: { select: { ideas: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 150,
    });

    const salesCounts = await prisma.orderItem.groupBy({
      by: ['sellerId'],
      where: { order: { status: 'COMPLETED' } },
      _count: { id: true },
    });
    const salesMap = new Map(salesCounts.map((s) => [s.sellerId, s._count.id]));

    const enriched = sellers
      .map((s) => ({
        id: s.id,
        email: s.email,
        isVerifiedSeller: s.isVerifiedSeller,
        verifiedSellerAt: s.verifiedSellerAt,
        autoListStatus: s.autoListStatus,
        autoListApprovedAt: s.autoListApprovedAt,
        completedSales: salesMap.get(s.id) || 0,
        ideasCount: s._count.ideas,
        profile: s.profile,
      }))
      .sort((a, b) => b.completedSales - a.completedSales);

    res.json({ success: true, data: enriched });
  })
);

adminRouter.post(
  '/auto-list-sellers/:sellerId/review',
  requireOwnerRole,
  validateBody(
    z.object({
      action: z.enum(['APPROVE', 'REVOKE']),
      note: z.string().trim().max(300).optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const sellerId = String(req.params.sellerId);
    const seller = await prisma.user.findUnique({ where: { id: sellerId } });
    if (!seller) throw new AppError(404, 'USER_NOT_FOUND', 'Seller account not found.');

    const now = new Date();
    const isApprove = req.body.action === 'APPROVE';

    const updated = await prisma.user.update({
      where: { id: sellerId },
      data: {
        autoListStatus: isApprove ? 'APPROVED' : 'REVOKED',
        autoListReviewedById: req.auth!.id,
        ...(isApprove
          ? {
              isVerifiedSeller: true,
              verifiedSellerAt: seller.verifiedSellerAt ?? now,
              autoListApprovedAt: now,
            }
          : {}),
      },
    });

    await logAudit({
      actorId: req.auth!.id,
      action: isApprove ? 'APPROVE_SELLER_AUTO_LIST' : 'REVOKE_SELLER_AUTO_LIST',
      resourceType: 'USER',
      resourceId: sellerId,
      details: { note: req.body.note },
      ipAddress: req.ip,
    });

    await notifyUser({
      userId: sellerId,
      type: isApprove ? 'AUTO_LIST_APPROVED' : 'AUTO_LIST_REVOKED',
      title: isApprove ? 'Auto-Listing Permission Granted!' : 'Auto-Listing Permission Revoked',
      message: isApprove
        ? 'The platform owner reviewed your seller record and enabled Auto-Listing for your future idea submissions.'
        : `Your Auto-Listing permission was revoked by the platform owner. ${req.body.note || ''}`,
      link: '/seller',
      sendEmail: true,
    });

    res.json({
      success: true,
      data: {
        id: updated.id,
        isVerifiedSeller: updated.isVerifiedSeller,
        autoListStatus: updated.autoListStatus,
        autoListApprovedAt: updated.autoListApprovedAt,
      },
    });
  })
);

adminRouter.get(
  '/employees',
  requireOwnerRole,
  asyncHandler(async (_req, res) => {
    const employees = await prisma.employeeAccount.findMany({
      include: {
        user: { select: { id: true, email: true, profile: { select: { fullName: true, username: true } } } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, data: employees });
  })
);

adminRouter.post(
  '/employees',
  requireOwnerRole,
  validateBody(
    z.object({
      email: z.string().trim().email(),
      title: z.string().trim().min(2).max(80),
      roleCode: z.enum([ROLES.MODERATOR, ROLES.FINANCE_ADMIN, ROLES.SUPER_ADMIN]),
      permissions: z.array(z.string()).min(1),
    })
  ),
  asyncHandler(async (req, res) => {
    const targetUser = await prisma.user.findUnique({
      where: { email: req.body.email.toLowerCase() },
    });
    if (!targetUser) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User account with that email not found.');
    }

    const role = await prisma.role.findUniqueOrThrow({ where: { code: req.body.roleCode } });

    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: targetUser.id, roleId: role.id } },
      update: {},
      create: { userId: targetUser.id, roleId: role.id },
    });

    const employee = await prisma.employeeAccount.upsert({
      where: { userId: targetUser.id },
      update: {
        title: req.body.title,
        permissions: req.body.permissions,
        assignedById: req.auth!.id,
        revokedAt: null,
      },
      create: {
        userId: targetUser.id,
        title: req.body.title,
        permissions: req.body.permissions,
        assignedById: req.auth!.id,
      },
    });

    await logAudit({
      actorId: req.auth!.id,
      action: 'ASSIGN_EMPLOYEE_ADMIN',
      resourceType: 'EMPLOYEE_ACCOUNT',
      resourceId: employee.id,
      details: { email: req.body.email, roleCode: req.body.roleCode },
      ipAddress: req.ip,
    });

    res.status(201).json({ success: true, data: employee });
  })
);

adminRouter.post(
  '/employees/:id/revoke',
  requireOwnerRole,
  asyncHandler(async (req, res) => {
    const employee = await prisma.employeeAccount.update({
      where: { id: String(req.params.id) },
      data: { revokedAt: new Date() },
    });
    await logAudit({
      actorId: req.auth!.id,
      action: 'REVOKE_EMPLOYEE_ADMIN',
      resourceType: 'EMPLOYEE_ACCOUNT',
      resourceId: employee.id,
      ipAddress: req.ip,
    });
    res.json({ success: true, data: employee });
  })
);

// G. REPORTS & AUDIT LOGS
adminRouter.get(
  '/reports',
  requireAdminAccess(PERMISSIONS.REPORTS_READ),
  asyncHandler(async (_req, res) => {
    const [reports, disputes, categoryStats] = await Promise.all([
      prisma.report.findMany({
        include: { reporter: { select: { email: true, profile: { select: { fullName: true } } } } },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      prisma.dispute.findMany({
        include: {
          order: { select: { orderNumber: true, subtotalPaise: true } },
          openedBy: { select: { email: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      prisma.category.findMany({
        include: {
          ideas: {
            where: { deletedAt: null },
            select: { salesCount: true, pricePaise: true },
          },
        },
      }),
    ]);

    const categoryPerformance = categoryStats.map((cat) => ({
      id: cat.id,
      name: cat.name,
      totalIdeas: cat.ideas.length,
      totalSales: cat.ideas.reduce((s, i) => s + i.salesCount, 0),
    }));

    res.json({
      success: true,
      data: serializeJson({ reports, disputes, categoryPerformance }),
    });
  })
);

adminRouter.get(
  '/audit-logs',
  requireAdminAccess(PERMISSIONS.AUDIT_READ),
  asyncHandler(async (_req, res) => {
    const logs = await prisma.adminAuditLog.findMany({
      include: {
        actor: { select: { email: true, profile: { select: { fullName: true } } } },
      },
      orderBy: { createdAt: 'desc' },
      take: 150,
    });
    res.json({ success: true, data: logs });
  })
);
