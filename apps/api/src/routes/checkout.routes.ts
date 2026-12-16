import { Router, Request } from 'express';
import {
  calculateCommission,
  checkoutCreateOrderSchema,
  DEFAULT_COMMISSION_BPS,
  verifyPaymentSchema,
} from '@syi/shared';
import { randomToken } from '../lib/crypto.js';
import { AppError, asyncHandler } from '../lib/errors.js';
import { paymentGateway } from '../lib/payment-gateway.js';
import { prisma } from '../lib/prisma.js';
import { serializeJson } from '../lib/serialize.js';
import { requireAuth, requireVerifiedEmail } from '../middleware/auth.js';
import { checkoutLimiter } from '../middleware/rateLimit.js';
import { validateBody } from '../middleware/validate.js';
import {
  buildAgreementSnapshotText,
  fulfillVerifiedPayment,
} from '../services/checkout.service.js';
import { notifyUser } from '../services/notification.service.js';

export const checkoutRouter = Router();

checkoutRouter.get('/gateway-status', (_req, res) => {
  res.json({
    success: true,
    data: paymentGateway.getStatus(),
  });
});

checkoutRouter.post(
  '/preview',
  requireAuth,
  asyncHandler(async (req, res) => {
    const ideaId = String(req.body?.ideaId || '');
    if (!ideaId) throw new AppError(400, 'IDEA_ID_REQUIRED', 'ideaId is required.');

    const idea = await prisma.idea.findFirst({
      where: { id: ideaId, status: 'PUBLISHED', deletedAt: null },
      include: {
        category: true,
        license: true,
        seller: { include: { profile: true, sellerBalance: true } },
        files: { select: { id: true, originalName: true, mimeType: true, sizeBytes: true } },
      },
    });
    if (!idea) throw new AppError(404, 'IDEA_NOT_FOUND', 'Idea is not available for purchase.');
    if (idea.sellerId === req.auth!.id) {
      throw new AppError(400, 'SELF_PURCHASE', 'You cannot purchase your own idea listing.');
    }
    if (idea.isExclusiveSold) {
      throw new AppError(409, 'EXCLUSIVE_SOLD', 'This exclusive idea has already been sold.');
    }

    const existingEntitlement = await prisma.purchaseEntitlement.findUnique({
      where: { buyerId_ideaId: { buyerId: req.auth!.id, ideaId: idea.id } },
    });
    if (existingEntitlement?.status === 'ACTIVE') {
      throw new AppError(409, 'ALREADY_OWNED', 'You have already purchased this idea.');
    }

    const settings = await prisma.platformSetting.findUnique({ where: { id: 'default' } });
    const commissionBps =
      idea.seller.sellerBalance?.customCommissionBps ??
      settings?.defaultCommissionBps ??
      DEFAULT_COMMISSION_BPS;

    const breakdown = calculateCommission(idea.pricePaise, commissionBps);
    const agreementText = buildAgreementSnapshotText({
      ideaTitle: idea.title,
      sellerName: idea.seller.profile?.fullName || 'Verified Seller',
      licenseType: idea.license?.licenseType || 'NON_EXCLUSIVE',
      commercialUse: idea.license?.commercialUse ?? true,
      resaleAllowed: idea.license?.resaleAllowed ?? false,
      redistributionAllowed: idea.license?.redistributionAllowed ?? false,
      deliverablesSummary: idea.license?.deliverablesSummary || 'Complete digital concept package',
      additionalTerms: idea.license?.additionalTerms,
      pricePaise: idea.pricePaise,
      version: idea.license?.version ?? 1,
    });

    res.json({
      success: true,
      data: {
        idea: {
          id: idea.id,
          slug: idea.slug,
          title: idea.title,
          coverImageUrl: idea.coverImageUrl,
          category: idea.category.name,
          sellerName: idea.seller.profile?.fullName || 'Seller',
          fileCount: idea.files.length,
        },
        buyerPaysPaise: breakdown.grossPaise,
        commissionPaise: breakdown.commissionPaise,
        sellerProceedsPaise: breakdown.sellerProceedsPaise,
        license: idea.license,
        agreementText,
        gatewayStatus: paymentGateway.getStatus(),
      },
    });
  })
);

