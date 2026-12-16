import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import { env } from './config/env.js';
import { errorHandler } from './lib/errors.js';
import { getPlatformStatus, maintenanceGuard } from './middleware/maintenance.js';
import { generalApiLimiter } from './middleware/rateLimit.js';
import { authRouter } from './routes/auth.routes.js';
import { usersRouter } from './routes/users.routes.js';
import { marketplaceRouter } from './routes/marketplace.routes.js';
import { sellerRouter } from './routes/seller.routes.js';
import { checkoutRouter, webhookHandler } from './routes/checkout.routes.js';
import { premiumRouter } from './routes/premium.routes.js';
import { deliveryRouter } from './routes/delivery.routes.js';
import { financeRouter } from './routes/finance.routes.js';
import { communityRouter } from './routes/community.routes.js';
import { adminRouter } from './routes/admin.routes.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );
  app.use(
    cors({
      origin: env.CORS_ORIGIN.split(',').map((s) => s.trim()),
      credentials: true,
    })
  );
  app.use(cookieParser());

  // Raw body webhook route MUST run before express.json() so HMAC signature matches exact bytes
  app.post(
    '/api/v1/webhooks/razorpay',
    express.raw({ type: 'application/json' }),
    webhookHandler
  );

  app.use(express.json({ limit: '2mb' }));
  app.use('/api/v1', generalApiLimiter);

  // Public cover assets ONLY (never private idea materials!)
  app.use('/public-assets', express.static(path.resolve(env.LOCAL_STORAGE_ROOT, 'public')));

  app.get('/api/v1/health', (_req, res) => {
    res.json({
      success: true,
      service: 'sell-your-idea-api',
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/v1/platform-status', async (_req, res, next) => {
    try {
      const status = await getPlatformStatus();
      res.json({ success: true, data: status });
    } catch (err) {
      next(err);
    }
  });

  app.use('/api/v1', maintenanceGuard);

  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/users', usersRouter);
  app.use('/api/v1/marketplace', marketplaceRouter);
  app.use('/api/v1/seller', sellerRouter);
  app.use('/api/v1/checkout', checkoutRouter);
  app.use('/api/v1/premium-discovery', premiumRouter);
  app.use('/api/v1/delivery', deliveryRouter);
  app.use('/api/v1/finance', financeRouter);
  app.use('/api/v1/community', communityRouter);
  app.use('/api/v1/admin', adminRouter);

  app.use(errorHandler);
  return app;
}
