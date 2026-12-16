import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { createBankAccountSchema, formatINR, requestWithdrawalSchema } from '@syi/shared';
import { encryptSensitive } from '../lib/crypto.js';
import { AppError, asyncHandler } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { serializeJson } from '../lib/serialize.js';
import { requireAuth, requireVerifiedEmail } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { notifyUser } from '../services/notification.service.js';

export const financeRouter = Router();
financeRouter.use(requireAuth);

financeRouter.get(
  '/wallet',
  asyncHandler(async (req, res) => {
    const sellerId = req.auth!.id;
    const [balance, bankAccounts, payouts, transactions] = await Promise.all([
      prisma.sellerBalance.upsert({
        where: { sellerId },
        update: {},
        create: { sellerId },
      }),
      prisma.sellerBankAccount.findMany({
        where: { sellerId },
        select: {
          id: true,
          payoutMethod: true,
          accountHolderName: true,
          accountNumberLast4: true,
          ifscCode: true,
          bankName: true,
          upiId: true,
          kycStatus: true,
          isDefault: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.sellerPayout.findMany({
        where: { sellerId },
        include: {
          bankAccount: {
            select: {
              payoutMethod: true,
              accountHolderName: true,
              bankName: true,
              accountNumberLast4: true,
              upiId: true,
              ifscCode: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.transaction.findMany({
        where: { userId: sellerId },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    ]);

    res.json({
      success: true,
      data: serializeJson({
        balance,
        bankAccounts,
        payouts,
        transactions,
      }),
    });
  })
);

financeRouter.post(
  '/bank-accounts',
  requireVerifiedEmail,
  validateBody(createBankAccountSchema),
  asyncHandler(async (req, res) => {
    const body = req.body;
    const isUpi = body.payoutMethod === 'UPI';

    const account = await prisma.sellerBankAccount.create({
      data: isUpi
        ? {
            sellerId: req.auth!.id,
            payoutMethod: 'UPI',
            accountHolderName: body.accountHolderName,
            upiId: body.upiId,
            bankName: 'UPI',
            kycStatus: 'VERIFIED',
          }
        : {
            sellerId: req.auth!.id,
            payoutMethod: 'BANK',
            accountHolderName: body.accountHolderName,
            accountNumberLast4: body.accountNumber.slice(-4),
            accountNumberEnc: encryptSensitive(body.accountNumber),
            ifscCode: body.ifscCode,
            bankName: body.bankName,
            upiId: body.upiId || null,
            kycStatus: 'PENDING',
          },
      select: {
        id: true,
        payoutMethod: true,
        accountHolderName: true,
        accountNumberLast4: true,
        ifscCode: true,
        bankName: true,
        upiId: true,
        kycStatus: true,
        isDefault: true,
        createdAt: true,
      },
    });

    res.status(201).json({ success: true, data: account });
  })
);

financeRouter.delete(
  '/bank-accounts/:id',
  requireVerifiedEmail,
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const account = await prisma.sellerBankAccount.findFirst({
      where: { id, sellerId: req.auth!.id },
      include: { _count: { select: { payouts: true } } },
    });
    if (!account) throw new AppError(404, 'ACCOUNT_NOT_FOUND', 'Payout method not found.');
    if (account._count.payouts > 0) {
      throw new AppError(
        409,
        'ACCOUNT_HAS_PAYOUTS',
        'Cannot remove a payout destination linked to existing payout history.'
      );
    }
    await prisma.sellerBankAccount.delete({ where: { id: account.id } });
    res.json({ success: true });
  })
);

financeRouter.post(
  '/withdrawals',
  requireVerifiedEmail,
  validateBody(requestWithdrawalSchema),
  asyncHandler(async (req, res) => {
    const { bankAccountId, amountPaise } = req.body;
    const sellerId = req.auth!.id;

    const bank = await prisma.sellerBankAccount.findFirst({
      where: { id: bankAccountId, sellerId },
    });
    if (!bank) {
      throw new AppError(404, 'BANK_NOT_FOUND', 'Selected payout destination not found.');
    }
    if (bank.kycStatus === 'REJECTED') {
      throw new AppError(
        403,
        'PAYOUT_METHOD_REJECTED',
        'This payout destination was rejected. Add a valid UPI ID or bank account.'
      );
    }

    const destinationLabel =
      bank.payoutMethod === 'UPI' || bank.upiId
        ? `UPI (${bank.upiId})`
        : `${bank.bankName} (•••• ${bank.accountNumberLast4})`;

    const payout = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const balance = await tx.sellerBalance.findUnique({ where: { sellerId } });
      if (!balance || balance.availablePaise < BigInt(amountPaise)) {
        throw new AppError(
          400,
          'INSUFFICIENT_SETTLED_BALANCE',
          'Insufficient available settled balance for this withdrawal.'
        );
      }

      const updatedBalance = await tx.sellerBalance.update({
        where: { sellerId },
        data: {
          availablePaise: { decrement: BigInt(amountPaise) },
          pendingPaise: { increment: BigInt(amountPaise) },
        },
      });

      const createdPayout = await tx.sellerPayout.create({
        data: {
          sellerId,
          bankAccountId: bank.id,
          amountPaise: BigInt(amountPaise),
          status: 'PENDING',
        },
      });

      await tx.transaction.create({
        data: {
          userId: sellerId,
          type: 'DEBIT_PAYOUT',
          amountPaise: BigInt(-amountPaise),
          balanceAfterPaise: updatedBalance.availablePaise,
          referenceType: 'SELLER_PAYOUT',
          referenceId: createdPayout.id,
          description: `Payout request to ${destinationLabel} (awaiting Owner approval)`,
        },
      });

      return createdPayout;
    });

    await notifyUser({
      userId: sellerId,
      type: 'PAYOUT_REQUESTED',
      title: 'Payout Request Submitted',
      message: `Your payout of ${formatINR(amountPaise, true)} to ${destinationLabel} is waiting for Owner approval.`,
      link: '/seller/earnings',
    });

    const owners = await prisma.user.findMany({
      where: { roles: { some: { role: { code: 'OWNER' } } } },
      select: { id: true },
    });
    for (const owner of owners) {
      await notifyUser({
        userId: owner.id,
        type: 'PAYOUT_APPROVAL_NEEDED',
        title: 'New Seller Payout Request',
        message: `A seller requested a ${formatINR(amountPaise, true)} payout to ${destinationLabel}.`,
        link: '/admin',
      });
    }

    res.status(201).json({ success: true, data: serializeJson(payout) });
  })
);
