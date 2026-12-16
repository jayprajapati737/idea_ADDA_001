import { Prisma } from '@prisma/client';
import { formatINR } from '@syi/shared';
import { AppError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { notifyUser } from './notification.service.js';

export function buildAgreementSnapshotText(params: {
  ideaTitle: string;
  sellerName: string;
  licenseType: string;
  commercialUse: boolean;
  resaleAllowed: boolean;
  redistributionAllowed: boolean;
  deliverablesSummary: string;
  additionalTerms?: string | null;
  pricePaise: number;
  version: number;
}): string {
  return [
    `SELL YOUR IDEA — PURCHASE & OWNERSHIP AGREEMENT (v${params.version})`,
    `Idea: ${params.ideaTitle}`,
    `Seller: ${params.sellerName}`,
    `Purchase Price: ${formatINR(params.pricePaise, true)}`,
    `License Type: ${params.licenseType}`,
    `Commercial Usage Permitted: ${params.commercialUse ? 'Yes' : 'No'}`,
    `Resale Permitted: ${params.resaleAllowed ? 'Yes' : 'No'}`,
    `Redistribution Permitted: ${params.redistributionAllowed ? 'Yes' : 'No'}`,
    `Included Deliverables: ${params.deliverablesSummary}`,
    params.additionalTerms ? `Additional Seller Terms: ${params.additionalTerms}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Idempotently fulfills a verified payment inside a database transaction.
 * Used by both synchronous Checkout Verification and asynchronous Payment Webhooks.
 */
export async function fulfillVerifiedPayment(params: {
  gatewayOrderId: string;
  gatewayPaymentId: string;
  gatewaySignature?: string;
  method?: string;
}) {
  const payment = await prisma.payment.findUnique({
    where: { gatewayOrderId: params.gatewayOrderId },
    include: {
      order: {
        include: {
          items: {
            include: {
              idea: { include: { license: true } },
            },
          },
        },
      },
      premiumUnlock: true,
    },
  });

  if (!payment) {
    throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment record not found.');
  }

  // Duplicate payment prevention: already finalized
  if (payment.status === 'SUCCESSFUL') {
    return { alreadyProcessed: true, payment };
  }

  const now = new Date();

  const result = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    // Re-check inside transaction for concurrency safety
    const freshPayment = await tx.payment.findUniqueOrThrow({
      where: { id: payment.id },
    });
    if (freshPayment.status === 'SUCCESSFUL') {
      return { alreadyProcessed: true, payment: freshPayment };
    }

    const updatedPayment = await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: 'SUCCESSFUL',
        gatewayPaymentId: params.gatewayPaymentId,
        gatewaySignature: params.gatewaySignature || freshPayment.gatewaySignature,
        method: params.method || freshPayment.method || 'ONLINE',
        paidAt: now,
      },
    });

    if (payment.order) {
      const order = payment.order;
      await tx.order.update({
        where: { id: order.id },
        data: { status: 'COMPLETED', completedAt: now },
      });

      for (const item of order.items) {
        // Exclusive rights concurrency lock: prevent double-sale of an Exclusive idea
        if (item.idea.license?.licenseType === 'EXCLUSIVE') {
          const lockResult = await tx.idea.updateMany({
            where: { id: item.ideaId, isExclusiveSold: false },
            data: { isExclusiveSold: true, status: 'ARCHIVED' },
          });
          if (lockResult.count === 0) {
            throw new AppError(
              409,
              'EXCLUSIVE_ALREADY_SOLD',
              'This exclusive idea was just purchased by another buyer. Payment requires refund.'
            );
          }
        }

        // Automatic Idea Delivery: grant buyer entitlement immediately
        await tx.purchaseEntitlement.upsert({
          where: {
            buyerId_ideaId: {
              buyerId: order.buyerId,
              ideaId: item.ideaId,
            },
          },
          update: {
            status: 'ACTIVE',
            deliveredAt: now,
          },
          create: {
            buyerId: order.buyerId,
            ideaId: item.ideaId,
            orderItemId: item.id,
            status: 'ACTIVE',
            deliveredAt: now,
          },
        });

        await tx.idea.update({
          where: { id: item.ideaId },
          data: {
            salesCount: { increment: 1 },
            trendingScore: { increment: 5 },
          },
        });

        const updatedBalance = await tx.sellerBalance.upsert({
          where: { sellerId: item.sellerId },
          update: {
            availablePaise: { increment: BigInt(item.sellerProceedsPaise) },
            totalEarnedPaise: { increment: BigInt(item.sellerProceedsPaise) },
          },
          create: {
            sellerId: item.sellerId,
            availablePaise: BigInt(item.sellerProceedsPaise),
            totalEarnedPaise: BigInt(item.sellerProceedsPaise),
          },
        });

        // Ledger entry: Seller net sale credit
        await tx.transaction.create({
          data: {
            userId: item.sellerId,
            type: 'CREDIT_SALE',
            amountPaise: BigInt(item.sellerProceedsPaise),
            balanceAfterPaise: updatedBalance.availablePaise,
            referenceType: 'ORDER_ITEM',
            referenceId: item.id,
            description: `Sale proceeds for "${item.ideaTitleSnapshot}" (Order ${order.orderNumber})`,
            metadata: {
              grossPaise: item.unitPricePaise,
              commissionBps: item.commissionBps,
              commissionPaise: item.commissionPaise,
            },
          },
        });

        // Ledger entry: Platform commission (strictly separated from ₹20 discovery fee)
        await tx.transaction.create({
          data: {
            userId: null,
            type: 'DEBIT_COMMISSION',
            amountPaise: BigInt(item.commissionPaise),
            referenceType: 'ORDER_ITEM',
            referenceId: item.id,
            description: `Platform commission (${(item.commissionBps / 100).toFixed(2)}%) on Order ${order.orderNumber}`,
          },
        });

        // 25+ completed sales milestone: auto-verify seller & mark eligible for Owner auto-list review
        const sellerCompletedSales = await tx.orderItem.count({
          where: { sellerId: item.sellerId, order: { status: 'COMPLETED' } },
        });
        if (sellerCompletedSales >= 25) {
          const sellerRecord = await tx.user.findUnique({
            where: { id: item.sellerId },
            select: { isVerifiedSeller: true, autoListStatus: true },
          });
          if (sellerRecord && (!sellerRecord.isVerifiedSeller || sellerRecord.autoListStatus === 'NONE')) {
            await tx.user.update({
              where: { id: item.sellerId },
              data: {
                isVerifiedSeller: true,
                verifiedSellerAt: now,
                ...(sellerRecord.autoListStatus === 'NONE' ? { autoListStatus: 'ELIGIBLE' } : {}),
              },
            });
          }
        }
      }
    }

    if (payment.premiumUnlock) {
      await tx.premiumUnlock.update({
        where: { id: payment.premiumUnlock.id },
        data: { status: 'ACTIVE' },
      });

      await tx.transaction.create({
        data: {
          userId: payment.premiumUnlock.buyerId,
          type: 'CREDIT_DISCOVERY_FEE',
          amountPaise: BigInt(payment.amountPaise),
          referenceType: 'PREMIUM_UNLOCK',
          referenceId: payment.premiumUnlock.id,
          description: 'Premium Discovery unlock fee (10 top-rated matching listings)',
        },
      });
    }

    return { alreadyProcessed: false, payment: updatedPayment };
  });

  if (!result.alreadyProcessed && payment.order) {
    const order = payment.order;
    await notifyUser({
      userId: order.buyerId,
      type: 'IDEA_DELIVERED',
      title: 'Purchase Confirmed & Idea Delivered',
      message: `Order ${order.orderNumber} is complete. Your purchased materials are unlocked in My Purchases.`,
      link: '/buyer/purchases',
      sendEmail: true,
    });

    for (const item of order.items) {
      await notifyUser({
        userId: item.sellerId,
        type: 'NEW_SALE',
        title: 'You Made a Sale!',
        message: `"${item.ideaTitleSnapshot}" was purchased. ${formatINR(item.sellerProceedsPaise, true)} has been credited to your earnings.`,
        link: '/seller/earnings',
        sendEmail: true,
      });

      const sellerMilestone = await prisma.user.findUnique({
        where: { id: item.sellerId },
        select: {
          email: true,
          isVerifiedSeller: true,
          autoListStatus: true,
          profile: { select: { fullName: true } },
        },
      });
      if (sellerMilestone?.isVerifiedSeller && sellerMilestone.autoListStatus === 'ELIGIBLE') {
        const completedCount = await prisma.orderItem.count({
          where: { sellerId: item.sellerId, order: { status: 'COMPLETED' } },
        });
        if (completedCount === 25) {
          await notifyUser({
            userId: item.sellerId,
            type: 'VERIFIED_SELLER_MILESTONE',
            title: 'Verified Seller Status Unlocked (25+ Sales)!',
            message:
              'Congratulations! You reached 25+ completed idea sales. You are now a Verified Seller and queued for Owner Auto-Listing approval.',
            link: '/seller',
            sendEmail: true,
          });
          const owners = await prisma.user.findMany({
            where: { roles: { some: { role: { code: 'OWNER' } } } },
            select: { id: true },
          });
          for (const owner of owners) {
            await notifyUser({
              userId: owner.id,
              type: 'AUTO_LIST_ELIGIBLE',
              title: 'Seller Eligible for Auto-Listing',
              message: `${sellerMilestone.profile?.fullName || sellerMilestone.email} reached 25+ sales and is ready for your Auto-List permission review.`,
              link: '/admin',
            });
          }
        }
      }
    }
  }

  if (!result.alreadyProcessed && payment.premiumUnlock) {
    await notifyUser({
      userId: payment.premiumUnlock.buyerId,
      type: 'PREMIUM_UNLOCK',
      title: 'Premium Discovery Unlocked',
      message: 'Your 10 top-rated matching listings are now unlocked.',
      link: '/buyer/premium-discovery',
    });
  }

  return result;
}