checkoutRouter.post(
  '/orders',
  requireAuth,
  requireVerifiedEmail,
  checkoutLimiter,
  validateBody(checkoutCreateOrderSchema),
  asyncHandler(async (req, res) => {
    const { ideaId, idempotencyKey } = req.body;

    // Prevent duplicate checkout order creation on retries
    const existingPayment = await prisma.payment.findUnique({
      where: { idempotencyKey },
      include: { order: true },
    });
    if (existingPayment?.order) {
      res.json({
        success: true,
        data: serializeJson({
          orderId: existingPayment.order.id,
          orderNumber: existingPayment.order.orderNumber,
          gateway: existingPayment.gateway,
          gatewayOrderId: existingPayment.gatewayOrderId,
          amountPaise: existingPayment.amountPaise,
          currency: existingPayment.currency,
          keyId: process.env.RAZORPAY_KEY_ID || '',
        }),
      });
      return;
    }

    const idea = await prisma.idea.findFirst({
      where: { id: ideaId, status: 'PUBLISHED', deletedAt: null },
      include: {
        license: true,
        seller: { include: { profile: true, sellerBalance: true } },
      },
    });
    if (!idea || !idea.license) {
      throw new AppError(404, 'IDEA_NOT_FOUND', 'Idea listing is not available.');
    }
    if (idea.sellerId === req.auth!.id) {
      throw new AppError(400, 'SELF_PURCHASE', 'You cannot purchase your own idea.');
    }
    if (idea.isExclusiveSold) {
      throw new AppError(409, 'EXCLUSIVE_SOLD', 'This exclusive idea is no longer available.');
    }

    const owned = await prisma.purchaseEntitlement.findUnique({
      where: { buyerId_ideaId: { buyerId: req.auth!.id, ideaId: idea.id } },
    });
    if (owned?.status === 'ACTIVE') {
      throw new AppError(409, 'ALREADY_OWNED', 'You already own this idea.');
    }

    const settings = await prisma.platformSetting.findUnique({ where: { id: 'default' } });
    const commissionBps =
      idea.seller.sellerBalance?.customCommissionBps ??
      settings?.defaultCommissionBps ??
      DEFAULT_COMMISSION_BPS;
    const breakdown = calculateCommission(idea.pricePaise, commissionBps);

    const orderNumber = `SYI-${Date.now().toString().slice(-6)}-${randomToken(3).toUpperCase()}`;

    // Create gateway order FIRST (fails cleanly with 503 if credentials are not configured)
    const gwOrder = await paymentGateway.createGatewayOrder({
      amountPaise: breakdown.grossPaise,
      receipt: orderNumber,
      notes: {
        ideaId: idea.id,
        buyerId: req.auth!.id,
        sellerId: idea.sellerId,
      },
    });

    const agreementText = buildAgreementSnapshotText({
      ideaTitle: idea.title,
      sellerName: idea.seller.profile?.fullName || 'Verified Seller',
      licenseType: idea.license.licenseType,
      commercialUse: idea.license.commercialUse,
      resaleAllowed: idea.license.resaleAllowed,
      redistributionAllowed: idea.license.redistributionAllowed,
      deliverablesSummary: idea.license.deliverablesSummary,
      additionalTerms: idea.license.additionalTerms,
      pricePaise: breakdown.grossPaise,
      version: idea.license.version,
    });

    const order = await prisma.order.create({
      data: {
        orderNumber,
        buyerId: req.auth!.id,
        status: 'PENDING',
        subtotalPaise: breakdown.grossPaise,
        commissionBps: breakdown.commissionBps,
        commissionPaise: breakdown.commissionPaise,
        sellerProceedsPaise: breakdown.sellerProceedsPaise,
        items: {
          create: {
            ideaId: idea.id,
            sellerId: idea.sellerId,
            ideaTitleSnapshot: idea.title,
            unitPricePaise: breakdown.grossPaise,
            commissionBps: breakdown.commissionBps,
            commissionPaise: breakdown.commissionPaise,
            sellerProceedsPaise: breakdown.sellerProceedsPaise,
            agreement: {
              create: {
                licenseType: idea.license.licenseType,
                commercialUse: idea.license.commercialUse,
                resaleAllowed: idea.license.resaleAllowed,
                redistributionAllowed: idea.license.redistributionAllowed,
                deliverablesSummary: idea.license.deliverablesSummary,
                additionalTerms: idea.license.additionalTerms,
                licenseVersion: idea.license.version,
                agreementTextSnapshot: agreementText,
                acceptedByBuyer: true,
                acceptedIp: req.ip || null,
              },
            },
          },
        },
        payments: {
          create: {
            gateway: gwOrder.gateway,
            gatewayOrderId: gwOrder.gatewayOrderId,
            amountPaise: gwOrder.amountPaise,
            currency: gwOrder.currency,
            status: 'PENDING',
            idempotencyKey,
          },
        },
      },
    });

    res.status(201).json({
      success: true,
      data: {
        orderId: order.id,
        orderNumber: order.orderNumber,
        gateway: gwOrder.gateway,
        gatewayOrderId: gwOrder.gatewayOrderId,
        amountPaise: gwOrder.amountPaise,
        currency: gwOrder.currency,
        keyId: gwOrder.keyId,
      },
    });
  })
);

