import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

function requiredInProd(name: string, devFallback: string): string {
  const val = process.env[name];
  if (val && val.trim().length > 0) return val;
  if (process.env.NODE_ENV === 'production') {
    throw new Error(`Missing required environment variable in production: ${name}`);
  }
  return devFallback;
}

export const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: Number(process.env.PORT || 4000),
  APP_URL: process.env.APP_URL || 'http://localhost:5173',
  API_URL: process.env.API_URL || 'http://localhost:4000',
  CORS_ORIGIN: process.env.CORS_ORIGIN || 'http://localhost:5173',
  DATABASE_URL: process.env.DATABASE_URL || '',

  JWT_ACCESS_SECRET: requiredInProd(
    'JWT_ACCESS_SECRET',
    'dev-only-access-secret-change-in-production-32chars'
  ),
  JWT_REFRESH_SECRET: requiredInProd(
    'JWT_REFRESH_SECRET',
    'dev-only-refresh-secret-change-in-production-32chars'
  ),
  JWT_ACCESS_TTL: process.env.JWT_ACCESS_TTL || '15m',
  JWT_REFRESH_TTL_DAYS: Number(process.env.JWT_REFRESH_TTL_DAYS || 30),
  COOKIE_SECURE: process.env.COOKIE_SECURE === 'true',

  SMTP_HOST: process.env.SMTP_HOST || 'localhost',
  SMTP_PORT: Number(process.env.SMTP_PORT || 1025),
  SMTP_SECURE: process.env.SMTP_SECURE === 'true',
  SMTP_USER: process.env.SMTP_USER || '',
  SMTP_PASS: process.env.SMTP_PASS || '',
  EMAIL_FROM: process.env.EMAIL_FROM || 'Sell Your Idea <no-reply@sellyouridea.local>',

  STORAGE_DRIVER: (process.env.STORAGE_DRIVER || 'local') as 's3' | 'local',
  S3_REGION: process.env.S3_REGION || 'ap-south-1',
  S3_ENDPOINT: process.env.S3_ENDPOINT || '',
  S3_FORCE_PATH_STYLE: process.env.S3_FORCE_PATH_STYLE === 'true',
  S3_BUCKET_PRIVATE: process.env.S3_BUCKET_PRIVATE || 'syi-private-materials',
  S3_BUCKET_PUBLIC: process.env.S3_BUCKET_PUBLIC || 'syi-public-covers',
  S3_ACCESS_KEY_ID: process.env.S3_ACCESS_KEY_ID || '',
  S3_SECRET_ACCESS_KEY: process.env.S3_SECRET_ACCESS_KEY || '',
  SIGNED_URL_TTL_SECONDS: Number(process.env.SIGNED_URL_TTL_SECONDS || 300),
  LOCAL_STORAGE_ROOT:
    process.env.LOCAL_STORAGE_ROOT || path.resolve(__dirname, '../../storage'),

  PAYMENT_GATEWAY: (process.env.PAYMENT_GATEWAY || 'razorpay') as 'razorpay' | 'cashfree',
  RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID || '',
  RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET || '',
  RAZORPAY_WEBHOOK_SECRET: process.env.RAZORPAY_WEBHOOK_SECRET || '',
  RAZORPAYX_ACCOUNT_NUMBER: process.env.RAZORPAYX_ACCOUNT_NUMBER || '',
  PLATFORM_UPI_ID: process.env.PLATFORM_UPI_ID || '',

  DEFAULT_COMMISSION_BPS: Number(process.env.DEFAULT_COMMISSION_BPS || 500),
  PREMIUM_DISCOVERY_PRICE_PAISE: Number(process.env.PREMIUM_DISCOVERY_PRICE_PAISE || 2000),
  ADMIN_SESSION_TTL_MINUTES: Number(process.env.ADMIN_SESSION_TTL_MINUTES || 60),
  ADMIN_MFA_REQUIRED: process.env.ADMIN_MFA_REQUIRED === 'true',

  BANK_ENCRYPTION_KEY: requiredInProd(
    'BANK_ENCRYPTION_KEY',
    '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'
  ),
};
