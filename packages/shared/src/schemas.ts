import { z } from 'zod';
import { IDEA_STATUS, LICENSE_TYPES } from './constants.js';

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must not exceed 128 characters')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[0-9]/, 'Password must contain at least one number');

export const registerSchema = z.object({
  email: z.string().trim().email('Valid email address required').max(254),
  password: passwordSchema,
  fullName: z.string().trim().min(2, 'Full name is required').max(100),
  username: z
    .string()
    .trim()
    .min(3, 'Username must be at least 3 characters')
    .max(30)
    .regex(/^[a-zA-Z0-9_]+$/, 'Username can only contain letters, numbers, and underscores'),
  country: z.string().trim().min(2).max(64).default('India'),
});

export const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
  mfaCode: z.string().trim().length(6).optional(),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email(),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(16),
  newPassword: passwordSchema,
});

export const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  bio: z.string().trim().max(600).optional(),
  country: z.string().trim().min(2).max(64).optional(),
  avatarUrl: z.string().url().max(500).optional().or(z.literal('')),
});

export const ideaLicenseSchema = z.object({
  licenseType: z.enum([
    LICENSE_TYPES.NON_EXCLUSIVE,
    LICENSE_TYPES.EXCLUSIVE,
    LICENSE_TYPES.LIMITED,
    LICENSE_TYPES.CUSTOM,
  ]),
  commercialUse: z.boolean().default(true),
  resaleAllowed: z.boolean().default(false),
  redistributionAllowed: z.boolean().default(false),
  deliverablesSummary: z.string().trim().min(10, 'Describe what the buyer receives').max(2000),
  additionalTerms: z.string().trim().max(4000).optional().default(''),
  rightsConfirmed: z.literal(true, {
    errorMap: () => ({ message: 'You must confirm ownership/licensing rights' }),
  }),
});

export const createIdeaSchema = z.object({
  title: z.string().trim().min(5, 'Title must be at least 5 characters').max(140),
  categoryId: z.string().min(1, 'Category is required'),
  shortIntro: z.string().trim().min(20, 'Short introduction must be at least 20 characters').max(400),
  coverImageUrl: z.string().max(500).optional().default(''),
  descriptionHtml: z.string().trim().min(50, 'Complete idea description must be at least 50 characters').max(30000),
  problemSolved: z.string().trim().min(20, 'Explain the problem this idea solves').max(5000),
  howItWorks: z.string().trim().min(20, 'Explain how the idea works').max(8000),
  potentialApps: z.string().trim().min(10, 'List potential applications').max(5000),
  benefits: z.string().trim().min(10, 'List benefits and advantages').max(5000),
  pricePaise: z
    .number()
    .int('Price must be whole paise')
    .min(4900, 'Minimum listing price is ₹49')
    .max(500000000, 'Maximum listing price is ₹50,00,000'),
  textDeliverableComplete: z.boolean().default(false),
  license: ideaLicenseSchema,
});

export const draftIdeaSchema = z.object({
  title: z.string().trim().min(2, 'Title must be at least 2 characters').max(140).default('Untitled Idea Draft'),
  categoryId: z.string().min(1, 'Category is required'),
  shortIntro: z.string().trim().max(400).optional().default(''),
  coverImageUrl: z.string().max(500).optional().default(''),
  descriptionHtml: z.string().trim().max(30000).optional().default(''),
  problemSolved: z.string().trim().max(5000).optional().default(''),
  howItWorks: z.string().trim().max(8000).optional().default(''),
  potentialApps: z.string().trim().max(5000).optional().default(''),
  benefits: z.string().trim().max(5000).optional().default(''),
  pricePaise: z
    .number()
    .int('Price must be whole paise')
    .min(4900, 'Minimum listing price is ₹49')
    .max(500000000, 'Maximum listing price is ₹50,00,000')
    .default(149900),
  textDeliverableComplete: z.boolean().default(false),
  license: z
    .object({
      licenseType: z
        .enum([
          LICENSE_TYPES.NON_EXCLUSIVE,
          LICENSE_TYPES.EXCLUSIVE,
          LICENSE_TYPES.LIMITED,
          LICENSE_TYPES.CUSTOM,
        ])
        .default(LICENSE_TYPES.NON_EXCLUSIVE),
      commercialUse: z.boolean().default(true),
      resaleAllowed: z.boolean().default(false),
      redistributionAllowed: z.boolean().default(false),
      deliverablesSummary: z.string().trim().max(2000).optional().default(''),
      additionalTerms: z.string().trim().max(4000).optional().default(''),
      rightsConfirmed: z.boolean().default(false),
    })
    .optional(),
});

export const updateIdeaSchema = draftIdeaSchema.partial().extend({
  status: z.enum([IDEA_STATUS.DRAFT, IDEA_STATUS.ARCHIVED]).optional(),
});

export const checkoutCreateOrderSchema = z.object({
  ideaId: z.string().min(1),
  acceptedAgreement: z.literal(true, {
    errorMap: () => ({ message: 'You must accept the seller purchase & ownership terms' }),
  }),
  idempotencyKey: z.string().min(12).max(128),
});

export const verifyPaymentSchema = z.object({
  orderId: z.string().min(1).optional(),
  premiumUnlockId: z.string().min(1).optional(),
  gatewayOrderId: z.string().min(1),
  gatewayPaymentId: z.string().min(1),
  gatewaySignature: z.string().min(1),
});

export const premiumDiscoverySchema = z.object({
  q: z.string().trim().max(120).optional().default(''),
  categorySlug: z.string().trim().max(80).optional().default(''),
  minPricePaise: z.number().int().min(0).optional(),
  maxPricePaise: z.number().int().min(0).optional(),
});

export const createReviewSchema = z.object({
  ideaId: z.string().min(1),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(10, 'Review must be at least 10 characters').max(2000),
});

export const sellerResponseSchema = z.object({
  response: z.string().trim().min(5).max(1500),
});

export const upiIdRegex = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z]{2,32}$/;

export const createBankAccountSchema = z.discriminatedUnion('payoutMethod', [
  z.object({
    payoutMethod: z.literal('UPI'),
    accountHolderName: z.string().trim().min(2, 'Account holder name is required').max(120),
    upiId: z
      .string()
      .trim()
      .toLowerCase()
      .regex(upiIdRegex, 'Enter a valid UPI ID (e.g. name@okicici or 9876543210@ybl)'),
  }),
  z.object({
    payoutMethod: z.literal('BANK').default('BANK'),
    accountHolderName: z.string().trim().min(2, 'Account holder name is required').max(120),
    accountNumber: z.string().trim().min(6).max(34).regex(/^[0-9]+$/, 'Invalid account number'),
    ifscCode: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'Invalid Indian IFSC code'),
    bankName: z.string().trim().min(2).max(120),
    upiId: z
      .string()
      .trim()
      .toLowerCase()
      .regex(upiIdRegex, 'Invalid UPI ID format')
      .optional()
      .or(z.literal('')),
  }),
]);

export const requestWithdrawalSchema = z.object({
  bankAccountId: z.string().min(1),
  amountPaise: z.number().int().min(10000, 'Minimum withdrawal is ₹100'),
});

export const reportSubmissionSchema = z.object({
  targetType: z.enum(['IDEA', 'REVIEW', 'ORDER']),
  targetId: z.string().min(1),
  reason: z.string().trim().min(5).max(120),
  details: z.string().trim().min(10).max(2000),
});

export const categorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9-]+$/),
  description: z.string().trim().min(5).max(300),
  iconName: z.string().trim().min(1).max(50).default('Lightbulb'),
  sortOrder: z.number().int().min(0).max(1000).default(0),
});