checkoutRouter.post(
  '/verify',
  requireAuth,
  checkoutLimiter,
  validateBody(verifyPaymentSchema),
  asyncHandler(async (req, res) => {
    const { gatewayOrderId, gatewayPaymentId, gatewaySignature } = req.body;

    const signatureValid = paymentGateway.verifyCheckoutSignature({
      gatewayOrderId,
      gatewayPaymentId,
      gatewaySignature,
    });

    if (!signatureValid) {
      const payment = await prisma.payment.findUnique({ where: { gatewayOrderId } });
      if (payment) {
        await prisma.payment.update({
          where: { id: payment.id },
          data: { status: 'FAILED', failureReason: 'Gateway signature verification failed' },
        });
        if (payment.orderId) {
          await prisma.order.update({
            where: { id: payment.orderId },
            data: { status: 'FAILED' },
          });
          await notifyUser({
            userId: req.auth!.id,
            type: 'PAYMENT_FAILED',
            title: 'Payment Verification Failed',
            message: 'Your payment signature could not be verified. No access was granted.',
            link: '/buyer/payments',
          });
        }
      }
      throw new AppError(400, 'INVALID_PAYMENT_SIGNATURE', 'Payment signature verification failed.');
    }

    const result = await fulfillVerifiedPayment({
      gatewayOrderId,
      gatewayPaymentId,
      gatewaySignature,
    });

    res.json({
      success: true,
      data: {
        verified: true,
        alreadyProcessed: result.alreadyProcessed,
        orderId: result.payment.orderId,
        premiumUnlockId: result.payment.premiumUnlockId,
      },
    });
  })
);

checkoutRouter.get(
  '/my-payments',
  requireAuth,
  asyncHandler(async (req, res) => {
    const [orders, premiumUnlocks] = await Promise.all([
      prisma.order.findMany({
        where: { buyerId: req.auth!.id },
        include: {
          items: { select: { ideaId: true, ideaTitleSnapshot: true, unitPricePaise: true } },
          payments: {
            select: {
              id: true,
              gateway: true,
              gatewayOrderId: true,
              gatewayPaymentId: true,
              method: true,
              amountPaise: true,
              status: true,
              paidAt: true,
              createdAt: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.premiumUnlock.findMany({
        where: { buyerId: req.auth!.id },
        include: {
          payment: {
            select: {
              gatewayOrderId: true,
              gatewayPaymentId: true,
              status: true,
              amountPaise: true,
              paidAt: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    res.json({
      success: true,
      data: serializeJson({ orders, premiumUnlocks }),
    });
  })
);

export const webhookHandler = asyncHandler(async (req: Request, res) => {
  const signature = String(req.headers['x-razorpay-signature'] || '');
  const rawBody = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : JSON.stringify(req.body);
  const signatureValid = paymentGateway.verifyWebhookSignature(rawBody, signature);

  if (!signatureValid) {
    throw new AppError(401, 'INVALID_WEBHOOK_SIGNATURE', 'Webhook signature verification failed.');
  }

  const parsed = Buffer.isBuffer(req.body) ? JSON.parse(rawBody) : req.body;
  const eventId = String(
    req.headers['x-razorpay-event-id'] ||
      `${parsed?.event || 'unknown'}-${parsed?.payload?.payment?.entity?.id || Date.now()}`
  );

  // Deduplicate webhook events
  const existing = await prisma.paymentWebhook.findUnique({ where: { eventId } });
  if (existing) {
    res.json({ success: true, deduplicated: true });
    return;
  }

  await prisma.paymentWebhook.create({
    data: {
      gateway: 'RAZORPAY',
      eventId,
      eventType: String(parsed?.event || 'unknown'),
      signatureValid: true,
      payload: parsed,
    },
  });

  const eventType = String(parsed?.event || '');
  const paymentEntity = parsed?.payload?.payment?.entity;

  if (eventType === 'payment.captured' && paymentEntity?.order_id && paymentEntity?.id) {
    await fulfillVerifiedPayment({
      gatewayOrderId: paymentEntity.order_id,
      gatewayPaymentId: paymentEntity.id,
      method: paymentEntity.method?.toUpperCase(),
    });
  } else if (eventType === 'payment.failed' && paymentEntity?.order_id) {
    const payment = await prisma.payment.findUnique({
      where: { gatewayOrderId: paymentEntity.order_id },
    });
    if (payment && payment.status === 'PENDING') {
      await prisma.payment.update({
        where: { id: payment.id },
        data: {
          status: 'FAILED',
          failureReason: paymentEntity.error_description || 'Gateway reported payment failure',
        },
      });
      if (payment.orderId) {
        await prisma.order.update({
          where: { id: payment.orderId },
          data: { status: 'FAILED' },
        });
      }
    }
  }

  await prisma.paymentWebhook.update({
    where: { eventId },
    data: { processedAt: new Date() },
  });

  res.json({ success: true });
});
